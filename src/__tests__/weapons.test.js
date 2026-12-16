import { describe, it, expect } from 'vitest'
import {
  GUN_HEAT,
  gunHeatPerVolley,
  gunCoolRate,
  addGunHeat,
  coolGunHeat,
  gunHeatState,
  tracerTint,
  TRACER_HEAT_STOPS,
  airspeedCoolFactor,
  burningBuildingOnRay,
} from '../game/weapons.js'

describe('gun heat tuning', () => {
  it('a volley heats the bank and each gun level shaves heat', () => {
    const base = gunHeatPerVolley(0)
    expect(base).toBeCloseTo(GUN_HEAT.volleyHeat)
    expect(gunHeatPerVolley(3)).toBeLessThan(base)
    // Fully upgraded guns still build heat, so bursts remain mandatory.
    expect(gunHeatPerVolley(5)).toBeGreaterThanOrEqual(GUN_HEAT.minVolleyHeat)
  })

  it('cooling improves with gun level', () => {
    expect(gunCoolRate(0)).toBe(GUN_HEAT.coolPerSecond)
    expect(gunCoolRate(4)).toBeGreaterThan(gunCoolRate(0))
  })

  it('the bank clamps at capacity and never goes negative', () => {
    expect(addGunHeat(GUN_HEAT.capacity, 0)).toBe(GUN_HEAT.capacity)
    expect(addGunHeat(-5, 0)).toBeGreaterThan(0)
    expect(coolGunHeat(5, 1, { coolRate: 30 })).toBe(0)
  })
})

describe('gun heat behaviour under fire', () => {
  it('holding the trigger overheats within a few seconds, cooling does not apply', () => {
    // Sparrow Mk I: 0.16 s between volleys.
    const dt = 0.16
    let heat = 0
    let seconds = 0
    while (heat < GUN_HEAT.capacity && seconds < 10) {
      heat = coolGunHeat(heat, dt, { triggerHeld: true })
      heat = addGunHeat(heat, 0)
      seconds += dt
    }
    expect(heat).toBe(GUN_HEAT.capacity)
    expect(seconds).toBeGreaterThan(2)
    expect(seconds).toBeLessThan(5)
  })

  it('releasing the trigger bleeds heat and the bank cannot overheat', () => {
    let heat = GUN_HEAT.capacity
    for (let i = 0; i < 10; i++) heat = coolGunHeat(heat, 0.1, { triggerHeld: false })
    expect(heat).toBeLessThan(GUN_HEAT.capacity)
  })

  it('a locked gun keeps venting even while the trigger is held', () => {
    const held = coolGunHeat(90, 0.5, { triggerHeld: true, locked: true })
    expect(held).toBeLessThan(90)
  })

  it('re-arms below capacity, so holding through the vent cannot chain-lock', () => {
    let heat = GUN_HEAT.capacity
    let seconds = 0
    while (heat > GUN_HEAT.rearmAt && seconds < 10) {
      heat = coolGunHeat(heat, 0.1, { triggerHeld: true, locked: true })
      seconds += 0.1
    }
    expect(heat).toBeLessThanOrEqual(GUN_HEAT.rearmAt)
    expect(seconds).toBeLessThan(4)
  })

  it('sustained-fire duty cycle leaves room to burst, not hold', () => {
    // Fire until the bank fills, then vent to re-arm; the fraction of the loop
    // spent firing should be a burst (~55-70%), never effectively continuous.
    const dt = 1 / 60
    const volleyEvery = 0.16
    let heat = 0
    let firing = 0
    let venting = 0
    let trigger = true
    let t = 0
    let nextVolley = 0
    while (t < 60) {
      if (heat >= GUN_HEAT.capacity) trigger = false
      if (!trigger && heat <= GUN_HEAT.rearmAt) trigger = true
      heat = coolGunHeat(heat, dt, { triggerHeld: trigger })
      if (trigger && t >= nextVolley) {
        heat = addGunHeat(heat, 0)
        nextVolley = t + volleyEvery
        firing += volleyEvery
      } else if (!trigger) venting += dt
      t += dt
    }
    const duty = firing / (firing + venting)
    expect(duty).toBeGreaterThan(0.4)
    expect(duty).toBeLessThan(0.8)
  })
})

describe('tracer heat palette', () => {
  it('uses the cool stop at zero heat and the hot stop at full bank', () => {
    expect(tracerTint(0).streak).toBe(TRACER_HEAT_STOPS.streak[0])
    expect(tracerTint(1).streak).toBe(TRACER_HEAT_STOPS.streak[1])
    expect(tracerTint(0).core).toBe(TRACER_HEAT_STOPS.core[0])
    expect(tracerTint(1).core).toBe(TRACER_HEAT_STOPS.core[1])
  })

  it('mixes between stops and clamps out-of-range heat', () => {
    const mid = tracerTint(0.5).streak
    expect(mid).not.toBe(TRACER_HEAT_STOPS.streak[0])
    expect(mid).not.toBe(TRACER_HEAT_STOPS.streak[1])
    expect(tracerTint(-4).streak).toBe(TRACER_HEAT_STOPS.streak[0])
    expect(tracerTint(9).streak).toBe(TRACER_HEAT_STOPS.streak[1])
    expect(tracerTint(undefined).streak).toBe(TRACER_HEAT_STOPS.streak[0])
  })
})

describe('gun heat HUD state', () => {
  it('warns before the lockout and flags overheat at full bank', () => {
    expect(gunHeatState(50).warning).toBe(false)
    expect(gunHeatState(80).warning).toBe(true)
    expect(gunHeatState(100).overheated).toBe(true)
    expect(gunHeatState(80).overheated).toBe(false)
  })
  it('reports a percentage and honours the lock flag', () => {
    expect(gunHeatState(50).percent).toBe(50)
    expect(gunHeatState(40, true).overheated).toBe(true)
  })
})

describe('airspeed cooling', () => {
  it('fast flight cools faster than idling', () => {
    expect(airspeedCoolFactor(1)).toBeGreaterThan(airspeedCoolFactor(0.25))
    expect(airspeedCoolFactor(0.25)).toBeCloseTo(0.825, 5)
    expect(airspeedCoolFactor(1)).toBeCloseTo(1.35, 5)
    // Garbage input falls back to the default cruise throttle.
    expect(airspeedCoolFactor('x')).toBeCloseTo(airspeedCoolFactor(0.65), 5)
    expect(airspeedCoolFactor(-5)).toBeCloseTo(airspeedCoolFactor(0), 5)
    expect(airspeedCoolFactor(9)).toBeCloseTo(airspeedCoolFactor(1), 5)
  })
})

describe('rocket fire-dousing lock', () => {
  const origin = { x: 0, y: 40, z: 0 }
  // Aimed down at the rooftop of the test building.
  const forward = { x: 0, y: -0.1644, z: -0.9864 }
  const burning = { x: 0, z: -120, h: 20, blockH: 20, w: 16, burning: true }

  it('locks the burning building under the ray', () => {
    expect(burningBuildingOnRay(origin, forward, [{ x: 0, z: -300, h: 10 }])).toBe(null)
    expect(burningBuildingOnRay(origin, forward, [burning])).toBe(burning)
  })

  it('ignores cold, rubble and off-axis buildings', () => {
    expect(burningBuildingOnRay(origin, forward, [{ ...burning, burning: false }])).toBe(null)
    expect(burningBuildingOnRay(origin, forward, [{ ...burning, rubble: true }])).toBe(null)
    expect(burningBuildingOnRay(origin, forward, [{ ...burning, x: 80 }])).toBe(null)
    expect(burningBuildingOnRay(origin, forward, [{ ...burning, z: 120 }])).toBe(null)
    expect(burningBuildingOnRay(origin, forward, [{ ...burning, z: -900 }])).toBe(null)
  })

  it('prefers the nearest burning building', () => {
    const far = { ...burning, z: -260 }
    expect(burningBuildingOnRay(origin, forward, [far, burning])).toBe(burning)
  })
})
