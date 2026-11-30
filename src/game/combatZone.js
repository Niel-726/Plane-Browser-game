// Combat-zone rules shared by the flight loop and its unit tests. Pure so the
// start-of-mission grace boundary can be checked without a WebGL context.
export const COMBAT_ZONE = Object.freeze({
  warnRadius: 580, // beyond this: RETURN TO COMBAT ZONE
  hardRadius: 650, // beyond this: clamped back inside
})

// The plane spawns outside the coastline on purpose. Grace must survive the
// whole inbound approach: clearing it at 620 m while the warning starts at 580
// produced a false alert for the ~40 m between the two rings.
export function advanceCombatZone(horizDist, approachGrace, cfg = COMBAT_ZONE) {
  const dist = Number.isFinite(horizDist) ? horizDist : 0
  const grace = !!approachGrace && dist > cfg.warnRadius
  return {
    approachGrace: grace,
    outOfBounds: !grace && dist > cfg.warnRadius,
  }
}
