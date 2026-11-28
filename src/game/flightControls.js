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

// Airplane-style flight: W/S set a climb/dive pitch and the aircraft flies
// along its nose. Keeping the tilt modest (±24°) avoids the hovering look of
// a direct vertical translation while still giving a clear climb/dive pose.
export const MAX_PITCH = 0.32
// Diving is deliberately steeper than climbing: gravity assists the descent,
// so S should get the player down noticeably faster than W gets them up.
export const DIVE_PITCH = 0.5
export const DIVE_SPEED_BOOST = 1.18
export const PITCH_RESPONSE = 4.5

export function pitchTarget(keys) {
  if (keys?.KeyW) return MAX_PITCH
  if (keys?.KeyS) return -DIVE_PITCH
  return 0
}

export function diving(keys) {
  return Boolean(keys?.KeyS) && !keys?.KeyW
}

export function advancePitch(current, keys, dt) {
  const step = Math.min(Math.max(Number(dt) || 0, 0), MAX_FRAME_DT)
  const target = pitchTarget(keys)
  return current + (target - current) * (1 - Math.exp(-PITCH_RESPONSE * step))
}
