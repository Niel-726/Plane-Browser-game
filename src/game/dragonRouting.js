import * as THREE from 'three'

export function cityRaidSpawnPoint(building, angle, distance = 260, altitude = 190) {
  return new THREE.Vector3(
    building.x + Math.cos(angle) * distance,
    altitude,
    building.z + Math.sin(angle) * distance,
  )
}

export const CITY_GRID_CELL = 40

// Static coarse XZ grid of the non-destructible skyline. Built once per mission
// by City.jsx and shared by dragon steering and projectile occlusion.
export function buildFarCityGrid(list = [], cell = CITY_GRID_CELL) {
  const grid = new Map()
  grid.cell = cell
  if (!list || !list.length) return grid
  const clearance = 12 // dragon half-width + safety margin
  for (const b of list) {
    const hx = (b.w || 10) / 2 + clearance
    const hz = (b.d ?? b.w ?? 10) / 2 + clearance
    const crown = b.crown ? (b.roofH || 0) : 0
    const setback = b.setback ? 12 + b.h * 0.16 : 0
    // Core buildings publish their real (already shape-adjusted) roof; the far
    // skyline derives it from crown/setback. Without this, core towers were
    // treated as h-high and dragons clipped their upper floors.
    const top = b.blockH ?? (b.h + Math.max(crown, setback))
    // Keep the dragon-steering fields (hx/hz/top) AND the footprint fields used
    // by shot occlusion, plane collision and camera push-out. Previously these
    // grid entries only had hx/hz/top, so every collision/occlusion test read a
    // height of zero and let the plane fly straight through the outer city.
    const item = {
      x: b.x, z: b.z, hx, hz, top,
      w: b.w ?? 10, d: b.d ?? b.w ?? 10,
      h: b.h ?? 0, blockH: top,
    }
    const x0 = Math.floor((b.x - hx) / cell), x1 = Math.floor((b.x + hx) / cell)
    const z0 = Math.floor((b.z - hz) / cell), z1 = Math.floor((b.z + hz) / cell)
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx},${gz}`
        let bucket = grid.get(key)
        if (!bucket) { bucket = []; grid.set(key, bucket) }
        bucket.push(item)
      }
    }
  }
  return grid
}

const _normDir = new THREE.Vector3()
const _sample = new THREE.Vector3()
const _towerDir = new THREE.Vector3()
const _cross = new THREE.Vector3()
const _steer = new THREE.Vector3()

// Transient steering away from skyline towers. Does not modify waypoints, so
// raid/exit targets remain intact when the detour ends.
function findThreat(pos, normDir, grid, cell) {
  if (!grid || !grid.size) return null
  let threat = null
  for (const look of [30, 70, 110]) {
    _sample.copy(normDir).multiplyScalar(look).add(pos)
    const key = `${Math.floor(_sample.x / cell)},${Math.floor(_sample.z / cell)}`
    const bucket = grid.get(key)
    if (!bucket) continue
    for (const t of bucket) {
      if (pos.y >= t.top + 25) continue
      if (Math.abs(_sample.x - t.x) > t.hx || Math.abs(_sample.z - t.z) > t.hz) continue
      if (!threat || t.top > threat.top) threat = t
    }
    if (threat) break
  }
  return threat
}

function steerAround(pos, normDir, threat, data, dt) {
  if (data.avoidTower !== threat || !(data.avoidCooldown > 0)) {
    _towerDir.set(threat.x - pos.x, 0, threat.z - pos.z)
    _cross.crossVectors(normDir, _towerDir)
    data.avoidSide = _cross.y >= 0 ? -1 : 1
    data.avoidTower = threat
    data.avoidCooldown = 1.2
  }
  data.avoidCooldown -= dt
  const dx = threat.x - pos.x, dz = threat.z - pos.z
  const d = Math.max(1, Math.hypot(dx, dz))
  const proximity = THREE.MathUtils.clamp(1 - (d - threat.hx) / 100, 0.2, 1)
  _steer.set(
    (-dz / d) * data.avoidSide * 0.85 * proximity,
    THREE.MathUtils.clamp((threat.top + 30 - pos.y) / 70, 0, 0.45),
    (dx / d) * data.avoidSide * 0.85 * proximity,
  )
  if (_steer.length() > 0.95) _steer.setLength(0.95)
  return _steer
}

// Public wrapper kept for the original far-skyline callers/tests.
export function avoidFarCity(pos, desired, data, grid, dt = 0.016, cell = CITY_GRID_CELL) {
  const len = desired.length()
  if (len < 0.0001) return null
  _normDir.copy(desired).divideScalar(len)
  const threat = findThreat(pos, _normDir, grid, cell)
  if (!threat) {
    if (data.avoidCooldown > 0) data.avoidCooldown -= dt
    return null
  }
  return steerAround(pos, _normDir, threat, data, dt)
}

// Dragons must clear BOTH skylines: the non-destructible outer ring and the
// destructible core. The core grid uses each building's published blockH, so
// taller towers are no longer invisible to steering.
export function avoidCityBuildings(pos, desired, data, coreGrid, farGrid, dt = 0.016) {
  const len = desired.length()
  if (len < 0.0001) return null
  _normDir.copy(desired).divideScalar(len)
  const farThreat = findThreat(pos, _normDir, farGrid, CITY_GRID_CELL)
  const coreThreat = findThreat(pos, _normDir, coreGrid, CITY_GRID_CELL)
  let threat = farThreat
  if (coreThreat && (!threat || coreThreat.top > threat.top)) threat = coreThreat
  if (!threat) {
    if (data.avoidCooldown > 0) data.avoidCooldown -= dt
    return null
  }
  return steerAround(pos, _normDir, threat, data, dt)
}

// Steering alone cannot guarantee clearance at high speed / tight turn rates.
// Safety net: if a dragon is inside a footprint below its roof, nudge it out
// along the shallowest axis so it never renders intersecting masonry.
export function keepDragonClear(pos, coreGrid, farGrid) {
  for (const grid of [farGrid, coreGrid]) {
    if (!grid || !grid.size) continue
    const key = `${Math.floor(pos.x / grid.cell)},${Math.floor(pos.z / grid.cell)}`
    const bucket = grid.get(key)
    if (!bucket) continue
    for (const t of bucket) {
      if (pos.y >= t.top + 6) continue
      const dx = pos.x - t.x, dz = pos.z - t.z
      const hx = t.hx || (t.w || 10) / 2 + 12
      const hz = t.hz || (t.d || t.w || 10) / 2 + 12
      if (Math.abs(dx) >= hx || Math.abs(dz) >= hz) continue
      const px = hx - Math.abs(dx), pz = hz - Math.abs(dz)
      if (px < pz) pos.x = t.x + Math.sign(dx || 1) * hx
      else pos.z = t.z + Math.sign(dz || 1) * hz
    }
  }
  return pos
}

export function raidApproachPoint(position, building, heading) {
  const outward = new THREE.Vector3(position.x - building.x, 0, position.z - building.z)
  if (outward.lengthSq() < 0.001) {
    outward.set(heading?.x ?? 0, 0, heading?.z ?? 0)
    if (outward.lengthSq() < 0.001) outward.set(1, 0, 0)
  }
  outward.normalize()

  const width = Number.isFinite(building.w) ? building.w : 0
  const depth = Number.isFinite(building.d) ? building.d : width
  const clearance = Math.hypot(width / 2, depth / 2) + 26
  return new THREE.Vector3(
    building.x + outward.x * clearance,
    building.h + 48,
    building.z + outward.z * clearance,
  )
}
