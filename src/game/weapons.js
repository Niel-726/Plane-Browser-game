// Projectile speeds shared by the scene, the rocket homing code and the
// predictive lead solver. Rockets were too slow to catch maneuvering dragons.
export const LASER_SPEED = 280
export const ROCKET_SPEED = 190

// Weapon resources that gate sustained fire.
//
// The machine guns are the one place the player could hold the trigger forever:
// the old model only limited the cadence between volleys, so continuous fire
// was always the best play. Heat makes bursts a decision — it banks while the
// trigger is held, only bleeds off when the guns are off the trigger (or locked
// out), and a full bank forces a vent before the guns re-arm.
//
// Everything here is pure and renderer-free so the tuning is unit-testable.
export const GUN_HEAT = Object.freeze({
  capacity: 100,
  // Guns re-arm once the bank has vented back down to this level.
  rearmAt: 40,
  // Heat added per twin-gun volley at upgrade level 0, and how much each gun
  // level shaves off (multiplicative), with a floor so it never reaches zero.
  volleyHeat: 4.2,
  heatPerLevel: 0.05,
  minVolleyHeat: 2.8,
  // Cooling per second while not firing, and the bonus per gun level.
  coolPerSecond: 30,
  coolPerLevel: 3,
  // HUD warning threshold (bar turns amber above this).
  warningAt: 70,
})

function clampLevel(gunLevel) {
  const level = Math.floor(Number(gunLevel) || 0)
  return level > 0 ? level : 0
}

export function gunHeatPerVolley(gunLevel = 0) {
  const level = clampLevel(gunLevel)
  return Math.max(GUN_HEAT.minVolleyHeat, GUN_HEAT.volleyHeat * (1 - level * GUN_HEAT.heatPerLevel))
}

export function gunCoolRate(gunLevel = 0) {
  return GUN_HEAT.coolPerSecond + clampLevel(gunLevel) * GUN_HEAT.coolPerLevel
}

// Airflow cools the barrels. Throttle used to be a pure volume knob; now fast
// flight buys longer bursts and idling overheats sooner (0.65x at the 0.25
// throttle floor, 1.35x at full throttle).
export function airspeedCoolFactor(throttle = 0.65) {
  const t = Number.isFinite(Number(throttle)) ? Math.min(1, Math.max(0, Number(throttle))) : 0.65
  return 0.65 + t * 0.7
}

// Picks the burning building under the aim ray so a rocket can trade its only
// anti-dragon burst for saving a rooftop. The lock point is the rooftop (where
// the flames are drawn), tested as a generous sphere, so the reticle has to be
// on the fire rather than merely near the tower.
export function burningBuildingOnRay(origin, dir, buildings = [], maxDist = 500) {
  if (!origin || !dir) return null
  let best = null
  let bestAlong = Infinity
  for (const b of buildings) {
    if (!b || !b.burning || b.rubble) continue
    const ox = b.x - origin.x
    const oy = (b.blockH ?? b.h ?? 0) - origin.y
    const oz = b.z - origin.z
    const along = ox * dir.x + oy * dir.y + oz * dir.z
    if (along <= 0 || along > maxDist || along >= bestAlong) continue
    const px = ox - dir.x * along
    const py = oy - dir.y * along
    const pz = oz - dir.z * along
    const radius = Math.max(10, Math.hypot(b.w ?? 10, b.d ?? b.w ?? 10) / 2 + 6)
    if (px * px + py * py + pz * pz > radius * radius) continue
    best = b
    bestAlong = along
  }
  return best
}

// Add one volley's worth of heat, clamped to the bank. Returns the new value;
// the caller compares against GUN_HEAT.capacity to trigger the lockout.
export function addGunHeat(heat, gunLevel = 0) {
  return Math.min(GUN_HEAT.capacity, Math.max(0, heat) + gunHeatPerVolley(gunLevel))
}

// Advance the bank for one frame. Held trigger = no cooling, which is what
// makes continuous fire overheat; a locked gun cools even while held so the
// player can keep holding through the vent without a second lockout.
export function coolGunHeat(heat, dt, { triggerHeld = false, locked = false, coolRate = GUN_HEAT.coolPerSecond } = {}) {
  const step = Math.max(0, Number(dt) || 0)
  if (triggerHeld && !locked) return Math.max(0, Math.min(GUN_HEAT.capacity, heat))
  return Math.max(0, Math.min(GUN_HEAT.capacity, heat - coolRate * step))
}

// Tracer palette: cold rounds are white-hot with an amber jacket, a full bank
// makes the stream hot red-orange so the firing line telegraphs the overheat.
// Hex mixing here (instead of THREE.Color) keeps this module dependency-free
// and unit-testable.
export const TRACER_HEAT_STOPS = Object.freeze({
  core: ['#fff8e7', '#ffd08a'],
  streak: ['#ffb347', '#ff4a12'],
  head: ['#ffd27a', '#ff7a2a'],
  flash: ['#ffe9b0', '#ffb066'],
})

function mixHex(coolHex, hotHex, t) {
  const a = Number.parseInt(coolHex.slice(1), 16)
  const b = Number.parseInt(hotHex.slice(1), 16)
  let out = '#'
  for (const shift of [16, 8, 0]) {
    const ca = (a >> shift) & 0xff
    const cb = (b >> shift) & 0xff
    out += Math.round(ca + (cb - ca) * t).toString(16).padStart(2, '0')
  }
  return out
}

// Return the four tracer colours for a 0..1 heat bank.
export function tracerTint(heat = 0) {
  const t = Math.max(0, Math.min(1, Number(heat) || 0))
  return {
    core: mixHex(TRACER_HEAT_STOPS.core[0], TRACER_HEAT_STOPS.core[1], t),
    streak: mixHex(TRACER_HEAT_STOPS.streak[0], TRACER_HEAT_STOPS.streak[1], t),
    head: mixHex(TRACER_HEAT_STOPS.head[0], TRACER_HEAT_STOPS.head[1], t),
    flash: mixHex(TRACER_HEAT_STOPS.flash[0], TRACER_HEAT_STOPS.flash[1], t),
  }
}

// Presentation state for the HUD: percentage, amber warning, red lockout.
export function gunHeatState(heat, locked = false) {
  const bank = Math.max(0, Math.min(GUN_HEAT.capacity, Number(heat) || 0))
  return {
    percent: Math.round((bank / GUN_HEAT.capacity) * 100),
    overheated: locked || bank >= GUN_HEAT.capacity,
    warning: bank >= GUN_HEAT.warningAt,
  }
}
