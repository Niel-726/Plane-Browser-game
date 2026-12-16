import { describe, it, expect } from 'vitest'
import {
  staggerDragon,
  resolveStagger,
  STAGGER_HIT_TIME,
  STAGGER_BURST_CAP,
  chooseIdleMode,
  raidCooldownAfterRaid,
  shouldCommitSwoop,
  HUNT_CHANCE,
  HUNT_RANGE,
  RAID_COOLDOWN_MIN,
  RAID_COOLDOWN_MAX,
  SWOOP_COMMIT_TIME,
  SWOOP_RANGE,
} from '../game/dragonBehaviour.js'
import { pickRoamWaypoint } from '../game/dragonRouting.js'
import { mapConfig, rotateAroundCity, rotateToWorld, avenueSegment, MAP_ISLAND_RADIUS, MAP_APPROACH_DISTANCE } from '../game/balance.js'
import { MISSIONS } from '../config/missions.js'

describe('dragon idle behaviour', () => {
  it('hunts the plane only when close, non-boss, and the roll wins', () => {
    expect(chooseIdleMode({ planeDistance: 200, roll: 0.1 })).toBe('hunt')
    expect(chooseIdleMode({ planeDistance: 200, roll: 0.9 })).toBe('cruise')
    expect(chooseIdleMode({ planeDistance: HUNT_RANGE + 1, roll: 0 })).toBe('cruise')
    expect(chooseIdleMode({ isBoss: true, planeDistance: 200, roll: 0 })).toBe('cruise')
    // Last dragon standing never abandons the city to chase.
    expect(chooseIdleMode({ planeDistance: 200, roll: 0, canHunt: false })).toBe('cruise')
  })

  it('roams for 10-16s between city runs', () => {
    expect(raidCooldownAfterRaid(0)).toBe(RAID_COOLDOWN_MIN)
    expect(raidCooldownAfterRaid(1)).toBe(RAID_COOLDOWN_MAX)
  })

  it('roam waypoints sit in the outer ring around the city', () => {
    for (const r of [0, 0.5, 1]) {
      const p = pickRoamWaypoint({ x: 100, z: -50 }, () => r)
      const d = Math.hypot(p.x - 100, p.z + 50)
      expect(d).toBeGreaterThanOrEqual(320)
      expect(d).toBeLessThanOrEqual(520)
      expect(p.y).toBeGreaterThanOrEqual(140)
      expect(p.y).toBeLessThanOrEqual(210)
    }
  })

  it('a lasting close chase commits to a swoop, a distant one does not', () => {
    expect(shouldCommitSwoop({ mode: 'hunt', huntTime: 0, planeDistance: 100 })).toBe(false)
    expect(shouldCommitSwoop({ mode: 'hunt', huntTime: SWOOP_COMMIT_TIME, planeDistance: 100 })).toBe(true)
    expect(shouldCommitSwoop({ mode: 'hunt', huntTime: 10, planeDistance: SWOOP_RANGE + 1 })).toBe(false)
    expect(shouldCommitSwoop({ mode: 'cruise', huntTime: 10, planeDistance: 50 })).toBe(false)
  })

  it('endless hunt-pack waves raise the chance of a chase', () => {
    const roll = HUNT_CHANCE + 0.1
    expect(chooseIdleMode({ planeDistance: 200, roll, huntChance: HUNT_CHANCE })).toBe('cruise')
    expect(chooseIdleMode({ planeDistance: 200, roll, huntChance: 0.8 })).toBe('hunt')
  })
})

describe('dragon hit reaction', () => {
  it('flinches into the stagger state instead of the fast break state', () => {
    const d = { mode: 'raid', modeTimer: 12 }
    staggerDragon(d)
    expect(d.mode).toBe('stagger')
    expect(d.prevMode).toBe('raid')
    // The stagger must NOT reuse the raid timer - otherwise a raid that has
    // 12s left would keep the dragon stunned for 12s.
    expect(d.staggerTimer).toBeCloseTo(STAGGER_HIT_TIME, 5)
    expect(d.staggerTimer).toBeLessThan(2)
  })

  it('caps the total stagger so sustained fire cannot stun-lock a dragon', () => {
    const d = { mode: 'cruise', modeTimer: 3 }
    for (let i = 0; i < 50; i++) staggerDragon(d)
    expect(d.staggerUsed).toBeLessThanOrEqual(STAGGER_BURST_CAP + 1e-6)
    expect(d.staggerTimer).toBeLessThanOrEqual(STAGGER_BURST_CAP + 1e-6)
  })

  it('does not hand out a fresh budget when a stun ends', () => {
    const d = { mode: 'cruise', modeTimer: 3 }
    // Burn the whole budget down.
    for (let i = 0; i < 50; i++) staggerDragon(d)
    const used = d.staggerUsed
    resolveStagger(d, false)
    expect(d.staggerUsed).toBeCloseTo(used, 6)
    // A hit right after the stun must not be able to grant a full flinch.
    staggerDragon(d)
    expect(d.staggerUsed).toBeLessThanOrEqual(used + 1e-6)
  })

  it('resumes the previous behaviour when the stagger ends', () => {
    const d = { mode: 'raid', modeTimer: 12 }
    staggerDragon(d)
    expect(resolveStagger(d, true)).toBe('raid')
    expect(d.prevMode).toBeNull()
  })

  it('keeps the burst budget across stuns so continuous fire cannot stun-lock it', () => {
    const d = { mode: 'cruise', modeTimer: 3 }
    staggerDragon(d)
    const used = d.staggerUsed
    resolveStagger(d, false)
    // The budget is not wiped - it recovers gradually instead.
    expect(d.staggerUsed).toBeCloseTo(used, 6)
    // A second burst therefore grants less than the first.
    const before = d.staggerUsed
    staggerDragon(d)
    expect(d.staggerUsed).toBeLessThanOrEqual(before + STAGGER_HIT_TIME + 1e-6)
  })

  it('falls back to cruise when the raid target was destroyed while flinching', () => {
    const d = { mode: 'raid', modeTimer: 12 }
    staggerDragon(d)
    expect(resolveStagger(d, false)).toBe('cruise')
  })
})

describe('per-mission map placement', () => {
  it('puts the city on a different side of the island for every mission', () => {
    const bearings = MISSIONS.map((m) => {
      const map = mapConfig(m.id)
      return Math.round(Math.atan2(map.city.x, map.city.z) * 180 / Math.PI)
    })
    expect(new Set(bearings).size).toBeGreaterThanOrEqual(12)
  })

  it('gives every mission a distinct outer skyline layout', () => {
    const layouts = MISSIONS.map((m) => {
      const map = mapConfig(m.id)
      return `${map.spin.toFixed(2)}|${map.outerStep}|${map.outerBias.toFixed(2)}`
    })
    expect(new Set(layouts).size).toBe(MISSIONS.length)
  })

  it('varies core footprint, landmark and entry bearing per mission', () => {
    const ids = MISSIONS.map((m) => m.id)
    const signatures = ids.map((id) => {
      const map = mapConfig(id)
      return `${map.coreStep}|${map.coreExtent}|${map.landmark.join(',')}`
    })
    expect(new Set(signatures).size).toBeGreaterThan(5)
    const bearings = ids.map((id) => Math.atan2(mapConfig(id).spawn.z, mapConfig(id).spawn.x).toFixed(2))
    expect(new Set(bearings).size).toBeGreaterThan(10)
  })

  it('starts the player outside the island in mid air, facing the city', () => {
    for (const m of MISSIONS) {
      const map = mapConfig(m.id)
      // Entry is over open water beyond the coastline, at a flight altitude
      // rather than on the deck or above the whole skyline.
      expect(Math.hypot(map.spawn.x, map.spawn.z)).toBeCloseTo(
        MAP_ISLAND_RADIUS + MAP_APPROACH_DISTANCE, 4,
      )
      expect(map.spawn.y).toBeGreaterThan(100)
      expect(map.spawn.y).toBeLessThan(260)
      const dx = map.city.x - map.spawn.x
      const dz = map.city.z - map.spawn.z
      const dist = Math.hypot(dx, dz)
      expect(dist).toBeGreaterThan(500)
      expect(dist).toBeLessThan(1100)
      // The heading must point at the city: forward is local -Z rotated by yaw.
      const fx = -Math.sin(map.spawn.yaw), fz = -Math.cos(map.spawn.yaw)
      expect(fx * dx + fz * dz).toBeCloseTo(dist, 4)
    }
  })

  it('rotates lattice coordinates consistently around the city and the island', () => {
    const map = mapConfig(6)
    const aroundCity = rotateAroundCity(map, 10, 0)
    const aroundIsland = rotateToWorld(map, 10, 0)
    // Same rotation, different centre.
    expect(aroundCity.x - map.city.x).toBeCloseTo(aroundIsland.x, 6)
    expect(aroundCity.z - map.city.z).toBeCloseTo(aroundIsland.z, 6)
  })

  it('keeps every avenue inside the island ground', () => {
    for (const m of MISSIONS) {
      const map = mapConfig(m.id)
      const n = Math.floor(MAP_ISLAND_RADIUS / map.roadPeriod)
      for (let i = -n; i <= n; i++) {
        const off = i * map.roadPeriod
        for (const axis of ['u', 'v']) {
          const seg = avenueSegment(map, off, axis)
          expect(seg.length).toBeGreaterThan(0)
          // The island ground is a square of half-width MAP_ISLAND_RADIUS, so
          // both ends of the avenue must stay inside it.
          const dir = axis === 'u' ? { x: map.cos, z: map.sin } : { x: -map.sin, z: map.cos }
          const perp = axis === 'u' ? { x: -map.sin, z: map.cos } : { x: map.cos, z: map.sin }
          for (const t of [seg.centre - seg.length / 2, seg.centre + seg.length / 2]) {
            const px = t * dir.x + off * perp.x
            const pz = t * dir.z + off * perp.z
            expect(Math.abs(px)).toBeLessThanOrEqual(MAP_ISLAND_RADIUS + 1e-6)
            expect(Math.abs(pz)).toBeLessThanOrEqual(MAP_ISLAND_RADIUS + 1e-6)
          }
        }
      }
    }
  })
})
