import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../store.js'
import { MISSIONS } from '../config/missions.js'
import { cityRaidSpawnPoint, raidApproachPoint } from '../game/dragonRouting.js'
import { gameRef, resetGameRef } from '../game/gameRef.js'

describe('sortie reset', () => {
  it('starts outside the arena without an out-of-bounds warning', () => {
    gameRef.approachGrace = false
    gameRef.outOfBounds = true
    resetGameRef({ x: 0, y: 175, z: 830, yaw: 0 })
    expect(gameRef.approachGrace).toBe(true)
    expect(gameRef.outOfBounds).toBe(false)
    expect(gameRef.knockVel.length()).toBe(0)
  })

  it('clears stale zone flags before the HUD first renders', () => {
    gameRef.outOfBounds = true
    gameRef.approachGrace = false
    useGameStore.getState().startMission(MISSIONS[0])
    expect(gameRef.outOfBounds).toBe(false)
    expect(gameRef.approachGrace).toBe(true)
  })
})

describe('aircraft purchases', () => {
  beforeEach(() => {
    useGameStore.setState({ coins: 0, aircraftUnlocked: 1, purchasedAircraft: [0], selectedAircraft: 0 })
  })

  it('does not purchase a plane without enough credits', () => {
    expect(useGameStore.getState().buyAircraft(1)).toBe(false)
    expect(useGameStore.getState().purchasedAircraft).toEqual([0])
    expect(useGameStore.getState().coins).toBe(0)
  })

  it('charges the listed price and unlocks the plane without equipping it', () => {
    useGameStore.setState({ coins: 600 })

    expect(useGameStore.getState().buyAircraft(1)).toBe(true)
    expect(useGameStore.getState().coins).toBe(100)
    expect(useGameStore.getState().purchasedAircraft).toContain(1)
    expect(useGameStore.getState().selectedAircraft).toBe(0)
  })

  it('does not charge again for owned or campaign-unlocked planes', () => {
    useGameStore.setState({ coins: 1000, aircraftUnlocked: 2 })

    expect(useGameStore.getState().buyAircraft(1)).toBe(false)
    expect(useGameStore.getState().coins).toBe(1000)
  })
})

describe('per-aircraft upgrades', () => {
  beforeEach(() => {
    useGameStore.setState({
      coins: 2000, aircraftUnlocked: 1, purchasedAircraft: [0, 1], selectedAircraft: 0,
      upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 }, upgradesByAircraft: {},
    })
  })

  it('keeps upgrades with their aircraft when switching', () => {
    useGameStore.getState().buyUpgrade('gun', 0)
    useGameStore.getState().buyUpgrade('gun', 0)
    expect(useGameStore.getState().upgrades.gun).toBe(2)

    useGameStore.getState().selectAircraft(1)
    expect(useGameStore.getState().upgrades).toEqual({ gun: 0, armor: 0, engine: 0, rocket: 0 })

    useGameStore.getState().buyUpgrade('armor', 1)
    useGameStore.getState().selectAircraft(0)
    expect(useGameStore.getState().upgrades).toEqual({ gun: 2, armor: 0, engine: 0, rocket: 0 })

    useGameStore.getState().selectAircraft(1)
    expect(useGameStore.getState().upgrades).toEqual({ gun: 0, armor: 1, engine: 0, rocket: 0 })
  })

  it('defaults to the equipped aircraft when no id is given', () => {
    useGameStore.getState().buyUpgrade('gun')
    expect(useGameStore.getState().upgrades.gun).toBe(1)
    expect(useGameStore.getState().upgradesByAircraft[0].gun).toBe(1)
  })

  it('charges from the target aircraft levels, not the equipped one', () => {
    useGameStore.setState({ coins: 130 })

    expect(useGameStore.getState().buyUpgrade('armor', 1)).toBe(true)
    expect(useGameStore.getState().coins).toBe(10)
    expect(useGameStore.getState().upgrades.armor).toBe(0)
    expect(useGameStore.getState().upgradesByAircraft[1].armor).toBe(1)
  })

  it('refuses upgrades for aircraft you do not own', () => {
    expect(useGameStore.getState().buyUpgrade('gun', 2)).toBe(false)
    expect(useGameStore.getState().upgradesByAircraft[2]).toBeUndefined()
    expect(useGameStore.getState().coins).toBe(2000)
  })

  it('starts a newly purchased aircraft at zero upgrades', () => {
    useGameStore.getState().buyUpgrade('gun', 0)
    useGameStore.setState({ coins: 1000 })
    expect(useGameStore.getState().buyAircraft(2)).toBe(true)

    useGameStore.getState().selectAircraft(2)
    expect(useGameStore.getState().upgrades).toEqual({ gun: 0, armor: 0, engine: 0, rocket: 0 })

    useGameStore.getState().selectAircraft(0)
    expect(useGameStore.getState().upgrades.gun).toBe(1)
  })
})

describe('dragon raid routing', () => {
  it('spawns attackers outside the city relative to their raid target', () => {
    const target = { x: 80, z: -40, h: 60, w: 18, d: 16 }
    const spawn = cityRaidSpawnPoint(target, Math.PI, 260, 205)

    expect(spawn.x).toBeCloseTo(-180)
    expect(spawn.z).toBeCloseTo(-40)
    expect(spawn.y).toBe(205)
    expect(Math.hypot(spawn.x, spawn.z)).toBeGreaterThan(180)
  })

  it('stages dragons clear of building footprints and above rooftops', () => {
    const point = raidApproachPoint(
      { x: 120, y: 120, z: 0 },
      { x: 0, z: 0, h: 80, w: 40, d: 30 },
    )

    expect(Math.hypot(point.x, point.z)).toBeGreaterThan(Math.hypot(20, 15) + 25)
    expect(point.y).toBe(120)
  })

  it('uses square footprints for generated city buildings without a depth field', () => {
    const point = raidApproachPoint(
      { x: 120, y: 120, z: 0 },
      { x: 0, z: 0, h: 80, w: 40 },
    )

    expect(Number.isFinite(point.x)).toBe(true)
    expect(Number.isFinite(point.y)).toBe(true)
    expect(Number.isFinite(point.z)).toBe(true)
    expect(Math.hypot(point.x, point.z)).toBeGreaterThan(Math.hypot(20, 20) + 25)
  })

  it('uses the heading to choose a stable approach when centered on a building', () => {
    const point = raidApproachPoint(
      { x: 0, y: 120, z: 0 },
      { x: 0, z: 0, h: 50, w: 20, d: 20 },
      { x: 0, y: 0, z: -1 },
    )

    expect(point.x).toBeCloseTo(0)
    expect(point.z).toBeLessThan(0)
    expect(point.y).toBe(90)
  })
})
