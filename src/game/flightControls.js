// Direct vertical flight contract: W climbs, S descends, release holds altitude.
// Pure helpers so the key mapping can be unit-tested without a WebGL frame loop.
export const CLIMB_RATE = 30
export const CLIMB_PITCH = 0.32
export const MAX_FRAME_DT = 0.05

export function verticalVelocity(keys) {
  if (keys?.KeyW) return CLIMB_RATE
  if (keys?.KeyS) return -CLIMB_RATE
  return 0
}

export function visualPitch(velocity) {
  if (velocity > 0) return CLIMB_PITCH
  if (velocity < 0) return -CLIMB_PITCH
  return 0
}

export function advanceAltitude(altitude, keys, dt) {
  const step = Math.min(Math.max(Number(dt) || 0, 0), MAX_FRAME_DT)
  return altitude + verticalVelocity(keys) * step
}
