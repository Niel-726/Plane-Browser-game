// QA: micro-benchmark of dragon animation cost, in the browser.
//
// Compares, for the same number of dragon instances:
//   A) THREE.AnimationMixer playing the GLB's bundled clip  (the OLD path)
//   B) the procedural flight rig                            (the NEW path)
//
// This isolates animation CPU cost from rendering, so it is meaningful even
// under software rendering.
import * as THREE from 'three'
import { useGLTF } from '@react-three/drei'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import brownDragonModelUrl from '../models/mountain_dragon.glb?url'
import { createFlightRig } from '../src/game/dragonFlightRig.js'

const hud = document.getElementById('hud')
const INSTANCES = 6
const STEPS = 120
const DT = 1 / 60

function bench(label, step) {
  for (let i = 0; i < 20; i++) step(i * DT) // warm up / JIT
  const t0 = performance.now()
  for (let i = 0; i < STEPS; i++) step(i * DT)
  const ms = performance.now() - t0
  return {
    label,
    totalMs: +ms.toFixed(2),
    perFrameMs: +(ms / STEPS).toFixed(4),
    perDragonFrameMs: +(ms / STEPS / INSTANCES).toFixed(5),
  }
}

;(async () => {
  hud.textContent = 'loading model…'
  const gltf = await useGLTF(brownDragonModelUrl)
  const scene = gltf.scene
  const clips = (gltf.animations || []).map((c) => c)

  const models = []
  const rigs = []
  const mixers = []
  for (let i = 0; i < INSTANCES; i++) {
    const model = cloneSkeleton(scene)
    model.updateMatrixWorld(true)
    models.push(model)
    if (clips.length) {
      const mixer = new THREE.AnimationMixer(model)
      const action = mixer.clipAction(clips[0])
      action.reset().play()
      mixers.push(mixer)
    }
    const rig = createFlightRig(model, 'brown')
    rigs.push(rig)
  }

  const results = { tracks: clips[0] ? clips[0].tracks.length : 0, instances: INSTANCES }
  if (clips.length) {
    results.mixer = bench('mixer', (t) => { for (const m of mixers) m.update(t) })
  }
  results.rig = bench('rig', (t) => { for (const rg of rigs) rg.update({ time: t, flapSpeed: 1.64, flapAmp: 0.78 }) })
  if (clips.length) {
    results.both = bench('both', (t) => {
      for (const m of mixers) m.update(t)
      for (const rg of rigs) rg.update({ time: t, flapSpeed: 1.64, flapAmp: 0.78 })
    })
  }
  results.rigsCreated = rigs.filter(Boolean).length

  window.__benchResults = results
  hud.textContent = JSON.stringify(results, null, 1)
})().catch((e) => {
  hud.textContent = 'ERROR: ' + e.message
  window.__benchError = e.message
})
