import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { migrateV1toV2, loadSave, SAVE_VERSION } from '../store.js'

const KEY = 'protectCitySave_v1'
const BACKUP = 'protectCitySave_backup'

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
    _data: data,
  }
}

describe('save schema v2 migration', () => {
  let storage
  beforeEach(() => {
    storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is version 2', () => expect(SAVE_VERSION).toBe(2))

  it('preserves all v1 fields with identical values', () => {
    const v1 = {
      version: 1,
      coins: 1234, xp: 567, unlocked: 9,
      ratings: { 1: 3, 5: 2 },
      aircraftUnlocked: 3, purchasedAircraft: [0, 1], selectedAircraft: 1,
      upgradesByAircraft: { 1: { gun: 2, armor: 1, engine: 0, rocket: 3 } },
      difficulty: 'Ace', endlessUnlocked: true,
      career: { kills: 42, sorties: 7, deaths: 2 },
    }
    const v2 = migrateV1toV2(v1)
    expect(v2.coins).toBe(1234)
    expect(v2.xp).toBe(567)
    expect(v2.unlocked).toBe(9)
    expect(v2.ratings).toEqual({ 1: 3, 5: 2 })
    expect(v2.aircraftUnlocked).toBe(3)
    expect(v2.purchasedAircraft).toEqual([0, 1])
    expect(v2.selectedAircraft).toBe(1)
    expect(v2.upgradesByAircraft[1]).toEqual({ gun: 2, armor: 1, engine: 0, rocket: 3 })
    expect(v2.difficulty).toBe('Ace')
    expect(v2.endlessUnlocked).toBe(true)
    expect(v2.career).toEqual({ kills: 42, sorties: 7, deaths: 2 })
  })

  it('moves legacy shared upgrades onto the selected aircraft', () => {
    const v2 = migrateV1toV2({
      version: 1, selectedAircraft: 2,
      upgrades: { gun: 3, armor: 2, engine: 1, rocket: 0 },
    })
    expect(v2.upgradesByAircraft[2].gun).toBe(3)
    expect(v2.upgrades.gun).toBe(3)
  })

  it('preserves unknown fields in extra', () => {
    const v2 = migrateV1toV2({ version: 1, coins: 10, futureFeature: { a: 1 } })
    expect(v2.extra.futureFeature).toEqual({ a: 1 })
  })

  it('sanitizes invalid values instead of losing the save', () => {
    const v2 = migrateV1toV2({
      version: 1, coins: 'abc', unlocked: 999,
      purchasedAircraft: [-1, 0, 99], ratings: { 3: 99 },
      upgradesByAircraft: { 0: { gun: 99, armor: -2 } },
    })
    expect(v2.coins).toBe(0)
    expect(v2.unlocked).toBe(15)
    expect(v2.purchasedAircraft).toEqual([0])
    expect(v2.ratings[3]).toBe(3)
    expect(v2.upgradesByAircraft[0].gun).toBe(5)
    expect(v2.upgradesByAircraft[0].armor).toBe(0)
  })

  it('infers v1 for a versionless payload and never resets progress', () => {
    storage.setItem(KEY, JSON.stringify({ coins: 777, unlocked: 4 }))
    const loaded = loadSave()
    expect(loaded.coins).toBe(777)
    expect(loaded.unlocked).toBe(4)
    expect(loaded.saveError).toBe(null)
  })

  it('backs up and flags a future-version save without overwriting it', () => {
    const raw = JSON.stringify({ schemaVersion: 99, coins: 9999 })
    storage.setItem(KEY, raw)
    const loaded = loadSave()
    expect(loaded.saveError).toBe('future')
    expect(storage.getItem(BACKUP)).toBe(raw)
    expect(storage.getItem(KEY)).toBe(raw)
  })

  it('backs up and flags corrupt JSON', () => {
    storage.setItem(KEY, '{not json')
    const loaded = loadSave()
    expect(loaded.saveError).toBe('corrupt')
    expect(storage.getItem(BACKUP)).toBe('{not json')
  })

  it('round-trips v1 to v2 and back without losing progress', () => {
    const raw = JSON.stringify({ version: 1, coins: 321, unlocked: 6, upgrades: { gun: 2, armor: 0, engine: 0, rocket: 0 }, selectedAircraft: 0 })
    storage.setItem(KEY, raw)
    const first = loadSave()
    expect(first.coins).toBe(321)
    storage.clear()
    // Persist a v2-formatted record the way the store does.
    storage.setItem(KEY, JSON.stringify({ schemaVersion: SAVE_VERSION, coins: first.coins, unlocked: first.unlocked, upgradesByAircraft: first.upgradesByAircraft, selectedAircraft: first.selectedAircraft }))
    const second = loadSave()
    expect(second.coins).toBe(321)
    expect(second.unlocked).toBe(6)
    expect(second.upgradesByAircraft[0].gun).toBe(2)
  })
})
