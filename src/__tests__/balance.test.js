import { describe, it, expect } from 'vitest'
import { mulberry32, calcDragonHp, regionConfig, aabbHit, sphereHit, dragonHitRadius } from '../game/balance.js'
import { difficultyMods, bossForMission, weatherForMission, regionOf } from '../config/aircraft.js'
import { MISSIONS } from '../config/missions.js'

describe('seeded RNG', () => {
  it('is deterministic for same seed', () => {
    const a = mulberry32(42), b = mulberry32(42)
    expect(Array.from({ length: 5 }, () => a())).toEqual(Array.from({ length: 5 }, () => b()))
  })
  it('differs for different seeds', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)())
  })
})

describe('dragon HP (TTK targets)', () => {
  it('M1 scout ~30 HP, not 3 bullets', () => {
    const hp = calcDragonHp({ mission: MISSIONS[0], variant: 'dragon', isBoss: false })
    expect(hp).toBeGreaterThanOrEqual(28)
    expect(hp).toBeLessThanOrEqual(36)
  })
  it('bosses are tanks', () => {
    const hp = calcDragonHp({ mission: MISSIONS[14], variant: 'serpent', isBoss: true })
    expect(hp).toBeGreaterThan(200)
  })
  it('drakes tankier than wyverns', () => {
    const m = MISSIONS[0]
    expect(calcDragonHp({ mission: m, variant: 'drake', isBoss: false })).toBeGreaterThan(calcDragonHp({ mission: m, variant: 'wyvern', isBoss: false }))
  })
})

describe('regions & bosses', () => {
  it('15 missions, 3 regions', () => {
    expect(MISSIONS).toHaveLength(15)
    expect(regionOf(1)).toBe('The Golden Storm')
    expect(regionOf(10)).toBe('Frozen Sky')
    expect(regionOf(15)).toBe('Ashen Inferno')
  })
  it('bosses on 5/10/15 with distinct weather', () => {
    expect(bossForMission(5).name).toBe('Ancient Serpent')
    expect(bossForMission(10).name).toBe('Frost Warden')
    expect(bossForMission(15).name).toBe('Ash Emperor')
    expect(weatherForMission(1).type).toBe('storm')
    expect(weatherForMission(8).type).toBe('blizzard')
    expect(weatherForMission(14).type).toBe('ash')
  })
  it('per-mission city configs differ', () => {
    expect(regionConfig(1).seed).not.toBe(regionConfig(2).seed)
    expect(regionConfig(1).colors).not.toEqual(regionConfig(8).colors)
    expect(new Set(MISSIONS.map((mission) => regionConfig(mission.id).layout)).size).toBe(MISSIONS.length)
  })
})

describe('difficulty & collision', () => {
  it('Ace is faster/tankier than Rookie', () => {
    expect(difficultyMods('Ace').speed).toBeGreaterThan(difficultyMods('Rookie').speed)
    expect(difficultyMods('Ace').health).toBeGreaterThan(difficultyMods('Rookie').health)
  })
  it('AABB hit works', () => {
    expect(aabbHit({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }, 2)).toBe(true)
    expect(aabbHit({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 2)).toBe(false)
  })
  it('sphere hit detects proximity within radius', () => {
    expect(sphereHit({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }, 6)).toBe(true)
    expect(sphereHit({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }, 4)).toBe(false)
  })
  it('dragon hit radius scales with size, boss, difficulty gun radius, and rockets', () => {
    const base = dragonHitRadius({ scale: 2, isBoss: false, isRocket: false, gunRadius: 1 })
    expect(dragonHitRadius({ scale: 4, isBoss: false, isRocket: false, gunRadius: 1 })).toBeGreaterThan(base)
    expect(dragonHitRadius({ scale: 2, isBoss: true, isRocket: false, gunRadius: 1 })).toBeGreaterThan(base)
    expect(dragonHitRadius({ scale: 2, isBoss: false, isRocket: true, gunRadius: 1 })).toBeGreaterThan(base)
    expect(dragonHitRadius({ scale: 2, isBoss: false, isRocket: false, gunRadius: 1.5 })).toBeGreaterThan(base)
  })
})
