import { describe, expect, it } from 'vitest'
import { advanceFlightPhase } from '../game/flightPhase.js'

describe('dragon wing phase', () => {
  it('accumulates rate × delta time', () => {
    expect(advanceFlightPhase(0, 2, 0.5)).toBeCloseTo(1)
    expect(advanceFlightPhase(1, 2, 0.5)).toBeCloseTo(2)
  })

  it('stays continuous when the flap rate changes', () => {
    // The old `elapsedTime * speed` approach jumped here; integrating the
    // phase must not snap the wings to a new point in the stroke.
    const phase = advanceFlightPhase(0, 2, 1)
    const next = advanceFlightPhase(phase, 5, 1 / 60)
    expect(next - phase).toBeCloseTo(5 / 60)
  })

  it('ignores invalid numbers', () => {
    expect(advanceFlightPhase(NaN, NaN, NaN)).toBe(0)
    expect(advanceFlightPhase(3, NaN, 0.5)).toBe(3)
    expect(advanceFlightPhase(3, 2, NaN)).toBe(3)
  })
})
