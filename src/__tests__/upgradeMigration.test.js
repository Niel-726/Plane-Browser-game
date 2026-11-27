import { beforeAll, describe, expect, it, vi } from 'vitest'

const SAVE_KEY = 'protectCitySave_v1'

// The store reads localStorage once at creation, so each case seeds it and
// re-imports a fresh module registry (node env has no localStorage).
function stubLocalStorage() {
  const data = new Map()
  globalThis.localStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  }
  return data
}

async function freshStore(save) {
  const data = stubLocalStorage()
  if (save !== undefined) data.set(SAVE_KEY, JSON.stringify(save))
  vi.resetModules()
  return import('../store.js')
}

describe('shared upgrade migration', () => {
  beforeAll(() => { stubLocalStorage() })

  it('moves legacy shared upgrades onto the selected aircraft', async () => {
    const { useGameStore } = await freshStore({ version: 1, coins: 50, upgrades: { gun: 2, armor: 1 } })
    const s = useGameStore.getState()
    expect(s.upgrades).toEqual({ gun: 2, armor: 1, engine: 0, rocket: 0 })
    expect(s.upgradesByAircraft[0]).toEqual({ gun: 2, armor: 1, engine: 0, rocket: 0 })
    expect(s.upgradesByAircraft[1]).toBeUndefined()
  })

  it('keeps existing per-aircraft levels over the legacy shared set', async () => {
    const { useGameStore } = await freshStore({
      version: 1, coins: 50, selectedAircraft: 1, purchasedAircraft: [0, 1],
      upgrades: { gun: 3 }, upgradesByAircraft: { 1: { armor: 2 } },
    })
    const s = useGameStore.getState()
    expect(s.upgrades).toEqual({ gun: 0, armor: 2, engine: 0, rocket: 0 })
    expect(s.upgradesByAircraft[1]).toEqual({ gun: 0, armor: 2, engine: 0, rocket: 0 })
    expect(s.upgradesByAircraft[0]).toBeUndefined()
  })

  it('clamps out-of-range ids and levels from tampered saves', async () => {
    const { useGameStore } = await freshStore({
      version: 1, upgradesByAircraft: { 7: { gun: 5 }, 0: { gun: 99, armor: -3 } },
    })
    const s = useGameStore.getState()
    expect(s.upgradesByAircraft[7]).toBeUndefined()
    expect(s.upgradesByAircraft[0]).toEqual({ gun: 5, armor: 0, engine: 0, rocket: 0 })
    expect(s.upgrades).toEqual({ gun: 5, armor: 0, engine: 0, rocket: 0 })
  })
})
