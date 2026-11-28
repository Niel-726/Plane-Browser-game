import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AIRCRAFT } from '../config/aircraft.js'
import { useGameStore, ZERO_UPGRADES } from '../store.js'
import { blobShadowTexture } from './textures.js'
import AircraftModel from './AircraftModel.jsx'
import { FRONT_YAW, AUTO_ROTATE_DELAY, isAutoRotate } from './hangarView.js'

const SPIN_SPEED = 0.35 // rad/s turntable while idle
const RESUME_DELAY = AUTO_ROTATE_DELAY // front hold after a switch / drag before auto-spin resumes

// Hangar showroom: slow turntable rotation, mouse drag to inspect, and the
// previewed plane's own upgrades (not the equipped plane's) on the model.
export default function PlanePreview({ aircraftId }) {
  const group = useRef()
  const prop = useRef()
  const yaw = useRef(FRONT_YAW)
  const dragging = useRef(false)
  const lastInteraction = useRef(performance.now())
  const gl = useThree((s) => s.gl)
  const hangarView = useGameStore((s) => s.hangarView)
  const selectedAircraft = useGameStore((s) => s.selectedAircraft)
  const upgrades = useGameStore((s) => s.upgradesByAircraft?.[aircraftId ?? s.selectedAircraft] || ZERO_UPGRADES)
  const aircraft = AIRCRAFT[aircraftId ?? selectedAircraft] || AIRCRAFT[0]

  // Show the nose first whenever a different plane is previewed, then hold
  // that angle briefly before the turntable spins back up.
  useEffect(() => {
    yaw.current = FRONT_YAW
    lastInteraction.current = performance.now()
  }, [aircraftId])

  // Mouse-only drag-to-spin (touch stays free for scrolling the hangar).
  useEffect(() => {
    const el = gl.domElement
    const endDrag = (e) => {
      if (!dragging.current) return
      dragging.current = false
      if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId)
      el.style.cursor = 'grab'
      lastInteraction.current = performance.now()
    }
    const down = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      dragging.current = true
      try { el.setPointerCapture?.(e.pointerId) } catch {}
      el.style.cursor = 'grabbing'
    }
    const move = (e) => {
      if (!dragging.current) return
      yaw.current += e.movementX * 0.011
      lastInteraction.current = performance.now()
    }
    el.style.cursor = 'grab'
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', endDrag)
    el.addEventListener('pointercancel', endDrag)
    el.addEventListener('lostpointercapture', endDrag)
    return () => {
      el.style.cursor = ''
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', endDrag)
      el.removeEventListener('pointercancel', endDrag)
      el.removeEventListener('lostpointercapture', endDrag)
    }
  }, [gl])

  useFrame((state, dt) => {
    if (!group.current) return
    const idle = isAutoRotate(hangarView) && !dragging.current && performance.now() - lastInteraction.current > RESUME_DELAY * 1000
    if (idle) yaw.current += dt * SPIN_SPEED
    group.current.rotation.y = yaw.current
    group.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.7) * 0.015
    group.current.position.y = Math.sin(state.clock.elapsedTime * 1.5) * 0.12
    if (prop.current) prop.current.rotation.z += dt * 40
  })

  return (
    <group ref={group}>
      <mesh position={[0, -1.55, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9.5, 9.5]} />
        <meshBasicMaterial map={blobShadowTexture()} transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <AircraftModel aircraft={aircraft} upgrades={upgrades} propRef={prop} />
    </group>
  )
}
