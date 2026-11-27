// Wing-beat phase must be integrated from the current speed, not computed as
// `elapsedTime * speed`: when the speed is damped between flight states, the
// product jumps and the wings visibly snap to a new part of the stroke.
// Accumulating `speed * dt` keeps the phase continuous through every change.
export function advanceFlightPhase(phase, speed, dt) {
  const current = Number.isFinite(phase) ? phase : 0
  const rate = Number.isFinite(speed) ? speed : 0
  // The caller passes its already-clamped frame delta; keep this a pure
  // accumulator so the phase behaves predictably in isolation and in tests.
  const step = Number.isFinite(dt) ? dt : 0
  return current + rate * step
}
