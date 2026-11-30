import { describe, it, expect } from 'vitest'
import {
  RADAR_RANGE, SWEEP_PERIOD_MS, PING_PERIOD_MS, ILLUMINATION_ARC_DEG,
  sweepAngleAt, angleDelta, contactIsIlluminated, radarRangeBands, pingRingDelays,
} from '../game/radarSensor.js'

describe('HUD radar sensor sweep', () => {
  it('maps time to a clockwise bearing and wraps at the sweep period', () => {
    expect(sweepAngleAt(0)).toBe(0)
    expect(sweepAngleAt(SWEEP_PERIOD_MS / 4)).toBe(90)
    expect(sweepAngleAt(SWEEP_PERIOD_MS / 2)).toBe(180)
    expect(sweepAngleAt(SWEEP_PERIOD_MS)).toBe(0)
    expect(sweepAngleAt(SWEEP_PERIOD_MS + 1200)).toBe(180)
  })

  it('measures the shortest bearing distance across the 0/360 seam', () => {
    expect(angleDelta(10, 350)).toBe(20)
    expect(angleDelta(350, 10)).toBe(20)
    expect(angleDelta(0, 180)).toBe(180)
  })

  it('illuminates contacts inside the sweep arc, including across north', () => {
    expect(contactIsIlluminated(0, 10)).toBe(true)
    expect(contactIsIlluminated(350, 10)).toBe(true)
    expect(contactIsIlluminated(45, 10)).toBe(false)
    expect(contactIsIlluminated(0, 30)).toBe(true)
    expect(contactIsIlluminated(0, 31)).toBe(false)
    expect(contactIsIlluminated(0, 10, 5)).toBe(false)
    expect(ILLUMINATION_ARC_DEG).toBeGreaterThanOrEqual(24) // > one 160ms tick at 2.4s
  })

  it('spaces range bands evenly from centre to the outer limit', () => {
    const bands = radarRangeBands(RADAR_RANGE)
    expect(bands).toHaveLength(3)
    expect(bands.map((b) => b.fraction)).toEqual([1 / 3, 2 / 3, 1])
    expect(bands.map((b) => b.meters)).toEqual([217, 433, 650])
    expect(bands.at(-1).meters).toBe(RADAR_RANGE)
  })

  it('staggers ping rings so one is always mid-expansion', () => {
    expect(pingRingDelays()).toEqual([0, -PING_PERIOD_MS / 3, -(2 * PING_PERIOD_MS) / 3])
    expect(pingRingDelays(2, 1000)).toEqual([0, -500])
  })
})
