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
    const top = b.h + Math.max(crown, setback)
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

// Transient steering away from outer skyline towers. Does not modify waypoints,
// so raid/exit targets remain intact when the detour ends.
export function avoidFarCity(pos, desired, data, grid, dt = 0.016, cell = CITY_GRID_CELL) {
  if (!grid || !grid.size) return null
  const len = desired.length()
  if (len < 0.0001) return null
  _normDir.copy(desired).divideScalar(len)
  let threat = null
  for (const look of [30, 70, 110]) {
    _sample.copy(_normDir).multiplyScalar(look).add(pos)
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
  if (!threat) {
    if (data.avoidCooldown > 0) data.avoidCooldown -= dt
    return null
  }
  if (data.avoidTower !== threat || !(data.avoidCooldown > 0)) {
    _towerDir.set(threat.x - pos.x, 0, threat.z - pos.z)
    _cross.crossVectors(_normDir, _towerDir)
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
