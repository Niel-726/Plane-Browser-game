import { describe, it, expect } from 'vitest'
import { AIM_SMOOTH, dampAimAxis, advanceAim } from '../game/aimSmoothing.js'

const FRAME = 1 / 60

describe('aim smoothing', () => {
  it('ignores sub-pixel mouse jitter', () => {
    expect(dampAimAxis(0, AIM_SMOOTH.deadband * 0.5, FRAME)).toBe(0)
    expect(dampAimAxis(-0.2, -0.2 + AIM_SMOOTH.deadband * 0.9, FRAME)).toBe(-0.2)
  })

  it('moves toward a real target without snapping', () => {
    const next = dampAimAxis(0, 0.1, FRAME)
    expect(next).toBeGreaterThan(0)
    expect(next).toBeLessThan(0.1)
  })

  it('settles within the deadband over successive frames', () => {
    let value = 0
    for (let i = 0; i < 60; i++) value = dampAimAxis(value, 0.1, FRAME)
    expect(Math.abs(value - 0.1)).toBeLessThanOrEqual(AIM_SMOOTH.deadband)
  })

  it('snaps on a large pointer jump so recenter never glides', () => {
    expect(dampAimAxis(0, AIM_SMOOTH.snapDistance + 0.01, FRAME))
      .toBe(AIM_SMOOTH.snapDistance + 0.01)
  })

  it('is frame-rate independent over the same elapsed time', () => {
    let at60 = 0
    for (let i = 0; i < 6; i++) at60 = dampAimAxis(at60, 0.1, 1 / 60)
    let at30 = 0
    for (let i = 0; i < 3; i++) at30 = dampAimAxis(at30, 0.1, 1 / 30)
    expect(at60).toBeCloseTo(at30, 9)
  })

  it('advances both axes in place with no allocation', () => {
    const aim = { aimX: 0, aimY: 0 }
    const result = advanceAim(aim, 0.1, -0.2, FRAME)
    expect(result).toBe(aim)
    expect(aim.aimX).toBeGreaterThan(0)
    expect(aim.aimY).toBeLessThan(0)
  })
})
