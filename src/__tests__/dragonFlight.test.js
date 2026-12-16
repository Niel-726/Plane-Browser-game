import { describe, it, expect } from 'vitest'
import {
  DRAGON_MIN_SPEED,
  DRAGON_MAX_SPEED,
  MODE_SPEED,
  dragonPathSpeed,
} from '../game/dragonFlight.js'

describe('dragon path speed', () => {
  it('never falls below the plane\'s slowest cruise', () => {
    // Plane floor is 40 * (0.55 + 0.25 * 0.75) = 29.5 m/s.
    expect(DRAGON_MIN_SPEED).toBeGreaterThan(29.5)
    expect(dragonPathSpeed({ speed: 0, mode: 'cruise' })).toBe(DRAGON_MIN_SPEED)
    expect(dragonPathSpeed({ speed: 1, mode: 'cruise' })).toBe(DRAGON_MIN_SPEED)
  })

  it('clamps stacked multipliers at the ceiling', () => {
    expect(dragonPathSpeed({ speed: 20, mode: 'hunt', speedMul: 1.6 })).toBe(DRAGON_MAX_SPEED)
  })

  it('committed modes are faster than cruise', () => {
    const cruise = dragonPathSpeed({ speed: 2, mode: 'cruise' })
    expect(dragonPathSpeed({ speed: 2, mode: 'hunt' })).toBeGreaterThan(cruise)
    expect(dragonPathSpeed({ speed: 2, mode: 'swoop' })).toBeGreaterThan(cruise)
    expect(MODE_SPEED.break).toBeGreaterThan(MODE_SPEED.raid)
  })

  it('the blend slows a staggered dragon below the floor', () => {
    expect(dragonPathSpeed({ speed: 2, mode: 'stagger', blendSpeed: 0.5 }))
      .toBeLessThan(dragonPathSpeed({ speed: 2, mode: 'cruise' }))
    // The floor sits on the path speed, before the damped blend.
    expect(dragonPathSpeed({ speed: 0.1, mode: 'cruise', blendSpeed: 0.2 }))
      .toBeLessThan(DRAGON_MIN_SPEED)
  })
})
