// Shared aim filter. The mouse handler writes the raw pointer NDC to
// gameRef.reticleX/Y; every consumer (crosshair, lead lock, camera look-ahead,
// gun/rocket ray) reads the damped gameRef.aimX/aimY instead. Keeping one
// filtered point means the visible reticle and the bullets can never drift
// apart, and mouse-sensor jitter is removed once instead of per consumer.
//
// Response is modelled on a tactical shooter's raw input: linear, memoryless
// gain around screen centre with no acceleration. Optional smoothing and a
// radial deadzone are off by default (0.00) so out of the box the reticle
// tracks the pointer with zero added latency.

export const AIM_LIMITS = Object.freeze({
  sensitivity: Object.freeze({ min: 0, max: 2, step: 0.01 }),
  smoothing: Object.freeze({ min: 0, max: 0.9, step: 0.01 }),
  deadzone: Object.freeze({ min: 0, max: 0.1, step: 0.01 }),
})

export const AIM_DEFAULTS = Object.freeze({
  sensitivity: 1,
  smoothing: 0,
  deadzone: 0,
})

export const AIM_SMOOTH = Object.freeze({
  maxTau: 0.12,       // seconds of filter lag at smoothing 0.90
  rate: 24,           // legacy default 1/s, used when dampAimAxis is called bare
  deadband: 0.0006,   // NDC (~0.6 px at 1920) - ignore sub-pixel quantisation
  snapDistance: 0.45, // large pointer jump (recenter / respawn) -> snap, no glide
})

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const finite = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback)

export function sanitizeAimConfig(cfg = {}) {
  const c = cfg || {}
  return {
    sensitivity: clamp(finite(c.sensitivity, AIM_DEFAULTS.sensitivity), AIM_LIMITS.sensitivity.min, AIM_LIMITS.sensitivity.max),
    smoothing: clamp(finite(c.smoothing, AIM_DEFAULTS.smoothing), AIM_LIMITS.smoothing.min, AIM_LIMITS.smoothing.max),
    deadzone: clamp(finite(c.deadzone, AIM_DEFAULTS.deadzone), AIM_LIMITS.deadzone.min, AIM_LIMITS.deadzone.max),
  }
}

// Linear gain around screen centre. 0.00 freezes the reticle at centre.
// Output is clamped to the screen NDC box so pointer travel beyond the window
// never produces out-of-range aim.
export function applyAimSensitivity(value, sensitivity) {
  const v = clamp(finite(value, 0), -1, 1)
  const s = clamp(finite(sensitivity, 1), AIM_LIMITS.sensitivity.min, AIM_LIMITS.sensitivity.max)
  return clamp(v * s, -1, 1)
}

// Radial deadzone in NDC: points inside the radius snap to centre, points
// outside are rescaled so the screen edge still maps to full deflection.
export function applyDeadzone(x, y, deadzone) {
  const dz = clamp(finite(deadzone, 0), 0, 0.95)
  if (dz <= 0) return [x, y]
  const r = Math.hypot(x, y)
  if (r <= dz) return [0, 0]
  const gain = (r - dz) / ((1 - dz) * r)
  return [x * gain, y * gain]
}

// Frame-rate independent exponential damp with a deadband and a snap guard.
// Pure so it can be unit-tested without a renderer or a DOM.
export function dampAimAxis(current, target, dt, cfg = AIM_SMOOTH) {
  const to = finite(target, 0)
  const from = Number.isFinite(current) ? current : to
  const delta = to - from
  if (Math.abs(delta) <= cfg.deadband) return from
  if (Math.abs(delta) >= cfg.snapDistance) return to
  const step = Math.max(0, Math.min(finite(dt, 0), 0.1))
  const rate = cfg.rate > 0 ? cfg.rate : AIM_SMOOTH.rate
  return from + delta * (1 - Math.exp(-rate * step))
}

// Relative (pointer-locked) aim step: mouse deltas are mapped 1:1 to NDC at
// sensitivity 1.00 (full width = full deflection) and accumulated, so the
// reticle never depends on the physical cursor hitting the window edge.
export function applyAimDelta(current, dx, dy, width, height, cfg = AIM_DEFAULTS) {
  const c = sanitizeAimConfig(cfg)
  const nx = finite(dx, 0) * 2 / Math.max(1, finite(width, 1))
  const ny = -finite(dy, 0) * 2 / Math.max(1, finite(height, 1))
  const x0 = clamp(finite(current?.x, 0), -1, 1)
  const y0 = clamp(finite(current?.y, 0), -1, 1)
  if (c.deadzone > 0 && Math.hypot(nx, ny) <= c.deadzone) return { x: x0, y: y0 }
  return {
    x: clamp(x0 + nx * c.sensitivity, -1, 1),
    y: clamp(y0 + ny * c.sensitivity, -1, 1),
  }
}

// Full pipeline: sanitize/clamp raw NDC -> radial deadzone -> linear
// sensitivity (clamped) -> optional smoothing filter. Writes into gameRef's
// flat aimX/aimY fields so no object is allocated inside the frame loop.
export function advanceAim(out, rawX, rawY, dt, cfg = AIM_DEFAULTS, smooth = AIM_SMOOTH) {
  const c = sanitizeAimConfig(cfg)
  let x = clamp(finite(rawX, 0), -1, 1)
  let y = clamp(finite(rawY, 0), -1, 1)
  ;[x, y] = applyDeadzone(x, y, c.deadzone)
  const targetX = applyAimSensitivity(x, c.sensitivity)
  const targetY = applyAimSensitivity(y, c.sensitivity)
  const step = clamp(finite(dt, 0), 0, 0.1)
  // Zero smoothing (the default) is a pure memoryless pass-through: same
  // pointer position always gives the same aim, independent of frame rate.
  if (c.smoothing <= 0) {
    out.aimX = targetX
    out.aimY = targetY
    return out
  }
  if (step <= 0) {
    out.aimX = finite(out.aimX, targetX)
    out.aimY = finite(out.aimY, targetY)
    return out
  }
  const rate = 1 / Math.max(1e-4, c.smoothing * smooth.maxTau)
  const axisCfg = rate === smooth.rate ? smooth : { ...smooth, rate }
  out.aimX = dampAimAxis(out.aimX, targetX, step, axisCfg)
  out.aimY = dampAimAxis(out.aimY, targetY, step, axisCfg)
  return out
}
