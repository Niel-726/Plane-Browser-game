import { describe, expect, it } from 'vitest'
import { buildBuildingGrid, buildingsInCell, pointInBuilding } from '../game/projectileOcclusion.js'
import { buildFarCityGrid } from '../game/dragonRouting.js'
import { resolvePlaneCollision, pushOutOfBuilding } from '../game/buildingCollision.js'

describe('outer city collision lookup', () => {
  it('uses the real roof height including setbacks and crowns', () => {
    const grid = buildBuildingGrid([
      { x: 0, z: 0, w: 20, d: 14, h: 100, setback: true },
      { x: 200, z: 0, w: 20, d: 20, h: 80, crown: true, roofH: 12 },
    ], 64)
    const setback = grid.get('0,0')[0]
    const crowned = grid.get('3,0')[0]
    expect(setback.blockH).toBeCloseTo(100 + 12 + 100 * 0.16)
    expect(crowned.blockH).toBe(92)
  })

  it('resolves points through the broadphase cell with the real footprint', () => {
    const grid = buildBuildingGrid([{ x: 65, z: -10, w: 20, d: 12, h: 120 }], 64)
    expect(buildingsInCell(grid, 65, -10)).toHaveLength(1)
    expect(pointInBuilding(grid, 65, 50, -10)).toBeTruthy()
    // Depth is 12 (half 6), not the width-based 10 half-width.
    expect(pointInBuilding(grid, 65, 50, -4)).toBeNull()
    // Above the roof the tower is not solid.
    expect(pointInBuilding(grid, 65, 130, -10)).toBeNull()
  })

  it('returns no hit outside the published skyline', () => {
    const grid = buildBuildingGrid([{ x: 0, z: 0, w: 20, d: 20, h: 100 }], 64)
    expect(buildingsInCell(grid, 900, 900)).toBeNull()
    expect(pointInBuilding(grid, 900, 10, 900)).toBeNull()
  })

  it('pushes the plane out of an outer-city tower instead of letting it through', () => {
    const far = [{ x: 100, z: -40, w: 18, d: 12, h: 90, blockH: 110 }]
    const grid = buildBuildingGrid(far, 64)
    const position = { x: 100, y: 50, z: -40 }
    const hit = resolvePlaneCollision([], grid, position)
    expect(hit).toBeTruthy()
    expect(hit.far).toBe(true)
    pushOutOfBuilding(position, hit)
    // Least penetration is along Z (depth 12 vs width 18), so the plane exits
    // through a side wall rather than being teleported across the tower.
    expect(position.x).toBe(100)
    expect(Math.abs(position.z - (-40))).toBeGreaterThan(6)
    expect(resolvePlaneCollision([], grid, position)).toBeNull()
  })

  it('ignores towers when flying above their real roof', () => {
    const grid = buildBuildingGrid([{ x: 0, z: 0, w: 20, d: 20, h: 90, blockH: 140 }], 64)
    expect(resolvePlaneCollision([], grid, { x: 0, y: 150, z: 0 })).toBeNull()
    expect(resolvePlaneCollision([], grid, { x: 0, y: 100, z: 0 })).toBeTruthy()
  })

  it('still checks destructible core buildings from the small array', () => {
    const core = [{ x: 0, z: 0, w: 20, d: 20, h: 80 }]
    const hit = resolvePlaneCollision(core, null, { x: 0, y: 30, z: 0 })
    expect(hit).toBeTruthy()
    expect(hit.far).toBe(false)
  })

  it('works with the exact grid the city publishes for the outer skyline', () => {
    // City.jsx publishes buildFarCityGrid(), not buildBuildingGrid(). Its items
    // must expose footprint + roof fields or every far tower is invisible to
    // collision and shot occlusion.
    const far = [{ x: 100, z: -40, w: 20, d: 14, h: 90, setback: true }]
    const grid = buildFarCityGrid(far)
    expect(grid.cell).toBe(40)
    const item = grid.get('2,-1')[0]
    expect(item).toMatchObject({ w: 20, d: 14, h: 90 })
    expect(item.blockH).toBeCloseTo(90 + 12 + 90 * 0.16)

    const position = { x: 100, y: 60, z: -40 }
    const hit = resolvePlaneCollision([], grid, position)
    expect(hit).toBeTruthy()
    expect(hit.far).toBe(true)
    pushOutOfBuilding(position, hit)
    expect(resolvePlaneCollision([], grid, position)).toBeNull()
    expect(pointInBuilding(grid, 100, 60, -40)).toBeTruthy()
  })
})
