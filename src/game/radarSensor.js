// Pure radar sensor sweep helpers (see design/gdd/hud-radar-sensor.md).
// Kept render-free so sweep phase and contact illumination can be unit-tested.

export const RADAR_RANGE = 650
export const SWEEP_PERIOD_MS = 2400
export const PING_PERIOD_MS = 2400
export const PING_RING_COUNT = 3
export const ILLUMINATION_ARC_DEG = 30

// Sweep rotation in degrees, 0 = north, increasing clockwise. HUD.jsx feeds
// this the CSS animation's local time so beam and pip glow stay in sync.
export function sweepAngleAt(nowMs) {
  return ((nowMs % SWEEP_PERIOD_MS) / SWEEP_PERIOD_MS) * 360
}

// Shortest angular distance between two bearings, always 0..180.
export function angleDelta(a, b) {
  const diff = Math.abs((((a - b) % 360) + 360) % 360)
  return Math.min(diff, 360 - diff)
}

export function contactIsIlluminated(sweepAngle, contactAngle, arcDeg = ILLUMINATION_ARC_DEG) {
  return angleDelta(sweepAngle, contactAngle) <= arcDeg
}

// Equal-spaced range bands from centre to the outer edge (last band = range).
export function radarRangeBands(range = RADAR_RANGE, count = 3) {
  return Array.from({ length: count }, (_, i) => ({
    fraction: (i + 1) / count,
    meters: Math.round((range * (i + 1)) / count),
  }))
}

// Negative delays stagger the ping rings so one is always mid-expansion.
export function pingRingDelays(count = PING_RING_COUNT, period = PING_PERIOD_MS) {
  return Array.from({ length: count }, (_, i) => (i === 0 ? 0 : -(i * period) / count))
}
