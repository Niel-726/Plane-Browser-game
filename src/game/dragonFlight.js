// Dragon path speed. Pure so the floor, ceiling and per-mode edge stay
// unit-testable without a WebGL context.

export const DRAGON_SPEED_SCALE = 20
// The plane's slowest stable cruise is 40 base * (0.55 + 0.25 throttle floor
// * 0.75) = 29.5 m/s (engine upgrades only raise it). The floor sits just
// above that so idling cannot outrun a bandit and cancel the fight.
export const DRAGON_MIN_SPEED = 30
// m/s ceiling so stacked mode/boss/dive multipliers never teleport.
export const DRAGON_MAX_SPEED = 90
export const MODE_SPEED = Object.freeze({
  cruise: 1, hunt: 1.15, raid: 1.05, break: 1.25, swoop: 1.2,
})

export function dragonPathSpeed({ speed = 1, mode = 'cruise', speedMul = 1, blendSpeed = 1 } = {}) {
  // Floor applies before the blend so a stagger still slows the creature.
  const pathSpeed = Math.max(DRAGON_MIN_SPEED, speed * DRAGON_SPEED_SCALE * (MODE_SPEED[mode] ?? 1) * speedMul)
  return Math.min(DRAGON_MAX_SPEED, pathSpeed * blendSpeed)
}
