import { describe, it, expect } from 'vitest'
import {
  mapConfig,
  rotateToWorld,
  MAP_ISLAND_RADIUS,
  AVENUE_BLOCKS,
  coreAvenuePeriod,
  coreStreetMetrics,
  distanceToAvenueCenter,
  avenueInfillFootprint,
  getCityAvenueLines,
  avenuePose,
} from '../game/balance.js'
import { MISSIONS } from '../config/missions.js'

const ALL_MAPS = MISSIONS.map((m) => mapConfig(m.id))

describe('shared city avenue grid', () => {
  it('spaces avenues by the CORE block size, not the outer skyline step', () => {
    for (const map of ALL_MAPS) {
      expect(coreAvenuePeriod(map)).toBe(map.coreStep * AVENUE_BLOCKS)
      expect(coreAvenuePeriod(map)).not.toBe(map.roadPeriod || map.outerStep * AVENUE_BLOCKS)
    }
  })

  it('measures distance to the nearest avenue centreline on either side', () => {
    const period = 100
    expect(distanceToAvenueCenter(50, period)).toBe(0)
    expect(distanceToAvenueCenter(-50, period)).toBe(0)
    expect(distanceToAvenueCenter(0, period)).toBe(50)
    expect(distanceToAvenueCenter(72, period)).toBe(22)
    expect(distanceToAvenueCenter(-72, period)).toBe(22)
    expect(distanceToAvenueCenter(150, period)).toBe(0)
  })

  it('actually creates skyline gaps for every mission step pairing', () => {
    // The old gap test used outerStep*5 against lu = gx*outerStep, so the
    // lattice landed 0.5*outerStep away (>= 10m) and never triggered.
    for (const map of ALL_MAPS) {
      const period = coreAvenuePeriod(map)
      const { avenueWidth, sidewalk } = coreStreetMetrics(map)
      const margin = avenueWidth / 2 + sidewalk + 16 + 1
      const extent = Math.ceil(690 / map.outerStep)
      let gapped = false
      for (let gx = -extent; gx <= extent && !gapped; gx++) {
        if (distanceToAvenueCenter(gx * map.outerStep, period) < margin) gapped = true
      }
      expect(gapped, `mission ${map.id} skyline never clears an avenue`).toBe(true)
    }
  })

  it('keeps every generated avenue on the island and aligned to the core grid', () => {
    for (const map of ALL_MAPS) {
      const period = coreAvenuePeriod(map)
      const coreU = map.city.x * map.cos + map.city.z * map.sin
      const coreV = -map.city.x * map.sin + map.city.z * map.cos
      const lines = getCityAvenueLines(map)
      expect(lines.length).toBeGreaterThan(8)
      for (const line of lines) {
        expect(['u', 'v']).toContain(line.axis)
        expect(line.length).toBeGreaterThan(90)
        expect(line.width).toBeGreaterThan(0)
        expect(line.period).toBe(period)
        const base = line.axis === 'u' ? coreV : coreU
        expect(Math.abs((line.offset - base) / period - 0.5 - Math.round((line.offset - base) / period - 0.5))).toBeLessThan(1e-9)
        for (const end of [line.centre - line.length / 2, line.centre + line.length / 2]) {
          const local = line.axis === 'u' ? [end, line.offset] : [line.offset, end]
          const world = rotateToWorld(map, local[0], local[1])
          expect(Math.abs(world.x)).toBeLessThanOrEqual(MAP_ISLAND_RADIUS + 1e-6)
          expect(Math.abs(world.z)).toBeLessThanOrEqual(MAP_ISLAND_RADIUS + 1e-6)
        }
      }
    }
  })
})

describe('road-setback infill', () => {
  const metrics = coreStreetMetrics(mapConfig(1))
  const reserved = metrics.avenueWidth / 2 + metrics.sidewalk + 1.5

  it('fills a narrow road setback with a footprint that still clears the kerb', () => {
    const f = avenueInfillFootprint(20, 45, metrics, 20, 18)
    expect(f).not.toBeNull()
    expect(f.clamped).toBe(true)
    expect(f.w / 2 + f.jitter).toBeLessThanOrEqual(20 - reserved + 1e-9)
    expect(f.d / 2 + f.jitter).toBeLessThanOrEqual(45 - reserved + 1e-9)
  })

  it('rejects only cells whose centre is actually on the carriageway', () => {
    expect(avenueInfillFootprint(6, 50, metrics, 20, 18)).toBeNull()
    expect(avenueInfillFootprint(50, 6, metrics, 20, 18)).toBeNull()
    expect(avenueInfillFootprint(50, 50, metrics, 20, 18)).not.toBeNull()
  })

  it('keeps full-size towers in the middle of a block', () => {
    const f = avenueInfillFootprint(50, 50, metrics, 20, 18)
    expect(f.clamped).toBe(false)
    expect(f.w).toBe(20)
    expect(f.d).toBe(18)
    expect(f.jitter).toBe(5)
  })
})

describe('avenue traveller pose', () => {
  it('places cars and pedestrians on the correct strip and axis', () => {
    const line = { axis: 'u', offset: 55, centre: -120, length: 900, width: 10 }
    const pose = avenuePose(line, 30, 3, 1)
    expect(pose.x).toBe(-90)
    expect(pose.z).toBe(58)

    const vLine = { axis: 'v', offset: -70, centre: 200, length: 800, width: 10 }
    const vPose = avenuePose(vLine, -25, -5, -1)
    expect(vPose.x).toBe(-75)
    expect(vPose.z).toBe(175)
  })

  it('faces the direction of travel on both axes', () => {
    // Geometry faces local -Z; a yaw rotation sends it to (-sin(yaw), -cos(yaw)).
    const forward = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })
    const u = { axis: 'u', offset: 0, centre: 0 }
    expect(forward(avenuePose(u, 5, 0, 1).yaw).x).toBeCloseTo(1)
    expect(forward(avenuePose(u, 5, 0, -1).yaw).x).toBeCloseTo(-1)
    const v = { axis: 'v', offset: 0, centre: 0 }
    expect(forward(avenuePose(v, 5, 0, 1).yaw).z).toBeCloseTo(1)
    expect(forward(avenuePose(v, 5, 0, -1).yaw).z).toBeCloseTo(-1)
  })

  it('writes into a caller-provided object so the frame loop allocates nothing', () => {
    const out = {}
    const result = avenuePose({ axis: 'u', offset: 10, centre: 20 }, 1, 2, 1, out)
    expect(result).toBe(out)
    expect(out).toEqual({ x: 21, z: 12, yaw: -Math.PI / 2 })
  })
})
