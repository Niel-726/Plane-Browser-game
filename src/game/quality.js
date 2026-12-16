import * as THREE from 'three'
import { useGameStore } from '../store.js'

// Central render-quality tiers.
// One source of truth for shadow resolution, environment lighting, post-FX,
// anisotropy and DPR budgets so every visual system scales together instead of
// each component guessing from the store.
export const QUALITY_TIERS = {
  low: {
    shadowMap: 0,
    envResolution: 64,
    postFx: false,
    ao: false,
    maxDpr: 0.75,
    anisotropy: 4,
    shadowRadius: 1,
    cloudCount: 0,
    groundCloudLayers: 1,
    bloom: null,
  },
  medium: {
    shadowMap: 1024,
    envResolution: 128,
    postFx: true,
    ao: false,
    maxDpr: 1.25,
    anisotropy: 8,
    shadowRadius: 1.5,
    cloudCount: 1,
    groundCloudLayers: 2,
    bloom: { intensity: 0.9, threshold: 0.6 },
  },
  high: {
    // 4096² shadows + DPR 2 cost ~4x the fill of medium for little visible
    // gain under the pixel-art presentation. Capped after profiling.
    shadowMap: 2048,
    envResolution: 512,
    postFx: true,
    ao: true,
    maxDpr: 1.5,
    anisotropy: 16,
    shadowRadius: 3,
    cloudCount: 3,
    groundCloudLayers: 3,
    bloom: { intensity: 1.05, threshold: 0.62 },
  },
}

// GPU acceleration off => Chrome falls back to SwiftShader/Lavapipe/WARP, a
// CPU rasteriser ~50-100x slower than a real GPU. Detected once at startup so
// the game drops to the low tier immediately instead of stuttering for seconds.
let softwareRenderer = false
export function setSoftwareRenderer(v) { softwareRenderer = !!v }
export function isSoftwareRenderer() { return softwareRenderer }
export function looksSoftwareRenderer(name) {
  return /swiftshader|llvmpipe|lavapipe|softpipe|swangle|microsoft basic render|software/i.test(String(name || ''))
}
// Low tier already renders the pixel-art look at half resolution (2 CSS-px
// blocks). Cap there rather than below: 1/3 turned the scene unreadable.
const SOFTWARE_MAX_DPR = 0.5

// Capability sniffing for `quality: 'auto'`. CPU and memory do not reveal GPU
// performance, so automatic selection never enables the expensive high tier.
export function detectTier() {
  if (typeof window === 'undefined') return 'medium'
  if (softwareRenderer) return 'low'
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const memory = navigator.deviceMemory ?? 8
  const cores = navigator.hardwareConcurrency ?? 4
  if (coarse) return memory >= 4 && cores >= 6 ? 'medium' : 'low'
  if (memory >= 4) return 'medium'
  return 'low'
}

export function resolveTier(quality) {
  // Software rasteriser: no tier can be made GPU-free-fast enough, so always
  // run the low preset regardless of a saved preference (kept for later).
  if (softwareRenderer) return 'low'
  if (quality === 'low' || quality === 'medium' || quality === 'high') return quality
  return detectTier()
}

// Device specs say nothing about GPU speed, so 'auto' samples a few seconds of
// real frame time. Returns the tier to drop to, or null to stay.
export function autoTierAfter(frames, seconds, quality) {
  if (quality !== 'auto' || seconds < 4) return null
  return frames / seconds < 45 ? 'low' : null
}

export function useQualityTier() {
  const quality = useGameStore((s) => s.quality)
  return QUALITY_TIERS[resolveTier(quality)]
}

export function maxDpr(quality) {
  return QUALITY_TIERS[resolveTier(quality)].maxDpr
}

// A pixel-art "pixel" is measured in CSS pixels, but the post-processing
// Pixelation effect works in render-target pixels. Convert using the active DPR
// so the grid stays the same physical size on every tier and display.
//
// The grid also follows the FOV: a wider field shows more world per screen
// block, so the pixels-per-degree count is kept constant by growing the block
// with the FOV. Calibrated at the default 62° cruise FOV.
export const REFERENCE_FOV = 62
export function pixelGranularity(pixelSize = 2, dpr = 1, fov = REFERENCE_FOV) {
  const size = [1, 2, 3].includes(pixelSize) ? pixelSize : 2
  const fovScale = THREE.MathUtils.clamp((fov > 0 ? fov : REFERENCE_FOV) / REFERENCE_FOV, 0.75, 1.5)
  return Math.max(1, Math.round(size * (dpr > 0 ? dpr : 1) * fovScale))
}

// The low tier has no EffectComposer, so it gets pixelation by rendering into a
// smaller framebuffer and letting CSS scale it up with nearest-neighbour. The
// medium/high tiers keep their full DPR and pixelate in post instead.
export function effectiveDpr(quality, pixelArt = true, pixelSize = 2, fov = REFERENCE_FOV) {
  const tier = QUALITY_TIERS[resolveTier(quality)]
  const base = pixelArt && !tier.postFx ? Math.min(tier.maxDpr, 1 / pixelGranularity(pixelSize, 1, fov)) : tier.maxDpr
  return softwareRenderer ? Math.min(base, SOFTWARE_MAX_DPR) : base
}

// The hangar showroom has no EffectComposer, so it cannot rely on the
// Pixelation post effect. Render it into a scaled-down framebuffer instead and
// let the canvas's nearest-neighbour CSS filter do the upscale. This makes the
// PIXEL SCALE setting behave identically in the hangar and in flight.
export function showroomDpr(quality, pixelArt = false, pixelSize = 2) {
  const tier = QUALITY_TIERS[resolveTier(quality)]
  const base = pixelArt ? Math.min(tier.maxDpr, 1 / pixelGranularity(pixelSize, 1)) : Math.min(1.5, tier.maxDpr)
  return softwareRenderer ? Math.min(base, SOFTWARE_MAX_DPR) : base
}

// Clamp a texture's anisotropy to what the active renderer actually supports.
// Called from model/material upgrade passes where the renderer may not be known
// yet — Three.js clamps again at upload time, so passing 16 is always safe.
export function tuneTexture(tex, anisotropy = 16) {
  if (!tex || !tex.isTexture) return tex
  const target = Math.min(anisotropy, 16)
  // Three clamps to the renderer maximum at upload, so only re-upload when the
  // value actually changes — avoids a texture upload per spawned dragon.
  if (tex.anisotropy !== target) {
    tex.anisotropy = target
    tex.needsUpdate = true
  }
  return tex
}

// Imported GLB assets arrive with whatever the exporter left behind: unlit-ish
// roughness, 1x anisotropy, no environment contribution. Normalise them so
// they sit in the same lighting model as the procedural fallbacks.
export function upgradeModelMaterials(root, { envMapIntensity = 1.15, roughnessFloor = 0, clearcoat = 0 } = {}) {
  if (!root) return
  root.traverse((child) => {
    if (!child.isMesh && !child.isSkinnedMesh) return
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      if (!material) continue
      if ('envMapIntensity' in material) material.envMapIntensity = envMapIntensity
      if ('clearcoat' in material && clearcoat > 0) material.clearcoat = clearcoat
      if (roughnessFloor > 0 && 'roughness' in material) {
        material.roughness = Math.max(material.roughness, roughnessFloor)
      }
      for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
        tuneTexture(material[slot])
      }
    }
  })
}

export function applyToneMapping(gl) {
  if (!gl) return
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.06
  gl.outputColorSpace = THREE.SRGBColorSpace
}
