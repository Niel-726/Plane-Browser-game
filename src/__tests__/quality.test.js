import { afterEach, describe, expect, it, vi } from 'vitest'
import { detectTier, QUALITY_TIERS, resolveTier, pixelGranularity, effectiveDpr, showroomDpr, REFERENCE_FOV, autoTierAfter, looksSoftwareRenderer, setSoftwareRenderer } from '../game/quality.js'
import { useGameStore } from '../store.js'

function setDevice({ coarse = false, memory = 8, cores = 8 } = {}) {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: coarse }) })
  vi.stubGlobal('navigator', { deviceMemory: memory, hardwareConcurrency: cores })
}

afterEach(() => { vi.unstubAllGlobals(); setSoftwareRenderer(false) })

describe('automatic graphics quality', () => {
  it('uses the balanced tier on desktop hardware with unknown GPU performance', () => {
    setDevice({ memory: 16, cores: 16 })
    expect(detectTier()).toBe('medium')
  })

  it('reduces expensive effects at balanced and low quality', () => {
    expect(QUALITY_TIERS.medium).toMatchObject({ maxDpr: 1.25, shadowMap: 1024, ao: false, cloudCount: 1 })
    expect(QUALITY_TIERS.low).toMatchObject({ maxDpr: 0.75, shadowMap: 0, postFx: false, cloudCount: 0 })
  })

  it('selects low for a resource-limited device', () => {
    setDevice({ memory: 2, cores: 2 })
    expect(detectTier()).toBe('low')
  })

  it('preserves the manual high-quality option', () => {
    setDevice()
    expect(resolveTier('high')).toBe('high')
  })

  it('drops auto to low only when measured frame time is slow', () => {
    expect(autoTierAfter(240, 4, 'auto')).toBe(null) // 60fps
    expect(autoTierAfter(140, 4, 'auto')).toBe('low') // 35fps
    expect(autoTierAfter(80, 1, 'auto')).toBe(null) // not enough sample
    expect(autoTierAfter(60, 4, 'high')).toBe(null) // manual choice wins
  })

  it('recognises software rasterisers and drops auto to low at a third of the resolution', () => {
    expect(looksSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)')).toBe(true)
    expect(looksSoftwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)')).toBe(true)
    expect(looksSoftwareRenderer('ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0)')).toBe(false)
    setDevice({ memory: 16, cores: 16 })
    setSoftwareRenderer(true)
    expect(detectTier()).toBe('low')
    expect(resolveTier('high')).toBe('low')
    expect(effectiveDpr('medium', true, 2, 62)).toBeCloseTo(1 / 3)
    expect(effectiveDpr('high', false, 2, 62)).toBeCloseTo(1 / 3)
    expect(showroomDpr('high', true, 2)).toBeCloseTo(1 / 3)
  })
})

describe('pixel-art presentation', () => {
  it('converts CSS pixel size to render-pixel granularity using DPR', () => {
    expect(pixelGranularity(2, 1)).toBe(2)
    expect(pixelGranularity(2, 2)).toBe(4)
    expect(pixelGranularity(3, 1.5)).toBe(5)
    expect(pixelGranularity(99, 1)).toBe(2)
  })

  it('keeps post-FX tiers at full DPR and pixelates in the composer', () => {
    expect(effectiveDpr('medium', true, 2)).toBe(QUALITY_TIERS.medium.maxDpr)
    expect(effectiveDpr('high', true, 3)).toBe(QUALITY_TIERS.high.maxDpr)
  })

  it('coarsens the pixel grid as the field of view widens', () => {
    // Calibrated at the 62° cruise default, so the grid is unchanged there.
    expect(pixelGranularity(2, 1, REFERENCE_FOV)).toBe(pixelGranularity(2, 1))
    expect(pixelGranularity(2, 1, 90)).toBeGreaterThan(pixelGranularity(2, 1, 62))
    expect(pixelGranularity(2, 1, 90)).toBe(3)
    // Narrow FOV may not shrink below one render pixel.
    expect(pixelGranularity(1, 1, 50)).toBe(1)
    // Absurd values stay inside the clamp instead of exploding the grid.
    expect(pixelGranularity(2, 1, 1000)).toBe(3)
  })

  it('uses a smaller framebuffer on the no-post-FX low tier', () => {
    expect(effectiveDpr('low', true, 2)).toBe(0.5)
    expect(effectiveDpr('low', true, 3)).toBeCloseTo(1 / 3)
    expect(effectiveDpr('low', false, 2)).toBe(QUALITY_TIERS.low.maxDpr)
  })

  it('applies the same pixel grid to the hangar showroom', () => {
    expect(showroomDpr('high', true, 1)).toBe(1)
    expect(showroomDpr('high', true, 2)).toBe(0.5)
    expect(showroomDpr('high', true, 3)).toBeCloseTo(1 / 3)
    expect(showroomDpr('high', false, 2)).toBe(1.5)
    expect(showroomDpr('low', false, 2)).toBe(QUALITY_TIERS.low.maxDpr)
  })
})

describe('pixel-art presentation', () => {
  it('is always on and no longer exposes a toggle', () => {
    const state = useGameStore.getState()
    expect(state.pixelArt).toBe(true)
    expect(state.setPixelArt).toBeUndefined()
    expect(typeof state.setPixelSize).toBe('function')
  })
})
