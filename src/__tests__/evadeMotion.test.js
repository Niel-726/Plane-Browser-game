import { describe, expect, it } from 'vitest'
import {
  EVADE_DISTANCE, EVADE_DURATION, EVADE_LIFT, EVADE_ROLL, advanceEvade,
  evadeBank, evadeDirection, evadeEase, evadeLift,
} from '../game/evadeMotion.js'

describe('evade direction', () => {
  it('Q dodges left and E dodges right', () => {
    expect(evadeDirection('KeyQ')).toBe(-1)
    expect(evadeDirection('KeyE')).toBe(1)
    expect(evadeDirection('KeyW')).toBe(0)
  })

  it('rolls a full 360 degrees in the pressed direction', () => {
    // E (+1) rolls right (negative Z), Q (-1) rolls left (positive Z).
    expect(evadeBank(0.5, 1)).toBeCloseTo(-EVADE_ROLL / 2)
    expect(evadeBank(0.5, -1)).toBeCloseTo(EVADE_ROLL / 2)
    expect(evadeBank(0, 1)).toBeCloseTo(0)
    expect(evadeBank(1, 1)).toBeCloseTo(-EVADE_ROLL)
    expect(evadeBank(1, -1)).toBeCloseTo(EVADE_ROLL)
    expect(EVADE_ROLL).toBeCloseTo(Math.PI * 2)
  })
})

describe('evade animation', () => {
  it('eases the slide in and out over the duration', () => {
    expect(evadeEase(0)).toBe(0)
    expect(evadeEase(1)).toBe(1)
    expect(evadeEase(0.5)).toBeCloseTo(0.5)
    expect(evadeEase(0.1)).toBeLessThan(0.1)
    expect(evadeEase(0.9)).toBeGreaterThan(0.9)
  })

  it('returns to level with no lift at the ends', () => {
    expect(evadeLift(0)).toBe(0)
    expect(evadeLift(1)).toBeCloseTo(0)
    expect(evadeLift(0.5)).toBeGreaterThan(0)
  })

  it('caps elapsed time so a stalled frame cannot skip the animation', () => {
    expect(advanceEvade(0, 2)).toBeCloseTo(0.05)
    let t = 0
    for (let i = 0; i < 40; i++) t = advanceEvade(t, 0.05)
    expect(t).toBe(EVADE_DURATION)
  })

  it('covers the intended lateral distance over the full slide', () => {
    const slide = (evadeEase(1) - evadeEase(0)) * EVADE_DISTANCE
    expect(slide).toBe(EVADE_DISTANCE)
  })

  it('is a short reflex dodge that clears a fireball radius', () => {
    expect(EVADE_DURATION).toBeLessThan(1)
    expect(EVADE_DISTANCE).toBeGreaterThanOrEqual(12)
    expect(EVADE_LIFT).toBeGreaterThan(2)
  })

  it('spreads the slide across frames without a single-frame jump', () => {
    let elapsed = 0
    let previous = 0
    let maxStep = 0
    for (let i = 0; i < 120 && elapsed < EVADE_DURATION; i++) {
      elapsed = advanceEvade(elapsed, 1 / 60)
      const step = Math.abs(
        (evadeEase(elapsed / EVADE_DURATION) - evadeEase(previous / EVADE_DURATION)) * EVADE_DISTANCE,
      )
      maxStep = Math.max(maxStep, step)
      previous = elapsed
    }
    expect(elapsed).toBe(EVADE_DURATION)
    // Peak slide speed is ~48 units/s; at 60 fps that is <1 unit per frame.
    expect(maxStep).toBeLessThan(1)
  })

  it('spins at an even rate instead of accelerating mid-roll', () => {
    const step = (a, b) => Math.abs(evadeBank(b, 1) - evadeBank(a, 1))
    expect(step(0, 0.25)).toBeCloseTo(step(0.25, 0.5))
    expect(step(0.5, 0.75)).toBeCloseTo(step(0.75, 1))
  })

  it('starts level and completes the roll without snapping', () => {
    expect(evadeBank(0, 1)).toBeCloseTo(0)
    expect(evadeBank(1, 1)).toBeCloseTo(-EVADE_ROLL)
    expect(Math.abs(evadeBank(0.02, 1))).toBeLessThan(0.2)
    expect(Math.abs(evadeBank(0.98, 1) + EVADE_ROLL)).toBeLessThan(0.2)
  })
})
