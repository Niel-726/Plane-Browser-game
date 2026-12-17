import { describe, it, expect } from 'vitest'
import {
  AIM_SMOOTH,
  AIM_DEFAULTS,
  AIM_LIMITS,
  sanitizeAimConfig,
  dampAimAxis,
  advanceAim,
  applyAimSensitivity,
  applyAimDelta,
  applyDeadzone,
} from '../game/aimSmoothing.js'

const FRAME = 1 / 60
const advance = (aim, x, y, dt = FRAME, cfg = AIM_DEFAULTS) => advanceAim(aim, x, y, dt, cfg)

describe('aim smoothing', () => {
  it('defaults to Valorant-style raw linear input (zero smoothing, zero deadzone)', () => {
    expect(AIM_DEFAULTS).toEqual({ sensitivity: 1, smoothing: 0, deadzone: 0 })
    const aim = { aimX: 0, aimY: 0 }
    advance(aim, 0.37, -0.42)
    expect(aim.aimX).toBe(0.37)
    expect(aim.aimY).toBe(-0.42)
  })

  it('ignores sub-pixel mouse jitter while smoothing', () => {
    expect(dampAimAxis(0, AIM_SMOOTH.deadband * 0.5, FRAME)).toBe(0)
    expect(dampAimAxis(-0.2, -0.2 + AIM_SMOOTH.deadband * 0.9, FRAME)).toBe(-0.2)
  })

  it('moves toward a real target without snapping while smoothing', () => {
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
    expect(aim.aimX).toBe(0.1)
    expect(aim.aimY).toBe(-0.2)
  })

  it('sensitivity is a linear gain with two-decimal values from 0.00 upward', () => {
    expect(applyAimSensitivity(0.4, 1)).toBeCloseTo(0.4, 9)
    expect(applyAimSensitivity(0.4, 2)).toBeCloseTo(0.8, 9)
    expect(applyAimSensitivity(0.4, 0.5)).toBeCloseTo(0.2, 9)
    expect(applyAimSensitivity(0.4, 0.25)).toBeCloseTo(0.1, 9)
    expect(applyAimSensitivity(0.5, 0.01)).toBeCloseTo(0.005, 9)
    // 0.00 is valid and freezes aim at centre rather than producing NaN.
    expect(applyAimSensitivity(0.8, 0)).toBe(0)
    // Clamps to the screen edge and ignores out-of-range / bogus values.
    expect(applyAimSensitivity(0.8, 2)).toBe(1)
    expect(applyAimSensitivity(-0.8, 2)).toBe(-1)
    expect(applyAimSensitivity(3, 1)).toBe(1)
    expect(applyAimSensitivity(NaN, 1)).toBe(0)
    expect(applyAimSensitivity(0.5, 99)).toBe(1)
    expect(applyAimSensitivity(0.5, -1)).toBe(0)
  })

  it('has no acceleration: unchanged pointer gives the same aim at any frame rate', () => {
    const a = { aimX: 0, aimY: 0 }
    const b = { aimX: 0, aimY: 0 }
    advance(a, 0.3, -0.2, 1 / 240)
    advance(b, 0.3, -0.2, 1 / 20)
    expect(a).toEqual(b)
  })

  it('radial deadzone zeroes the centre and rescales the edge back to full deflection', () => {
    expect(applyDeadzone(0.02, 0.02, 0.05)).toEqual([0, 0])
    const [x, y] = applyDeadzone(0.5, 0, 0.05)
    expect(x).toBeCloseTo((0.5 - 0.05) / (1 - 0.05), 9)
    expect(y).toBe(0)
    const edge = applyDeadzone(1, 0, 0.05)
    expect(edge[0]).toBeCloseTo(1, 9)
    // Deadzone is radial, not per-axis: a diagonal point outside the radius moves.
    expect(applyDeadzone(0.04, 0.04, 0.05)[0]).toBeGreaterThan(0)
    expect(applyDeadzone(0.1, 0.1, 0)).toEqual([0.1, 0.1])
  })

  it('default zero smoothing has zero lag regardless of frame time', () => {
    const aim = { aimX: 0, aimY: 0 }
    advanceAim(aim, 0.2, 0.2, 0, { sensitivity: 1, smoothing: 0, deadzone: 0 })
    expect(aim.aimX).toBe(0.2)
  })

  it('smoothing lags then converges, and snaps on a large jump', () => {
    const cfg = { sensitivity: 1, smoothing: 0.25, deadzone: 0 }
    const aim = { aimX: 0, aimY: 0 }
    advanceAim(aim, 0.1, -0.1, FRAME, cfg)
    expect(aim.aimX).toBeGreaterThan(0)
    expect(aim.aimX).toBeLessThan(0.1)
    for (let i = 0; i < 120; i++) advanceAim(aim, 0.1, -0.1, FRAME, cfg)
    expect(aim.aimX).toBeCloseTo(0.1, 2)
    advanceAim(aim, 0.8, 0, FRAME, cfg)
    expect(aim.aimX).toBe(0.8)
  })

  it('smoothing is frame-rate independent over the same elapsed time', () => {
    const cfg = { sensitivity: 1, smoothing: 0.5, deadzone: 0 }
    const a = { aimX: 0, aimY: 0 }
    const b = { aimX: 0, aimY: 0 }
    for (let i = 0; i < 6; i++) advanceAim(a, 0.1, 0, 1 / 60, cfg)
    for (let i = 0; i < 3; i++) advanceAim(b, 0.1, 0, 1 / 30, cfg)
    expect(a.aimX).toBeCloseTo(b.aimX, 9)
  })

  it('zero dt holds the current aim while smoothing, and clamps huge dt', () => {
    const cfg = { sensitivity: 1, smoothing: 0.3, deadzone: 0 }
    const aim = { aimX: 0.1, aimY: 0 }
    advanceAim(aim, 0.5, 0, 0, cfg)
    expect(aim.aimX).toBe(0.1)
    const a = { aimX: 0, aimY: 0 }
    const b = { aimX: 0, aimY: 0 }
    advanceAim(a, 0.2, 0, 10, cfg)
    advanceAim(b, 0.2, 0, 0.1, cfg)
    expect(a.aimX).toBeCloseTo(b.aimX, 9)
    expect(Number.isFinite(a.aimX)).toBe(true)
  })

  it('relative pointer-lock deltas accumulate and scale by sensitivity without leaving the window', () => {
    // Full-width sweep at sens 1.00 = full NDC deflection; low sens moves less per pixel
    // but accumulates without any cursor edge.
    const start = { x: 0, y: 0 }
    const step = (cur, dx, dy, sens) => applyAimDelta(cur, dx, dy, 1000, 1000, { sensitivity: sens })
    const slow = step(start, 25, 0, 0.25)
    expect(slow.x).toBeCloseTo(0.0125, 9)
    let acc = { x: 0, y: 0 }
    for (let i = 0; i < 80; i++) acc = step(acc, 25, 0, 0.25)
    expect(acc.x).toBeCloseTo(1, 9)
    // Y is inverted (pointer down = aim down in NDC is negative).
    expect(step(start, 0, 25, 1).y).toBeCloseTo(-0.05, 9)
    // Clamped at the screen edge, bogus values are ignored.
    expect(step({ x: 0.99, y: 0 }, 500, 0, 1).x).toBe(1)
    expect(step(start, NaN, Infinity, 1)).toEqual({ x: 0, y: 0 })
    // Deadzone ignores sub-threshold jitter deltas in relative mode.
    expect(applyAimDelta({ x: 0.2, y: 0 }, 1, 1, 1000, 1000, { deadzone: 0.05 })).toEqual({ x: 0.2, y: 0 })
  })

  it('sanitizes config and inputs against NaN, Infinity and out-of-range values', () => {
    expect(sanitizeAimConfig(null)).toEqual(AIM_DEFAULTS)
    expect(sanitizeAimConfig({ sensitivity: 9, smoothing: 9, deadzone: 9 })).toEqual({
      sensitivity: AIM_LIMITS.sensitivity.max,
      smoothing: AIM_LIMITS.smoothing.max,
      deadzone: AIM_LIMITS.deadzone.max,
    })
    const aim = { aimX: NaN, aimY: Infinity }
    advanceAim(aim, NaN, Infinity, FRAME, { sensitivity: 1, smoothing: 0.5, deadzone: 0.02 })
    expect(Number.isFinite(aim.aimX)).toBe(true)
    expect(Number.isFinite(aim.aimY)).toBe(true)
    const raw = { aimX: 0, aimY: 0 }
    advanceAim(raw, 5, -5, FRAME, AIM_DEFAULTS)
    expect(raw.aimX).toBe(1)
    expect(raw.aimY).toBe(-1)
  })
})
