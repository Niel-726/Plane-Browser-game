// Pure HUD Priority Ladder rules (see design/gdd/hud-priority-ladder.md).
// Kept renderer-free so collapse behaviour can be unit-tested.

export function hudLoad({ threatCount = 0, burningCount = 0, planeHealth = 100, planeMaxHealth = 100 } = {}) {
  const planePct = planeMaxHealth > 0 ? planeHealth / planeMaxHealth : 0
  return threatCount + burningCount * 0.5 + (planePct < 0.3 ? 2 : 0)
}

export function hudPriorityState(input = {}) {
  const load = hudLoad(input)
  return {
    load,
    collapseTier3: load >= 4,
    dimTier2: load >= 3,
  }
}
