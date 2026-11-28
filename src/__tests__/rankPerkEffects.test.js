import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { useGameStore } from '../store.js'
import { AIRCRAFT } from '../config/aircraft.js'
import { MISSIONS } from '../config/missions.js'

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  }
}

describe('rank perks resolved at sortie start', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    useGameStore.setState({
      selectedAircraft: 0,
      upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 },
      phase: 'hangar',
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('uses base city and airframe HP at CADET', () => {
    useGameStore.setState({ xp: 0 })
    useGameStore.getState().startMission(MISSIONS[0])
    const state = useGameStore.getState()
    expect(state.cityHealth).toBe(MISSIONS[0].cityHealth)
    expect(state.cityMaxHealth).toBe(MISSIONS[0].cityHealth)
    expect(state.planeMaxHealth).toBe(AIRCRAFT[0].health)
    expect(state.planeHealth).toBe(AIRCRAFT[0].health)
  })

  it('adds the COMMANDER city and airframe bonuses', () => {
    useGameStore.setState({ xp: 3000 })
    useGameStore.getState().startMission(MISSIONS[0])
    const state = useGameStore.getState()
    expect(state.cityHealth).toBe(MISSIONS[0].cityHealth + 25)
    expect(state.cityMaxHealth).toBe(MISSIONS[0].cityHealth + 25)
    expect(state.planeMaxHealth).toBe(AIRCRAFT[0].health + 15)
  })

  it('stacks the SENTINEL airframe bonus with COMMANDER and upgrades', () => {
    useGameStore.setState({ xp: 9000, upgrades: { gun: 0, armor: 1, engine: 0, rocket: 0 } })
    useGameStore.getState().startMission(MISSIONS[0])
    expect(useGameStore.getState().planeMaxHealth).toBe(AIRCRAFT[0].health + 25 + 25)
  })

  it('keeps city HP discounted rating math intact at high ranks', () => {
    useGameStore.setState({ xp: 18000 })
    useGameStore.getState().startMission(MISSIONS[0])
    const state = useGameStore.getState()
    expect(state.cityHealth / state.cityMaxHealth).toBe(1)
    expect(state.cityMaxHealth).toBe(MISSIONS[0].cityHealth + 25)
  })
})
