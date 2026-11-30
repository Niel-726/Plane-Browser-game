// Shared aim filter. The mouse handler writes the raw pointer NDC to
// gameRef.reticleX/Y; every consumer (crosshair, lead lock, camera look-ahead,
// gun/rocket ray) reads the damped gameRef.aimX/aimY instead. Keeping one
// filtered point means the visible reticle and the bullets can never drift
// apart, and mouse-sensor jitter is removed once instead of per consumer.

export const AIM_SMOOTH = Object.freeze({
  rate: 24,           // 1/s — ~42 ms time constant: swift, no visible drag
  deadband: 0.0006,   // NDC (~0.6 px at 1920) — ignore sub-pixel quantisation
  snapDistance: 0.45, // large pointer jump (recenter / respawn) → snap, no glide
})

// Frame-rate independent exponential damp with a deadband and a snap guard.
// Pure so it can be unit-tested without a renderer or a DOM.
export function dampAimAxis(current, target, dt, cfg = AIM_SMOOTH) {
  const to = Number.isFinite(target) ? target : 0
  const from = Number.isFinite(current) ? current : to
  const delta = to - from
  if (Math.abs(delta) <= cfg.deadband) return from
  if (Math.abs(delta) >= cfg.snapDistance) return to
  const step = Math.max(0, Math.min(Number(dt) || 0, 0.1))
  return from + delta * (1 - Math.exp(-cfg.rate * step))
}

// Advance both axes on the same frame step. Writes into gameRef's flat
// aimX/aimY fields so no object is allocated inside the frame loop.
export function advanceAim(out, rawX, rawY, dt, cfg = AIM_SMOOTH) {
  out.aimX = dampAimAxis(out.aimX, rawX, dt, cfg)
  out.aimY = dampAimAxis(out.aimY, rawY, dt, cfg)
  return out
}
