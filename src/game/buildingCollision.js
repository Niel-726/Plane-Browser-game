import { buildingsInCell } from './projectileOcclusion.js'

// Penetration of a plane (approximated by a small square) into one building's
// footprint. `blockH` is the real roof height from buildBuildingGrid, so
// setback towers and crowns are solid all the way to their visible top.
export function collisionHit(b, p, pad = 3, topPad = 2, far = false) {
  if (!b || b.rubble) return null
  // Outer skyline instances are rotated; their axis-aligned w/d footprint can
  // under-cover a rotated corner by several metres. Use the circumradius for
  // far towers so the plane cannot clip through a corner.
  const w = b.w ?? 10, d = b.d ?? w
  const halfW = (far ? Math.hypot(w, d) / 2 : w / 2) + pad
  const halfD = (far ? Math.hypot(w, d) / 2 : d / 2) + pad
  if (p.y > (b.blockH ?? b.h ?? 0) + topPad) return null
  const dx = p.x - b.x, dz = p.z - b.z
  const pushX = halfW - Math.abs(dx)
  const pushZ = halfD - Math.abs(dz)
  if (pushX <= 0 || pushZ <= 0) return null
  return { b, dx, dz, pushX, pushZ, far }
}

// Resolve against the destructible core (small array) plus the instanced outer
// skyline (static XZ grid). Returns the shallowest penetration, which is the
// direction the plane should be pushed out along.
export function resolvePlaneCollision(coreBuildings, farGrid, p, pad = 3, topPad = 2, extraColliders = null) {
  let best = null
  const consider = (hit) => {
    if (hit && (!best || Math.min(hit.pushX, hit.pushZ) < Math.min(best.pushX, best.pushZ))) best = hit
  }
  if (coreBuildings) {
    for (let i = 0; i < coreBuildings.length; i++) consider(collisionHit(coreBuildings[i], p, pad, topPad, false))
  }
  if (extraColliders) {
    for (let i = 0; i < extraColliders.length; i++) consider(collisionHit(extraColliders[i], p, pad, topPad, false))
  }
  const bucket = buildingsInCell(farGrid, p.x, p.z)
  if (bucket) {
    for (let i = 0; i < bucket.length; i++) consider(collisionHit(bucket[i], p, pad, topPad, true))
  }
  return best
}

// Push a position out of the hit building along the axis of least penetration.
export function pushOutOfBuilding(position, hit, pad = 3) {
  const b = hit.b
  const w = b.w ?? 10, d = b.d ?? w
  const ext = hit.far ? Math.hypot(w, d) / 2 : null
  if (hit.pushX < hit.pushZ) {
    position.x = b.x + Math.sign(hit.dx || 1) * ((ext ?? w / 2) + pad + 0.5)
  } else {
    position.z = b.z + Math.sign(hit.dz || 1) * ((ext ?? d / 2) + pad + 0.5)
  }
  return position
}
