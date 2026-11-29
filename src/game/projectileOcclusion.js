// Projectile vs city occlusion.
//
// City buildings are axis-aligned boxes centred on (x, z) with footprint `w`
// x `d` and height `h` (or `blockH` when an upper tier exists) from y=0.
// Bullets move several units per frame, so we test the segment travelled since
// the last frame instead of just the current point.
//
// The destructible core is small enough to scan directly. The outer skyline is
// hundreds of instances, so it is published as a static XZ grid by City.jsx and
// queried only along the segment's cells.

const EPS = 1e-6
const DEFAULT_CELL = 64
let stampCounter = 0

// Slab test. Returns the entry fraction t in [0, 1], or -1 for no hit.
export function segmentBuildingHitT(from, to, b, padding = 0) {
  if (b.rubble) return -1
  const halfW = (b.w ?? 10) / 2
  const halfD = (b.d ?? b.w ?? 10) / 2
  const top = b.blockH ?? b.h ?? 0
  const minX = b.x - halfW - padding, maxX = b.x + halfW + padding
  const minY = -padding, maxY = top + padding
  const minZ = b.z - halfD - padding, maxZ = b.z + halfD + padding
  let tMin = 0, tMax = 1
  let d, t1, t2, tmp

  d = to.x - from.x
  if (Math.abs(d) < EPS) {
    if (from.x < minX || from.x > maxX) return -1
  } else {
    t1 = (minX - from.x) / d; t2 = (maxX - from.x) / d
    if (t1 > t2) { tmp = t1; t1 = t2; t2 = tmp }
    if (t1 > tMin) tMin = t1
    if (t2 < tMax) tMax = t2
    if (tMin > tMax) return -1
  }

  d = to.y - from.y
  if (Math.abs(d) < EPS) {
    if (from.y < minY || from.y > maxY) return -1
  } else {
    t1 = (minY - from.y) / d; t2 = (maxY - from.y) / d
    if (t1 > t2) { tmp = t1; t1 = t2; t2 = tmp }
    if (t1 > tMin) tMin = t1
    if (t2 < tMax) tMax = t2
    if (tMin > tMax) return -1
  }

  d = to.z - from.z
  if (Math.abs(d) < EPS) {
    if (from.z < minZ || from.z > maxZ) return -1
  } else {
    t1 = (minZ - from.z) / d; t2 = (maxZ - from.z) / d
    if (t1 > t2) { tmp = t1; t1 = t2; t2 = tmp }
    if (t1 > tMin) tMin = t1
    if (t2 < tMax) tMax = t2
    if (tMin > tMax) return -1
  }

  return tMin
}

// Look up the buildings registered in one broadphase cell. Shared by shot
// occlusion, plane collision and camera push-out so all three agree on which
// structures are solid.
export function buildingsInCell(grid, x, z) {
  if (!grid || !grid.size) return null
  const cell = grid.cell || DEFAULT_CELL
  return grid.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) || null
}

// True when a point lies inside a solid building. Height uses `blockH`, which
// buildBuildingGrid fills with the real top (setback tier / crown included).
export function pointInBuilding(grid, x, y, z, padding = 0) {
  const bucket = buildingsInCell(grid, x, z)
  if (!bucket) return null
  for (let i = 0; i < bucket.length; i++) {
    const b = bucket[i]
    if (b.rubble) continue
    const halfW = (b.w ?? 10) / 2 + padding
    const halfD = (b.d ?? b.w ?? 10) / 2 + padding
    const top = (b.blockH ?? b.h ?? 0) + padding
    if (Math.abs(x - b.x) < halfW && Math.abs(z - b.z) < halfD && y < top) return b
  }
  return null
}

// Point collision against both the destructible core and the gridded skyline.
// Used by the chase camera, which must not end up inside either set.
export function pointInAnyBuilding(grid, core, x, y, z, padding = 0) {
  const farHit = pointInBuilding(grid, x, y, z, padding)
  if (farHit) return farHit
  if (core) {
    for (let i = 0; i < core.length; i++) {
      const b = core[i]
      if (b.rubble) continue
      const halfW = (b.w ?? 10) / 2 + padding
      const halfD = (b.d ?? b.w ?? 10) / 2 + padding
      if (Math.abs(x - b.x) < halfW && Math.abs(z - b.z) < halfD && y < (b.blockH ?? b.h ?? 0) + padding) return b
    }
  }
  return null
}

// Static broadphase for the non-destructible skyline. Built once per mission.
export function buildBuildingGrid(list = [], cell = DEFAULT_CELL) {
  const grid = new Map()
  grid.cell = cell
  if (!list || !list.length) return grid
  for (const b of list) {
    if (b.blockH == null) {
      b.blockH = b.h + (b.setback ? 12 + b.h * 0.16 : b.crown ? (b.roofH || 0) : 0)
    }
    const hx = (b.w ?? 10) / 2 + 2, hz = (b.d ?? b.w ?? 10) / 2 + 2
    const x0 = Math.floor((b.x - hx) / cell), x1 = Math.floor((b.x + hx) / cell)
    const z0 = Math.floor((b.z - hz) / cell), z1 = Math.floor((b.z + hz) / cell)
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const key = `${gx},${gz}`
        let bucket = grid.get(key)
        if (!bucket) { bucket = []; grid.set(key, bucket) }
        bucket.push(b)
      }
    }
  }
  return grid
}

// Earliest hit (with the building that produced it) across the destructible
// core plus, optionally, the gridded skyline. Fireballs need the building so
// they can ignite the first facade they actually strike.
export function firstBuildingHit(from, to, buildings, padding = 0, grid = null) {
  let best = null
  const consider = (b) => {
    const t = segmentBuildingHitT(from, to, b, padding)
    if (t >= 0 && (!best || t < best.t)) best = { b, t }
  }
  if (buildings && buildings.length) {
    for (let i = 0; i < buildings.length; i++) consider(buildings[i])
  }
  if (grid && grid.size) {
    const cell = grid.cell || DEFAULT_CELL
    const x0 = Math.floor(Math.min(from.x, to.x) / cell)
    const x1 = Math.floor(Math.max(from.x, to.x) / cell)
    const z0 = Math.floor(Math.min(from.z, to.z) / cell)
    const z1 = Math.floor(Math.max(from.z, to.z) / cell)
    const stamp = ++stampCounter
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const bucket = grid.get(`${gx},${gz}`)
        if (!bucket) continue
        for (const b of bucket) {
          if (b.__occStamp === stamp) continue
          b.__occStamp = stamp
          consider(b)
        }
      }
    }
  }
  return best
}

// Backwards-compatible fraction-only wrapper used by laser occlusion.
export function firstBuildingHitT(from, to, buildings, padding = 0, grid = null) {
  const hit = firstBuildingHit(from, to, buildings, padding, grid)
  return hit ? hit.t : -1
}
