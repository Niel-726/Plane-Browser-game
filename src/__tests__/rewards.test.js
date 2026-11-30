import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGameStore } from '../store.js'
import { MISSIONS } from '../config/missions.js'

const KEY = 'protectCitySave_v1'

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  }
}

describe('replay reward tuning', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    useGameStore.setState({
      phase: 'hangar', isEndless: false, runRepeat: false, runXp: 0,
      coins: 0, xp: 0, ratings: {}, currentMission: null,
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('pays full credits and XP on a first clear', () => {
    useGameStore.getState().earnCoins(25)
    const s = useGameStore.getState()
    expect(s.coins).toBe(25)
    expect(s.xp).toBe(25)
  })

  it('pays half credits and quarter XP on a replay', () => {
    useGameStore.setState({ runRepeat: true })
    useGameStore.getState().earnCoins(100)
    const s = useGameStore.getState()
    expect(s.coins).toBe(50)
    expect(s.xp).toBe(25)
  })

  it('derives the replay flag from saved ratings at launch', () => {
    useGameStore.setState({ ratings: { 1: 3 } })
    useGameStore.getState().startMission(MISSIONS[0])
    expect(useGameStore.getState().runRepeat).toBe(true)

    useGameStore.setState({ ratings: {} })
    useGameStore.getState().startMission(MISSIONS[0])
    expect(useGameStore.getState().runRepeat).toBe(false)
  })

  it('pays the victory bonus only on a first clear', () => {
    useGameStore.setState({ phase: 'playing', currentMission: MISSIONS[0], runRepeat: false })
    useGameStore.getState().victory()
    expect(useGameStore.getState().coins).toBe(120)
    expect(useGameStore.getState().xp).toBe(100)

    useGameStore.setState({
      phase: 'playing', currentMission: MISSIONS[0], runRepeat: true,
      ratings: { 1: 3 }, coins: 0, xp: 0,
    })
    useGameStore.getState().victory()
    expect(useGameStore.getState().coins).toBe(20)
    expect(useGameStore.getState().xp).toBe(0)
  })

  it('keeps endless credits uncapped while capping its XP', () => {
    useGameStore.setState({ isEndless: true, runXp: 480, runRepeat: false })
    useGameStore.getState().earnCoins(100)
    const s = useGameStore.getState()
    expect(s.coins).toBe(100)
    expect(s.xp).toBe(20)
  })

  it('does not persist the session-only replay flag', () => {
    useGameStore.setState({ runRepeat: true })
    useGameStore.getState().earnCoins(10)
    expect(JSON.parse(localStorage.getItem(KEY)).runRepeat).toBeUndefined()
  })
})
