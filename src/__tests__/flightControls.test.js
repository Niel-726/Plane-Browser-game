import { describe, expect, it } from 'vitest'
import {
  CLIMB_PITCH, CLIMB_RATE, DIVE_PITCH, DIVE_SPEED_BOOST, MAX_PITCH,
  advanceAltitude, advancePitch, diving, pitchTarget, verticalVelocity, visualPitch,
} from '../game/flightControls.js'

describe('direct vertical flight', () => {
  it('W climbs and S descends at a steady rate', () => {
    expect(verticalVelocity({ KeyW: true })).toBe(CLIMB_RATE)
    expect(verticalVelocity({ KeyS: true })).toBe(-CLIMB_RATE)
  })

  it('holds altitude when neither key is pressed', () => {
    expect(verticalVelocity({})).toBe(0)
    expect(advanceAltitude(120, {}, 0.05)).toBe(120)
  })

  it('prefers climb when both keys are held', () => {
    expect(verticalVelocity({ KeyW: true, KeyS: true })).toBe(CLIMB_RATE)
  })

  it('advances altitude by rate × frame time', () => {
    expect(advanceAltitude(100, { KeyW: true }, 0.05)).toBe(100 + CLIMB_RATE * 0.05)
    expect(advanceAltitude(100, { KeyS: true }, 0.05)).toBe(100 - CLIMB_RATE * 0.05)
  })

  it('caps frame time so a stall cannot teleport the plane', () => {
    expect(advanceAltitude(100, { KeyW: true }, 2)).toBe(100 + CLIMB_RATE * 0.05)
  })

  it('tilts the nose with the climb direction only as feedback', () => {
    expect(visualPitch(CLIMB_RATE)).toBe(CLIMB_PITCH)
    expect(visualPitch(-CLIMB_RATE)).toBe(-CLIMB_PITCH)
    expect(visualPitch(0)).toBe(0)
  })
})

describe('airplane-style climb and dive', () => {
  it('W sets a climb pitch and S a steeper dive pitch, releasing levels out', () => {
    expect(pitchTarget({ KeyW: true })).toBe(MAX_PITCH)
    expect(pitchTarget({ KeyS: true })).toBe(-DIVE_PITCH)
    expect(Math.abs(DIVE_PITCH)).toBeGreaterThan(MAX_PITCH)
    expect(pitchTarget({})).toBe(0)
  })

  it('gravitates toward a faster descent', () => {
    expect(diving({ KeyS: true })).toBe(true)
    expect(diving({ KeyW: true })).toBe(false)
    expect(diving({ KeyW: true, KeyS: true })).toBe(false)
    expect(DIVE_SPEED_BOOST).toBeGreaterThan(1)
  })

  it('eases toward the target pitch without snapping', () => {
    let pitch = 0
    for (let i = 0; i < 20; i++) pitch = advancePitch(pitch, { KeyW: true }, 0.05)
    expect(pitch).toBeGreaterThan(0.3)
    expect(pitch).toBeLessThanOrEqual(MAX_PITCH)
    const level = advancePitch(pitch, {}, 0.05)
    expect(level).toBeLessThan(pitch)
    expect(level).toBeGreaterThan(0)
  })
})
