import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { AIRCRAFT } from '../config/aircraft.js'
import { rankPerks } from '../config/pilotRanks.js'
import { MISSIONS } from '../config/missions.js'
import { useGameStore } from '../store.js'
import {
  airframeHp, boostRegen, cruiseKmh, engineSpeedMul,
  gunFireRate, gunPower, rocketCooldown, rocketDamage,
} from '../game/upgradeStats.js'

const ac = AIRCRAFT[0]

describe('hangar preview formulas mirror gameplay', () => {
  it.each([0, 1, 3, 5])('gun damage matches Scene at level %i', (lvl) => {
    expect(gunPower(ac, lvl, 0)).toBeCloseTo(ac.gunDamage * (1 + lvl * 0.3))
    expect(gunPower(ac, lvl, 18000)).toBeCloseTo(ac.gunDamage * (1 + lvl * 0.3) * 1.25)
  })

  it('gun fire rate matches the Scene floor and per-level step', () => {
    expect(gunFireRate(ac, 0)).toBeCloseTo(0.16)
    expect(gunFireRate(ac, 5)).toBeCloseTo(0.11)
    expect(gunFireRate(AIRCRAFT[4], 5)).toBeCloseTo(0.06)
  })

  it('airframe HP matches store at all ranks', () => {
    expect(airframeHp(ac, 0, 0)).toBe(100)
    expect(airframeHp(ac, 5, 0)).toBe(225)
    expect(airframeHp(ac, 5, 3000)).toBe(240)
    expect(airframeHp(ac, 5, 9000)).toBe(250)
    expect(airframeHp(ac, 5, 9000)).toBe(ac.health + 5 * 25 + rankPerks(9000).armorBonus)
  })

  it('engine speed and cruise speed match Plane and the HUD conversion', () => {
    expect(engineSpeedMul(0)).toBe(1)
    expect(engineSpeedMul(5)).toBe(1.4)
    expect(cruiseKmh(ac, 0)).toBe(Math.round(40 * ac.speed * (0.55 + 0.65 * 0.75) * 3.2))
    expect(cruiseKmh(ac, 5)).toBe(Math.round(40 * ac.speed * 1.4 * (0.55 + 0.65 * 0.75) * 3.2))
  })

  it('rocket cooldown and damage match Scene at all ranks', () => {
    expect(rocketCooldown(0, 0)).toBe(12)
    expect(rocketCooldown(5, 0)).toBe(6)
    expect(rocketCooldown(0, 750)).toBeCloseTo(10.2)
    expect(rocketDamage(0, 0)).toBe(5)
    expect(rocketDamage(5, 0)).toBeCloseTo(12.5)
    expect(rocketDamage(5, 13000)).toBeCloseTo(14.375)
  })

  it('boost regen matches Plane with the LEGEND perk', () => {
    expect(boostRegen(0, 0)).toBe(14)
    expect(boostRegen(5, 0)).toBe(29)
    expect(boostRegen(5, 6000)).toBeCloseTo(36.25)
  })
})

describe('rocket cooldown state', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', {
      getItem: () => null, setItem: () => {}, removeItem: () => {},
    })
    useGameStore.setState({
      selectedAircraft: 0,
      upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 },
      xp: 0, phase: 'hangar',
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts a sortie with the true upgraded cooldown for the HUD bar', () => {
    useGameStore.setState({ upgrades: { gun: 0, armor: 0, engine: 0, rocket: 3 } })
    useGameStore.getState().startMission(MISSIONS[0])
    expect(useGameStore.getState().rocketCdMax).toBeCloseTo(rocketCooldown(3, 0))
  })
})
