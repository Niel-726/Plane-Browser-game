// Ground cloud sea: layered parallax haze. Pure config/helpers so drift speed,
// quality gating and camera-crossing fades are unit-testable without WebGL.
// World-anchored, not camera-following. 6400 keeps the plane edge beyond the
// fog far plane (1600 in storms) even at the 650-unit arena edge plus a full
// tile of wind drift.
export const CLOUD_SEA_SIZE = 6400

// Drift is in world units/second — roughly 4-5x slower than the old flat sheet.
export const CLOUD_LAYERS = Object.freeze([
  { name: 'low haze', y: 48, repeat: 10, opacity: 0.30, driftX: 0.45, driftY: 0.28, phaseX: 137, phaseY: 311, color: '#dbe8f2' },
  { name: 'mid bank', y: 66, repeat: 17, opacity: 0.22, driftX: 0.27, driftY: 0.17, phaseX: 59, phaseY: 223, color: '#c6d8e8' },
  { name: 'high wisps', y: 84, repeat: 27, opacity: 0.13, driftX: 0.15, driftY: 0.09, phaseX: 199, phaseY: 87, color: '#aebfd2' },
])

export const CLOUD_MOTION_SCALE = 0.25

export function cloudLayerCount(tier) {
  const n = Number(tier?.groundCloudLayers)
  return Number.isFinite(n) ? Math.max(1, Math.min(CLOUD_LAYERS.length, Math.floor(n))) : 1
}

export function cloudTileSize(layer) {
  return CLOUD_SEA_SIZE / layer.repeat
}

// World-space offset for a layer at time `elapsed`. Wrapping by one tile is
// invisible because the shared texture is seamless.
export function cloudDrift(layer, elapsed, reduceMotion = false) {
  const scale = reduceMotion ? CLOUD_MOTION_SCALE : 1
  const t = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0
  const tile = cloudTileSize(layer)
  const wrap = (v) => ((v % tile) + tile) % tile
  return {
    x: wrap(layer.phaseX + layer.driftX * t * scale),
    z: wrap(layer.phaseY + layer.driftY * t * scale),
  }
}

// Fade a layer out while the plane is near (or crosses) its altitude, so a
// flat sheet never slices the screen.
export function cloudFade(layer, cameraY) {
  const y = Number.isFinite(cameraY) ? cameraY : 0
  const distance = Math.abs(y - layer.y)
  if (distance <= 8) return 0
  if (distance >= 24) return 1
  const t = (distance - 8) / 16
  return t * t * (3 - 2 * t)
}

export function cloudOpacity(layer, cameraY) {
  return layer.opacity * cloudFade(layer, cameraY)
}
