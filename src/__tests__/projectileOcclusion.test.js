import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  segmentBuildingHitT, firstBuildingHit, firstBuildingHitT, buildBuildingGrid,
} from '../game/projectileOcclusion.js'

describe('projectile building occlusion', () => {
  it('finds the first building on a segment, not just at its endpoint', () => {
    const buildings = [
      { x: 0, z: 0, w: 20, d: 20, h: 40, blockH: 120 },
      { x: 60, z: 0, w: 20, d: 20, h: 40, blockH: 120 },
    ]
    const from = new THREE.Vector3(-100, 80, 0)
    const to = new THREE.Vector3(100, 80, 0)
    const hit = firstBuildingHit(from, to, buildings, 2)
    expect(hit).not.toBe(null)
    expect(hit.b).toBe(buildings[0])
    expect(hit.t).toBeGreaterThan(0)
    expect(hit.t).toBeLessThan(1)
    expect(firstBuildingHitT(from, to, buildings, 2)).toBeCloseTo(hit.t)
  })

  it('uses the published roof so a shot cannot pass over a setback tier', () => {
    const b = { x: 0, z: 0, w: 20, d: 20, h: 40, blockH: 160 }
    const t = segmentBuildingHitT(
      new THREE.Vector3(-50, 100, 0), new THREE.Vector3(50, 100, 0), b, 0,
    )
    expect(t).toBeGreaterThanOrEqual(0)
  })

  it('ignores rubble and still hits the gridded far skyline', () => {
    const core = { x: 0, z: 0, w: 20, d: 20, h: 40, blockH: 120, rubble: true }
    const grid = buildBuildingGrid([{ x: 30, z: 0, w: 20, d: 20, h: 100 }])
    const from = new THREE.Vector3(-20, 50, 0)
    const to = new THREE.Vector3(80, 50, 0)
    const hit = firstBuildingHit(from, to, [core], 0, grid)
    expect(hit).not.toBe(null)
    expect(hit.b.x).toBe(30)
  })
})
