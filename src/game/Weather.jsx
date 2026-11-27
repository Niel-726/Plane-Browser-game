import { useRef, useMemo, useEffect, memo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameRef } from './gameRef.js'
import { useQualityTier } from './quality.js'
import { useGameStore } from '../store.js'

// Weather covers the island AND the sea around it: the field is centred on the
// plane horizontally but anchored to sea level vertically, so rain/snow/ash
// actually falls from the sky onto the water instead of hovering at flight
// altitude. One instanced draw call regardless of particle count.
const SPREAD = 520
const _obj = new THREE.Object3D()

function Weather({ weather }) {
  const tier = useQualityTier()
  const count = tier.shadowMap === 0 ? 300 : 900
  const group = useRef()
  const meshRef = useRef()
  const drops = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * SPREAD,
        y: Math.random() * 260,
        z: (Math.random() - 0.5) * SPREAD,
        speed: 0.7 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
      })),
    [count],
  )

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i]
      _obj.position.set(d.x, d.y, d.z)
      _obj.rotation.set(0.16, 0, -0.1)
      _obj.updateMatrix()
      mesh.setMatrixAt(i, _obj.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [drops])

  useFrame((_, dt) => {
    if (useGameStore.getState().paused) return
    const g = group.current
    const mesh = meshRef.current
    if (!g || !mesh) return
    const plane = gameRef.planePos
    g.position.set(plane.x, 0, plane.z)
    // Ceiling rises with the plane so weather is never left below it.
    const top = Math.max(280, (plane.y || 160) + 120)

    const fall = weather?.fallSpeed ?? 20
    const isBlizzard = weather?.type === 'blizzard'
    const swayAmp = isBlizzard ? 4.5 : 3
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i]
      d.y -= fall * d.speed * dt
      d.x += Math.sin((gameRef.timeElapsed || 0) * 2 + d.phase) * dt * swayAmp
      if (d.y < 0) {
        d.y = top + Math.random() * 40
        d.x = (Math.random() - 0.5) * SPREAD
        d.z = (Math.random() - 0.5) * SPREAD
      }
      _obj.position.set(d.x, d.y, d.z)
      _obj.rotation.set(isBlizzard ? 0 : 0.16, 0, isBlizzard ? 0 : -0.1)
      _obj.updateMatrix()
      mesh.setMatrixAt(i, _obj.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  const isStorm = weather?.type === 'storm'
  const isBlizzard = weather?.type === 'blizzard'
  const geoArgs = isBlizzard ? [0.5, 0.5, 0.5] : isStorm ? [0.055, 3.2, 0.055] : [0.055, 0.5, 0.055]

  return (
    <group ref={group}>
      <instancedMesh key={count} ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={geoArgs} />
        <meshBasicMaterial
          color={weather?.particle || '#ffffff'}
          transparent
          opacity={isStorm ? 0.38 : 0.72}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  )
}

// Weather only changes per mission; Scene re-renders on combat events.
export default memo(Weather)
