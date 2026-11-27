import { describe, it, expect } from 'vitest'
import { FIRE, fireIntensity, fireDrainPerSecond } from '../game/fire.js'

const burning = (burnTimer, burnMax = 12, extra = {}) => ({ burnTimer, burnMax, ...extra })

describe('city fire rules', () => {
  it('starts a new flame at minimum intensity', () => {
    expect(fireIntensity(12, 12)).toBe(FIRE.minIntensity)
  })

  it('ramps to full intensity over the ramp window', () => {
    expect(fireIntensity(9.5, 12)).toBe(1)
    expect(fireIntensity(10, 12)).toBeLessThan(1)
  })

  it('returns zero for an extinguished fire', () => {
    expect(fireIntensity(0, 12)).toBe(0)
    expect(fireIntensity(-1, 12)).toBe(0)
  })

  it('drains 1.7 HP/s from one fully grown fire', () => {
    expect(fireDrainPerSecond([burning(9.5)])).toBeCloseTo(1.7)
  })

  it('caps total drain no matter how many fires are burning', () => {
    const many = Array.from({ length: 10 }, () => burning(9.5))
    expect(fireDrainPerSecond(many)).toBe(FIRE.maxDrainPerSecond)
  })

  it('applies the difficulty multiplier after the cap', () => {
    const many = Array.from({ length: 10 }, () => burning(9.5))
    expect(fireDrainPerSecond(many, 1.8)).toBeCloseTo(FIRE.maxDrainPerSecond * 1.8)
  })

  it('ignores extinguished buildings', () => {
    expect(fireDrainPerSecond([burning(0), burning(9.5)])).toBeCloseTo(1.7)
  })
})
