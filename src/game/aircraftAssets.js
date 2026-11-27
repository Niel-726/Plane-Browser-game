// Per-airframe PBR asset registry. Entries are intentionally null: the game
// ships with sculpted procedural airframes, and these are drop-in slots for
// glTF exports produced by the Phase 4 pipeline in aircraft-visual-upgrade-r3f.md.
//
// Each entry, once authored, is an object:
//   { lod0: '/models/aircraft/sparrow_lod0.glb',
//     lod1: '/models/aircraft/sparrow_lod1.glb' }
// LOD2 always stays procedural (see AircraftRenderer.jsx).
export const AIRCRAFT_ASSETS = {
  0: null, // Sparrow Mk I
  1: null, // Falcon V2
  2: null, // Hawker Hurricane
  3: null, // F4U Corsair
  4: null, // Tempest Mk.II
}

export function hasPbrAsset(id) {
  return Boolean(AIRCRAFT_ASSETS[id]?.lod0)
}

export function aircraftAssetUrl(id, level = 0) {
  const entry = AIRCRAFT_ASSETS[id]
  return level === 0 ? entry?.lod0 : entry?.lod1
}

// Camera-to-aircraft distances in the chase camera (Plane.jsx uses 13/18/55).
// `<Detailed>` switches levels when the camera crosses these distances.
export const LOD_DISTANCES = [0, 26, 70]

// Opt-in so validation is isolated from the shipping procedural renderer.
export const LOD_ENABLED = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).has('lod')
