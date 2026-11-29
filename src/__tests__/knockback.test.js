import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  applyKnockback, setKnockback, DRAGON_KNOCK, PLANE_KNOCK,
} from '../game/knockback.js'

describe('collision knockback', () => {
  it('caps the per-frame step so an impulse never teleports through a wall', () => {
    const pos = new THREE.Vector3()
    const vel = new THREE.Vector3(500, 0, 0)
    const step = applyKnockback(pos, vel, 0.05, PLANE_KNOCK)
    expect(step).toBeLessThanOrEqual(PLANE_KNOCK.maxStep)
    expect(pos.x).toBeLessThanOrEqual(PLANE_KNOCK.maxStep)
  })

  it('decays to rest and stops moving', () => {
    const pos = new THREE.Vector3()
    const vel = new THREE.Vector3(DRAGON_KNOCK.speed, 0, 0)
    let travelled = 0
    for (let i = 0; i < 200; i++) travelled += applyKnockback(pos, vel, 0.016, DRAGON_KNOCK)
    expect(vel.length()).toBe(0)
    expect(travelled).toBeGreaterThan(0)
    expect(travelled).toBeLessThan(40)
  })

  it('does not stack repeated hits into a stronger impulse', () => {
    const vel = new THREE.Vector3()
    setKnockback(vel, 1, 0, 0, PLANE_KNOCK.speed)
    const first = vel.length()
    setKnockback(vel, -1, 0, 0, PLANE_KNOCK.speed)
    expect(vel.length()).toBe(first)
    expect(vel.x).toBeGreaterThan(0)
  })

  it('uses a safe fallback for a zero normal', () => {
    const vel = new THREE.Vector3()
    setKnockback(vel, 0, 0, 0, PLANE_KNOCK.speed)
    expect(vel.length()).toBeCloseTo(PLANE_KNOCK.speed)
    expect(Number.isFinite(vel.x)).toBe(true)
  })
})
