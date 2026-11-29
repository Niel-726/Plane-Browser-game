import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { glowSpriteTexture } from './textures.js'
import { useGameStore } from '../store.js'

const _z = new THREE.Vector3(0, 0, 1)
const _v = new THREE.Vector3()

// Round, fiery fireball: white-hot core, additive glow sprites and a
// velocity-aligned flame tail — reads as a ball of fire, never a box.
export default function Fireball({ data }) {
  const group = useRef()
  const tailRef = useRef()
  const glowInner = useRef()
  const glowOuter = useRef()
  const core = useRef()
  const warnRef = useRef()
  const warnT = useRef(0.5) // 0.5 s launch telegraph before the projectile is dangerous
  const c = data.color || '#ff6600'
  const big = data.big ? 1.9 : 1
  const glow = useMemo(() => glowSpriteTexture(), [])

  useFrame((state, dt) => {
    const g = group.current
    if (!g) return
    if (useGameStore.getState().paused) return
    data.life -= dt
    // Keep the segment travelled this frame so Scene can stop the shot at the
    // first building instead of testing only its endpoint.
    if (!data.prevPos) data.prevPos = data.pos.clone()
    else data.prevPos.copy(data.pos)
    data.pos.addScaledVector(data.vel, dt)
    g.position.copy(data.pos)
    g.quaternion.setFromUnitVectors(_z, _v.copy(data.vel).normalize())
    // Live-flame flicker; shrink away over the last 0.6s of flight
    const t = state.clock.elapsedTime
    const flick = 1 + Math.sin(t * 22 + data.id * 3.7) * 0.1 + Math.sin(t * 35 + data.id * 1.3) * 0.06
    const fade = THREE.MathUtils.clamp(data.life / 0.6, 0, 1)
    g.scale.setScalar(big * flick * (0.55 + 0.45 * fade))
    // Threat telegraph: a bright expanding flare at launch, visible for 0.5 s.
    warnT.current = Math.max(0, warnT.current - dt)
    if (warnRef.current) {
      warnRef.current.material.opacity = warnT.current > 0 ? 0.9 * (warnT.current / 0.5) : 0
      const s = 1 + (1 - warnT.current / 0.5) * 1.6
      warnRef.current.scale.setScalar(s)
    }
    if (tailRef.current) {
      const speed = data.vel.length()
      const stretch = 1.2 + Math.min(3, speed * 0.02) + flick * 0.25
      tailRef.current.scale.set(0.85, stretch, 0.85)
      tailRef.current.material.opacity = 0.55 * fade
    }
    if (glowInner.current) glowInner.current.material.opacity = 0.9 * fade
    if (glowOuter.current) glowOuter.current.material.opacity = 0.3 * fade
    if (core.current) core.current.material.opacity = 0.95 * fade
  })

  return (
    <group ref={group} position={data.pos.toArray()} scale={big}>
      {/* launch telegraph — fades after 0.5 s, never disabled by quality tier */}
      <Billboard>
        <mesh ref={warnRef}>
          <planeGeometry args={[6, 6]} />
          <meshBasicMaterial map={glow} color="#ffd25a" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </mesh>
      </Billboard>
      {/* white-hot core sphere */}
      <mesh ref={core}>
        <sphereGeometry args={[0.55, 20, 14]} />
        <meshBasicMaterial color="#fff6d8" transparent opacity={0.95} />
      </mesh>
      {/* round additive glows — soft fire halo, tinted per dragon */}
      <Billboard>
        <mesh ref={glowInner}>
          <planeGeometry args={[3.1, 3.1]} />
          <meshBasicMaterial map={glow} color={c} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </Billboard>
      <Billboard>
        <mesh ref={glowOuter}>
          <planeGeometry args={[5.4, 5.4]} />
          <meshBasicMaterial map={glow} color={c} transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </Billboard>
      {/* flame tail streaming behind the flight direction (local -Z) */}
      <mesh ref={tailRef} position={[0, 0, -1.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.42, 2.6, 14, 1, true]} />
        <meshBasicMaterial color="#ff8c1a" transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
