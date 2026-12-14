import * as THREE from 'three'

// Shared collision-response tuning. Kept in one place so dragon and aircraft
// knockback feel related but observable: a short, bounded impulse, never a
// positional teleport.
export const DRAGON_KNOCK = {
  speed: 45, // m/s at impact — enough to separate, not enough to ping-pong
  decay: 0.02, // velocity retained per second (~0.26 s time constant)
  maxStep: 1.2, // metres per frame
  maxSpeed: 90,
  minSpeed: 1.5,
  lift: 0.5, // strong upward bias so dragons climb over the roof
}
// Full aircraft impulse so bumps clearly push the plane clear of the wall or
// dragon. Camera shake stays low (in Plane.jsx), so separation does not induce
// motion sickness.
export const PLANE_KNOCK = {
  speed: 40,
  decay: 0.01,
  maxStep: 0.8,
  maxSpeed: 60,
  minSpeed: 1,
  lift: 0,
}

const _dir = new THREE.Vector3()

// Integrate a decaying impulse with a hard per-frame displacement cap. Mutates
// `position` and `velocity`; returns the distance actually travelled.
export function applyKnockback(position, velocity, dt, cfg = PLANE_KNOCK) {
  if (!velocity || !dt) return 0
  let speed = velocity.length()
  if (speed < cfg.minSpeed) {
    velocity.set(0, 0, 0)
    return 0
  }
  if (speed > cfg.maxSpeed) {
    velocity.setLength(cfg.maxSpeed)
    speed = cfg.maxSpeed
  }
  const step = Math.min(speed * dt, cfg.maxStep)
  _dir.copy(velocity).divideScalar(speed)
  position.addScaledVector(_dir, step)
  velocity.multiplyScalar(Math.pow(cfg.decay, dt))
  if (velocity.lengthSq() < cfg.minSpeed * cfg.minSpeed) velocity.set(0, 0, 0)
  return step
}

// Start (or top up) an impulse along a contact normal.
export function setKnockback(velocity, nx, ny, nz, speed = PLANE_KNOCK.speed) {
  if (!velocity) return velocity
  _dir.set(nx, ny, nz)
  if (_dir.lengthSq() < 1e-6) _dir.set(1, 0, 0)
  _dir.normalize().multiplyScalar(speed)
  // Never stack a new hit into a stronger one; scrapes keep the same ceiling.
  if (velocity.lengthSq() < _dir.lengthSq()) velocity.copy(_dir)
  return velocity
}
