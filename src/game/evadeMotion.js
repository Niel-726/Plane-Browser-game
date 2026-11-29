// Smooth lateral evade with a proper rollover to the pressed side.
// Q = -1 (left), E = +1 (right). Pure helpers so direction and timing can be
// unit-tested without a WebGL frame loop.
export const EVADE_DURATION = 0.95
// Enough lateral travel to actually clear a fireball's radius before it reaches
// the aircraft. The per-frame clamp in Plane.jsx keeps it from reading as a
// teleport; the shorter duration makes the dodge feel like a reflex, not a
// scripted two-second animation.
export const EVADE_DISTANCE = 13
// One complete 360° roll in the pressed direction. The nose never yaws back;
// only the airframe rotates about its own axis.
export const EVADE_ROLL = Math.PI * 2
export const EVADE_LIFT = 2.6

export function evadeDirection(code) {
  if (code === 'KeyQ') return -1
  if (code === 'KeyE') return 1
  return 0
}

const clamp01 = (u) => Math.min(1, Math.max(0, u))

// Smoothstep keeps the slide gentle: peak speed is only 1.5× the average,
// so a frame hitch cannot turn the dodge into a sideways teleport.
export function evadeEase(u) {
  const t = clamp01(u)
  return t * t * (3 - 2 * t)
}

// Full rollover at a constant angular rate. Easing the roll made it accelerate
// hard through the middle of the animation, which read as a snap. Linear spin
// gives an even, smooth roll; finishing at 2π is visually level and is reset
// to zero by the caller.
export function evadeBank(u, dir) {
  return -dir * EVADE_ROLL * clamp01(u)
}

export function evadeLift(u) {
  return EVADE_LIFT * Math.sin(Math.PI * clamp01(u))
}

export function advanceEvade(elapsed, dt) {
  return Math.min(EVADE_DURATION, Math.max(0, elapsed) + Math.min(Math.max(dt, 0), 0.05))
}
