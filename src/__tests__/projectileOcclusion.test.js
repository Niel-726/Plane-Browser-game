import { describe, expect, it } from 'vitest'
import { segmentBuildingHitT, firstBuildingHitT, buildBuildingGrid } from '../game/projectileOcclusion.js'

const v = (x, y, z) => ({ x, y, z })
const building = (x, z, w = 10, h = 80, extra = {}) => ({ x, z, w, h, rubble: false, ...extra })

describe('projectile occlusion by city buildings', () => {
  it('finds the entry fraction for a shot crossing a building', () => {
    const t = segmentBuildingHitT(v(0, 20, -20), v(0, 20, 20), building(0, 0))
    expect(t).toBeCloseTo(0.375)
  })

  it('misses when the shot passes above or beside the building', () => {
    expect(segmentBuildingHitT(v(0, 100, -20), v(0, 100, 20), building(0, 0))).toBe(-1)
    expect(segmentBuildingHitT(v(30, 20, -20), v(30, 20, 20), building(0, 0))).toBe(-1)
  })

  it('misses when the segment ends before reaching the building', () => {
    expect(segmentBuildingHitT(v(0, 20, -20), v(0, 20, -10), building(0, 0))).toBe(-1)
  })

  it('ignores collapsed rubble and reports a shot starting inside as an immediate hit', () => {
    expect(segmentBuildingHitT(v(0, 20, -20), v(0, 20, 20), building(0, 0, 10, 80, { rubble: true }))).toBe(-1)
    expect(segmentBuildingHitT(v(0, 20, 0), v(0, 20, 20), building(0, 0))).toBe(0)
  })

  it('returns the nearest blocker across the whole city', () => {
    const near = building(0, -10)
    const far = building(0, 10)
    const t = firstBuildingHitT(v(0, 20, -30), v(0, 20, 30), [far, near])
    const nearT = segmentBuildingHitT(v(0, 20, -30), v(0, 20, 30), near)
    expect(t).toBeCloseTo(nearT)
    expect(t).toBeLessThan(segmentBuildingHitT(v(0, 20, -30), v(0, 20, 30), far))
  })

  it('treats a clear path as no hit', () => {
    expect(firstBuildingHitT(v(0, 120, -30), v(0, 120, 30), [building(0, 0)])).toBe(-1)
    expect(firstBuildingHitT(v(0, 20, -30), v(0, 20, 30), [])).toBe(-1)
  })

  it('uses d for depth when a building is rectangular', () => {
    const rect = building(0, 0, 10, 80, { d: 60 })
    expect(segmentBuildingHitT(v(0, 20, -40), v(0, 20, 40), rect)).toBeGreaterThanOrEqual(0)
  })

  it('blocks at the visible upper tier when blockH is present', () => {
    const tiered = building(0, 0, 10, 60, { blockH: 100 })
    expect(segmentBuildingHitT(v(0, 80, -20), v(0, 80, 20), tiered)).toBeGreaterThanOrEqual(0)
  })

  it('finds far skyline blockers through the broadphase grid', () => {
    const tower = building(0, 0, 12, 90, { d: 10 })
    const grid = buildBuildingGrid([tower], 64)
    const hit = firstBuildingHitT(v(0, 20, -40), v(0, 20, 40), [], 0, grid)
    expect(hit).toBeGreaterThanOrEqual(0)
    expect(hit).toBeCloseTo(segmentBuildingHitT(v(0, 20, -40), v(0, 20, 40), tower))
  })

  it('does not double-test or miss towers outside the segment cells', () => {
    const near = building(0, 0, 12, 90, { d: 10 })
    const away = building(500, 500, 12, 90, { d: 10 })
    const grid = buildBuildingGrid([near, away], 64)
    expect(firstBuildingHitT(v(0, 20, -40), v(0, 20, 40), [], 0, grid)).toBeGreaterThanOrEqual(0)
    expect(firstBuildingHitT(v(0, 120, -40), v(0, 120, 40), [], 0, grid)).toBe(-1)
  })
})
