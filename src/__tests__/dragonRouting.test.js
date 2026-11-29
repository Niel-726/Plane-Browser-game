import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  buildFarCityGrid, avoidFarCity, avoidCityBuildings, keepDragonClear, raidApproachPoint, wallEscapeDirection, CITY_GRID_CELL,
} from '../game/dragonRouting.js'
import { applyKnockback, setKnockback, DRAGON_KNOCK } from '../game/knockback.js'

const tower = (x, z, h = 100, w = 14, d = 12) => ({ x, z, h, w, d, kind: 0 })

describe('far-city dragon avoidance', () => {
  it('buckets a tower into every overlapped cell', () => {
    const grid = buildFarCityGrid([tower(0, 0)], CITY_GRID_CELL)
    expect(grid.size).toBeGreaterThan(0)
    expect(grid.get('0,0')).toHaveLength(1)
  })

  it('returns no steering when the grid is empty', () => {
    const pos = new THREE.Vector3(0, 180, -100)
    const dir = new THREE.Vector3(0, 0, 1)
    expect(avoidFarCity(pos, dir, {}, null, 0.016)).toBe(null)
  })

  it('returns no steering when the flight path is clear', () => {
    const grid = buildFarCityGrid([tower(400, 400)], CITY_GRID_CELL)
    const pos = new THREE.Vector3(0, 180, -100)
    const dir = new THREE.Vector3(0, 0, 1)
    expect(avoidFarCity(pos, dir, {}, grid, 0.016)).toBe(null)
  })

  it('steers away from a tall tower directly ahead', () => {
    const grid = buildFarCityGrid([tower(0, -20, 150)], CITY_GRID_CELL)
    const pos = new THREE.Vector3(0, 160, -90)
    const dir = new THREE.Vector3(0, 0, 1)
    const data = {}
    const steer = avoidFarCity(pos, dir, data, grid, 0.016)
    expect(steer).not.toBe(null)
    expect(steer.length()).toBeLessThanOrEqual(0.96)
    expect(steer.y).toBeGreaterThan(0)
    expect(data.avoidTower).not.toBe(undefined)
  })

  it('does not steer when flying above the tower', () => {
    const grid = buildFarCityGrid([tower(0, -20, 100)], CITY_GRID_CELL)
    const pos = new THREE.Vector3(0, 200, -90)
    const dir = new THREE.Vector3(0, 0, 1)
    expect(avoidFarCity(pos, dir, {}, grid, 0.016)).toBe(null)
  })

  it('latches an avoidance side for the same tower', () => {
    const grid = buildFarCityGrid([tower(0, -20, 150)], CITY_GRID_CELL)
    const pos = new THREE.Vector3(0, 160, -90)
    const dir = new THREE.Vector3(0, 0, 1)
    const data = {}
    avoidFarCity(pos, dir, data, grid, 0.016)
    const side = data.avoidSide
    avoidFarCity(pos, dir, data, grid, 0.016)
    expect(data.avoidSide).toBe(side)
  })
})

describe('core-city dragon avoidance', () => {
  const core = (h = 120) => ({ x: 0, z: -20, w: 20, d: 20, h: 40, blockH: h })

  it('uses the published core roof height instead of the raw box height', () => {
    const grid = buildFarCityGrid([core(150)], CITY_GRID_CELL)
    const item = grid.get('0,-1')[0]
    expect(item.blockH).toBe(150)
    expect(item.top).toBe(150)
  })

  it('steers away from a core tower directly ahead', () => {
    const grid = buildFarCityGrid([core(150)], CITY_GRID_CELL)
    const pos = new THREE.Vector3(0, 160, -90)
    const dir = new THREE.Vector3(0, 0, 1)
    const steer = avoidCityBuildings(pos, dir, {}, grid, null, 0.016)
    expect(steer).not.toBe(null)
    expect(steer.y).toBeGreaterThan(0)
  })

  it('ignores core towers when flying above their roof', () => {
    const grid = buildFarCityGrid([core(100)], CITY_GRID_CELL)
    const pos = new THREE.Vector3(0, 200, -90)
    expect(avoidCityBuildings(pos, new THREE.Vector3(0, 0, 1), {}, grid, null, 0.016)).toBe(null)
  })

  it('pushes a dragon out of a footprint it has already entered and stays clear', () => {
    const grid = buildFarCityGrid([{ x: 0, z: 0, w: 20, d: 20, h: 40, blockH: 120 }], CITY_GRID_CELL)
    const pos = new THREE.Vector3(2, 80, 1)
    const normal = keepDragonClear(pos, grid, null)
    expect(Math.abs(pos.x) >= 22 || Math.abs(pos.z) >= 22).toBe(true)
    expect(normal).not.toBe(null)
    expect(normal.top).toBe(120)
    const settled = pos.clone()
    expect(keepDragonClear(settled, grid, null)).toBe(null)
    expect(settled.distanceTo(pos)).toBe(0)
  })

  it('ignores rubble in steering and push-out', () => {
    const building = { x: 0, z: 0, w: 20, d: 20, h: 40, blockH: 120, rubble: false }
    const grid = buildFarCityGrid([building], CITY_GRID_CELL)
    const pos = new THREE.Vector3(1, 80, 0)
    expect(keepDragonClear(pos, grid, null)).not.toBe(null)
    building.rubble = true
    const free = new THREE.Vector3(1, 80, 0)
    expect(keepDragonClear(free, grid, null)).toBe(null)
  })

  it('stages raid waypoints above the published roof, not the raw box height', () => {
    const point = raidApproachPoint(
      { x: 120, y: 120, z: 0 },
      { x: 0, z: 0, h: 100, blockH: 160, w: 20, d: 20 },
    )
    expect(point.y).toBe(200)
  })

  it('does not pin a dragon that keeps flying into a tower', () => {
    const grid = buildFarCityGrid([{ x: 0, z: 0, w: 20, d: 20, h: 40, blockH: 120 }], CITY_GRID_CELL)
    const pos = new THREE.Vector3(2, 80, 0)
    const velocity = new THREE.Vector3()
    const heading = new THREE.Vector3(0, 0, 1)
    for (let i = 0; i < 120; i++) {
      pos.addScaledVector(heading, 25 * 0.016)
      applyKnockback(pos, velocity, 0.016, DRAGON_KNOCK)
      const contact = keepDragonClear(pos, grid, null)
      if (contact) setKnockback(velocity, contact.x, DRAGON_KNOCK.lift, contact.z, DRAGON_KNOCK.speed)
    }
    expect(Math.abs(pos.x) >= 22 || Math.abs(pos.z) >= 22).toBe(true)
  })

  it('escapes a wall tangentially while climbing above its roof', () => {
    const escape = wallEscapeDirection(
      { x: 1, z: 0 }, { x: -1, z: 0 }, 120, 80,
    )
    expect(Math.abs(escape.x)).toBeLessThan(1e-6)
    expect(escape.z).toBeGreaterThan(0)
    expect(escape.y).toBeGreaterThan(0)
  })
})
