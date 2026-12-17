import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { applyAimDelta } from './aimSmoothing.js'
import { gameRef } from './gameRef.js'
import { useGameStore } from '../store.js'
import { AIRCRAFT } from '../config/aircraft.js'
import { mapIdForMission } from '../config/missions.js'
import { rankPerks } from '../config/pilotRanks.js'
import { mapConfig } from './balance.js'
import { advanceCombatZone, COMBAT_ZONE } from './combatZone.js'
import { GUN_HEAT } from './weapons.js'
import { pointInAnyBuilding, firstBuildingHitT } from './projectileOcclusion.js'
import { resolvePlaneCollision, pushOutOfBuilding } from './buildingCollision.js'
import { applyKnockback, PLANE_KNOCK, setKnockback } from './knockback.js'
import { useQualityTier } from './quality.js'
import AircraftRenderer from './AircraftRenderer.jsx'

import { advancePitch, MAX_PITCH, DIVE_PITCH, DIVE_SPEED_BOOST, diving } from './flightControls.js'
import {
  EVADE_DISTANCE, EVADE_DURATION, evadeDirection, evadeEase, evadeBank,
  evadeLift, advanceEvade,
} from './evadeMotion.js'

const _forward = new THREE.Vector3()
const _evadeSide = new THREE.Vector3()
const _camForward = new THREE.Vector3()
const _behind = new THREE.Vector3()
const _desiredCam = new THREE.Vector3()
const _lookTarget = new THREE.Vector3()
const _prevPos = new THREE.Vector3()
// Barrel heat glow lerps from dull orange to bright yellow.
const _gunGlowCool = new THREE.Color('#ff6a00')
const _gunGlowHot = new THREE.Color('#ffd27a')

// Control surfaces ease toward their target instead of snapping with the stick,
// which reads as hydraulic actuation rather than rigid geometry.
function dampSurface(ref, axis, target, dt, rate = 9) {
  if (!ref.current) return
  const rotation = ref.current.rotation
  rotation[axis] = THREE.MathUtils.damp(rotation[axis], target, rate, dt)
}

// Collision resolution lives in a pure module so it can be tested against a
// synthetic skyline grid. Core buildings are a small array; the outer skyline
// is queried through its static XZ grid, keeping this O(cell occupancy).
function checkColliders(list, grid, g, store, from = null) {
  const extras = [
    ...(gameRef.landmarkColliders || []),
    ...(gameRef.outerColliders || []),
  ]
  let hit = resolvePlaneCollision(list, grid, g.position, 3, 2, extras)
  // Fast frames / evasive dashes can jump clear through a thin tower. If the
  // endpoint is clear but the swept segment crossed a building, stop at the
  // point of impact instead.
  if (!hit && from) {
    const t = firstBuildingHitT(from, g.position, [...list, ...extras], 3, grid)
    if (t >= 0) {
      g.position.lerpVectors(from, g.position, Math.max(0, t - 0.02))
      hit = resolvePlaneCollision(list, grid, g.position, 3, 2, extras)
      if (!hit) hit = { far: true, b: null }
    }
  }
  if (!hit) return false
  if (hit.b) pushOutOfBuilding(g.position, hit)
  if (gameRef.crashCooldown <= 0) {
    // Bounce away along the exit axis instead of sticking to the wall. The
    // impulse is integrated (and swept-tested) over the next few frames.
    if (hit.b) {
      if (hit.pushX < hit.pushZ) setKnockback(gameRef.knockVel, Math.sign(hit.dx || 1), 0, 0, PLANE_KNOCK.speed)
      else setKnockback(gameRef.knockVel, 0, 0, Math.sign(hit.dz || 1), PLANE_KNOCK.speed)
    } else if (from) {
      setKnockback(gameRef.knockVel,
        g.position.x - from.x, 0, g.position.z - from.z, PLANE_KNOCK.speed)
    }
    // Skyline strikes are glancing scrapes, not the heavy penalty of hitting a
    // destructible core tower. They still stop the plane going through it.
    const far = hit.far
    gameRef.crashCooldown = far ? 1.5 : 1.2
    gameRef.throttle = Math.max(0.25, gameRef.throttle - (far ? 0.15 : 0.35))
    gameRef.crashFlash = far ? 0.2 : 0.4
    gameRef.shakeTime = far ? 0.1 : 0.18
    const damage = far ? 3 : 6
    gameRef.damageAmount = damage
    gameRef.damageMsgT = 0.9
    gameRef.cleanTime = 0
    store.setPlaneHealth(store.planeHealth - damage)
    if (store.planeHealth - damage <= 0) store.defeat()
  }
  return true
}

export default function Plane() {
  const group = useRef()
  const propRef = useRef()
  const vortexL = useRef()
  const vortexR = useRef()
  const visualRef = useRef()
  const flapL = useRef()
  const flapR = useRef()
  const elevRef = useRef()
  const rudderRef = useRef()
  const gunGlowRef = useRef()
  // One Object3D per visible muzzle, registered by AircraftModel. Scene.jsx
  // uses these sockets so tracers leave the actual gun barrels, not a fixed
  // two-offset approximation.
  const gunMuzzleRefs = useRef([])
  const gunGlowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#ff6a00',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }), [])
  useEffect(() => () => gunGlowMat.dispose(), [gunGlowMat])
  const camTilt = useRef({ roll: 0, pitch: 0 })
  const evade = useRef({ t: 0, dir: 0, startRoll: 0 })
  // The hangar camera starts over the city centre. On the first playing frame
  // place the chase camera directly at its follow position instead of lerping
  // through buildings (which produced a black opening frame).
  const cameraSnap = useRef(true)
  const phase = useGameStore((s) => s.phase)
  const paused = useGameStore((s) => s.paused)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const selectedAircraft = useGameStore((s) => s.selectedAircraft)
  const upgrades = useGameStore((s) => s.upgrades)
  const missionId = useGameStore((s) => mapIdForMission(s.currentMission))
  const pixelArt = useGameStore((s) => s.pixelArt)
  const tier = useQualityTier()
  useEffect(() => {
    gameRef.gunMuzzles = gunMuzzleRefs.current.filter(Boolean)
    return () => { gameRef.gunMuzzles = null }
  }, [selectedAircraft, upgrades.gun, upgrades.armor, upgrades.rocket, upgrades.engine])
  useEffect(() => { if (phase === 'playing') cameraSnap.current = true }, [phase])
  // Warm rim light borrowed from the R3F plane-art reference. Attached to the
  // visual group so it tracks the airframe; off entirely in pixel/low mode.
  const rimIntensity = !pixelArt && tier.postFx ? (tier.shadowMap >= 2048 ? 1.3 : 0.7) : 0
  const ac = AIRCRAFT[selectedAircraft] || AIRCRAFT[0]
  // Every mission places the city on a different side of the island, so the
  // player enters from a different bearing each time.
  const spawn = useMemo(() => mapConfig(missionId).spawn, [missionId])

  useEffect(() => {
    gameRef.planeGroup = group.current
    gameRef.planePos.set(spawn.x, spawn.y, spawn.z)
    gameRef.altitude = Math.round(spawn.y * 12)
    gameRef.airspeed = Math.round(40 * ac.speed * 0.65 * 3.2)
    const store = () => useGameStore.getState()
    const onDown = (e) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyC', 'KeyR'].includes(e.code)) e.preventDefault()
      if (e.code in gameRef.keys) gameRef.keys[e.code] = true
      if (e.code === 'KeyF') gameRef.rocketRequested = true // Skyfang: F = sky rockets
      if (e.code === 'KeyC') store().cycleCamera() // C = camera view
      if (e.code === 'KeyR') gameRef.recenterRequested = true // R = recenter
      const evadeDir = evadeDirection(e.code)
      if (evadeDir !== 0) gameRef.evasiveRequested = evadeDir // Q left, E right
    }
    const onUp = (e) => { if (e.code in gameRef.keys) gameRef.keys[e.code] = false }
    const onMouseMove = (e) => {
      if (document.pointerLockElement) {
        // Pointer lock: accumulate mouse deltas so the reticle keeps moving
        // even when the physical mouse is pushed against the desk edge.
        const { aimSensitivity: sens, aimDeadzone: dz } = useGameStore.getState()
        const next = applyAimDelta(
          { x: gameRef.reticleX, y: gameRef.reticleY },
          e.movementX || 0, e.movementY || 0,
          window.innerWidth, window.innerHeight,
          { sensitivity: sens, deadzone: dz },
        )
        gameRef.reticleX = next.x
        gameRef.reticleY = next.y
        return
      }
      // Fallback before lock (or if the browser denies it): raw pointer NDC.
      gameRef.reticleX = (e.clientX / window.innerWidth) * 2 - 1
      gameRef.reticleY = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    const onMouseDown = (e) => {
      // Fix: don't require CANVAS target (overlays/HUD sit above it).
      // Only ignore clicks on actual UI buttons.
      if (e.target?.closest?.('button')) return
      const state = useGameStore.getState()
      if (state.phase !== 'playing' || state.paused) return
      gameRef.mouseControl = true // Skyfang: click once to take control
      if (document.body?.requestPointerLock && !document.pointerLockElement) {
        try {
          const req = document.body.requestPointerLock()
          if (req?.catch) req.catch(() => {})
        } catch {}
      }
      if (e.button === 0) gameRef.firing = true // LMB = machine guns
      if (e.button === 2) gameRef.precision = true // RMB = precision aim
    }
    const onMouseUp = (e) => {
      if (e.button === 0) gameRef.firing = false
      if (e.button === 2) gameRef.precision = false
    }
    const onWheel = (e) => {
      if (useGameStore.getState().phase !== 'playing') return
      gameRef.throttle = THREE.MathUtils.clamp(gameRef.throttle + (e.deltaY < 0 ? 0.08 : -0.08), 0.25, 1)
    }
    const onCtx = (e) => { if (useGameStore.getState().phase === 'playing') e.preventDefault() }
    // Losing the lock mid-sortie (Esc, alt-tab) should stop the action rather
    // than leave a free cursor while hostiles keep attacking.
    const onLockChange = () => {
      if (document.pointerLockElement) return
      const state = useGameStore.getState()
      if (state.phase === 'playing' && !state.paused) state.togglePause()
    }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseUp)
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('contextmenu', onCtx)
    document.addEventListener('pointerlockchange', onLockChange)
    const unsubLock = useGameStore.subscribe((state) => {
      if (document.pointerLockElement && (state.phase !== 'playing' || state.paused)) {
        document.exitPointerLock?.()
      }
    })
    return () => {
      unsubLock()
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('contextmenu', onCtx)
      document.removeEventListener('pointerlockchange', onLockChange)
      if (document.pointerLockElement) document.exitPointerLock?.()
      if (gameRef.planeGroup === group.current) gameRef.planeGroup = null
    }
  }, [])

  useFrame((state, dt) => {
    const g = group.current
    if (!g) return
    const clampedDt = Math.min(dt, 0.05)
    gameRef.frameMs = dt * 1000

    if (phase !== 'playing' || paused) {
      if (phase !== 'playing') {
        g.position.set(spawn.x, spawn.y, spawn.z)
        g.rotation.set(0, spawn.yaw, 0)
        gameRef.planePos.copy(g.position)
        gameRef.planeQuaternion.copy(g.quaternion)
        gameRef.forward.set(-Math.sin(spawn.yaw), 0, -Math.cos(spawn.yaw))
      }
      return
    }

    const store = useGameStore.getState()
    const engineLvl = store.upgrades.engine
    const k = gameRef.keys
    _prevPos.copy(g.position)
    // Impact impulse first, so the swept building test below covers both the
    // knockback segment and the normal flight segment in one pass.
    applyKnockback(g.position, gameRef.knockVel, clampedDt, PLANE_KNOCK)

    // Throttle: ↑/↓ + wheel only (W/S is now pitch up/down)
    if (k.ArrowUp) gameRef.throttle = Math.min(1, gameRef.throttle + clampedDt * 0.6)
    if (k.ArrowDown) gameRef.throttle = Math.max(0.25, gameRef.throttle - clampedDt * 0.6)

    // Boost: Shift
    const wantBoost = k.ShiftLeft && gameRef.boost > 1
    gameRef.boosting = wantBoost
    if (wantBoost) gameRef.boost = Math.max(0, gameRef.boost - 32 * clampedDt)
    else {
      const boostBonus = rankPerks(store.xp).boostBonus || 0
      gameRef.boost = Math.min(100, gameRef.boost + (14 + engineLvl * 3) * (1 + boostBonus) * clampedDt)
    }

    // Evasive rollover: E slides right, Q slides left. The slide is eased over
    // EVADE_DURATION and paired with one smooth bank into the dodge and back.
    gameRef.evasiveCd -= clampedDt
    if (gameRef.evasiveRequested !== 0 && gameRef.evasiveCd <= 0 && evade.current.dir === 0) {
      evade.current.t = 0
      evade.current.dir = gameRef.evasiveRequested
      // Continue from the current bank (A/D may already have rolled the plane)
      // so the evade never snaps the airframe back to level on trigger.
      evade.current.startRoll = g.rotation.z
      gameRef.evasiveTime = EVADE_DURATION
      // Ready again shortly after the roll finishes; the old 1.8 s lockout
      // left a dead window where a second incoming fireball was unavoidable.
      gameRef.evasiveCd = EVADE_DURATION + 0.2
      gameRef.evasiveDir = gameRef.evasiveRequested
      // Cover the whole slide (plus a small margin), not just its first half.
      gameRef.evadeInvuln = EVADE_DURATION + 0.1
    }
    gameRef.evadeInvuln = Math.max(0, (gameRef.evadeInvuln || 0) - clampedDt)
    gameRef.evasiveRequested = 0

    if (evade.current.dir !== 0) {
      const previous = evade.current.t
      evade.current.t = advanceEvade(previous, clampedDt)
      const u = evade.current.t / EVADE_DURATION
      const previousU = previous / EVADE_DURATION
      // Dodge along the level right vector (yaw only). Deriving it from the
      // full quaternion made the direction swing around as the plane rolled.
      _evadeSide.set(Math.cos(g.rotation.y), 0, -Math.sin(g.rotation.y))
      // A/D still contribute while evading: nudge the bank the roll starts
      // from so manual roll and the Q/E dodge work together.
      if (k.KeyA || k.ArrowLeft) evade.current.startRoll += 1.9 * clampedDt
      else if (k.KeyD || k.ArrowRight) evade.current.startRoll -= 1.9 * clampedDt
      // Keep the bank continuous with the normal clamp when the roll ends.
      evade.current.startRoll = THREE.MathUtils.clamp(evade.current.startRoll, -1.1, 1.1)
      // Cap per-frame displacement so a stalled frame cannot teleport the
      // plane sideways; the remaining slide simply finishes on later frames.
      const slide = THREE.MathUtils.clamp(
        (evadeEase(u) - evadeEase(previousU)) * EVADE_DISTANCE, -0.4, 0.4,
      )
      const lift = THREE.MathUtils.clamp(evadeLift(u) - evadeLift(previousU), -0.2, 0.2)
      g.position.addScaledVector(_evadeSide, evade.current.dir * slide)
      g.position.y += lift
      g.rotation.z = evade.current.startRoll + evadeBank(u, evade.current.dir)
      gameRef.evasiveTime = EVADE_DURATION - evade.current.t
      if (evade.current.t >= EVADE_DURATION) {
        evade.current.dir = 0
        gameRef.evasiveTime = 0
        // 2π is visually identical to the starting bank; returning to that
        // value keeps A/D roll continuous when the keys are still held.
        g.rotation.z = evade.current.startRoll
      }
    } else {
      // FREE AIM: mouse moves ONLY the reticle — plane never chases it.
      // W/S fly the aircraft along its nose: a climb or dive is a real flight
      // path, not a vertical hover with a cosmetic nose tilt.
      g.rotation.x = advancePitch(g.rotation.x, k, clampedDt)
      if (k.KeyA || k.ArrowLeft) g.rotation.z += 1.9 * clampedDt
      else if (k.KeyD || k.ArrowRight) g.rotation.z -= 1.9 * clampedDt
      else g.rotation.z = THREE.MathUtils.damp(g.rotation.z, 0, 2.5, clampedDt)
      g.rotation.z = THREE.MathUtils.clamp(g.rotation.z, -1.1, 1.1)
    }
    // The barrel roll is its own animation: don't let its 360° Z rotation
    // bleed into yaw, control surfaces or the camera roll.
    const controlRoll = evade.current.dir !== 0 ? 0 : g.rotation.z
    // Hold the bank the player had when the evade started. Following the full
    // 360° spin would whip the view around; snapping to zero would jump it.
    const cameraRoll = evade.current.dir !== 0 ? evade.current.startRoll : controlRoll
    g.rotation.y += controlRoll * 1.0 * clampedDt
    g.rotation.x = THREE.MathUtils.clamp(g.rotation.x, -DIVE_PITCH, MAX_PITCH)

    // Recenter R: level out, head back to the city
    if (gameRef.recenterRequested) {
      gameRef.recenterRequested = false
      const dx = gameRef.cityCenter.x - g.position.x, dz = gameRef.cityCenter.z - g.position.z
      const targetYaw = Math.atan2(-dx, -dz)
      g.rotation.x = 0; g.rotation.z = 0
      // Shortest-angle damp toward target yaw
      let diff = targetYaw - g.rotation.y
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      g.rotation.y += diff * 0.5
    }

    const precisionMul = gameRef.precision ? 0.55 : 1
    const speed = 40 * ac.speed * (1 + engineLvl * 0.08) * (0.55 + gameRef.throttle * 0.75)
      * (wantBoost ? 1.8 : 1) * (diving(k) ? DIVE_SPEED_BOOST : 1) * precisionMul
    // Fly along the full orientation so a climb/dive is an airplane manoeuvre.
    _forward.set(0, 0, -1).applyQuaternion(g.quaternion)
    g.position.addScaledVector(_forward, speed * clampedDt)

    // Restriction: hard arena radius 650m around the city - soft warning at
    // 580m, hard clamp at 650m.
    const cx = gameRef.cityCenter.x, cz = gameRef.cityCenter.z
    const horizDist = Math.hypot(g.position.x - cx, g.position.z - cz)
    // The player starts beyond the coastline: grace lasts until the plane is
    // actually inside the warning ring, so the inbound approach never shows a
    // false "RETURN TO COMBAT ZONE" alert.
    const zone = advanceCombatZone(horizDist, gameRef.approachGrace)
    gameRef.approachGrace = zone.approachGrace
    gameRef.outOfBounds = zone.outOfBounds
    if (!zone.approachGrace && horizDist > COMBAT_ZONE.hardRadius) {
      const s = 650 / horizDist
      g.position.x = cx + (g.position.x - cx) * s
      g.position.z = cz + (g.position.z - cz) * s
    }
    if (g.position.y < 6) { g.position.y = 6; g.rotation.x = Math.min(g.rotation.x, 0) }
    // Ceiling must clear the tallest skyline tower (blockH can reach ~275).
    if (g.position.y > 360) { g.position.y = 360; g.rotation.x = Math.max(g.rotation.x, 0) }

    // Building collisions: destructible core + far instanced city (push-out + damage, rate-limited)
    gameRef.crashCooldown -= clampedDt
    gameRef.crashFlash = Math.max(0, (gameRef.crashFlash || 0) - clampedDt)
    gameRef.damageMsgT = Math.max(0, gameRef.damageMsgT - clampedDt)
    gameRef.shakeTime = Math.max(0, (gameRef.shakeTime || 0) - clampedDt)
    // Both the destructible core and the instanced outer skyline are solid.
    // The skyline uses its broadphase grid and real roof heights, so the plane
    // can no longer fly through the outer city blocks.
    checkColliders(gameRef.buildings, gameRef.farGrid, g, store, _prevPos)

    gameRef.planePos.copy(g.position)
    gameRef.planeQuaternion.copy(g.quaternion)
    gameRef.forward.copy(_forward)
    const throttle = Math.round(gameRef.throttle * 100) / 100
    if (store.throttle !== throttle) store.setThrottle(throttle)
    const boost = Math.round(gameRef.boost)
    if (store.boost !== boost) store.setBoost(boost)

    // Spinning propeller — speed scales with throttle
    if (propRef.current) propRef.current.rotation.z += (18 + gameRef.throttle * 35) * clampedDt
    // 3D animation: subtle airframe bob + wing flex vibration
    if (visualRef.current) {
      visualRef.current.position.y = Math.sin(state.clock.elapsedTime * 7) * 0.06
      visualRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 5.3) * 0.015
      visualRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 4.1) * 0.01
    }
    // Animated control surfaces: flaps + elevator with pitch, aileron differential with roll, rudder with yaw rate
    dampSurface(flapL, 'x', g.rotation.x * 0.6, clampedDt)
    dampSurface(flapR, 'x', g.rotation.x * 0.6, clampedDt)
    // Aileron differential (opposite deflection per wing, from roll)
    dampSurface(flapL, 'z', controlRoll * 0.35, clampedDt)
    dampSurface(flapR, 'z', -controlRoll * 0.35, clampedDt)
    dampSurface(elevRef, 'x', g.rotation.x * 0.7, clampedDt)
    dampSurface(rudderRef, 'y', THREE.MathUtils.clamp(g.rotation.z * 0.5, -0.4, 0.4), clampedDt)
    // Wing-tip vortex condensation in high-G / boost
    const highG = Math.abs(g.rotation.z) > 0.5 || wantBoost
    if (vortexL.current) vortexL.current.visible = highG
    if (vortexR.current) vortexR.current.visible = highG
    gameRef.airspeed = Math.round(speed * 3.2) // km/h for HUD
    gameRef.altitude = Math.round(g.position.y * 12)

    // Gun barrel heat: the muzzles glow from dull orange to bright yellow as
    // the bank fills, with a fast flicker once the guns are near the limit.
    const heat01 = THREE.MathUtils.clamp((gameRef.gunHeat || 0) / GUN_HEAT.capacity, 0, 1)
    const glow = Math.pow(heat01, 1.35)
    gunGlowMat.opacity = glow * (0.95 + Math.sin(state.clock.elapsedTime * 11) * 0.15 * heat01)
    gunGlowMat.color.copy(_gunGlowCool).lerp(_gunGlowHot, heat01)
    if (gunGlowRef.current) gunGlowRef.current.visible = glow > 0.02

    // Camera views (C): 0 Chase, 1 Close, 2 Wide — all external (no inside-fuselage clipping)
    // The slider sets cruise FOV; boost and precision keep their relative
    // widening/zoom instead of overriding the player's choice. Precision is
    // proportional so a high FOV still gets a real zoom.
    const targetFov = gameRef.precision ? store.fov * 0.77 : wantBoost ? store.fov + 10 : store.fov
    const newFov = THREE.MathUtils.damp(state.camera.fov, targetFov, 8, clampedDt)
    if (Math.abs(newFov - state.camera.fov) > 0.01) {
      state.camera.fov = newFov
      state.camera.updateProjectionMatrix()
    }
    if (state.camera.near !== 0.5) { state.camera.near = 0.5; state.camera.updateProjectionMatrix() }
    // Evasive shake
    let shakeX = 0, shakeY = 0
    if ((gameRef.evasiveTime > 0 || gameRef.shakeTime > 0) && !store.reduceMotion) {
      const amp = gameRef.shakeTime > 0 ? 0.3 : 0.18
      // Continuous oscillation, not per-frame white noise: the crosshair is
      // screen-space and cannot follow random camera offsets, so noise read as
      // the reticle shaking against the targets.
      const t = state.clock.elapsedTime
      shakeX = Math.sin(t * 31) * amp * 0.5
      shakeY = Math.sin(t * 23 + 1.7) * amp * 0.5
    }
    const follow = (factor) => {
      if (cameraSnap.current) {
        state.camera.position.copy(_desiredCam)
        cameraSnap.current = false
      } else {
        state.camera.position.lerp(_desiredCam, factor)
      }
    }
    // Keep the chase camera out of the solid skyline. Pull it toward the plane
    // first; only if every step is still blocked do we lift it above the roof.
    const clearCamera = () => {
      const solids = [...(gameRef.landmarkColliders || []), ...(gameRef.outerColliders || [])]
      const blocked = () => pointInAnyBuilding(
        gameRef.farGrid, [...(gameRef.buildings || []), ...solids],
        _desiredCam.x, _desiredCam.y, _desiredCam.z, 2,
      )
      let blocker = blocked()
      if (!blocker) return
      for (let i = 0; i < 6; i++) {
        _desiredCam.lerp(g.position, 0.22)
        blocker = blocked()
        if (!blocker) return
      }
      // Lift above the roof, then keep lifting if a taller neighbour owns the
      // same cell — otherwise the camera can still be buried in geometry.
      for (let i = 0; i < 4 && blocked(); i++) {
        _desiredCam.y = (blocker.blockH ?? blocker.h ?? 0) + 12
        blocker = blocked()
      }
    }
    // Camera framing stays level with the horizon: a climb pitches the nose
    // visually, but the chase view must not tilt up and make it look like the
    // aircraft is pointing at the back of the screen.
    _camForward.set(-Math.sin(g.rotation.y), 0, -Math.cos(g.rotation.y))
    if (cameraMode === 1) {
      // Close: low close-chase just behind/above canopy — plane fills frame, no clipping inside fuselage
      _behind.set(-_forward.x, 0, -_forward.z)
      if (_behind.lengthSq() < 0.001) _behind.set(0, 0, 1)
      _behind.normalize()
      _desiredCam.set(g.position.x + _behind.x * 13, g.position.y + 5.5, g.position.z + _behind.z * 13)
      clearCamera()
      follow(1 - Math.pow(0.0001, clampedDt))
      _lookTarget.copy(g.position).addScaledVector(_camForward, 45)
      _lookTarget.y = g.position.y + 2
      state.camera.up.set(_camForward.x * 0.3, 1, _camForward.z * 0.3) // tilt up-vector with heading to avoid flip
      state.camera.lookAt(_lookTarget)
      state.camera.rotateZ(-cameraRoll * 0.45)
    } else if (cameraMode === 2) {
      // Wide: follow the PLANE from high behind (was staring at city centre — disorienting)
      _behind.set(-_forward.x, 0, -_forward.z)
      if (_behind.lengthSq() < 0.001) _behind.set(0, 0, 1)
      _behind.normalize()
      _desiredCam.set(g.position.x + _behind.x * 55, g.position.y + 38, g.position.z + _behind.z * 55)
      clearCamera()
      follow(1 - Math.pow(0.01, clampedDt))
      _lookTarget.copy(g.position).addScaledVector(_camForward, 20)
      _lookTarget.y = g.position.y + 4
      state.camera.up.set(0, 1, 0)
      state.camera.lookAt(_lookTarget)
    } else {
      // Tight chase: keep the aircraft prominent while retaining a view of the city.
      _behind.set(-_forward.x, 0, -_forward.z)
      if (_behind.lengthSq() < 0.001) _behind.set(0, 0, 1)
      _behind.normalize()
      // Lower chase height + a slightly downward look target keeps the
      // aircraft near the middle of the view instead of hugging the bottom.
      _desiredCam.set(g.position.x + _behind.x * 18 + shakeX, g.position.y + 5.5 + shakeY, g.position.z + _behind.z * 18)
      clearCamera()
      follow(1 - Math.pow(0.005, clampedDt))
      _lookTarget.copy(g.position).addScaledVector(_camForward, 10)
      _lookTarget.y = g.position.y - 2.5
      state.camera.up.set(0, 1, 0)
      // Camera stays on the flight path. Any reticle-driven look-ahead makes
      // the projected world (dragons included) chase the mouse, even when the
      // aim point itself is damped — free aim needs no camera coupling.
      state.camera.lookAt(_lookTarget)
      // Camera tilt lag: catches up ~120 ms after plane roll/pitch
      camTilt.current.roll = THREE.MathUtils.damp(camTilt.current.roll, -cameraRoll * 0.35, 8, clampedDt)
      // Keep the camera pitch level — tilting with the climbing nose makes the
      // aircraft look like it is pointing up the screen.
      camTilt.current.pitch = THREE.MathUtils.damp(camTilt.current.pitch, 0, 8, clampedDt)
      state.camera.rotateZ(camTilt.current.roll)
      state.camera.rotateX(camTilt.current.pitch)
    }
    // Negative priority runs before Scene's default-priority lead update.
    // Positive priorities would take over R3F's render loop; negative ones do
    // not, so auto-render stays intact while the camera is always one step
    // ahead of projection (important after <Plane key={mapId}> remounts).
  }, -1)

  return (
    <group ref={group} position={[spawn.x, spawn.y, spawn.z]} rotation={[0, spawn.yaw, 0]} scale={2.7}>
      <pointLight color="#dceeff" intensity={18} distance={34} decay={2} position={[0, 3, 0]} />
      <group ref={visualRef}>
      {rimIntensity > 0 && (
        <pointLight color="#f3d29a" intensity={rimIntensity} distance={11} decay={2} position={[-2, 1.4, 1.6]} />
      )}
      <AircraftRenderer
        aircraft={ac}
        upgrades={upgrades}
        propRef={propRef}
        elevRef={elevRef}
        rudderRef={rudderRef}
        flapL={flapL}
        flapR={flapR}
        vortexL={vortexL}
        vortexR={vortexR}
        gunGlowMat={gunGlowMat}
        gunGlowRef={gunGlowRef}
        gunMuzzleRefs={gunMuzzleRefs}
      />
      </group>
    </group>
  )
}
