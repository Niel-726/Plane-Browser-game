import { describe, expect, it } from 'vitest'
import {
  CLOUD_LAYERS, CLOUD_MOTION_SCALE, CLOUD_SEA_SIZE,
  cloudDrift, cloudFade, cloudLayerCount, cloudOpacity, cloudTileSize,
} from '../game/cloudSea.js'
import { QUALITY_TIERS } from '../game/quality.js'

describe('ground cloud layers', () => {
  it('scales layer count by quality tier', () => {
    expect(QUALITY_TIERS.low.groundCloudLayers).toBe(1)
    expect(QUALITY_TIERS.medium.groundCloudLayers).toBe(2)
    expect(QUALITY_TIERS.high.groundCloudLayers).toBe(3)
    expect(cloudLayerCount(QUALITY_TIERS.low)).toBe(1)
    expect(cloudLayerCount(QUALITY_TIERS.medium)).toBe(2)
    expect(cloudLayerCount(QUALITY_TIERS.high)).toBe(3)
  })

  it('clamps invalid tier values to at least one layer', () => {
    expect(cloudLayerCount({})).toBe(1)
    expect(cloudLayerCount({ groundCloudLayers: 99 })).toBe(3)
    expect(cloudLayerCount({ groundCloudLayers: -2 })).toBe(1)
  })

  it('stacks layers higher and fainter with distance', () => {
    expect(CLOUD_LAYERS).toHaveLength(3)
    for (let i = 1; i < CLOUD_LAYERS.length; i++) {
      expect(CLOUD_LAYERS[i].y).toBeGreaterThan(CLOUD_LAYERS[i - 1].y)
      expect(CLOUD_LAYERS[i].opacity).toBeLessThan(CLOUD_LAYERS[i - 1].opacity)
      expect(CLOUD_LAYERS[i].driftX).toBeLessThan(CLOUD_LAYERS[i - 1].driftX)
    }
    // Old flat sea scrolled ~20 world units/s; every new layer is far slower.
    for (const layer of CLOUD_LAYERS) expect(layer.driftX).toBeLessThan(1)
  })
})

describe('seamless drift', () => {
  it('wraps the world-space offset inside one tile', () => {
    const layer = CLOUD_LAYERS[2]
    const tile = cloudTileSize(layer)
    const drift = cloudDrift(layer, 100000)
    expect(drift.x).toBeGreaterThanOrEqual(0)
    expect(drift.x).toBeLessThan(tile)
    expect(drift.z).toBeGreaterThanOrEqual(0)
    expect(drift.z).toBeLessThan(tile)
  })

  it('moves farther with time but wraps to the same phase after a tile', () => {
    const layer = CLOUD_LAYERS[0]
    const tile = cloudTileSize(layer)
    const a = cloudDrift(layer, 1)
    const b = cloudDrift(layer, 1 + tile / layer.driftX)
    expect(b.x).toBeCloseTo(a.x, 5)
  })

  it('scales down for reduced motion', () => {
    const layer = CLOUD_LAYERS[0]
    const normalTravel = cloudDrift(layer, 10).x - layer.phaseX
    const reducedTravel = cloudDrift(layer, 10, true).x - layer.phaseX
    expect(reducedTravel).toBeCloseTo(CLOUD_MOTION_SCALE * normalTravel, 5)
  })
})

describe('camera-crossing fade', () => {
  it('hides a layer at its own altitude and restores it beyond 24 units', () => {
    const layer = CLOUD_LAYERS[1]
    expect(cloudFade(layer, layer.y)).toBe(0)
    expect(cloudFade(layer, layer.y + 8)).toBe(0)
    expect(cloudFade(layer, layer.y + 24)).toBe(1)
    expect(cloudOpacity(layer, layer.y)).toBe(0)
    expect(cloudOpacity(layer, layer.y + 30)).toBe(layer.opacity)
  })

  it('fades symmetrically above and below the layer', () => {
    const layer = CLOUD_LAYERS[0]
    expect(cloudFade(layer, layer.y - 16)).toBe(cloudFade(layer, layer.y + 16))
  })

  it('uses a plane large enough that its edge stays beyond the fog far plane', () => {
    expect(CLOUD_SEA_SIZE).toBe(6400)
    for (const layer of CLOUD_LAYERS) {
      // Worst case: aircraft at the 650-unit arena edge, cloud drifted a full tile.
      expect(CLOUD_SEA_SIZE / 2 - 650 - cloudTileSize(layer)).toBeGreaterThan(1600)
    }
  })
})
