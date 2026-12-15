import { afterEach, describe, expect, it, vi } from 'vitest'
import { AUTO_ROTATE, FIXED_VIEW, FRONT_YAW, isAutoRotate, noseFacingScore } from '../game/hangarView.js'
import { useGameStore } from '../store.js'

afterEach(() => vi.unstubAllGlobals())

describe('hangar preview view modes', () => {
  it('starts each newly previewed plane nose-first, not tail-first', () => {
    expect(noseFacingScore(FRONT_YAW)).toBeGreaterThan(0.8)
    expect(noseFacingScore(0.55)).toBeLessThan(0)
  })

  it('auto-rotates only in auto mode', () => {
    expect(isAutoRotate(AUTO_ROTATE)).toBe(true)
    expect(isAutoRotate(FIXED_VIEW)).toBe(false)
    expect(isAutoRotate(undefined)).toBe(true)
  })
})

describe('hangar view setting', () => {
  it('defaults to auto rotate', () => {
    expect(useGameStore.getState().hangarView).toBe(AUTO_ROTATE)
  })

  it('toggles between fixed and auto and rejects invalid values', () => {
    const set = useGameStore.getState().setHangarView
    set(FIXED_VIEW)
    expect(useGameStore.getState().hangarView).toBe(FIXED_VIEW)
    set(AUTO_ROTATE)
    expect(useGameStore.getState().hangarView).toBe(AUTO_ROTATE)
    set('nonsense')
    expect(useGameStore.getState().hangarView).toBe(AUTO_ROTATE)
  })

  it('persists the mode to localStorage', () => {
    const values = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
    })
    useGameStore.getState().setHangarView(FIXED_VIEW)
    expect(values.get('ddHangarView')).toBe('fixed')
  })
})

describe('field of view setting', () => {
  it('clamps to 50–90 and persists to localStorage', () => {
    const values = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, v),
    })
    const setFov = useGameStore.getState().setFov
    setFov(70)
    expect(useGameStore.getState().fov).toBe(70)
    expect(values.get('ddFov')).toBe('70')
    setFov(200)
    expect(useGameStore.getState().fov).toBe(90)
    setFov('nonsense')
    expect(useGameStore.getState().fov).toBe(62)
  })
})
