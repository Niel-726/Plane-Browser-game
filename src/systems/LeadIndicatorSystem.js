import * as THREE from 'three'
import { LASER_SPEED } from '../game/weapons.js'

// Tuning surface for the predictive reticle. Kept separate from rendering so
// the intercept maths can be unit-tested without a WebGL context.
export const LEAD_LIMITS = Object.freeze({
  maxRange: 700,          // engagement range in world metres
  bulletSpeed: LASER_SPEED,
  lockRadiusPx: 24,       // crosshair-to-lead-circle lock radius
  releaseRadiusPx: 34,    // hysteresis: stay locked a little further out
  magnetismDegrees: 2,    // maximum subtle bullet deflection
  smoothingRate: 18,      // exponential lead smoothing (≈0.26 at 60 FPS)
  screenSmoothingRate: 40, // 2D marker smoothing; removes camera/projection jitter
  bracketSmoothingRate: 10,
  distanceSmoothingRate: 6,
  screenDeadbandPx: 0.35,  // ignore sub-pixel shimmer without adding lag
  maxLeadTime: 8,         // ignore absurdly distant intercepts
})

// Exponential damp that never allocates.
function damp(current, target, alpha) {
  return current + (target - current) * alpha
}

// Damp but leave values inside `deadband` untouched. This kills the 1px
// shimmer from mouse quantisation and camera micro-shake while preserving
// instant response to real movement.
function dampAxis(current, target, alpha, deadband) {
  const delta = target - current
  if (Math.abs(delta) <= deadband) return current
  return current + delta * alpha
}

// Smallest positive root of |P + V*t| = bulletSpeed * t.
// `a ≈ 0` is the linear case (target velocity matches bullet speed).
export function solveInterceptTime(relPos, relVel, bulletSpeed) {
  const a = relVel.lengthSq() - bulletSpeed * bulletSpeed
  const b = 2 * relPos.dot(relVel)
  const c = relPos.lengthSq()
  if (c < 1e-6 && Math.abs(b) < 1e-6) return 0
  if (Math.abs(a) < 1e-6) {
    if (Math.abs(b) < 1e-6) return null
    const t = -c / b
    return t > 0 ? t : null
  }
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const root = Math.sqrt(disc)
  const t1 = (-b - root) / (2 * a)
  const t2 = (-b + root) / (2 * a)
  let t = Infinity
  if (t1 > 0) t = t1
  if (t2 > 0 && t2 < t) t = t2
  return Number.isFinite(t) ? t : null
}

function defaultViewport() {
  if (typeof window === 'undefined') return { w: 1920, h: 1080 }
  return { w: window.innerWidth, h: window.innerHeight }
}

/**
 * Standalone predictive-target system. Every Vector3, quaternion and contact
 * record is allocated once in the constructor; update() only mutates them.
 * `applyBulletMagnetism` returns a shared scratch vector — copy it immediately
 * if it needs to outlive the next call.
 */
export class LeadIndicatorSystem {
  constructor(config = {}) {
    this.config = { ...LEAD_LIMITS, ...config }
    this.enabled = true
    this.viewport = defaultViewport()
    this.crosshair = { x: this.viewport.w / 2, y: this.viewport.h / 2 }
    this.contacts = []
    this.lockedContact = null
    this.lockedTargetId = null

    // Scratch vectors (never allocate inside update).
    this._zero = new THREE.Vector3()
    this._camForward = new THREE.Vector3()
    this._camTo = new THREE.Vector3()
    this._relPos = new THREE.Vector3()
    this._relVel = new THREE.Vector3()
    this._targetVel = new THREE.Vector3()
    this._leadWorld = new THREE.Vector3()
    this._projTarget = new THREE.Vector3()
    this._projLead = new THREE.Vector3()
    this._desired = new THREE.Vector3()
    this._axis = new THREE.Vector3()
    this._magnetOut = new THREE.Vector3()
    this._quat = new THREE.Quaternion()
    this._contactPool = []
    this._states = new Map()
    this._seen = new Set()
  }

  setEnabled(enabled) {
    const next = !!enabled
    // On a true → false transition, drop both the visible contacts and the
    // smoothed 3D states. Otherwise unpausing would glide each lead circle
    // from its pre-pause position instead of snapping to the current one.
    if (this.enabled && !next) {
      this._clearContacts()
      this._states.clear()
      this._seen.clear()
    }
    this.enabled = next
  }

  setViewport(w, h) {
    if (!Number.isFinite(w) || !Number.isFinite(h)) return
    if (this.viewport.w !== w || this.viewport.h !== h) this.viewport = { w, h }
  }

  setCrosshair(x, y) {
    this.crosshair.x = x
    this.crosshair.y = y
  }

  clear() {
    this._clearContacts()
    this._states.clear()
    this._seen.clear()
    this.lockedContact = null
    this.lockedTargetId = null
  }

  _clearContacts() {
    this.contacts.length = 0
    this.lockedContact = null
    this.lockedTargetId = null
  }

  _readTargetVelocity(enemy) {
    // Scene measures real per-frame displacement (leadVel). Heading×speed is
    // only a fallback for callers that cannot supply a measured velocity.
    if (enemy.leadVel) this._targetVel.copy(enemy.leadVel)
    else if (enemy.vel) this._targetVel.copy(enemy.vel)
    else if (enemy.heading) this._targetVel.copy(enemy.heading).multiplyScalar(enemy.speed || 1)
    else this._targetVel.copy(this._zero)
    return this._targetVel
  }

  _contactAt(index) {
    let c = this._contactPool[index]
    if (!c) {
      c = {
        id: 0, designation: '', distance: 0, bracketSize: 16,
        targetX: 0, targetY: 0, leadX: 0, leadY: 0,
        lockDistance: Infinity, locked: false, leadWorld: new THREE.Vector3(),
      }
      this._contactPool[index] = c
    }
    return c
  }

  /**
   * @param {number} dt seconds since last frame
   * @param {THREE.Camera} camera active gameplay camera
   * @param {{position: THREE.Vector3, velocity?: THREE.Vector3}} player shooter state
   * @param {Array} enemies live dragon records (pos, heading/speed or vel)
   * @returns {Array} reused read-only contact records for the HUD overlay
   */
  update(dt, camera, player, enemies) {
    // Remember the previous lock so the selection pass can apply hysteresis
    // (24 px to acquire, 34 px to release) instead of flickering at the edge.
    const prevLockedId = this.lockedTargetId
    this._clearContacts()
    if (!this.enabled || !camera || !player || !player.position || !Array.isArray(enemies)) return this.contacts

    const cfg = this.config
    const step = Math.max(0, Math.min(Number(dt) || 0, 0.1))
    const shooterPos = player.position
    const shooterVel = player.velocity || this._zero
    const { w, h } = this.viewport
    const alpha = 1 - Math.exp(-cfg.smoothingRate * step)
    const screenAlpha = 1 - Math.exp(-cfg.screenSmoothingRate * step)
    const bracketAlpha = 1 - Math.exp(-cfg.bracketSmoothingRate * step)
    const distanceAlpha = 1 - Math.exp(-cfg.distanceSmoothingRate * step)
    const maxRangeSq = cfg.maxRange * cfg.maxRange
    // The renderer only refreshes matrixWorldInverse during render, so
    // projecting here would otherwise use last frame's camera. That one-frame
    // lag is what made the markers shimmer against the mouse reticle.
    camera.updateMatrixWorld(true)
    camera.getWorldDirection(this._camForward)
    this._seen.clear()

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i]
      if (!enemy || enemy.health <= 0 || !enemy.pos) continue
      this._relPos.copy(enemy.pos).sub(shooterPos)
      const distSq = this._relPos.lengthSq()
      if (distSq > maxRangeSq) continue
      this._camTo.copy(enemy.pos).sub(camera.position)
      if (this._camForward.dot(this._camTo) <= 0) continue

      const vel = this._readTargetVelocity(enemy)
      this._relVel.copy(vel).sub(shooterVel)
      const t = solveInterceptTime(this._relPos, this._relVel, cfg.bulletSpeed)
      if (t === null || t > cfg.maxLeadTime) continue
      this._leadWorld.copy(enemy.pos).addScaledVector(vel, t)

      const id = enemy.id ?? i
      let state = this._states.get(id)
      if (!state) {
        state = {
          lead: new THREE.Vector3(), initialized: false,
          screenX: 0, screenY: 0, leadScreenX: 0, leadScreenY: 0,
          screenInitialized: false, distance: 0, distanceLabel: -1, bracketSize: 16,
        }
        this._states.set(id, state)
      }
      if (!state.initialized) {
        state.lead.copy(this._leadWorld)
        state.initialized = true
      } else {
        state.lead.lerp(this._leadWorld, alpha)
      }

      // Both the current position and the smoothed lead must be in front of
      // the camera to be drawable on the 2D overlay.
      this._projTarget.copy(enemy.pos).project(camera)
      this._projLead.copy(state.lead).project(camera)
      if (this._projTarget.z > 1 || this._projLead.z > 1) continue

      const rawTargetX = (this._projTarget.x * 0.5 + 0.5) * w
      const rawTargetY = (-this._projTarget.y * 0.5 + 0.5) * h
      const rawLeadX = (this._projLead.x * 0.5 + 0.5) * w
      const rawLeadY = (-this._projLead.y * 0.5 + 0.5) * h
      const rawDistance = Math.sqrt(distSq)

      if (!state.screenInitialized) {
        state.screenX = rawTargetX
        state.screenY = rawTargetY
        state.leadScreenX = rawLeadX
        state.leadScreenY = rawLeadY
        state.distance = rawDistance
        state.bracketSize = THREE.MathUtils.clamp(2400 / Math.max(30, rawDistance), 14, 54)
        state.screenInitialized = true
      } else if (
        Math.abs(rawTargetX - state.screenX) > w * 0.35 ||
        Math.abs(rawTargetY - state.screenY) > h * 0.35
      ) {
        // Camera cut or id reuse: snap instead of sliding across the screen.
        state.screenX = rawTargetX
        state.screenY = rawTargetY
        state.leadScreenX = rawLeadX
        state.leadScreenY = rawLeadY
        state.distance = rawDistance
        state.bracketSize = THREE.MathUtils.clamp(2400 / Math.max(30, rawDistance), 14, 54)
      } else {
        state.screenX = dampAxis(state.screenX, rawTargetX, screenAlpha, cfg.screenDeadbandPx)
        state.screenY = dampAxis(state.screenY, rawTargetY, screenAlpha, cfg.screenDeadbandPx)
        state.leadScreenX = dampAxis(state.leadScreenX, rawLeadX, screenAlpha, cfg.screenDeadbandPx)
        state.leadScreenY = dampAxis(state.leadScreenY, rawLeadY, screenAlpha, cfg.screenDeadbandPx)
        state.distance = damp(state.distance, rawDistance, distanceAlpha)
        state.bracketSize = damp(
          state.bracketSize,
          THREE.MathUtils.clamp(2400 / Math.max(30, state.distance), 14, 54),
          bracketAlpha,
        )
      }

      const contact = this._contactAt(this.contacts.length)
      contact.id = id
      contact.designation = enemy.bossName
        ? String(enemy.bossName).toUpperCase()
        : enemy.isBoss ? 'BOSS' : String(enemy.variant || 'DRAGON').toUpperCase()
      // Step the numeric readout only after ~2 m of real change; otherwise a
      // fast closing target makes the digits strobe every frame.
      const roundedDistance = Math.round(state.distance)
      if (state.distanceLabel < 0 || Math.abs(roundedDistance - state.distanceLabel) >= 2) {
        state.distanceLabel = roundedDistance
      }
      contact.distance = state.distanceLabel
      contact.bracketSize = state.bracketSize
      contact.targetX = state.screenX
      contact.targetY = state.screenY
      contact.leadX = state.leadScreenX
      contact.leadY = state.leadScreenY
      contact.lockDistance = Math.hypot(contact.leadX - this.crosshair.x, contact.leadY - this.crosshair.y)
      contact.locked = false
      contact.leadWorld.copy(state.lead)
      this.contacts.push(contact)
      this._seen.add(id)
    }

    // Only one lock at a time. The previously locked target gets a wider
    // release radius and a small distance bonus, so a crosshair hovering on
    // the boundary cannot make the lock (and its crimson styling) flicker.
    let best = null
    let bestScore = Infinity
    for (let i = 0; i < this.contacts.length; i++) {
      const c = this.contacts[i]
      const isPrev = c.id === prevLockedId
      const radius = isPrev ? cfg.releaseRadiusPx : cfg.lockRadiusPx
      if (c.lockDistance > radius) continue
      const score = isPrev ? c.lockDistance - 6 : c.lockDistance
      if (score < bestScore) {
        best = c
        bestScore = score
      }
    }
    if (best) {
      best.locked = true
      this.lockedContact = best
      this.lockedTargetId = best.id
    }

    for (const id of this._states.keys()) if (!this._seen.has(id)) this._states.delete(id)
    return this.contacts
  }

  /**
   * Nudge a gun round toward the locked lead point. Deflection is capped at
   * `magnetismDegrees` and scaled with angular error, so it never snaps.
   * Returns a shared scratch Vector3 — clone it before storing on a bullet.
   */
  applyBulletMagnetism(muzzlePos, baseDirection) {
    if (!this.enabled || !this.lockedContact || !muzzlePos || !baseDirection) return baseDirection
    this._desired.copy(this.lockedContact.leadWorld).sub(muzzlePos)
    if (this._desired.lengthSq() < 1e-6) return baseDirection
    this._desired.normalize()
    const angle = Math.acos(THREE.MathUtils.clamp(baseDirection.dot(this._desired), -1, 1))
    if (angle < 1e-4) return baseDirection
    this._axis.crossVectors(baseDirection, this._desired)
    if (this._axis.lengthSq() < 1e-8) return baseDirection
    this._axis.normalize()
    const maxRad = THREE.MathUtils.degToRad(this.config.magnetismDegrees)
    this._quat.setFromAxisAngle(this._axis, Math.min(angle * 0.45, maxRad))
    this._magnetOut.copy(baseDirection).applyQuaternion(this._quat).normalize()
    return this._magnetOut
  }
}

// One shared instance: Scene drives it in useFrame, the HUD canvas reads it.
export const leadIndicator = new LeadIndicatorSystem()

// Dev-only QA handle for headless validation of live lead/lock state.
if (import.meta.env.DEV && typeof window !== 'undefined') window.__leadIndicator = leadIndicator
