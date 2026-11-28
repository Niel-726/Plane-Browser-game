import { beforeEach, describe, expect, it, afterEach, vi } from 'vitest'
import { isCampaignComplete, loadSave, useGameStore } from '../store.js'
import { MISSIONS } from '../config/missions.js'

const KEY = 'protectCitySave_v1'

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

function ratingsFor(count) {
  const ratings = {}
  for (const m of MISSIONS.slice(0, count)) ratings[m.id] = 3
  return ratings
}

describe('campaign completion', () => {
  it('requires a rating for every mission', () => {
    expect(isCampaignComplete({ ratings: ratingsFor(15) })).toBe(true)
    expect(isCampaignComplete({ ratings: ratingsFor(14) })).toBe(false)
    expect(isCampaignComplete({ ratings: { 1: 0, 2: 1 } })).toBe(false)
    expect(isCampaignComplete({})).toBe(false)
  })

  it('ignores a high unlock counter without completed missions', () => {
    expect(isCampaignComplete({ unlocked: 15, ratings: {} })).toBe(false)
  })
})

describe('retroactive endless unlock on load', () => {
  let storage
  beforeEach(() => { storage = memoryStorage(); vi.stubGlobal('localStorage', storage) })
  afterEach(() => vi.unstubAllGlobals())

  it('unlocks and persists for a save that cleared the whole campaign', () => {
    storage.setItem(KEY, JSON.stringify({
      schemaVersion: 2, unlocked: 15, ratings: ratingsFor(15), endlessUnlocked: false,
    }))
    const loaded = loadSave()
    expect(loaded.endlessUnlocked).toBe(true)
    expect(JSON.parse(storage.getItem(KEY)).endlessUnlocked).toBe(true)
  })

  it('also unlocks a versionless legacy save with full ratings', () => {
    storage.setItem(KEY, JSON.stringify({ ratings: ratingsFor(15), unlocked: 15 }))
    expect(loadSave().endlessUnlocked).toBe(true)
  })

  it('leaves partial campaigns locked', () => {
    storage.setItem(KEY, JSON.stringify({
      schemaVersion: 2, unlocked: 15, ratings: ratingsFor(14), endlessUnlocked: false,
    }))
    expect(loadSave().endlessUnlocked).toBe(false)
  })

  it('never re-locks a save that already has the flag', () => {
    storage.setItem(KEY, JSON.stringify({
      schemaVersion: 2, unlocked: 1, ratings: {}, endlessUnlocked: true,
    }))
    expect(loadSave().endlessUnlocked).toBe(true)
  })
})

describe('victory unlock and endless gating', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    useGameStore.setState({
      phase: 'playing', isEndless: false, endlessUnlocked: false,
      currentMission: MISSIONS[14], ratings: ratingsFor(14), unlocked: 14,
      cityHealth: 100, cityMaxHealth: 100, planeHealth: 100, planeMaxHealth: 100,
      runCoins: 0, coins: 0, xp: 0,
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('unlocks endless after the final mission win', () => {
    useGameStore.getState().victory()
    const state = useGameStore.getState()
    expect(state.endlessUnlocked).toBe(true)
    expect(state.unlocked).toBe(15)
    expect(state.ratings[15]).toBeGreaterThan(0)
  })

  it('does not unlock on an earlier mission win', () => {
    useGameStore.setState({ currentMission: MISSIONS[13], unlocked: 13, ratings: ratingsFor(13) })
    useGameStore.getState().victory()
    expect(useGameStore.getState().endlessUnlocked).toBe(false)
  })

  it('keeps the unlock once earned', () => {
    useGameStore.setState({ endlessUnlocked: true })
    useGameStore.getState().victory()
    expect(useGameStore.getState().endlessUnlocked).toBe(true)
  })

  it('gates startEndless on the unlock flag', () => {
    useGameStore.setState({ phase: 'hangar', currentMission: null, endlessUnlocked: false })
    useGameStore.getState().startEndless()
    expect(useGameStore.getState().phase).toBe('hangar')
    expect(useGameStore.getState().currentMission).toBe(null)

    useGameStore.setState({ endlessUnlocked: true })
    useGameStore.getState().startEndless()
    const state = useGameStore.getState()
    expect(state.phase).toBe('playing')
    expect(state.isEndless).toBe(true)
    expect(state.currentMission.id).toBe(99)
  })
})
