import { describe, it, expect } from 'vitest'
import {
  mulberry32, calcDragonHp, regionConfig, aabbHit, sphereHit,
  dragonHitRadius, dragonDamageMultiplier, killPayout,
  planeHitDamage, missionStars, endlessWaveModifier, ENDLESS_WAVE_SIZE,
} from '../game/balance.js'
import { difficultyMods, bossForMission, weatherForMission, regionOf } from '../config/aircraft.js'
import { MISSIONS } from '../config/missions.js'
import { fireDrainPerSecond } from '../game/fire.js'

describe('seeded RNG', () => {
  it('is deterministic for same seed', () => {
    const a = mulberry32(42), b = mulberry32(42)
    expect(Array.from({ length: 5 }, () => a())).toEqual(Array.from({ length: 5 }, () => b()))
  })
  it('differs for different seeds', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)())
  })
})

describe('dragon HP (TTK targets)', () => {
  it('M1 scout ~30 HP, not 3 bullets', () => {
    const hp = calcDragonHp({ mission: MISSIONS[0], variant: 'dragon', isBoss: false })
    expect(hp).toBeGreaterThanOrEqual(28)
    expect(hp).toBeLessThanOrEqual(36)
  })
  it('bosses are tanks', () => {
    const hp = calcDragonHp({ mission: MISSIONS[14], variant: 'serpent', isBoss: true })
    expect(hp).toBeGreaterThan(200)
  })
  it('only the Dragon King gets the explicit finale HP budget', () => {
    const king = calcDragonHp({ mission: MISSIONS[14], variant: 'serpent', isBoss: true })
    expect(king).toBe(MISSIONS[14].bossHealth)
    expect(calcDragonHp({ mission: MISSIONS[4], variant: 'serpent', isBoss: true })).toBeLessThan(300)
    expect(calcDragonHp({ mission: MISSIONS[9], variant: 'serpent', isBoss: true })).toBeLessThan(300)
  })
  it('difficulty still scales the finale budget', () => {
    const base = calcDragonHp({ mission: MISSIONS[14], variant: 'serpent', isBoss: true })
    expect(calcDragonHp({ mission: MISSIONS[14], variant: 'serpent', isBoss: true, healthMul: 0.8 })).toBe(Math.round(base * 0.8))
    expect(calcDragonHp({ mission: MISSIONS[14], variant: 'serpent', isBoss: true, healthMul: 1.3 })).toBe(Math.round(base * 1.3))
  })
  it('drakes tankier than wyverns', () => {
    const m = MISSIONS[0]
    expect(calcDragonHp({ mission: m, variant: 'drake', isBoss: false })).toBeGreaterThan(calcDragonHp({ mission: m, variant: 'wyvern', isBoss: false }))
  })
})

describe('regions & bosses', () => {
  it('15 missions, 3 regions', () => {
    expect(MISSIONS).toHaveLength(15)
    expect(regionOf(1)).toBe('The Golden Storm')
    expect(regionOf(10)).toBe('Frozen Sky')
    expect(regionOf(15)).toBe('Ashen Inferno')
  })
  it('bosses on 5/10/15 with distinct weather', () => {
    expect(bossForMission(5).name).toBe('Ancient Serpent')
    expect(bossForMission(10).name).toBe('Frost Warden')
    expect(bossForMission(15).name).toBe('Ash Emperor')
    expect(weatherForMission(1).type).toBe('storm')
    expect(weatherForMission(8).type).toBe('blizzard')
    expect(weatherForMission(14).type).toBe('ash')
  })
  it('per-mission city configs differ', () => {
    expect(regionConfig(1).seed).not.toBe(regionConfig(2).seed)
    expect(regionConfig(1).colors).not.toEqual(regionConfig(8).colors)
    expect(new Set(MISSIONS.map((mission) => regionConfig(mission.id).layout)).size).toBe(MISSIONS.length)
  })
})

describe('difficulty & collision', () => {
  it('Ace is faster/tankier than Rookie', () => {
    expect(difficultyMods('Ace').speed).toBeGreaterThan(difficultyMods('Rookie').speed)
    expect(difficultyMods('Ace').health).toBeGreaterThan(difficultyMods('Rookie').health)
  })
  it('AABB hit works', () => {
    expect(aabbHit({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }, 2)).toBe(true)
    expect(aabbHit({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 2)).toBe(false)
  })
  it('sphere hit detects proximity within radius', () => {
    expect(sphereHit({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }, 6)).toBe(true)
    expect(sphereHit({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }, 4)).toBe(false)
  })
  it('dragon hit radius scales with size, boss, difficulty gun radius, and rockets', () => {
    const base = dragonHitRadius({ scale: 2, isBoss: false, isRocket: false, gunRadius: 1 })
    expect(dragonHitRadius({ scale: 4, isBoss: false, isRocket: false, gunRadius: 1 })).toBeGreaterThan(base)
    expect(dragonHitRadius({ scale: 2, isBoss: true, isRocket: false, gunRadius: 1 })).toBeGreaterThan(base)
    expect(dragonHitRadius({ scale: 2, isBoss: false, isRocket: true, gunRadius: 1 })).toBeGreaterThan(base)
    expect(dragonHitRadius({ scale: 2, isBoss: false, isRocket: false, gunRadius: 1.5 })).toBeGreaterThan(base)
  })
  it('the Dragon King hitbox is tighter than an ordinary boss but rockets still help', () => {
    const king = dragonHitRadius({ scale: 5.6, isBoss: true, isFinalBoss: true })
    const boss = dragonHitRadius({ scale: 5.6, isBoss: true })
    expect(king).toBeLessThan(boss)
    expect(dragonHitRadius({ scale: 5.6, isBoss: true, isFinalBoss: true, isRocket: true })).toBeGreaterThan(king)
  })
})

describe('boss gun armour', () => {
  it('drakes halve gun damage but rockets ignore plating', () => {
    expect(dragonDamageMultiplier({ variant: 'drake' })).toBe(0.5)
    expect(dragonDamageMultiplier({ variant: 'drake', isRocket: true })).toBe(1)
  })
  it('the Dragon King resists guns more, rockets bypass it', () => {
    expect(dragonDamageMultiplier({ variant: 'serpent', isFinalBoss: true })).toBe(0.65)
    expect(dragonDamageMultiplier({ variant: 'serpent', isFinalBoss: true, isRocket: true })).toBe(1)
    expect(dragonDamageMultiplier({ variant: 'serpent' })).toBe(1)
  })
})

describe('kill payout', () => {
  it('pays the bounty only for the single finale boss', () => {
    expect(killPayout({ isFinalBoss: true })).toBe(200)
    expect(killPayout({ isBoss: true })).toBe(25)
    expect(killPayout({})).toBe(25)
  })
  it('applies difficulty multiplier and endless decay', () => {
    expect(killPayout({ coinMul: 1.6 })).toBe(40)
    expect(killPayout({ isFinalBoss: true, coinMul: 1.6, decay: 0.5 })).toBe(160)
  })
})

describe('swarm vs finale tuning', () => {
  it('M13 stays a swarm but has a killable HP budget', () => {
    expect(MISSIONS[12].dragonCount).toBe(22)
    const perDragon = calcDragonHp({ mission: MISSIONS[12], variant: 'dragon' })
    expect(perDragon * MISSIONS[12].dragonCount).toBeLessThan(2100)
    // 120 HP gives 35s of two-fire drain — longer than the 34s perfect clear.
    expect(MISSIONS[12].cityHealth).toBe(120)
  })
  it('M14 survives more than fifteen seconds of two grown fires on Veteran', () => {
    const drain = fireDrainPerSecond([
      { burnTimer: 6, burnMax: 9 }, { burnTimer: 6, burnMax: 9 },
    ], 1)
    expect(MISSIONS[13].cityHealth / drain).toBeGreaterThan(15)
  })
  it('Ace no longer stacks a 43s spawn window with a 16s city clock', () => {
    const ace = difficultyMods('Ace')
    expect(ace.spawnMul).toBe(0.8)
    expect(ace.cityDrain).toBe(1.4)
  })
})

describe('airframe threat', () => {
  it('a committed breath hit is a real cost on every difficulty', () => {
    expect(planeHitDamage('Rookie')).toBeLessThan(planeHitDamage('Veteran'))
    expect(planeHitDamage('Veteran')).toBe(12)
    expect(planeHitDamage('Ace')).toBeGreaterThan(planeHitDamage('Veteran'))
    expect(planeHitDamage('Ace')).toBeLessThan(20)
  })
})

describe('mission stars and par time', () => {
  it('keeps the health thresholds and adds the par check to 3-star runs', () => {
    expect(missionStars({ cityPct: 1, planePct: 1, elapsed: 60, parTime: 60 })).toBe(3)
    expect(missionStars({ cityPct: 1, planePct: 1, elapsed: 61, parTime: 60 })).toBe(2)
    // Without a recorded time (legacy/test calls) the par check is skipped.
    expect(missionStars({ cityPct: 1, planePct: 1 })).toBe(3)
    expect(missionStars({ cityPct: 0.5, planePct: 1, elapsed: 1, parTime: 60 })).toBe(2)
    expect(missionStars({ cityPct: 0.2, planePct: 1 })).toBe(1)
    // The advertised timeLimit actually gates a star, so it is no longer dead.
    expect(MISSIONS[0].timeLimit).toBe(45)
  })
})

describe('endless wave variety', () => {
  it('switches a behaviour knob every wave of 8 spawns', () => {
    expect(endlessWaveModifier(0)).toBe('raid-surge')
    expect(endlessWaveModifier(ENDLESS_WAVE_SIZE - 1)).toBe('raid-surge')
    expect(endlessWaveModifier(ENDLESS_WAVE_SIZE)).toBe('hunt-pack')
    expect(endlessWaveModifier(ENDLESS_WAVE_SIZE * 2)).toBe('firestorm')
    expect(endlessWaveModifier(ENDLESS_WAVE_SIZE * 3)).toBe('raid-surge')
    // Campaign missions are untouched.
    expect(endlessWaveModifier(40, false)).toBe('none')
  })
})
