import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGameStore, hexToHsl } from '../store.js'

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  }
}

describe('crosshair color persistence', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))
  afterEach(() => vi.unstubAllGlobals())

  it('converts preset hex to HSL for the sliders', () => {
    expect(hexToHsl('#FF0000')).toEqual({ h: 0, s: 100, l: 50 })
    expect(hexToHsl('#FFFFFF')).toEqual({ h: 0, s: 0, l: 100 })
    expect(hexToHsl('#22C55E').h).toBeGreaterThan(100)
  })

  it('a preset writes all four localStorage keys, not just the hex', () => {
    useGameStore.getState().setCrosshairColor('#FF0000')
    expect(localStorage.getItem('ddCrosshairColor')).toBe('#ff0000')
    expect(localStorage.getItem('ddCrosshairColorH')).toBe('0')
    expect(localStorage.getItem('ddCrosshairColorS')).toBe('100')
    expect(localStorage.getItem('ddCrosshairColorL')).toBe('50')
  })

  it('slider changes persist the derived hex so the next launch keeps the color', () => {
    const store = useGameStore.getState()
    store.setCrosshairColor('#FF0000')
    store.setCrosshairColorH(120)
    const next = useGameStore.getState()
    expect(next.crosshairColor).toBe(next.hslToHex(120, 100, 50))
    expect(localStorage.getItem('ddCrosshairColor')).toBe(next.crosshairColor)
    expect(localStorage.getItem('ddCrosshairColor')).not.toBe('#ffffff')
  })

  it('setCrosshairHsl keeps the stored HSL and hex in sync', () => {
    useGameStore.getState().setCrosshairHsl(210, 80, 60)
    const s = useGameStore.getState()
    expect(s.crosshairColorH).toBe(210)
    expect(s.crosshairColorS).toBe(80)
    expect(s.crosshairColorL).toBe(60)
    expect(localStorage.getItem('ddCrosshairColor')).toBe(s.hslToHex(210, 80, 60))
  })
})
