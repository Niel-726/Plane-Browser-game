import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mulberry32, regionConfig, coreAvenuePeriod, coreStreetMetrics, distanceToAvenueCenter } from './balance.js'
import { useQualityTier } from './quality.js'
import { useGameStore } from '../store.js'
import { NEOTIX_ACCENTS, NEOTIX_WALLS, neotixColor, outerTint } from './neotixTheme.js'
import { gameRef } from './gameRef.js'

// Visual-only outer-city set dressing inspired by the Windland/Neotix diorama.
// Nothing here is added to gameRef.buildings or the far-city collision grid, so
// lasers, dragons and fire never interact with it.
function pickSpots(cfg, far, count) {
  const map = cfg.map
  const rng = mulberry32(cfg.seed + 4242)
  const period = coreAvenuePeriod(map)
  const { avenueWidth, sidewalk } = coreStreetMetrics(map)
  const clearance = avenueWidth / 2 + sidewalk + 8
  const cos = map.cos, sin = map.sin
  const spots = []
  for (let attempt = 0; attempt < count * 120 && spots.length < count; attempt++) {
    const angle = rng() * Math.PI * 2
    const dist = 210 + rng() * 240
    const x = map.city.x + Math.cos(angle) * dist
    const z = map.city.z + Math.sin(angle) * dist
    if (Math.hypot(x, z) > 650) continue
    const du = x - map.city.x, dv = z - map.city.z
    const u = du * cos + dv * sin
    const v = -du * sin + dv * cos
    if (Math.min(distanceToAvenueCenter(u, period), distanceToAvenueCenter(v, period)) < clearance) continue
    if (far.some((b) => Math.hypot(b.x - x, b.z - z) < Math.max(b.w, b.d) * 0.7 + 12)) continue
    spots.push({ x, z, rot: rng() * Math.PI * 2, scale: 0.82 + rng() * 0.5, seed: rng() })
  }
  return spots
}

function WindTurbines({ spots, tint, pixelArt }) {
  const mast = useRef(), hub = useRef(), blades = useRef()
  const count = spots.length
  const bladeGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(0.22, 1, 0.1)
    g.translate(0, 0.5, 0)
    return g
  }, [])
  const mastMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pixelArt ? '#e2e8f0' : tint.turbine, roughness: 0.7, metalness: 0.1 }), [pixelArt, tint.turbine])
  const bladeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pixelArt ? '#f8fafc' : tint.turbine, roughness: 0.55, metalness: 0.05 }), [pixelArt, tint.turbine])
  const hubMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pixelArt ? NEOTIX_ACCENTS[0] : tint.nacelle, roughness: 0.5, metalness: 0.25 }), [pixelArt, tint.nacelle])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scale = new THREE.Vector3()
    spots.forEach((s, i) => {
      const h = 42 + s.scale * 22
      pos.set(s.x, h / 2, s.z); scale.set(1.1, h, 1.1)
      m.compose(pos, q, scale); mast.current?.setMatrixAt(i, m)
      pos.set(s.x, h, s.z); scale.set(2.6, 1.8, 3.4)
      m.compose(pos, q, scale); hub.current?.setMatrixAt(i, m)
    })
    for (const ref of [mast, hub, blades]) {
      if (!ref.current) continue
      ref.current.instanceMatrix.needsUpdate = true
      ref.current.computeBoundingSphere?.()
    }
    if (blades.current) blades.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }, [spots])

  useFrame((state) => {
    if (!blades.current) return
    if (useGameStore.getState().reduceMotion) return
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
    const pos = new THREE.Vector3(), scale = new THREE.Vector3()
    const t = state.clock.elapsedTime
    spots.forEach((s, i) => {
      const h = 42 + s.scale * 22
      const len = 9 + s.scale * 5
      for (let k = 0; k < 3; k++) {
        e.set(0, s.rot, t * (0.55 + s.seed * 0.4) + (k * Math.PI * 2) / 3)
        q.setFromEuler(e)
        pos.set(s.x, h, s.z)
        scale.set(len, len, len)
        m.compose(pos, q, scale)
        blades.current.setMatrixAt(i * 3 + k, m)
      }
    })
    blades.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh name="outer-wind-mast" ref={mast} args={[undefined, undefined, count]} material={mastMat} raycast={() => null}>
        <cylinderGeometry args={[0.5, 0.85, 1, 8]} />
      </instancedMesh>
      <instancedMesh name="outer-wind-hub" ref={hub} args={[undefined, undefined, count]} material={hubMat} raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh name="outer-wind-blades" ref={blades} args={[undefined, undefined, Math.max(1, count * 3)]} material={bladeMat} geometry={bladeGeo} raycast={() => null} frustumCulled={false} />
    </group>
  )
}

function PineClusters({ spots, tint, pixelArt }) {
  const trunks = useRef(), canopy = useRef()
  const green = pixelArt ? '#3f8f5a' : tint.pine
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b4a32', roughness: 0.95 }), [])
  const canopyMat = useMemo(() => new THREE.MeshStandardMaterial({ color: green, roughness: 0.9, flatShading: true }), [green])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3()
    spots.forEach((spot, i) => {
      const h = 7 * spot.scale
      p.set(spot.x, h * 0.18, spot.z); s.set(spot.scale, h * 0.36, spot.scale)
      m.compose(p, q, s); trunks.current?.setMatrixAt(i, m)
      p.set(spot.x, h * 0.62, spot.z); s.set(3.2 * spot.scale, h * 0.9, 3.2 * spot.scale)
      m.compose(p, q, s); canopy.current?.setMatrixAt(i, m)
    })
    for (const ref of [trunks, canopy]) {
      if (!ref.current) continue
      ref.current.instanceMatrix.needsUpdate = true
      ref.current.computeBoundingSphere?.()
    }
  }, [spots])

  return (
    <group>
      <instancedMesh name="outer-pine-trunk" ref={trunks} args={[undefined, undefined, spots.length]} material={trunkMat} raycast={() => null}>
        <cylinderGeometry args={[0.35, 0.5, 1, 5]} />
      </instancedMesh>
      <instancedMesh name="outer-pine-canopy" ref={canopy} args={[undefined, undefined, spots.length]} material={canopyMat} raycast={() => null}>
        <coneGeometry args={[0.5, 1, 6]} />
      </instancedMesh>
    </group>
  )
}

function FerrisWheel({ spot, tint, pixelArt }) {
  const wheel = useRef()
  const spokes = useRef(), gondolas = useRef()
  const rimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pixelArt ? NEOTIX_ACCENTS[3] : tint.wheel, roughness: 0.55, metalness: 0.3 }), [pixelArt, tint.wheel])
  const supportMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pixelArt ? '#334155' : '#5b6672', roughness: 0.7 }), [pixelArt])
  const gondolaMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pixelArt ? NEOTIX_ACCENTS[0] : tint.wheel, roughness: 0.5, emissive: pixelArt ? '#0e7490' : '#2a1a08', emissiveIntensity: 0.3 }), [pixelArt, tint.wheel])
  const R = 34

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3()
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12
      q.setFromEuler(new THREE.Euler(0, 0, a - Math.PI / 2))
      p.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0)
      s.set(0.5, R, 0.5)
      m.compose(p, q, s); spokes.current?.setMatrixAt(i, m)
      const gp = new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0)
      q.identity(); s.set(4, 3, 3)
      m.compose(gp, q, s); gondolas.current?.setMatrixAt(i, m)
    }
    for (const ref of [spokes, gondolas]) { if (ref.current) ref.current.instanceMatrix.needsUpdate = true }
  }, [])

  useFrame((_, delta) => {
    if (wheel.current && !useGameStore.getState().reduceMotion) wheel.current.rotation.z += delta * 0.07
  })

  if (!spot) return null
  return (
    <group name="outer-ferris-wheel" position={[spot.x, 2, spot.z]} rotation={[0, spot.rot, 0]}>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, 18, side * 6]} rotation={[side * 0.28, 0, 0]} material={supportMat} raycast={() => null}>
          <boxGeometry args={[1.6, 40, 1.6]} />
        </mesh>
      ))}
      <group ref={wheel} position={[0, R + 6, 0]}>
        <mesh material={rimMat} raycast={() => null}>
          <torusGeometry args={[R, 0.8, 6, 36]} />
        </mesh>
        <mesh material={rimMat} raycast={() => null}>
          <torusGeometry args={[R * 0.55, 0.5, 5, 28]} />
        </mesh>
        <instancedMesh name="outer-wheel-spokes" ref={spokes} args={[undefined, undefined, 12]} material={rimMat} raycast={() => null}>
          <boxGeometry args={[1, 1, 1]} />
        </instancedMesh>
        <instancedMesh name="outer-wheel-gondolas" ref={gondolas} args={[undefined, undefined, 12]} material={gondolaMat} raycast={() => null}>
          <boxGeometry args={[1, 1, 1]} />
        </instancedMesh>
      </group>
    </group>
  )
}

function Pond({ spot, tint, pixelArt }) {
  if (!spot) return null
  const color = pixelArt ? NEOTIX_ACCENTS[0] : tint.pond
  return (
    <group name="outer-pond" position={[spot.x, 0.08, spot.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh raycast={() => null}>
        <circleGeometry args={[34, 28]} />
        <meshStandardMaterial color={color} roughness={0.25} metalness={0.1} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <mesh position={[0, 0, -0.1]} raycast={() => null}>
        <ringGeometry args={[34, 39, 28]} />
        <meshStandardMaterial color={pixelArt ? '#fef3c7' : '#6b6558'} roughness={0.95} />
      </mesh>
    </group>
  )
}

export default function OuterSetDressing({ missionId, far, pixelArt }) {
  const tier = useQualityTier()
  const cfg = useMemo(() => regionConfig(missionId), [missionId])
  const tint = outerTint(missionId)
  const turbineCount = tier.shadowMap === 0 ? 6 : tier.shadowMap >= 2048 ? 18 : 12
  const pineCount = tier.shadowMap === 0 ? 150 : tier.shadowMap >= 2048 ? 300 : 220
  const spots = useMemo(() => pickSpots(cfg, far, turbineCount + pineCount + 2), [cfg, far, turbineCount, pineCount])
  const turbines = useMemo(() => spots.slice(0, turbineCount), [spots, turbineCount])
  const pines = useMemo(() => spots.slice(turbineCount, turbineCount + pineCount), [spots, turbineCount, pineCount])
  const wheelSpot = spots[turbineCount + pineCount]
  const pondSpot = spots[turbineCount + pineCount + 1]

  // These props are large enough to fly into ( turbine masts and the ferris
  // wheel), so publish simple colliders for them. Trees/pond stay decorative.
  const colliders = useMemo(() => {
    const list = turbines.map((s) => ({
      x: s.x, z: s.z, w: 7 * s.scale, d: 7 * s.scale, h: 74 * Math.min(1.3, s.scale),
    }))
    if (wheelSpot) list.push({ x: wheelSpot.x, z: wheelSpot.z, w: 68, d: 68, h: 76 })
    return list
  }, [turbines, wheelSpot])
  useEffect(() => {
    gameRef.outerColliders = colliders
    return () => { if (gameRef.outerColliders === colliders) gameRef.outerColliders = [] }
  }, [colliders])

  if (!spots.length) return null
  return (
    <group>
      <WindTurbines spots={turbines} tint={tint} pixelArt={pixelArt} />
      <PineClusters spots={pines} tint={tint} pixelArt={pixelArt} />
      <FerrisWheel spot={wheelSpot} tint={tint} pixelArt={pixelArt} />
      <Pond spot={pondSpot} tint={tint} pixelArt={pixelArt} />
    </group>
  )
}
