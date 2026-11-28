import { describe, expect, it } from 'vitest'
import { CLIMB_PITCH, CLIMB_RATE, advanceAltitude, verticalVelocity, visualPitch } from '../game/flightControls.js'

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
