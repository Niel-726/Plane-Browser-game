// Pure, testable game-balance helpers (no React/Three imports)
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Dragon HP: scouts ~30, heavies ~70-120, bosses 120+ (see AAA plan TTK targets)
export function calcDragonHp({ mission, variant, isBoss, healthMul = 1, endlessMul = 1 }) {
  const baseHp = mission.dragonHealth * 6 + 24 + mission.id * 2
  // Missions that field tougher dragons (dragonHealth > 1 - e.g. the armored
  // Behemoth waves) get a real tank budget, and later missions scale up so a
  // dragon is never a one-burst kill.
  const tierBonus = Math.max(0, mission.dragonHealth - 1) * 9
  const progression = (mission.id - 1) * 2
  const scoutHp = baseHp + tierBonus + progression
  // Finale bosses can declare an explicit HP budget. M5/M10 are boss-flagged
  // swarms handled by spawn pacing, so they keep the old small budget.
  const bossHp = Math.max(baseHp, 120 + mission.id * 10, (isBoss && mission.bossHealth) || 0)
  const variantMul = variant === 'drake' ? 1.6 : variant === 'wyvern' ? 0.8 : 1
  return Math.max(1, Math.round((isBoss ? bossHp : scoutHp) * healthMul * endlessMul * variantMul))
}

// Gun armour: drakes halve gun damage, the Dragon King resists guns more
// strongly. Rockets bypass both, so they stay a meaningful counter.
export function dragonDamageMultiplier({ variant, isRocket = false, isFinalBoss = false } = {}) {
  if (isRocket) return 1
  if (isFinalBoss) return 0.65
  if (variant === 'drake') return 0.5
  return 1
}

// Airframe hits: a dragon's committed breath volley must actually threaten the
// plane, otherwise every dodge/flight verb is decorative and the city bar is
// the only health that matters. The old 7 was survivable forever.
export function planeHitDamage(difficulty) {
  if (difficulty === 'Rookie') return 9
  if (difficulty === 'Ace') return 14
  return 12
}

// Mission stars. 3★ needs a clean city, a healthy airframe AND beating the
// mission's advertised par time (mission.timeLimit). Time used to be dead
// config, so a slow, passive run scored exactly like a surgical one.
export function missionStars({ cityPct = 0, planePct = 0, elapsed = null, parTime = 0 } = {}) {
  const base = cityPct > 0.7 && planePct > 0.4 ? 3 : cityPct > 0.4 ? 2 : 1
  // No recorded time (legacy calls, tests): the par check cannot fail.
  if (base === 3 && elapsed != null && parTime > 0 && elapsed > parTime) return 2
  return base
}

// Endless used to be a pure stat treadmill (HP/speed/count). Every 8th spawn
// instead switches one existing behaviour knob, so each wave asks a different
// question with the same systems.
export const ENDLESS_WAVE_SIZE = 8
export const ENDLESS_WAVE_MODS = Object.freeze(['raid-surge', 'hunt-pack', 'firestorm'])

export function endlessWaveModifier(spawned = 0, endless = true) {
  if (!endless) return 'none'
  const wave = Math.floor(Math.max(0, spawned) / ENDLESS_WAVE_SIZE)
  return ENDLESS_WAVE_MODS[wave % ENDLESS_WAVE_MODS.length]
}

const MISSION_CITY_LAYOUTS = [
  'harbor-grid', 'diagonal-avenue', 'tower-district', 'twin-centers', 'canyon-corridor',
  'impact-crater', 'frozen-river', 'dense-financial', 'industrial-yard', 'ice-fortress',
  'radial-night', 'refinery', 'megacity', 'breach-ruins', 'dragon-citadel',
]

// --- Per-mission map placement -------------------------------------------
// Every mission gets its own map: the city core sits on a DIFFERENT SIDE of
// the island, and the outer skyline is laid out with its own rotation, block
// size and density bias, so no two missions share the same layout.
//
//   angle - bearing of the city core from the island centre (radians, 0 = +Z)
//   dist  - distance of the city core from the island centre (m)
//   spin  - rotation of the street grid / outer skyline lattice (radians)
//   step  - block size of the outer skyline lattice (m); avenues every 5 blocks
//   bias  - bearing the outer skyline grows towards (radians)
//
// `spin` is kept inside +/-40 degrees so the avenue strips (which run from
// one edge of the island to the other) always stay on the island surface.
// `coreStep` / `coreExtent` change the destructible core footprint, `landmark`
// moves the civic dome, and `approachOffset` shifts the player's entry bearing
// so no two missions frame the city identically.
const MISSION_MAP_PLACEMENT = [
  { angle: 0.000, dist: 0, spin: 0.00, step: 24, bias: 0.8, coreStep: 20, coreExtent: 4, landmark: [2, -2], approachOffset: 0.00 },
  { angle: 0.785, dist: 190, spin: 0.22, step: 20, bias: 2.1, coreStep: 22, coreExtent: 3, landmark: [-2, 2], approachOffset: 0.30 },
  { angle: 1.571, dist: 205, spin: 0.45, step: 28, bias: 3.6, coreStep: 24, coreExtent: 5, landmark: [3, -3], approachOffset: -0.35 },
  { angle: 2.356, dist: 175, spin: 0.12, step: 24, bias: 5.0, coreStep: 20, coreExtent: 4, landmark: [-3, -2], approachOffset: 0.25 },
  { angle: 3.142, dist: 200, spin: 0.58, step: 22, bias: 0.3, coreStep: 26, coreExtent: 3, landmark: [2, 3], approachOffset: -0.30 },
  { angle: 3.927, dist: 165, spin: 0.31, step: 26, bias: 1.9, coreStep: 24, coreExtent: 5, landmark: [-2, -3], approachOffset: 0.40 },
  { angle: 4.712, dist: 210, spin: 0.66, step: 21, bias: 3.2, coreStep: 20, coreExtent: 4, landmark: [3, 2], approachOffset: -0.25 },
  { angle: 5.498, dist: 185, spin: 0.09, step: 25, bias: 4.6, coreStep: 22, coreExtent: 3, landmark: [-3, 2], approachOffset: 0.35 },
  { angle: 0.393, dist: 195, spin: 0.49, step: 23, bias: 5.8, coreStep: 24, coreExtent: 4, landmark: [2, -3], approachOffset: -0.40 },
  { angle: 1.178, dist: 205, spin: 0.14, step: 27, bias: 1.1, coreStep: 18, coreExtent: 5, landmark: [-2, 3], approachOffset: 0.30 },
  { angle: 1.963, dist: 180, spin: 0.62, step: 20, bias: 2.8, coreStep: 22, coreExtent: 4, landmark: [3, -2], approachOffset: -0.35 },
  { angle: 2.749, dist: 200, spin: 0.27, step: 28, bias: 4.1, coreStep: 20, coreExtent: 3, landmark: [-3, -3], approachOffset: 0.25 },
  { angle: 3.534, dist: 190, spin: 0.55, step: 24, bias: 0.0, coreStep: 26, coreExtent: 5, landmark: [2, 2], approachOffset: -0.30 },
  { angle: 4.320, dist: 205, spin: 0.19, step: 22, bias: 2.5, coreStep: 18, coreExtent: 4, landmark: [-2, -2], approachOffset: 0.40 },
  { angle: 5.105, dist: 175, spin: 0.44, step: 26, bias: 3.9, coreStep: 24, coreExtent: 5, landmark: [3, 3], approachOffset: -0.25 },
]

// How far beyond the coastline the player starts. The old entry sat inside the
// island (and only ~320 m from the core), so sorties opened already "in" the
// map. Start over open water instead and fly in toward the city.
export const MAP_APPROACH_DISTANCE = 140

// Half-width of the island ground plane (metres).
export const MAP_ISLAND_RADIUS = 690

// Map placement for a mission: where the city sits, how the street grid is
// rotated, and where the player starts.
export function mapConfig(missionId) {
  const id = Math.min(Math.max(Math.floor(missionId) || 1, 1), 15)
  const p = MISSION_MAP_PLACEMENT[id - 1]
  const cos = Math.cos(p.spin)
  const sin = Math.sin(p.spin)
  const cityX = Math.sin(p.angle) * p.dist
  const cityZ = Math.cos(p.angle) * p.dist
  // Always outside the island ground/coastline, regardless of where the core
  // sits; the bearing still puts the city straight ahead on entry.
  const approach = MAP_ISLAND_RADIUS + MAP_APPROACH_DISTANCE
  // Entry bearing can differ from the city's bearing; yaw is derived from the
  // actual spawn→city vector so the plane still starts pointed at the target.
  const entryAngle = p.angle + (p.approachOffset || 0)
  const spawnX = Math.sin(entryAngle) * approach
  const spawnZ = Math.cos(entryAngle) * approach
  const yaw = Math.atan2(-(cityX - spawnX), -(cityZ - spawnZ))
  return {
    id,
    spin: p.spin,
    cos,
    sin,
    // three.js Y rotation that matches rotateToWorld() (they differ in sign
    // because three.js rotates +X towards -Z).
    rotationY: -p.spin,
    // City core centre (world space).
    city: { x: cityX, z: cityZ },
    // Outer skyline lattice.
    outerStep: p.step,
    outerBias: p.bias,
    // Avenues run every 5 lattice blocks.
    roadPeriod: p.step * 5,
    // Destructible core identity (footprint and dome location vary per mission).
    coreStep: p.coreStep || 20,
    coreExtent: p.coreExtent || 4,
    landmark: p.landmark || [2, -2],
    // Player entry point: out over open water, at a proper mid-air altitude
    // (above the sea and street furniture, below the supertall skyline). No
    // tower exists at this radius, so the chase camera can never start inside
    // geometry, and the city is already framed straight ahead on approach.
    spawn: { x: spawnX, y: 175, z: spawnZ, yaw },
  }
}

// Rotates a lattice (grid) coordinate into world space around the island centre.
export function rotateToWorld(map, u, v) {
  return { x: u * map.cos - v * map.sin, z: u * map.sin + v * map.cos }
}

// Rotates a lattice coordinate into world space around the city core.
export function rotateAroundCity(map, u, v) {
  return {
    x: map.city.x + u * map.cos - v * map.sin,
    z: map.city.z + u * map.sin + v * map.cos,
  }
}

// Length and centre of an avenue strip that runs along the rotated street
// grid at a perpendicular offset, clipped so it stays on the island.
// axis 'u' = avenue running along the grid u axis, 'v' = along the grid v axis.
export function avenueSegment(map, offset, axis = 'u') {
  const { cos, sin } = map
  const R = MAP_ISLAND_RADIUS
  const dir = axis === 'u' ? { x: cos, z: sin } : { x: -sin, z: cos }
  const perp = axis === 'u' ? { x: -sin, z: cos } : { x: cos, z: sin }
  const px = offset * perp.x
  const pz = offset * perp.z
  let lo = -R, hi = R
  if (Math.abs(dir.x) > 1e-4) {
    const a = (-R - px) / dir.x, b = (R - px) / dir.x
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b))
  }
  if (Math.abs(dir.z) > 1e-4) {
    const a = (-R - pz) / dir.z, b = (R - pz) / dir.z
    lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b))
  }
  if (hi < lo) { lo = 0; hi = 0 }
  return { centre: (lo + hi) / 2, length: hi - lo }
}

// --- One street grid for the whole city -----------------------------------
// The destructible core, the outer skyline, the asphalt and every moving
// agent must agree on where avenues run. `mapConfig.roadPeriod` describes the
// OUTER skyline lattice only and is kept for backwards compatibility; paved
// avenues are spaced by the CORE lattice below.

export const AVENUE_BLOCKS = 5

export function coreAvenuePeriod(map) {
  return ((map && map.coreStep) || 20) * AVENUE_BLOCKS
}

// Street widths shared by the core buildings, kerbs and road geometry.
export function coreStreetMetrics(map) {
  const step = (map && map.coreStep) || 20
  const localWidth = Math.max(4.4, Math.min(7, step * 0.27))
  const sidewalk = Math.max(1.4, Math.min(2.4, step * 0.095))
  const maxFootprint = Math.max(7.2, step - localWidth - sidewalk * 2 - 1.4)
  const avenueWidth = Math.min(18, step - maxFootprint - 1.6)
  return { step, localWidth, sidewalk, maxFootprint, avenueWidth }
}

// Distance from a city-relative lattice coordinate to the nearest avenue
// centreline (avenues sit at (i + 0.5) * period on both axes).
export function distanceToAvenueCenter(coord, period) {
  if (!period || period <= 0) return 0
  const half = period / 2
  return Math.abs((((coord % period) + period) % period) - half)
}

// Paved avenue strips across the island: { axis, offset, centre, length, width }.
// `offset` is the perpendicular lattice offset, `centre`/`length` describe the
// strip after clipping it to the coastline disc. These exact objects are used
// for the asphalt, the outer-city gaps, traffic and pedestrians.
export function getCityAvenueLines(map) {
  if (!map || !map.city) return []
  const period = coreAvenuePeriod(map)
  const { avenueWidth } = coreStreetMetrics(map)
  const coreU = map.city.x * map.cos + map.city.z * map.sin
  const coreV = -map.city.x * map.sin + map.city.z * map.cos
  // The outer skyline leaves gaps along this same periodic grid everywhere on
  // the island, so the asphalt has to reach those gaps too.
  const maxI = Math.ceil((MAP_ISLAND_RADIUS + Math.abs(coreU) + Math.abs(coreV)) / period) + 1
  const lines = []
  // Clip to the coastline DISC, not the rotated island square: a square-clipped
  // strip would run past the foam ring into the sea on rotated maps.
  const clip = (axis, offset) => {
    const half = Math.sqrt(Math.max(0, MAP_ISLAND_RADIUS ** 2 - offset ** 2))
    if (half <= 45) return null
    return { axis, offset, centre: 0, length: half * 2, width: avenueWidth, period }
  }
  for (let i = -maxI; i <= maxI; i++) {
    const o = (i + 0.5) * period
    const u = clip('u', coreV + o)
    if (u) lines.push(u)
    const v = clip('v', coreU + o)
    if (v) lines.push(v)
  }
  return lines
}

// Fit a skyline building into the block left over beside an avenue. The
// carriageway, its kerb and a small clearance are reserved on every side;
// buildings that would intrude are shrunk (and made low-rise) rather than
// dropped, so road setbacks read as frontage instead of empty ground.
export function avenueInfillFootprint(gapU, gapV, metrics, wantedW, wantedD) {
  const { avenueWidth, sidewalk } = metrics
  const reserved = avenueWidth / 2 + sidewalk + 1.5
  const availU = gapU - reserved
  const availV = gapV - reserved
  if (availU < 2.5 || availV < 2.5) return null
  const jitter = Math.min(5, Math.min(availU, availV) * 0.3)
  const w = Math.min(wantedW, 2 * (availU - jitter))
  const d = Math.min(wantedD, 2 * (availV - jitter))
  return { w, d, jitter, clamped: w < wantedW - 0.5 || d < wantedD - 0.5 }
}

// Local-space pose for an avenue traveller. `along` is distance from the
// strip's centre, `lane` is the perpendicular offset. Writes into `out` so the
// animation loop never has to allocate a new object per frame.
export function avenuePose(line, along = 0, lane = 0, dir = 1, out = {}) {
  const alongU = line && line.axis === 'u'
  const offset = (line && line.offset) || 0
  const centre = (line && line.centre) || 0
  out.x = alongU ? centre + along : offset + lane
  out.z = alongU ? offset + lane : centre + along
  // Vehicle/light geometry faces local -Z; turn it toward the travel direction.
  out.yaw = alongU ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : (dir > 0 ? Math.PI : 0)
  return out
}

// City art direction is per-REGION (one palette + building proportions per
// region) so the inner core always looks like the region's intended style.
// Map IDENTITY still varies per mission via the layout (15 distinct layouts)
// and the seeded RNG, which is what makes every mission a different map.
//
// An earlier revision randomised colours/proportions per mission as well; that
// produced washed-out, uneven inner cities (mismatched palettes and very tall
// thin towers) on some maps, so the per-region look is kept here.
export function regionConfig(missionId) {
  const id = Math.min(Math.max(Math.floor(missionId) || 1, 1), 15)
  const layout = MISSION_CITY_LAYOUTS[id - 1]
  const map = mapConfig(id)

  if (id <= 5) {
    return {
      name: 'Golden Storm', layout, seed: 1000 + id * 137, map,
      skip: 0.12, hMin: 12, hVar: 30,
      colors: ['#b77854', '#c59b72', '#74838a', '#d2ba8a', '#9b6b56'],
      step: 20, offsetX: 0, offsetZ: 0,
      groundTint: '#ffffff', farH: 75,
    }
  }

  if (id <= 10) {
    return {
      name: 'Frozen Sky', layout, seed: 5000 + id * 211, map,
      skip: 0.22, hMin: 16, hVar: 42,
      colors: ['#7dd3fc', '#e0f2fe', '#93c5fd', '#cbd5e1', '#38bdf8', '#f8fafc'],
      step: 24, offsetX: 10, offsetZ: -6,
      groundTint: '#dbeafe', farH: 95,
    }
  }

  return {
    name: 'Ashen Inferno', layout, seed: 9000 + id * 317, map,
    skip: 0.06, hMin: 10, hVar: 26,
    colors: ['#7c2d12', '#44403c', '#991b1b', '#57534e', '#b45309', '#292524'],
    step: 18, offsetX: -8, offsetZ: 8,
    groundTint: '#d6c2a8', farH: 60,
  }
}

// AABB hit used by laser vs dragon (Scene) - extracted for unit tests
export function aabbHit(a, b, half) {
  return Math.abs(a.x - b.x) < half && Math.abs(a.y - b.y) < half && Math.abs(a.z - b.z) < half
}

// Sphere hit (used for laser-vs-dragon collision aligned to visual model size)
export function sphereHit(a, b, radius) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z
  return dx * dx + dy * dy + dz * dz < radius * radius
}

// Only the single scripted finale boss pays the 200-coin bounty. M5/M10 field
// boss-flagged swarms; paying 200 for all 10/20 escorts let two replays buy a
// maxed aircraft before the campaign reached that power tier.
export function killPayout({ isFinalBoss = false, coinMul = 1, decay = 1 } = {}) {
  return Math.round((isFinalBoss ? 200 : 25) * coinMul * decay)
}

export function dragonHitRadius({ scale = 1, isBoss = false, isFinalBoss = false, isRocket = false, gunRadius = 1 } = {}) {
  // The King's model is huge; a tighter radius keeps him a target rather than
  // a wall you can hit from anywhere on the scope.
  const base = isFinalBoss ? 4.6 : isBoss ? 6.8 : 5.6
  return base * scale * gunRadius * (isRocket ? 1.45 : 1)
}
