// Pure mirrors of the runtime upgrade formulas, used by the hangar preview,
// the HUD reload bar and their tests. Keep in sync with Plane.jsx, Scene.jsx
// and store.js — changing a formula here must change the gameplay formula too.
import { rankPerks } from '../config/pilotRanks.js'

export const CRUISE_THROTTLE = 0.65
export const SPEED_TO_KMH = 3.2
export const BASE_SPEED = 40

export function gunPowerMul(level = 0) {
  return 1 + level * 0.3
}

export function gunPower(ac, level = 0, xp = 0) {
  return ac.gunDamage * gunPowerMul(level) * (1 + (rankPerks(xp).gunBonus || 0))
}

export function gunFireRate(ac, level = 0) {
  return Math.max(0.06, ac.fireRate - level * 0.01)
}

export function airframeHp(ac, level = 0, xp = 0) {
  return ac.health + level * 25 + (rankPerks(xp).armorBonus || 0)
}

export function engineSpeedMul(level = 0) {
  return 1 + level * 0.08
}

// Cruise speed at the starting throttle, no boost/dive/precision modifiers —
// the same conversion the HUD uses (Plane.jsx).
export function cruiseKmh(ac, level = 0) {
  return Math.round(BASE_SPEED * engineSpeedMul(level) * (0.55 + CRUISE_THROTTLE * 0.75) * SPEED_TO_KMH * ac.speed)
}

export function rocketCooldown(level = 0, xp = 0) {
  return Math.max(6, (12 - level * 1.2) * (1 - (rankPerks(xp).rocketSpeed || 0)))
}

export function rocketDamage(level = 0, xp = 0) {
  return 12 * (1 + level * 0.3) * (1 + (rankPerks(xp).rocketDamage || 0))
}

export function boostRegen(level = 0, xp = 0) {
  return (14 + level * 3) * (1 + (rankPerks(xp).boostBonus || 0))
}
