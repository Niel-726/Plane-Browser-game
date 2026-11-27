import { describe, it, expect } from 'vitest'
import { hudLoad, hudPriorityState } from '../game/hudPriority.js'

describe('HUD Priority Ladder', () => {
  it('shows everything when the fight is calm', () => {
    const s = hudPriorityState({ threatCount: 1, burningCount: 0, planeHealth: 100, planeMaxHealth: 100 })
    expect(s.load).toBe(1)
    expect(s.collapseTier3).toBe(false)
    expect(s.dimTier2).toBe(false)
  })

  it('dims tier 2 at load 3', () => {
    const s = hudPriorityState({ threatCount: 3, planeHealth: 100, planeMaxHealth: 100 })
    expect(s.load).toBe(3)
    expect(s.dimTier2).toBe(true)
    expect(s.collapseTier3).toBe(false)
  })

  it('collapses tier 3 at load 4', () => {
    const s = hudPriorityState({ threatCount: 4, planeHealth: 100, planeMaxHealth: 100 })
    expect(s.collapseTier3).toBe(true)
  })

  it('counts burning rooftops at half weight', () => {
    expect(hudLoad({ burningCount: 4 })).toBe(2)
  })

  it('adds critical-health load below 30%', () => {
    const s = hudPriorityState({ planeHealth: 29, planeMaxHealth: 100 })
    expect(s.load).toBe(2)
    expect(hudLoad({ planeHealth: 30, planeMaxHealth: 100 })).toBe(0)
  })

  it('tier 1 signals are never gated by these flags', () => {
    const s = hudPriorityState({ threatCount: 20, burningCount: 20, planeHealth: 1, planeMaxHealth: 100 })
    expect(s.collapseTier3).toBe(true)
    // The ladder only controls tier 2/3; reticle and telegraphs remain separate.
    expect(Object.keys(s).sort()).toEqual(['collapseTier3', 'dimTier2', 'load'])
  })
})
