import { describe, it, expect } from 'vitest'
import { MISSIONS, FRONTS, mapIdForMission, firstClearBonus } from '../config/missions.js'
import { regionConfig } from '../game/balance.js'
import { bossForMission, weatherForMission, isBossMission } from '../config/aircraft.js'

describe('mission config integrity', () => {
  it('has 15 missions with sequential ids', () => {
    expect(MISSIONS).toHaveLength(15)
    expect(MISSIONS.map((m) => m.id)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1))
  })

  it('resolves the map id for campaign and endless missions', () => {
    expect(mapIdForMission(MISSIONS[4])).toBe(5)
    expect(mapIdForMission({ id: 99, mapId: 11, endless: true })).toBe(11)
    expect(mapIdForMission({ id: 99 })).toBe(1)
  })

  it('has 3 fronts with 5 missions each', () => {
    expect(FRONTS).toHaveLength(3)
    for (const f of FRONTS) {
      const frontMissions = MISSIONS.filter((m) => m.front === f.id)
      expect(frontMissions).toHaveLength(5)
    }
  })

  it('missions have required fields and sane values', () => {
    for (const m of MISSIONS) {
      expect(typeof m.name).toBe('string')
      expect(m.name.length).toBeGreaterThan(0)
      expect(typeof m.desc).toBe('string')
      expect(m.desc.length).toBeGreaterThan(0)
      expect(m.dragonCount).toBeGreaterThan(0)
      expect(m.dragonSpeed).toBeGreaterThan(0)
      expect(m.dragonHealth).toBeGreaterThan(0)
      expect(m.cityHealth).toBeGreaterThan(0)
      expect(m.timeLimit).toBeGreaterThan(0)
      expect(firstClearBonus(m.id)).toBe(100 + 20 * m.id)
      expect([1, 2, 3]).toContain(m.front)
      expect(typeof m.mapLayout).toBe('string')
    }
  })

  it('boss missions align with config and mission design', () => {
    expect(isBossMission(5)).toBe(true)
    expect(isBossMission(10)).toBe(true)
    expect(isBossMission(15)).toBe(true)
    expect(isBossMission(1)).toBe(false)
    expect(bossForMission(5)?.name).toBeTruthy()
    expect(bossForMission(10)?.name).toBeTruthy()
    expect(bossForMission(15)?.name).toBeTruthy()
    expect(MISSIONS[14].dragonCount).toBe(1) // Dragon King
  })

  it('each mission maps to a weather type and unique city layout config', () => {
    const types = MISSIONS.map((m) => weatherForMission(m.id).type)
    expect(types.every((t) => ['storm', 'blizzard', 'ash'].includes(t))).toBe(true)
    const layouts = MISSIONS.map((m) => regionConfig(m.id).layout)
    expect(new Set(layouts).size).toBe(MISSIONS.length)
    const seeds = MISSIONS.map((m) => regionConfig(m.id).seed)
    expect(new Set(seeds).size).toBe(MISSIONS.length)
  })

  it('M14 Breach Protocol has a real core-breach failure condition', () => {
    expect(MISSIONS[13].name).toBe('Breach Protocol')
    expect(MISSIONS[13].coreBreach).toBe(true)
    // No other mission fails instantly on a central flyover.
    expect(MISSIONS.filter((m) => m.coreBreach)).toHaveLength(1)
  })
})
