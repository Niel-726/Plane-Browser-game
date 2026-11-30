import { describe, expect, it } from 'vitest'
import { advanceCombatZone, COMBAT_ZONE } from '../game/combatZone.js'

describe('combat-zone grace', () => {
  it('holds grace through the whole inbound approach band', () => {
    for (const dist of [681, 650, 620, 600, 581]) {
      const zone = advanceCombatZone(dist, true)
      expect(zone.approachGrace).toBe(true)
      expect(zone.outOfBounds).toBe(false)
    }
  })

  it('drops grace only once inside the warning ring', () => {
    expect(advanceCombatZone(580, true)).toEqual({ approachGrace: false, outOfBounds: false })
    expect(advanceCombatZone(579, true)).toEqual({ approachGrace: false, outOfBounds: false })
  })

  it('warns again after grace is spent', () => {
    expect(advanceCombatZone(600, false).outOfBounds).toBe(true)
    expect(advanceCombatZone(700, false).outOfBounds).toBe(true)
    expect(COMBAT_ZONE.hardRadius).toBe(650)
  })
})
