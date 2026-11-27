import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildFarCityGrid, avoidFarCity, CITY_GRID_CELL } from '../game/dragonRouting.js'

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
