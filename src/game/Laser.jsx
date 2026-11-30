import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { gameRef } from './gameRef.js'
import { tracerTint, ROCKET_SPEED } from './weapons.js'
import { glowSpriteTexture } from './textures.js'
import { useGameStore } from '../store.js'

const _steer = new THREE.Vector3()
const _z = new THREE.Vector3(0, 0, 1)

// Machine-gun fire rendered as tracer rounds: short bright slugs with an
// orange streak jacket, a head glow and a muzzle-flash pop on the first
// frames — reads as gunfire, never a continuous laser beam.
export default function Laser({ data }) {
  const group = useRef()
  const flashRef = useRef()
  const coreRef = useRef()
  const streakRef = useRef()
  const glow = useMemo(() => glowSpriteTexture(), [])
  const tracer = !data.isRocket && data.id % 3 === 0
  const len = data.isRocket ? 2.1 : tracer ? 1.9 : 1.35
  // Heat at the moment this volley left the barrels (0..1).
  const heat = THREE.MathUtils.clamp(data.heat || 0, 0, 1)
  const palette = useMemo(() => tracerTint(heat), [heat])

  useFrame((_, dt) => {
    const g = group.current
    if (!g) return
    if (useGameStore.getState().paused) return
    data.life -= dt
    // Keep the previous position so scene-side collision can test the whole
    // swept segment against city buildings (bullets move ~4.7u per frame).
    if (!data.prevPos) data.prevPos = data.pos.clone()
    else data.prevPos.copy(data.pos)
    // Rocket homing
    if (data.isRocket && data.targetId) {
      const target = gameRef.dragons.find((d) => d.id === data.targetId)
      if (target) {
        _steer.copy(target.pos).sub(data.pos).normalize().multiplyScalar(ROCKET_SPEED)
        data.vel.lerp(_steer, 1 - Math.pow(0.02, dt))
        data.quat.setFromUnitVectors(_z, data.vel.clone().normalize())
      }
    }
    data.pos.addScaledVector(data.vel, dt)
    g.position.copy(data.pos)
    g.quaternion.copy(data.quat)
    // Fade out in the final stretch instead of blinking out
    const fade = THREE.MathUtils.clamp(data.life / Math.min(0.35, (data.maxLife || 3.5)), 0, 1)
    if (coreRef.current) coreRef.current.material.opacity = fade
    if (streakRef.current) streakRef.current.material.opacity = (tracer ? 0.75 : 0.45) * (1 + heat * 0.35) * fade
    // Muzzle flash: brief bright bloom right after leaving the barrels
    if (flashRef.current) {
      const age = (data.maxLife || 3.5) - data.life
      const k = Math.max(0, 1 - age / 0.09)
      flashRef.current.visible = k > 0
      if (k > 0) {
        const s = (tracer ? 2.6 : 1.8) * (0.5 + k)
        flashRef.current.scale.set(s, s, s)
        flashRef.current.material.opacity = 0.9 * k
      }
    }
  })

  if (data.isRocket) {
    return (
      <group ref={group} position={data.pos.toArray()}>
        {/* missile body, nose forward (+Z = travel direction) */}
        <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 1.7, 12]} />
          <meshStandardMaterial roughness={0.35} metalness={0.4} color="#c8553d" />
        </mesh>
        <mesh position={[0, 0, 1.05]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.16, 0.5, 12]} />
          <meshStandardMaterial roughness={0.3} metalness={0.4} color="#d9d9d9" />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={`fin-${i}`} position={[0, 0, -0.68]} rotation={[0, 0, (i * Math.PI) / 2 + Math.PI / 4]}>
            <boxGeometry args={[0.02, 0.5, 0.35]} />
            <meshStandardMaterial roughness={0.4} metalness={0.3} color="#8a5a44" />
          </mesh>
        ))}
        {/* hot exhaust plume streaming behind the motor */}
        <mesh position={[0, 0, -1.35]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.24, 1.6, 10, 1, true]} />
          <meshBasicMaterial color="#ffb347" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <Billboard>
          <mesh>
            <planeGeometry args={[1.9, 1.9]} />
            <meshBasicMaterial map={glow} color="#ff9a3c" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </Billboard>
      </group>
    )
  }

  return (
    <group ref={group} position={data.pos.toArray()}>
      {/* tracer core: short bright slug */}
      <mesh ref={coreRef} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[tracer ? 0.06 : 0.045, tracer ? 0.06 : 0.045, len, 8]} />
        <meshBasicMaterial color={palette.core} transparent opacity={1} />
      </mesh>
      {/* warm streak jacket tapering away behind the slug */}
      <mesh ref={streakRef} position={[0, 0, -0.35]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[tracer ? 0.12 : 0.09, tracer ? 0.07 : 0.05, len * 1.3, 8]} />
        <meshBasicMaterial color={palette.streak} transparent opacity={0.45} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* head glow riding the front of the round */}
      <Billboard>
        <mesh position={[0, 0, 0.3]}>
          <planeGeometry args={[tracer ? 1.15 : 0.8, tracer ? 1.15 : 0.8]} />
          <meshBasicMaterial map={glow} color={palette.head} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </Billboard>
      {/* muzzle-flash bloom for the first frames of flight */}
      <Billboard>
        <mesh ref={flashRef}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={glow} color={palette.flash} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </Billboard>
    </group>
  )
}
