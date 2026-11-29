import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  buildFarCityGrid, avoidFarCity, avoidCityBuildings, keepDragonClear, CITY_GRID_CELL,
} from '../game/dragonRouting.js'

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

  it('pushes a dragon out of a footprint it has already entered', () => {
    const grid = buildFarCityGrid([{ x: 0, z: 0, w: 20, d: 20, h: 40, blockH: 120 }], CITY_GRID_CELL)
    const pos = new THREE.Vector3(2, 80, 1)
    keepDragonClear(pos, grid, null)
    expect(Math.abs(pos.x) >= 22 || Math.abs(pos.z) >= 22).toBe(true)
  })
})
