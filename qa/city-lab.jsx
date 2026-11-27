// QA harness page: renders ONLY the city (no plane, no dragons, no HUD) so the
// inner-city look can be inspected and compared between builds without the
// chase camera fighting for control.
import React, { Suspense, useEffect, useRef, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import City from '../src/game/City.jsx'
import { useGameStore } from '../src/store.js'
import { mapConfig } from '../src/game/balance.js'

const params = new URLSearchParams(window.location.search)
const missionId = Number(params.get('mission') || 1)
const view = params.get('view') || 'street'
// Quality can be forced per capture so the low tier can be inspected too.
const quality = params.get('quality') || 'high'
const hud = document.getElementById('hud')

useGameStore.setState({ quality })

const map = mapConfig(missionId)
// Views are framed around the city core, which sits on a different side of the
// island for every mission.
const VIEWS = {
  street: { pos: [70, 26, 120], target: [0, 18, 0] },
  inner: { pos: [110, 70, 170], target: [0, 20, 0] },
  wide: { pos: [250, 200, 320], target: [0, 20, 0] },
  top: { pos: [0.01, 300, 0.01], target: [0, 0, 0] },
  low: { pos: [25, 18, 55], target: [0, 14, 0] },
}
const VIEW = VIEWS[view] || VIEWS.street
const around = (v) => ({
  pos: [map.city.x + v.pos[0], v.pos[1], map.city.z + v.pos[2]],
  target: [map.city.x + v.target[0], v.target[1], map.city.z + v.target[2]],
})
const FRAME = around(VIEW)

function Rig() {
  const controls = useRef()
  const { camera } = useThree()
  useEffect(() => {
    camera.position.set(...FRAME.pos)
    camera.lookAt(...FRAME.target)
  }, [camera, view])
  useFrame((state) => {
    hud.textContent = [
      `mission=${missionId} view=${view}`,
      `city=(${map.city.x.toFixed(0)}, ${map.city.z.toFixed(0)}) spin=${map.spin.toFixed(2)} roadPeriod=${map.roadPeriod}`,
      `clock=${state.clock.elapsedTime.toFixed(2)}s`,
      `drawCalls=${state.gl.info.render.calls} tris=${state.gl.info.render.triangles}`,
      `geometries=${state.gl.info.memory.geometries} textures=${state.gl.info.memory.textures}`,
    ].join('\n')
  })
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[95, 55, 32]} intensity={1.9} castShadow />
      <directionalLight position={[-50, 30, -60]} intensity={0.35} color="#7dd3fc" />
      <directionalLight position={[20, -30, 10]} intensity={0.18} color="#d9b28a" />
      <City missionId={missionId} />
      <OrbitControls ref={controls} target={FRAME.target} enablePan={false} minDistance={15} maxDistance={700} />
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <Canvas shadows dpr={[1, 2]} camera={{ position: FRAME.pos, fov: 55, near: 0.5, far: 3000 }} gl={{ antialias: true, preserveDrawingBuffer: true }}>
    <Suspense fallback={null}>
      <Rig />
    </Suspense>
  </Canvas>,
)
