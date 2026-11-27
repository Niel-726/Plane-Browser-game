// Dragon GLB asset loading.
//
// The dragons are the only imported (GLB) enemy art in the game and the
// procedural dragon has been removed (see ADR-006 / ADR-008), so the GLBs are
// a hard requirement: they are downloaded and parsed up-front and the mission
// launch is gated on them being ready. A dragon is never spawned as a
// placeholder.
//
// Both dragon GLBs are large (47 MB brown + 65 MB black), so the hangar shows
// the download progress and the LAUNCH button stays disabled until the models
// are parsed and ready to render.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import brownDragonModelUrl from '../../models/mountain_dragon.glb?url'
import greenDragonModelUrl from '../../models/black_dragon_with_idle_animation.glb?url'

export const DRAGON_MODEL_URLS = { brown: brownDragonModelUrl, green: greenDragonModelUrl }

const loader = new GLTFLoader()
const entries = new Map() // url -> { status, value, error, promise, loaded, total }

const listeners = new Set()
const state = { ready: false, error: null, loaded: 0, total: 0, progress: 0 }

function recompute() {
  let loaded = 0
  let total = 0
  let ready = true
  let error = null
  // Per-file progress so a single file with an unknown total cannot skew the
  // overall percentage.
  const perFile = []
  for (const url of Object.values(DRAGON_MODEL_URLS)) {
    const entry = entries.get(url)
    if (!entry) { ready = false; perFile.push(0); continue }
    loaded += entry.loaded || 0
    total += entry.total || 0
    if (entry.status === 'rejected') { ready = false; error = entry.error; perFile.push(1) }
    else if (entry.status === 'fulfilled') perFile.push(1)
    else { ready = false; perFile.push(entry.total > 0 ? (entry.loaded || 0) / entry.total : 0) }
  }
  state.loaded = loaded
  state.total = total
  state.progress = perFile.length ? perFile.reduce((a, b) => a + b, 0) / perFile.length : 0
  state.ready = ready
  state.error = error
  for (const fn of listeners) fn(state)
}

function load(url) {
  let entry = entries.get(url)
  if (entry) return entry
  entry = { status: 'pending', value: null, error: null, promise: null, loaded: 0, total: 0 }
  entries.set(url, entry)
  entry.promise = new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        entry.status = 'fulfilled'
        entry.value = gltf
        entry.loaded = entry.total || entry.loaded
        resolve(gltf)
        recompute()
      },
      (evt) => {
        entry.loaded = evt.loaded || 0
        entry.total = evt.total || 0
        recompute()
      },
      (err) => {
        entry.status = 'rejected'
        entry.error = err
        reject(err)
        recompute()
      },
    )
  })
  // The promise is also thrown to Suspense, but keep an unhandled-rejection
  // guard so a failed download does not spam the console.
  entry.promise.catch(() => {})
  return entry
}

// React hook: throws the pending promise (Suspense) until the GLB is parsed.
export function useDragonModel(url) {
  const entry = load(url)
  if (entry.status === 'fulfilled') return entry.value
  if (entry.status === 'rejected') throw entry.error
  throw entry.promise
}

// Starts (or re-uses) the download of every dragon GLB.
export function getDragonGltf(url) {
  const entry = entries.get(url)
  return entry && entry.status === 'fulfilled' ? entry.value : null
}

export function preloadDragonAssets() {
  return Promise.allSettled(Object.values(DRAGON_MODEL_URLS).map((url) => load(url).promise))
}

export function getDragonAssetState() {
  return state
}

export function subscribeDragonAssets(fn) {
  listeners.add(fn)
  fn(state)
  return () => listeners.delete(fn)
}
