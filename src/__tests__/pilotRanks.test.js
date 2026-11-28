import { beforeEach, describe, expect, it } from 'vitest'
import { ENDLESS_XP_CAP, RANKS, formatPerks, pilotRank, rankPerks } from '../config/pilotRanks.js'
import { migrateV1toV2, useGameStore } from '../store.js'
import { MISSIONS } from '../config/missions.js'

describe('pilot rank thresholds', () => {
  it.each([
    [0, 'CADET'],
    [249, 'CADET'],
    [250, 'PILOT'],
    [749, 'PILOT'],
    [750, 'FLIGHT LEAD'],
    [1500, 'ACE'],
    [3000, 'COMMANDER'],
    [6000, 'LEGEND'],
    [9000, 'SENTINEL'],
    [13000, 'VANGUARD'],
    [18000, 'WARDEN'],
    [99999, 'WARDEN'],
  ])('maps %i XP to %s', (xp, name) => {
    expect(pilotRank(xp).name).toBe(name)
  })

  it('handles invalid or negative XP without throwing', () => {
    expect(pilotRank(-50).name).toBe('CADET')
    expect(pilotRank('nope').name).toBe('CADET')
    expect(pilotRank(undefined).name).toBe('CADET')
  })

  it('reports progress toward the next rank', () => {
    const rank = pilotRank(500)
    expect(rank.next).toBe('FLIGHT LEAD')
    expect(rank.toGo).toBe(250)
    expect(rank.pct).toBeGreaterThan(0)
    expect(pilotRank(6000).next).toBe('SENTINEL')
    expect(pilotRank(18000).next).toBe('MAX RANK')
  })
})

describe('cumulative rank perks', () => {
  it('grants nothing at CADET', () => {
    expect(rankPerks(0)).toEqual({})
  })

  it('keeps lower perks when a higher rank is reached', () => {
    const perks = rankPerks(3000)
    expect(perks.creditBonus).toBe(0.10)
    expect(perks.rocketSpeed).toBe(0.15)
    expect(perks.gunBonus).toBe(0.10)
    expect(perks.armorBonus).toBe(15)
    expect(perks.cityBonus).toBe(25)
    expect(perks.boostBonus).toBeUndefined()
  })

  it('adds perks owned by multiple ranks instead of overwriting them', () => {
    expect(rankPerks(6000).gunBonus).toBeCloseTo(0.25)
    expect(rankPerks(9000).armorBonus).toBe(25)
    expect(rankPerks(9000).gunBonus).toBeCloseTo(0.25)
  })

  it('formats cumulative perks for the hangar ladder', () => {
    expect(formatPerks(rankPerks(0))).toBe('')
    expect(formatPerks(rankPerks(250))).toBe('+10% CR')
    const total = formatPerks(rankPerks(18000))
    expect(total).toContain('+25% GUN')
    expect(total).toContain('+25 HP')
    expect(total).toContain('+25 CITY')
    expect(total).toContain('−15% FIRE')
    expect(formatPerks({ futurePerk: 1 })).toBe('')
  })

  it('grants the full perk set at the final rank', () => {
    const perks = rankPerks(18000)
    expect(perks).toMatchObject({
      creditBonus: 0.10, rocketSpeed: 0.15, gunBonus: 0.25,
      armorBonus: 25, cityBonus: 25, boostBonus: 0.25,
      coolBonus: 0.20, rocketDamage: 0.15, drainResist: 0.15,
    })
    expect(RANKS.flatMap((r) => Object.keys(r.perks)).every((key) => key in perks)).toBe(true)
  })
})

describe('XP and credit faucets', () => {
  beforeEach(() => {
    useGameStore.setState({
      coins: 0, xp: 0, runCoins: 0, runXp: 0,
      isEndless: false, selectedAircraft: 0,
      upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 },
    })
  })

  it('keeps XP 1:1 with credits during the campaign', () => {
    useGameStore.getState().earnCoins(25)
    expect(useGameStore.getState().coins).toBe(25)
    expect(useGameStore.getState().xp).toBe(25)
  })

  it('applies the PILOT credit bonus to both credits and XP', () => {
    useGameStore.setState({ xp: 250 })
    useGameStore.getState().earnCoins(100)
    expect(useGameStore.getState().coins).toBe(110)
    expect(useGameStore.getState().xp).toBe(360)
  })

  it('caps endless XP per run but leaves credits uncapped', () => {
    useGameStore.setState({ isEndless: true })
    const earn = useGameStore.getState().earnCoins
    earn(300)
    earn(300)
    earn(300)
    const state = useGameStore.getState()
    // First payout reaches PILOT rank (250 XP), so later payouts earn the
    // +10% credit bonus. Credits stay uncapped; only XP stops at the cap.
    expect(state.coins).toBe(960)
    expect(state.xp).toBe(ENDLESS_XP_CAP)
    expect(state.runXp).toBe(ENDLESS_XP_CAP)
  })

  it('resets the endless XP budget on a new sortie', () => {
    useGameStore.setState({ isEndless: true, runXp: ENDLESS_XP_CAP })
    useGameStore.getState().startMission(MISSIONS[0], true)
    expect(useGameStore.getState().runXp).toBe(0)
  })

  it('adds the COMMANDER armor perk to plane health and never below zero', () => {
    useGameStore.setState({ xp: 3000 })
    useGameStore.getState().startMission(MISSIONS[0])
    expect(useGameStore.getState().planeMaxHealth).toBe(100 + 15)
    expect(useGameStore.getState().planeHealth).toBe(115)
  })
})

describe('save compatibility', () => {
  it('preserves earned XP through v1 -> v2 migration', () => {
    const migrated = migrateV1toV2({ xp: 1234, coins: 50, unlocked: 3 })
    expect(migrated.xp).toBe(1234)
    expect(migrated.coins).toBe(50)
  })

  it('does not require a new save field for rank perks', () => {
    const migrated = migrateV1toV2({ xp: 6000 })
    expect(rankPerks(migrated.xp).boostBonus).toBe(0.25)
  })
})
