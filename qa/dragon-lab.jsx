// QA harness page: renders a dragon in isolation with an orbit camera so dragon
// animation can be inspected frame-by-frame without the chase-cam or city.
//
// Query params:
//   model=brown|green   which GLB to show (default brown)
//   mode=cruise|hunt    dragon flight mode
//   spin=1              auto-rotate camera
import React, { Suspense, useEffect, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { useGameStore } from '../src/store.js'
import Dragon from '../src/game/Dragon.jsx'
import { createFlightRig } from '../src/game/dragonFlightRig.js'

const params = new URLSearchParams(window.location.search)
const which = params.get('model') === 'green' ? 'green' : 'brown'
const mode = params.get('mode') || 'cruise'
const spin = params.get('spin') === '1'
const view = params.get('view') || 'side'

const hud = document.getElementById('hud')

function makeDragonData() {
  const isGreen = which === 'green'
  return {
    id: 1,
    pos: new THREE.Vector3(0, 0, 0),
    heading: new THREE.Vector3(0, 0, -1),
    waypoint: new THREE.Vector3(0, 40, -120),
    mode,
    modeTimer: 999,
    targetBuilding: null,
    fireTimer: 999,
    health: 100,
    maxHealth: 100,
    speed: 0,
    scale: 1,
    phase: 0,
    flash: 0,
    isBoss: false,
    variant: isGreen ? 'green' : 'dragon',
    bodyColor: '#8b5a2b',
    darkColor: '#4a2f18',
  }
}

function Rig() {
  const group = useRef()
  const controls = useRef()
  const { camera, scene } = useThree()

  const data = useMemo(() => makeDragonData(), [])
  useEffect(() => {
    // Frame the dragon. "side" shows the profile (best for reading flap/gait),
    // "front" shows the head-on wing symmetry.
    const views = {
      side: { pos: [16, 4, 4], target: [0, 1.6, 0] },
      front: { pos: [0, 4, 20], target: [0, 1.6, 0] },
      top: { pos: [0.01, 22, 0.01], target: [0, 0, 0] },
      quarter: { pos: [11, 6, 12], target: [0, 1.4, 0] },
    }
    const v = views[view] || views.side
    camera.position.set(...v.pos)
    camera.lookAt(...v.target)
  }, [camera, view])

  useFrame((state, dt) => {
    if (spin && controls.current) {
      controls.current.autoRotate = true
      controls.current.autoRotateSpeed = 1.6
    }
    if (group.current) {
      // Hold the dragon in place but keep its own animation running.
      group.current.position.set(0, 0, 0)
    }
    window.__qaClock = state.clock.elapsedTime
    // Expose a stand-alone rig on the scene's skinned mesh for QA inspection.
    let sk = null
    scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o })
    if (sk && !window.__qaRig) {
      const rig = createFlightRig(sk, which === 'green' ? 'green' : 'brown')
      window.__qaRig = rig ? rig.describe() : { error: 'rig not created' }
    }
    hud.textContent = [
      `model=${which} mode=${mode}`,
      `clock=${state.clock.elapsedTime.toFixed(2)}s`,
      `drawCalls=${state.gl.info.render.calls} tris=${state.gl.info.render.triangles}`,
      `geometries=${state.gl.info.memory.geometries} textures=${state.gl.info.memory.textures}`,
      `programs=${state.gl.info.programs ? state.gl.info.programs.length : 0}`,
    ].join('\n')  })

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[8, 14, 10]} intensity={2.1} />
      <directionalLight position={[-10, 6, -8]} intensity={0.5} color="#7fb2ff" />
      <group ref={group}>
        <Dragon data={data} />
      </group>
      <gridHelper args={[80, 40, '#1e3a5f', '#132a45']} position={[0, -6, 0]} />
      <OrbitControls ref={controls} target={[0, 2, 0]} enablePan={false} minDistance={6} maxDistance={90} />
    </>
  )
}

function App() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [16, 4, 4], fov: 45, near: 0.1, far: 500 }}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      onCreated={({ gl, scene }) => {
        window.__qaGl = gl
        window.__qaScene = scene
      }}
    >
      <Suspense fallback={null}>
        <Rig />
      </Suspense>
    </Canvas>
  )
}

// Seed the store so Dragon's store access (difficulty etc.) works.
useGameStore.setState({ difficulty: 'Veteran' })

createRoot(document.getElementById('root')).render(<App />)
