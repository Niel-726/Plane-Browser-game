import { Component, useCallback, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import Scene from './game/Scene.jsx'
import { prewarmDragonModels } from './game/Dragon.jsx'
import Hangar from './ui/Hangar.jsx'
import HUD from './ui/HUD.jsx'
import EndOverlay from './ui/EndOverlay.jsx'
import { useGameStore } from './store.js'
import { audio } from './game/audio.js'
import { maxDpr, effectiveDpr, applyToneMapping, setSoftwareRenderer, looksSoftwareRenderer, isSoftwareRenderer } from './game/quality.js'
import { preloadDragonAssets, subscribeDragonAssets } from './game/dragonAssets.js'
import { setPixelArtTextures } from './game/textures.js'
import WebGLFallback from './ui/WebGLFallback.jsx'
import Landing from './ui/Landing.jsx'

// Three.js and the hangar's PlayCanvas preview throw from mount when the
// browser refuses a WebGL context. Catch it anywhere in the tree so the player
// sees guidance instead of a blank page.
class AppBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error) { console.error('WebGL failed:', error) }
  render() {
    return this.state.error ? <WebGLFallback message={String(this.state.error.message || this.state.error)} /> : this.props.children
  }
}

// Quick capability probe. Release the probe context immediately so it does not
// consume one of the browser's limited WebGL contexts. Also identifies software
// rasterisers (GPU acceleration off) so quality can drop before the first frame.
function probeWebGL() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return { ok: false, software: false }
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    const software = looksSoftwareRenderer(name)
    setSoftwareRenderer(software)
    return { ok: true, software }
  } catch {
    return { ok: false, software: false }
  }
}

export default function App() {
  const phase = useGameStore((s) => s.phase)
  const paused = useGameStore((s) => s.paused)
  const quality = useGameStore((s) => s.quality)
  const muted = useGameStore((s) => s.muted)
  const pixelArt = useGameStore((s) => s.pixelArt)
  const pixelSize = useGameStore((s) => s.pixelSize)
  const fov = useGameStore((s) => s.fov)
  // Probe before resolving DPR so software-GL detection affects the first frame.
  const [webglProbe] = useState(probeWebGL)
  const webglAvailable = webglProbe.ok
  const renderDpr = effectiveDpr(quality, pixelArt, pixelSize, fov)
  // The landing page is a launch gate, not a game phase: the hangar and the
  // WebGL scene stay mounted behind it while assets load.
  const [landingDone, setLandingDone] = useState(false)
  const enterHangar = useCallback(() => setLandingDone(true), [])

  useEffect(() => { audio.setMuted(muted) }, [muted])
  useEffect(() => { setPixelArtTextures(pixelArt) }, [pixelArt])

  // The dragons are the imported GLB models - there is no procedural fallback
  // any more - so download and parse them up-front and let the hangar gate the
  // mission launch on them.
  useEffect(() => {
    let warmed = false
    const unsubscribe = subscribeDragonAssets((state) => {
      useGameStore.getState().setDragonAssets(state.ready, state.progress, state.error ? String(state.error.message || state.error) : null)
      // Fill the dragon model pool in idle slices while the player is still in
      // the hangar, so the first wave does not clone ~480-mesh GLBs mid-combat.
      if (state.ready && !warmed) { warmed = true; prewarmDragonModels() }
    })
    preloadDragonAssets()
    return unsubscribe
  }, [])
  useEffect(() => {
    const onClick = (e) => { if (e.target?.closest?.('button')) audio.uiClick() }
    window.addEventListener('click', onClick)
    return () => window.removeEventListener('click', onClick)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      const store = useGameStore.getState()
      if (e.code === 'KeyH' && store.phase === 'playing') store.toggleAnalyst()
      if (e.code === 'KeyP' && store.phase === 'playing') store.togglePause()
      if (e.code === 'Escape' && store.phase === 'playing') store.togglePause() // Skyfang: Esc/P pause
      // R is recenter while flying; while paused it restarts the sortie.
      if (e.code === 'KeyR' && store.phase === 'playing' && store.paused) store.retry()
      if (e.code === 'F3') { e.preventDefault(); if (store.phase === 'playing') store.toggleDebug() }
      if (e.code === 'KeyT' && store.phase === 'playing') store.dismissTutorial() // T = skip tutorial
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Skip the whole UI (including the PlayCanvas hangar preview) when WebGL is
  // unavailable — otherwise that preview throws and unmounts the entire tree.
  if (!webglAvailable) return <WebGLFallback message="WebGL is disabled or unavailable in this browser." />

  return (
    <AppBoundary>
    <a href="#main-content" className="skip-link">
      Skip to main content
    </a>
    {/* Hide the system cursor only while actively flying. Pausing must restore
        it everywhere (not just over buttons), otherwise the pointer appears and
        disappears depending on which part of the pause dialog it crosses. */}
    <div className={`relative w-screen h-screen overflow-hidden bg-[#87b5e5] ${pixelArt ? 'pixel-ui' : ''} ${isSoftwareRenderer() ? 'soft-ui' : ''} ${phase === 'playing' && !paused ? 'cursor-none' : ''}`}>
      <Canvas
        shadows={maxDpr(quality) >= 1 ? 'soft' : false}
        dpr={renderDpr < 1 ? renderDpr : [1, renderDpr]}
        // The flight world is fully covered by the landing, hangar and end
        // screens. Freezing it there skips ~1300 city draw calls per frame,
        // which is the difference between playable and not with GPU off.
        frameloop={phase === 'playing' ? 'always' : 'never'}
        camera={{ position: [0, 185, 390], fov: 62, near: 0.1, far: 2200 }}
        gl={{
          antialias: !isSoftwareRenderer(),
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
          powerPreference: 'high-performance',
          stencil: false,
        }}
        onCreated={(state) => {
          applyToneMapping(state.gl)
          window.__r3f = { scene: state.scene, gl: state.gl, camera: state.camera }
        }}
      >
        {/* No key: Scene resets itself on runId (see its reset effect). Keying
            it remounted the whole R3F graph and leaked ~1k meshes per sortie. */}
        <Scene />
      </Canvas>

      {/* HUD during gameplay: pointer-events-none so LMB reaches the game canvas */}
      {phase === 'playing' && (
        <main id="main-content" className="absolute inset-0 pointer-events-none" role="main">
          <HUD />
        </main>
      )}

      {/* Hangar and EndOverlay: need pointer events for buttons, scrolling, etc. */}
      {(phase === 'hangar' || phase === 'victory' || phase === 'defeat') && (
        <main id="main-content" className="absolute inset-0 overflow-y-auto" role="main" style={{ overscrollBehavior: 'contain' }}>
          {phase === 'hangar' && <Hangar />}
          {(phase === 'victory' || phase === 'defeat') && <EndOverlay />}
        </main>
      )}

      {!landingDone && <Landing onEnter={enterHangar} />}
    </div>
    </AppBoundary>
  )
}
