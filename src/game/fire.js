// Pure city-fire rules (see balance-check: fire attrition).
// Kept renderer-free so the burn/drain curve is unit-testable.

export const FIRE = Object.freeze({
  baseDrain: 1.7,          // HP/s from one fully grown fire, before difficulty
  rampSeconds: 2.5,        // time for a new flame to reach full intensity
  minIntensity: 0.3,       // a fresh flame still does something
  maxDrainPerSecond: 4.5,  // hard cap before difficulty multiplier
})

export function fireIntensity(burnTimer = 0, burnMax = 0) {
  if (!(burnTimer > 0)) return 0
  const max = Math.max(0.001, burnMax || burnTimer)
  const age = max - Math.min(burnTimer, max)
  return Math.min(1, Math.max(FIRE.minIntensity, age / FIRE.rampSeconds))
}

export function fireDrainPerSecond(burning = [], cityDrain = 1) {
  let raw = 0
  for (const b of burning) raw += FIRE.baseDrain * fireIntensity(b.burnTimer, b.burnMax)
  return Math.min(FIRE.maxDrainPerSecond, raw) * Math.max(0, cityDrain)
}
