import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import {
  LeadIndicatorSystem, solveInterceptTime, LEAD_LIMITS,
} from '../systems/LeadIndicatorSystem.js'
import { LASER_SPEED, ROCKET_SPEED } from '../game/weapons.js'

function camera() {
  const c = new THREE.PerspectiveCamera(60, 1920 / 1080, 0.1, 2000)
  c.position.set(0, 0, 0)
  c.lookAt(0, 0, -100)
  c.updateMatrixWorld(true)
  return c
}

function enemy(id, x, y, z, vx = 0, vy = 0, vz = 0) {
  return {
    id, pos: new THREE.Vector3(x, y, z),
    heading: new THREE.Vector3(vx, vy, vz).normalize(),
    speed: Math.hypot(vx, vy, vz),
    health: 10, variant: 'dragon', scale: 2.4,
  }
}

describe('ballistic intercept', () => {
  it('returns zero for a target already at the muzzle', () => {
    const p = new THREE.Vector3()
    expect(solveInterceptTime(p, p, LASER_SPEED)).toBe(0)
  })

  it('solves a stationary target with the direct flight time', () => {
    const p = new THREE.Vector3(0, 0, -100)
    const v = new THREE.Vector3()
    expect(solveInterceptTime(p, v, 100)).toBeCloseTo(1, 5)
  })

  it('leads a crossing target', () => {
    const p = new THREE.Vector3(0, 0, -100)
    const v = new THREE.Vector3(50, 0, 0)
    const t = solveInterceptTime(p, v, 100)
    expect(t).toBeGreaterThan(0)
    expect(t).toBeCloseTo(100 / Math.sqrt(100 * 100 - 50 * 50), 4)
  })

  it('handles the linear case when bullet and target speeds match', () => {
    const p = new THREE.Vector3(0, 0, -100)
    const v = new THREE.Vector3(0, 0, 100)
    expect(solveInterceptTime(p, v, 100)).toBeCloseTo(0.5, 5)
  })

  it('returns null when no positive intercept exists', () => {
    const p = new THREE.Vector3(0, 0, -100)
    const v = new THREE.Vector3(0, 0, -200) // fleeing faster than the bullet
    expect(solveInterceptTime(p, v, 100)).toBe(null)
  })
})

describe('LeadIndicatorSystem', () => {
  it('smooths the 3D lead point frame-to-frame and exposes locked contact', () => {
    const system = new LeadIndicatorSystem()
    const cam = camera()
    system.setViewport(1000, 800)
    const target = enemy(7, 0, 0, -200, 60, 0, 0)
    const player = { position: new THREE.Vector3(0, 0, 0), velocity: new THREE.Vector3() }
    const state = system._states
    system.update(1 / 60, cam, player, [target])
    const first = state.get(7).lead.clone()
    target.pos.x += 40
    system.update(1 / 60, cam, player, [target])
    const second = state.get(7).lead.clone()
    expect(second.x).toBeGreaterThan(first.x)
    expect(second.x - first.x).toBeLessThan(40) // smoothed, not snapped
    expect(system._contactPool[0].leadWorld.x).toBeCloseTo(second.x, 5)
  })

  it('locks only the lead circle within the pixel radius', () => {
    const system = new LeadIndicatorSystem()
    const cam = camera()
    system.setViewport(1000, 800)
    const target = enemy(3, 0, 0, -200)
    const player = { position: new THREE.Vector3(), velocity: new THREE.Vector3() }
    system.setCrosshair(500, 400)
    system.update(1 / 60, cam, player, [target])
    expect(system.lockedTargetId).toBe(3)
    expect(system.lockedContact.locked).toBe(true)
    system.setCrosshair(900, 700)
    system.update(1 / 60, cam, player, [target])
    expect(system.lockedTargetId).toBe(null)
  })

  it('prefers measured displacement velocity over the heading×speed fallback', () => {
    const system = new LeadIndicatorSystem()
    const target = enemy(9, 0, 0, -200, 60, 0, 0)
    target.leadVel = new THREE.Vector3(840, 0, 0) // real travel = heading×speed×14
    const out = system._readTargetVelocity(target)
    expect(out.x).toBe(840)
    delete target.leadVel
    expect(system._readTargetVelocity(target).x).toBe(60)
  })

  it('projects with the current camera transform even when the inverse matrix is stale', () => {
    const system = new LeadIndicatorSystem()
    const cam = camera()
    system.setViewport(1000, 800)
    const target = enemy(4, 0, 0, -200)
    const player = { position: new THREE.Vector3(), velocity: new THREE.Vector3() }
    system.update(1 / 60, cam, player, [target])
    const before = system.contacts[0].targetX
    // Simulate Scene's useFrame running before the renderer refreshes the
    // camera: move the camera but leave matrixWorldInverse stale.
    cam.position.x = 20
    cam.updateMatrix()
    system.update(1 / 60, cam, player, [target])
    expect(system.contacts[0].targetX).toBeLessThan(before)
  })

  it('ignores sub-pixel target movement so the marker cannot shimmer', () => {
    const system = new LeadIndicatorSystem()
    const cam = camera()
    system.setViewport(1000, 800)
    const target = enemy(5, 0, 0, -200)
    const player = { position: new THREE.Vector3(), velocity: new THREE.Vector3() }
    system.update(1 / 60, cam, player, [target])
    const x = system.contacts[0].targetX
    target.pos.x += 0.05 // ~0.17 px on this viewport
    system.update(1 / 60, cam, player, [target])
    expect(system.contacts[0].targetX).toBe(x)
  })

  it('keeps an existing lock through the release band and drops it beyond it', () => {
    const system = new LeadIndicatorSystem()
    const cam = camera()
    system.setViewport(1000, 800)
    const target = enemy(6, 0, 0, -200)
    const player = { position: new THREE.Vector3(), velocity: new THREE.Vector3() }

    system.setCrosshair(530, 400) // 30 px out: outside the 24 px acquire radius
    system.update(1 / 60, cam, player, [target])
    expect(system.lockedTargetId).toBe(null)

    system.setCrosshair(510, 400) // 10 px: acquire
    system.update(1 / 60, cam, player, [target])
    expect(system.lockedTargetId).toBe(6)

    system.setCrosshair(530, 400) // 30 px: inside the 34 px release radius
    system.update(1 / 60, cam, player, [target])
    expect(system.lockedTargetId).toBe(6)

    system.setCrosshair(540, 400) // 40 px: release
    system.update(1 / 60, cam, player, [target])
    expect(system.lockedTargetId).toBe(null)
  })

  it('caps bullet magnetism at the configured cone and returns an unchanged direction when unlocked', () => {
    const system = new LeadIndicatorSystem()
    const muzzle = new THREE.Vector3(0, 0, 0)
    const base = new THREE.Vector3(0, 0, -1)
    expect(system.applyBulletMagnetism(muzzle, base)).toBe(base)

    const contact = system._contactAt(0)
    contact.leadWorld.set(60, 0, -200)
    system.lockedContact = contact
    const out = system.applyBulletMagnetism(muzzle, base).clone()
    const angle = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(out.dot(base), -1, 1)))
    expect(angle).toBeGreaterThan(0)
    expect(angle).toBeLessThanOrEqual(LEAD_LIMITS.magnetismDegrees + 1e-4)
  })

  it('clears stale contacts and releases lock on clear()', () => {
    const system = new LeadIndicatorSystem()
    const cam = camera()
    system.setViewport(1000, 800)
    system.setCrosshair(500, 400)
    system.update(1 / 60, cam, { position: new THREE.Vector3(), velocity: new THREE.Vector3() }, [enemy(1, 0, 0, -200)])
    expect(system.contacts).toHaveLength(1)
    system.clear()
    expect(system.contacts).toHaveLength(0)
    expect(system.lockedTargetId).toBe(null)
    expect(system._states.size).toBe(0)
  })

  it('resets smoothed states when disabled so re-enabling snaps to fresh data', () => {
    const system = new LeadIndicatorSystem()
    const cam = camera()
    system.setViewport(1000, 800)
    const target = enemy(8, 0, 0, -200)
    const player = { position: new THREE.Vector3(), velocity: new THREE.Vector3() }
    system.update(1 / 60, cam, player, [target])
    expect(system._states.size).toBe(1)
    system.setEnabled(false)
    expect(system.contacts).toHaveLength(0)
    expect(system._states.size).toBe(0)
    system.setEnabled(true)
    system.update(1 / 60, cam, player, [target])
    expect(system.contacts).toHaveLength(1)
  })

  it('uses the same bullet speed as machine guns and a faster rocket', () => {
    expect(LEAD_LIMITS.bulletSpeed).toBe(LASER_SPEED)
    expect(ROCKET_SPEED).toBeGreaterThan(LASER_SPEED / 2)
  })
})
