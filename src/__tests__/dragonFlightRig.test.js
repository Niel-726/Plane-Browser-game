import { describe, expect, it } from 'vitest'
import { wingLift } from '../game/dragonFlightRig.js'

describe('dragon wing-lift curve', () => {
  it('starts at the bottom of the downstroke and rises through the cycle', () => {
    expect(wingLift(0, 1)).toBeCloseTo(-1)
    expect(wingLift(Math.PI, 1)).toBeGreaterThan(0)
  })

  it('is continuous across stroke reversals', () => {
    expect(wingLift(Math.PI * 2, 1)).toBeCloseTo(wingLift(0, 1))
    const a = wingLift(Math.PI * 0.8 - 0.001, 1)
    const b = wingLift(Math.PI * 0.8 + 0.001, 1)
    expect(Math.abs(a - b)).toBeLessThan(0.01)
  })

  it('scales with amplitude', () => {
    expect(wingLift(0, 0.5)).toBeCloseTo(-0.5)
  })
})
