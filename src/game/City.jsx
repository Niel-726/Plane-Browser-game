import { useMemo, useRef, useEffect, useLayoutEffect, memo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { gameRef } from './gameRef.js'
import { concreteTexture, streetTexture, snowGroundTexture, volcanicGroundTexture, panelTexture, oceanTexture, asphaltTexture, roadTexture, iceRoadTexture, magmaRoadTexture, sidewalkTexture, facadeMaps, normalFrom, roughnessFrom, bumpFrom, helipadTexture } from './textures.js'
import { facadeBox, facadeCylinder, facadeSpire, tieredTowerGeometry, warehouseGeometry, domeShellGeometry, projectFlatUVs, roadGeometry, instanceFacadeUV, facadeBaseAO, ROAD_THICKNESS } from './cityGeometry.js'
import { BuildingExtras, StreetFurniture, RooftopLife, CivicDome, Trees, Signage, domeLayout } from './CityDetail.jsx'
import { useQualityTier } from './quality.js'
import { mulberry32, regionConfig, rotateAroundCity, coreAvenuePeriod, coreStreetMetrics, distanceToAvenueCenter, avenueInfillFootprint, getCityAvenueLines, avenuePose } from './balance.js'
import { fireIntensity } from './fire.js'
import { buildFarCityGrid } from './dragonRouting.js'
import { weatherForMission } from '../config/aircraft.js'
import { glowSpriteTexture, skyGlowTexture, oceanWaveTexture, cloudSeaTexture } from './textures.js'
import { CLOUD_LAYERS, CLOUD_SEA_SIZE, cloudLayerCount, cloudDrift, cloudOpacity } from './cloudSea.js'
import { useGameStore } from '../store.js'
import { NEOTIX_WALLS, NEOTIX_ACCENTS, NEOTIX_REVEALS } from './neotixTheme.js'
import OuterSetDressing from './OuterSetDressing.jsx'

function districtGap(layout, gx, gz) {
  const radius = Math.hypot(gx, gz)
  switch (layout) {
    case 'diagonal-avenue': return Math.abs(gx + gz) < 2.4
    case 'tower-district': return radius > 2 && (Math.abs(gx) < 1.2 || Math.abs(gz) < 1.2)
    case 'twin-centers': return Math.abs(gx) < 3.2
    case 'canyon-corridor': return Math.abs(gx) < 2.8
    case 'impact-crater': return radius > 3.0 && radius < 11.5
    case 'frozen-river': return Math.abs(gx - gz) < 3.5
    case 'dense-financial': return radius > 6 && radius < 9
    case 'industrial-yard': return Math.abs(gx) % 6 < 2.2
    case 'ice-fortress': return ((radius > 4.2 && radius < 7.2) || (radius > 11.2 && radius < 14.0)) && (Math.abs(gx) > 1.8 && Math.abs(gz) > 1.8)
    case 'radial-night': return Math.abs(gx) < 1.2 || Math.abs(gz) < 1.2 || Math.abs(gx - gz) < 1.4 || Math.abs(gx + gz) < 1.4
    case 'refinery': return Math.abs(gz) % 5 < 2
    case 'megacity': return Math.abs(gx) % 8 < 1.8 || Math.abs(gz) % 8 < 1.8
    case 'breach-ruins': return Math.abs(gx * 0.7 - gz * 1.2) < 2.6 || (radius > 4.5 && radius < 8 && Math.sin(gx * 0.9) > 0)
    case 'dragon-citadel': return (radius > 4.5 && radius < 8.5) && (Math.abs(gx) > 1.8 && Math.abs(gz) > 1.8)
    default: return false
  }
}

function layoutDensity(layout) {
  if (layout === 'dense-financial' || layout === 'megacity') return -0.12
  if (layout === 'breach-ruins') return 0.24
  if (layout === 'industrial-yard' || layout === 'refinery') return 0.06
  return 0
}

function layoutHeight(layout, radius) {
  if (layout === 'impact-crater') return radius <= 3 ? 0.85 : radius >= 11.5 && radius <= 16 ? 1.48 : 1.0
  if (layout === 'tower-district' || layout === 'dense-financial' || layout === 'megacity') return radius < 7 ? 1.5 : 1.2
  if (layout === 'industrial-yard' || layout === 'refinery' || layout === 'breach-ruins') return 0.72
  if (layout === 'ice-fortress') return radius <= 4 ? 1.45 : radius >= 14 ? 1.25 : 0.9
  if (layout === 'dragon-citadel') return radius <= 4 ? 1.55 : radius >= 9 && radius <= 13 ? 1.35 : 0.9
  if (layout === 'canyon-corridor') return Math.abs(radius) >= 2.8 && Math.abs(radius) <= 6 ? 1.45 : 1.0
  return 1
}

function Searchlights() {
  const g1 = useRef(), g2 = useRef()
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (g1.current) { g1.current.rotation.y = t * 0.4; g1.current.rotation.z = Math.sin(t * 0.7) * 0.5 }
    if (g2.current) { g2.current.rotation.y = -t * 0.35; g2.current.rotation.z = Math.cos(t * 0.6) * 0.5 }
  })
  const cone = (ref) => (
    <group ref={ref} position={[0, 42, 0]}>
      <mesh position={[0, 18, 0]}>
        <coneGeometry args={[6, 36, 12, 1, true]} />
        <meshBasicMaterial color="#fff7ae" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  )
  return <group>{cone(g1)}{cone(g2)}</group>
}

function Birds() {
  const g = useRef()
  const birds = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ id: i, a: (i / 14) * Math.PI * 2, r: 180 + Math.random() * 80, y: 110 + Math.random() * 30, s: 0.7 + Math.random() * 0.5 })), [])
  useFrame((state) => {
    if (!g.current) return
    g.current.rotation.y = state.clock.elapsedTime * 0.05
    g.current.children.forEach((b, i) => {
      const d = birds[i]
      b.position.x = Math.cos(d.a) * d.r
      b.position.z = Math.sin(d.a) * d.r
      b.position.y = d.y + Math.sin(state.clock.elapsedTime * 2 + i) * 2
      b.rotation.y = -d.a
      const flap = Math.sin(state.clock.elapsedTime * 8 + i) * 0.5
      b.children[0].rotation.z = flap; b.children[1].rotation.z = -flap
    })
  })
  return (
    <group ref={g}>
      {birds.map((b) => (
        <group key={b.id} scale={b.s}>
          <mesh position={[-0.6, 0, 0]} rotation={[0, 0, 0.3]}><boxGeometry args={[1.2, 0.08, 0.3]} /><meshStandardMaterial roughness={0.4} metalness={0.1} color="#1f2937" /></mesh>
          <mesh position={[0.6, 0, 0]} rotation={[0, 0, -0.3]}><boxGeometry args={[1.2, 0.08, 0.3]} /><meshStandardMaterial roughness={0.4} metalness={0.1} color="#1f2937" /></mesh>
        </group>
      ))}
    </group>
  )
}

// Pedestrians are one instanced mesh (one draw call instead of 48) with a
// per-instance colour, animated in place without allocating per frame.
function Pedestrians({ lines = [], sidewalk = 2 }) {
  const meshRef = useRef()
  // Walk on the kerb of a real avenue strip, not at a bare offset that might
  // belong to the other axis (which used to put people in empty ground).
  const people = useMemo(() => Array.from({ length: 48 }, (_, i) => {
    const line = lines.length ? lines[(Math.random() * lines.length) | 0] : null
    const lane = (Math.random() > 0.5 ? 1 : -1) * (((line && line.width) || 18) / 2 + sidewalk / 2)
    const length = (line && line.length) || 1200
    return {
      id: i, axis: (line && line.axis) || 'u', offset: (line && line.offset) || 0,
      centre: (line && line.centre) || 0, length, lane,
      pos: (Math.random() - 0.5) * length,
      speed: 2.5 + Math.random() * 2, dir: Math.random() > 0.5 ? 1 : -1,
      color: ['#fca5a5', '#93c5fd', '#fde68a', '#a7f3d0', '#ddd6fe'][i % 5],
    }
  }), [lines, sidewalk])
  const temp = useMemo(() => ({
    m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(),
    e: new THREE.Euler(), one: new THREE.Vector3(1, 1, 1), color: new THREE.Color(), pose: {},
  }), [])

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    people.forEach((p, i) => mesh.setColorAt(i, temp.color.set(p.color)))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [people, temp])

  useFrame((state, dt) => {
    const mesh = meshRef.current
    if (!mesh) return
    const { m, p, q, e, one, pose } = temp
    people.forEach((person, i) => {
      person.pos += person.speed * person.dir * dt
      const half = person.length / 2 - 4
      if (person.pos > half) person.pos = -half
      if (person.pos < -half) person.pos = half
      const bounce = Math.abs(Math.sin(state.clock.elapsedTime * 6 + i)) * 0.08
      avenuePose(person, person.pos, person.lane, person.dir, pose)
      q.setFromEuler(e.set(0, pose.yaw, 0))
      p.set(pose.x, 0.9 + bounce, pose.z)
      m.compose(p, q, one)
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  if (!people.length) return null
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, people.length]} frustumCulled={false} castShadow>
      <boxGeometry args={[0.56, 1.0, 0.3]} />
      <meshStandardMaterial roughness={0.6} metalness={0.05} color="#ffffff" />
    </instancedMesh>
  )
}

function Flags({ map }) {
  const refs = useRef([])
  useFrame((state) => {
    refs.current.forEach((f, i) => {
      if (!f) return
      f.rotation.y = Math.sin(state.clock.elapsedTime * 3 + i) * 0.5
      f.scale.x = 1 + Math.sin(state.clock.elapsedTime * 5 + i) * 0.15
    })
  })
  const spots = useMemo(() => {
    const m = map || { city: { x: 0, z: 0 }, rotationY: 0 }
    const base = [[-30, 0], [30, 20], [0, -35], [-20, 30]]
    return base.map(([u, v]) => {
      const c = Math.cos(m.rotationY), s = Math.sin(m.rotationY)
      // Grid frame -> world (matches rotateAroundCity with the city offset).
      return [m.city.x + u * c + v * s, 0, m.city.z - u * s + v * c]
    })
  }, [map])
  return (
    <group>
      {spots.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 5, 0]}><cylinderGeometry args={[0.08, 0.08, 10, 6]} /><meshStandardMaterial roughness={0.4} metalness={0.1} color="#9ca3af" /></mesh>
          <mesh ref={(el) => { refs.current[i] = el }} position={[0.9, 9, 0]}><boxGeometry args={[1.8, 1.1, 0.06]} /><meshStandardMaterial roughness={0.6} metalness={0.05} color={['#ef4444', '#3b82f6', '#f59e0b', '#10b981'][i]} side={THREE.DoubleSide} /></mesh>
        </group>
      ))}
    </group>
  )
}

function SkyExtras({ missionId = 1 }) {
  const weather = weatherForMission(missionId)
  const isAsh = weather.type === 'ash'
  const isBlizzard = weather.type === 'blizzard'
  const isStorm = weather.type === 'storm'
  const sunRef = useRef()
  const auroraRef = useRef()

  const silhouette = useMemo(() => {
    const rng = mulberry32(777 + missionId * 31)
    return Array.from({ length: 64 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.035
      const r = 1050 + rng() * 120
      const h = 24 + rng() * 76
      return {
        id: i, x: Math.cos(a) * r, z: Math.sin(a) * r, h,
        w: 16 + rng() * 28, d: 14 + rng() * 22, roof: rng(),
        color: isAsh ? '#40302b' : isBlizzard ? '#8496a8' : '#596b7d',
        // Rotate the local +Z face toward the island centre; -a alone leaves
        // the window grid tangent to the ring, so the lit facade is never seen.
        rotation: -a - Math.PI / 2,
      }
    })
  }, [isAsh, isBlizzard, missionId])

  const stars = useMemo(() => Array.from({ length: isAsh ? 220 : 0 }, (_, i) => {
    const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.45 + 0.1
    return { id: i, pos: [Math.cos(a) * Math.cos(e) * 900, Math.sin(e) * 900, Math.sin(a) * Math.cos(e) * 900] }
  }), [isAsh])

  // Distant silhouette towers get a sparse grid of lit windows. One instanced
  // draw call makes the fogged horizon read as occupied city rather than boxes.
  // Offshore towers must stand on land, not rise straight out of the ocean.
  // One instanced disc per silhouette block keeps this a single draw call.
  const islandRef = useRef()
  useLayoutEffect(() => {
    const mesh = islandRef.current
    if (!mesh) return
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color()
    silhouette.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, -0.9, b.z), q, new THREE.Vector3(b.w * 1.9, 1.8, b.d * 1.9))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, col.set(isAsh ? '#2a2321' : isBlizzard ? '#a8bccb' : '#5b6b72'))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [silhouette, isAsh, isBlizzard])

  const windowData = useMemo(() => {
    const out = []
    for (const b of silhouette) {
      if (b.h < 28) continue
      const c = Math.cos(b.rotation), s = Math.sin(b.rotation)
      for (let row = 0; row < 3; row++) {
        for (let col = -1; col <= 1; col++) {
          const lx = col * b.w * 0.26
          const lz = b.d / 2 + 0.3
          out.push({
            x: b.x + lx * c + lz * s,
            z: b.z - lx * s + lz * c,
            y: b.h * (0.34 + row * 0.2),
            rot: b.rotation,
          })
        }
      }
    }
    return out
  }, [silhouette])

  const windowsRef = useRef()
  useLayoutEffect(() => {
    const mesh = windowsRef.current
    if (!mesh) return
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
    const one = new THREE.Vector3(1, 1, 1)
    windowData.forEach((w, i) => {
      q.setFromEuler(e.set(0, w.rot, 0))
      m.compose(new THREE.Vector3(w.x, w.y, w.z), q, one)
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  }, [windowData])

  useFrame((state) => {
    if (sunRef.current) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 1.5) * 0.06
      sunRef.current.scale.set(s, s, s)
    }
    // The aurora is a GROUP of meshes, so it has no .material of its own -
    // animate each band's material instead (reading .material off the group
    // threw every frame on blizzard maps, missions 6-10).
    if (auroraRef.current) {
      const opacity = 0.18 + Math.sin(state.clock.elapsedTime * 0.7) * 0.1
      auroraRef.current.children.forEach((band) => {
        if (band.material) band.material.opacity = opacity
      })
    }
  })

  return (
    <group>
      {/* Sun / blood moon per region — soft round glow core (no square billboard) */}
      <sprite ref={sunRef} position={[1400, 1000, -1650]} scale={isAsh ? 220 : isStorm ? 130 : 160}>
        <spriteMaterial map={glowSpriteTexture()} color={isAsh ? '#ff6b35' : isStorm ? '#c3ccd8' : isBlizzard ? '#e0f2fe' : '#fff3b0'} transparent opacity={isStorm ? 0.5 : 0.9} depthWrite={false} fog={false} />
      </sprite>
      <sprite position={[1400, 1000, -1650]} scale={(isAsh ? 95 : 65) * 0.5}>
        <spriteMaterial map={glowSpriteTexture()} color={isAsh ? '#ff3b1f' : '#ffffff'} transparent opacity={isStorm ? 0.55 : 1} depthWrite={false} fog={false} />
      </sprite>
      {/* Distant towers sit on their own island shelves, not in open water. */}
      <instancedMesh ref={islandRef} args={[undefined, undefined, silhouette.length]} receiveShadow>
        <cylinderGeometry args={[1, 1.08, 1, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={1} metalness={0} />
      </instancedMesh>
      {/* Layered, fogged skyline gives the horizon depth instead of a ring of flat boxes. */}
      {silhouette.map((b) => (
        <group key={b.id} position={[b.x, 0, b.z]} rotation={[0, b.rotation, 0]}>
          <mesh castShadow position={[0, b.h / 2, 0]}>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color={b.color} roughness={0.96} metalness={0.02} />
          </mesh>
          {b.roof > 0.38 && (
            <mesh position={[0, b.h + (b.roof > 0.8 ? 5 : 1.5), 0]}>
              <boxGeometry args={[b.w * 0.68, b.roof > 0.8 ? 10 : 3, b.d * 0.72]} />
              <meshStandardMaterial color={b.color} roughness={0.96} />
            </mesh>
          )}
          {b.roof > 0.9 && (
            <mesh position={[0, b.h + 11, 0]}>
              <cylinderGeometry args={[0.12, 0.12, 12, 6]} />
              <meshStandardMaterial color="#46515a" roughness={0.78} metalness={0.25} />
            </mesh>
          )}
        </group>
      ))}
      {windowData.length > 0 && (
        <instancedMesh ref={windowsRef} args={[undefined, undefined, windowData.length]} frustumCulled={false}>
          <boxGeometry args={[1.1, 1.7, 0.12]} />
          <meshBasicMaterial
            color={isAsh ? '#ff9d5c' : isBlizzard ? '#dbeafe' : '#ffe0a8'}
            transparent opacity={0.72} fog={false} toneMapped={false}
          />
        </instancedMesh>
      )}
      {/* Aurora bands (Frozen Sky) */}
      {isBlizzard && (
        <group ref={auroraRef}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[0, 260 + i * 40, -400 - i * 80]} rotation={[0.4, 0, 0]}>
              <planeGeometry args={[900, 40 - i * 8]} />
              <meshBasicMaterial color="#34d399" transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} fog={false} />
            </mesh>
          ))}
        </group>
      )}
      {/* Stars (Ashen night) */}
      {stars.map((s) => (
        <mesh key={s.id} position={s.pos}>
          <sphereGeometry args={[2.2, 6, 6]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.9} fog={false} />
        </mesh>
      ))}
    </group>
  )
}

function Ocean({ missionId }) {
  const matRef = useRef()
  const weather = weatherForMission(missionId)
  const isStorm = weather.type === 'storm'
  const isBlizzard = weather.type === 'blizzard'
  const isAsh = weather.type === 'ash'

  useFrame((state) => {
    const m = matRef.current
    const ox = state.clock.elapsedTime * 0.01, oy = state.clock.elapsedTime * 0.007
    if (m?.map) { m.map.offset.x = ox; m.map.offset.y = oy }
    if (m?.normalMap) { m.normalMap.offset.x = ox; m.normalMap.offset.y = oy }
  })

  // Pull the sea toward this mission variant's sky/fog colour so the weather
  // reads as one atmosphere across the island and the open water.
  const oceanBase = isBlizzard ? '#9bc8e8' : isAsh ? '#181214' : isStorm ? '#364452' : '#1d6fb8'
  const oceanColor = `#${new THREE.Color(oceanBase).lerp(new THREE.Color(weather.bg || oceanBase), 0.18).getHexString()}`
  const roughness = isBlizzard ? 0.38 : isAsh ? 0.42 : isStorm ? 0.32 : 0.14
  const clearcoat = isBlizzard ? 0.85 : isAsh ? 0.3 : 0.68

  return (
    <mesh position={[0, -1.2, 0]}>
      <boxGeometry args={[6000, 1, 6000]} />
      <meshPhysicalMaterial
        ref={matRef}
        roughness={roughness}
        metalness={isStorm || isAsh ? 0.22 : 0.08}
        color={oceanColor}
        map={oceanTexture()}
        normalMap={normalFrom(oceanWaveTexture(), 2.4)}
        normalScale={[0.8, 0.8]}
        roughnessMap={roughnessFrom(oceanTexture(), { contrast: 1.5, floor: 0.05, ceil: 0.5 })}
        clearcoat={clearcoat}
        clearcoatRoughness={isBlizzard ? 0.25 : 0.14}
        transparent
        opacity={0.97}
        envMapIntensity={isStorm ? 1.1 : isBlizzard ? 1.6 : 1.3}
      />
    </mesh>
  )
}

function CloudSea({ weather }) {
  const tier = useQualityTier()
  const reduceMotion = useGameStore((s) => s.reduceMotion)
  const layerCount = cloudLayerCount(tier)
  const layers = useMemo(() => CLOUD_LAYERS.slice(0, layerCount), [layerCount])
  // One seamless tile shared by every layer; each layer's repeat is baked into
  // its own UVs, so no texture clones (and no extra GPU uploads) are needed.
  const tex = useMemo(() => cloudSeaTexture(), [])
  const geometries = useMemo(() => layers.map((layer) => {
    const g = new THREE.PlaneGeometry(CLOUD_SEA_SIZE, CLOUD_SEA_SIZE)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * layer.repeat, uv.getY(i) * layer.repeat)
    uv.needsUpdate = true
    return g
  }), [layers])
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries])
  const tint = useMemo(() => {
    const target = weather?.bg || weather?.fog || '#dbe8f2'
    return CLOUD_LAYERS.map((layer) => `#${new THREE.Color(layer.color).lerp(new THREE.Color(target), 0.18).getHexString()}`)
  }, [weather?.bg, weather?.fog])
  const meshRefs = useRef([])

  useFrame((state) => {
    const cam = state.camera
    const elapsed = state.clock.elapsedTime
    for (let i = 0; i < layers.length; i++) {
      const mesh = meshRefs.current[i]
      if (!mesh) continue
      const layer = layers[i]
      const drift = cloudDrift(layer, elapsed, reduceMotion)
      // World-anchored: the plane does NOT follow the aircraft. Only the slow
      // wind drift moves it, so flying produces real parallax against the haze.
      mesh.position.x = drift.x
      mesh.position.z = drift.z
      mesh.material.opacity = cloudOpacity(layer, cam.position.y)
    }
  })

  return (
    <group>
      {layers.map((layer, i) => (
        <mesh
          key={layer.name}
          ref={(el) => { meshRefs.current[i] = el }}
          geometry={geometries[i]}
          position={[0, layer.y, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <meshBasicMaterial
            map={tex}
            color={tint[i]}
            transparent
            opacity={layer.opacity}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  )
}

function Beacon({ front = 1 }) {
  const ref = useRef()
  useFrame((state) => {
    if (!ref.current) return
    const s = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.4
    ref.current.scale.set(s, s, s)
    ref.current.rotation.y += 0.02
  })
  const color = front === 2 ? '#7dd3fc' : front === 3 ? '#ff6600' : '#ffe6a0'
  const emissive = front === 2 ? '#38bdf8' : front === 3 ? '#ff3300' : '#ffb52e'
  const ringColor = front === 2 ? '#bae6fd' : front === 3 ? '#ff8800' : '#ffd77a'
  return (
    <group ref={ref} position={[0, 56, 0]}>
      <mesh>
        <octahedronGeometry args={[2, 1]} />
        <meshStandardMaterial roughness={0.28} metalness={0.08} color={color} emissive={emissive} emissiveIntensity={2.5} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.2, 0.12, 8, 24]} />
        <meshBasicMaterial color={ringColor} />
      </mesh>
    </group>
  )
}

// Moving traffic as four instanced meshes (body, cabin, headlights, taillights)
// instead of four meshes per car: 280 draw calls became 4, so the streets stay
// alive on the low tier too.
function Traffic({ lines = [] }) {
  const bodyRef = useRef()
  const cabinRef = useRef()
  const headRef = useRef()
  const tailRef = useRef()
  // Each car belongs to one avenue strip (axis + offset + clipped extent).
  // Picking a bare offset and a random direction used to send half the cars
  // down the wrong axis, i.e. straight through empty ground.
  const cars = useMemo(() => Array.from({ length: 70 }, (_, i) => {
    const line = lines.length ? lines[(Math.random() * lines.length) | 0] : null
    const width = (line && line.width) || 18
    const laneMax = Math.max(2.4, width / 2 - 1.4)
    const length = (line && line.length) || 1200
    return {
      id: i, axis: (line && line.axis) || 'u', offset: (line && line.offset) || 0,
      centre: (line && line.centre) || 0, length,
      lane: (Math.random() > 0.5 ? 1 : -1) * Math.min(4, laneMax),
      pos: (Math.random() - 0.5) * length,
      speed: 18 + Math.random() * 22,
      color: ['#ef4444', '#3b82f6', '#f59e0b', '#e5e7eb', '#10b981', '#111827'][i % 6],
      dir: Math.random() > 0.5 ? 1 : -1,
    }
  }), [lines])

  // Part offsets are baked into the geometries, so one matrix drives the whole car.
  const parts = useMemo(() => {
    const body = new THREE.BoxGeometry(2.2, 0.9, 4.2)
    const cabin = new THREE.BoxGeometry(1.9, 0.6, 2)
    cabin.translate(0, 0.55, -0.4)
    const head = new THREE.BoxGeometry(0.5, 0.25, 0.1)
    head.translate(0, 0, -2.15)
    const tail = new THREE.BoxGeometry(0.5, 0.25, 0.1)
    tail.translate(0, 0, 2.15)
    return { body, cabin, head, tail }
  }, [])
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts])

  const temp = useMemo(() => ({
    m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(),
    e: new THREE.Euler(), one: new THREE.Vector3(1, 1, 1), color: new THREE.Color(), pose: {},
  }), [])

  useLayoutEffect(() => {
    const mesh = bodyRef.current
    if (!mesh) return
    cars.forEach((c, i) => mesh.setColorAt(i, temp.color.set(c.color)))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [cars, temp])

  useFrame((_, dt) => {
    const body = bodyRef.current
    if (!body) return
    const { m, p, q, e, one, pose } = temp
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]
      c.pos += c.speed * c.dir * dt
      // Turn around at the island-clipped end of THIS strip, not at a global
      // magic number that could be far past the asphalt.
      const half = c.length / 2 - 6
      if (c.pos > half) c.pos = -half
      if (c.pos < -half) c.pos = half
      avenuePose(c, c.pos, c.lane, c.dir, pose)
      q.setFromEuler(e.set(0, pose.yaw, 0))
      p.set(pose.x, 0.6, pose.z)
      m.compose(p, q, one)
      body.setMatrixAt(i, m)
      if (cabinRef.current) cabinRef.current.setMatrixAt(i, m)
      if (headRef.current) headRef.current.setMatrixAt(i, m)
      if (tailRef.current) tailRef.current.setMatrixAt(i, m)
    }
    body.instanceMatrix.needsUpdate = true
    if (cabinRef.current) cabinRef.current.instanceMatrix.needsUpdate = true
    if (headRef.current) headRef.current.instanceMatrix.needsUpdate = true
    if (tailRef.current) tailRef.current.instanceMatrix.needsUpdate = true
  })

  if (!cars.length) return null
  return (
    <group>
      {/* Frustum culling is off: the instances move, so the bounds computed at
          the first frame would cull cars that drive across the city. */}
      <instancedMesh ref={bodyRef} args={[parts.body, undefined, cars.length]} frustumCulled={false} castShadow>
        <meshStandardMaterial roughness={0.35} metalness={0.5} color="#ffffff" />
      </instancedMesh>
      <instancedMesh ref={cabinRef} args={[parts.cabin, undefined, cars.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.15} metalness={0.2} color="#1e293b" />
      </instancedMesh>
      <instancedMesh ref={headRef} args={[parts.head, undefined, cars.length]} frustumCulled={false}>
        <meshStandardMaterial color="#fff7ae" emissive="#ffec8b" emissiveIntensity={2} />
      </instancedMesh>
      <instancedMesh ref={tailRef} args={[parts.tail, undefined, cars.length]} frustumCulled={false}>
        <meshStandardMaterial color="#ff2222" emissive="#ff0000" emissiveIntensity={1.5} />
      </instancedMesh>
    </group>
  )
}

const COLORS = ['#e74c3c', '#3498db', '#f1c40f', '#95a5a6', '#9b59b6', '#2ecc71', '#e67e22', '#1abc9c']
// Neutral concrete tones mixed into every palette: real skylines are not one
// hue, and they break up the beige carpet the region palettes otherwise make.
const NEUTRAL_COLORS = ['#9aa3a8', '#8b949a', '#a9b1b6', '#7e878d', '#b3b9bc']
const MUTED_TARGET = new THREE.Color('#c8ced2')
// Pull saturated palette colours towards concrete grey so facades read as
// painted masonry rather than flat primary colour.
function mutedColor(hex, amount = 0.3) {
  return `#${new THREE.Color(hex).lerp(MUTED_TARGET, amount).getHexString()}`
}
export const ARENA_RADIUS = 650 // hard restriction — plane clamped here, far city is visual only

// Seeded per-mission cities via balance.js (mulberry32 + regionConfig)

// Clouds handled by drei volumetric Clouds in Scene (box clouds removed — too repetitive)

function Mountains({ missionId = 1 }) {
  const weather = weatherForMission(missionId)
  const { peaks, ridges } = useMemo(() => {
    const rng = mulberry32(555 + missionId * 97)
    const peaks = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2 + rng() * 0.25
      const r = 1150 + rng() * 180
      return { id: i, pos: [Math.cos(a) * r, 0, Math.sin(a) * r], h: 50 + rng() * 90, w: 40 + rng() * 55, kind: rng() }
    })
    // A farther, lower ridge band sits behind the main peaks. Because fog
    // thickens with distance it reads as a hazy second layer, giving the
    // horizon real depth instead of one ring of rock.
    const ridges = Array.from({ length: 30 }, (_, i) => {
      const a = (i / 30) * Math.PI * 2 + rng() * 0.22
      const r = 1430 + rng() * 240
      return { id: i, pos: [Math.cos(a) * r, 0, Math.sin(a) * r], h: 36 + rng() * 74, w: 58 + rng() * 84, kind: rng() }
    })
    return { peaks, ridges }
  }, [missionId])
  const ridgeColor = weather.type === 'ash' ? '#302a28' : weather.type === 'blizzard' ? '#748ba1' : '#4d5d6e'
  // The distant peaks are offshore too: give each a land shelf so they read as
  // islands rather than rock rising out of the water.
  const islandRef = useRef()
  const offshore = useMemo(() => [...ridges, ...peaks], [ridges, peaks])
  useLayoutEffect(() => {
    const mesh = islandRef.current
    if (!mesh) return
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color()
    offshore.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.pos[0], -1.1, p.pos[2]), q, new THREE.Vector3(p.w * 1.3, 2.2, p.w * 1.15))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, col.set(ridgeColor))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [offshore, ridgeColor])
  return (
    <group>
      <instancedMesh ref={islandRef} args={[undefined, undefined, offshore.length]} receiveShadow>
        <cylinderGeometry args={[1, 1.1, 1, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={1} metalness={0} />
      </instancedMesh>
      {ridges.map((p) => (
        <mesh key={`r${p.id}`} position={[p.pos[0], p.h * 0.3, p.pos[2]]} rotation={[0, p.kind * 20, 0]} scale={[p.w, p.h * 0.6, p.w * 0.8]}>
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial roughness={1} metalness={0} color={ridgeColor} flatShading />
        </mesh>
      ))}
      {peaks.map((p) => (
        <group key={p.id} position={[p.pos[0], 0, p.pos[2]]} rotation={[0, p.kind * 20, 0]}>
          {/* Rocky irregular peaks (icosahedron, flat-shaded) — no triangle cones */}
          <mesh position={[0, p.h * 0.35, 0]} scale={[p.w, p.h * 0.7, p.w * 0.8]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial roughness={0.95} metalness={0.02} color={weather.type === 'ash' ? '#292524' : weather.type === 'blizzard' ? '#94a3b8' : '#6b7c8d'} flatShading />
          </mesh>
          <mesh position={[p.w * 0.3, p.h * 0.2, p.w * 0.2]} scale={[p.w * 0.6, p.h * 0.45, p.w * 0.5]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial roughness={0.95} metalness={0.02} color={weather.type === 'ash' ? '#44403c' : '#64748b'} flatShading />
          </mesh>
          {weather.type === 'blizzard' && <mesh position={[0, p.h * 0.65, 0]} scale={[p.w * 0.35, p.h * 0.25, p.w * 0.35]}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial roughness={0.9} metalness={0.02} color="#f8fafc" flatShading /></mesh>}
          {weather.type === 'ash' && <mesh position={[0, p.h * 0.62, 0]} scale={[p.w * 0.3, p.h * 0.2, p.w * 0.3]}><icosahedronGeometry args={[1, 1]} /><meshStandardMaterial roughness={0.4} metalness={0.1} color="#ff6600" emissive="#ff4400" emissiveIntensity={1.5} flatShading /></mesh>}
        </group>
      ))}
    </group>
  )
}

// Far city: instanced skyline and facade details to 600m; these buildings are not destructible.
//
// The skyline is built as a small number of instanced archetypes (glass box,
// concrete box, drum, spire, crown) plus instanced rooftop kits. Every piece of
// architecture below is therefore one draw call per archetype, not one per
// building, which is what keeps the extra depth affordable in flight.
function farHash(b, salt = 0) {
  const v = Math.sin(b.x * 12.9898 + b.z * 78.233 + salt * 37.719) * 43758.5453
  return v - Math.floor(v)
}

function FarCity({ missionId = 1, pixelArt = false }) {
  const glassRef = useRef()
  const stoneRef = useRef()
  const cylRef = useRef()
  const spireRef = useRef()
  const crownRef = useRef()
  const plinthRef = useRef()
  const parapetRef = useRef()
  const gearRef = useRef()
  const penthouseRef = useRef()
  const helipadRef = useRef()
  const mastRef = useRef()
  const lightRef = useRef()
  const setbackRef = useRef()
  const upperRef = useRef()
  const shoulderRef = useRef()
  const topRef = useRef()
  const corniceRef = useRef()
  const roundRef = useRef()
  const roundCapRef = useRef()
  const spireExtRef = useRef()
  const finialRef = useRef()
  const cfg = regionConfig(missionId)
  const maps = useMemo(() => facadeMaps(), [])
  // Far towers share the core's facade module; the shader rescales it per
  // instance so distant blocks keep real storeys instead of one giant streak.
  const farGlassMaterial = useMemo(() => facadeBaseAO(instanceFacadeUV(new THREE.MeshPhysicalMaterial({
    roughness: 0.16,
    metalness: 0.62,
    map: maps.map,
    normalMap: maps.normal,
    roughnessMap: maps.rough,
    bumpMap: maps.bump,
    bumpScale: 0.22,
    emissiveMap: maps.glow,
    emissive: new THREE.Color('#9fc3d4'),
    // Bright weather already lights every window; a strong emissive layer on
    // top of the sky probe clipped the skyline to flat white. Keep it subtle
    // in daylight and let the night beacons carry the night-time legibility.
    emissiveIntensity: 0.24,
    normalScale: new THREE.Vector2(0.55, 0.55),
    clearcoat: 0.42,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.05,
  })), { height: 14, floor: 0.52 }), [maps])
  const farConcreteMaterial = useMemo(() => facadeBaseAO(instanceFacadeUV(new THREE.MeshStandardMaterial({
    roughness: 0.86,
    metalness: 0.08,
    map: maps.map,
    normalMap: maps.normal,
    roughnessMap: maps.rough,
    bumpMap: maps.bump,
    bumpScale: 0.32,
    emissiveMap: maps.glow,
    emissive: new THREE.Color('#8fb6c9'),
    emissiveIntensity: 0.1,
    normalScale: new THREE.Vector2(0.8, 0.8),
    envMapIntensity: 0.72,
  })), { height: 10, floor: 0.56 }), [maps])
  const far = useMemo(() => {
    const rng = mulberry32(cfg.seed + 999)
    const map = cfg.map
    const step = map.outerStep
    // Gaps must follow the SAME grid as the paved avenues. The old outer
    // period almost never lined up with a lattice cell, so towers were
    // generated on top of the asphalt.
    const avenuePeriod = coreAvenuePeriod(map)
    const { avenueWidth, sidewalk } = coreStreetMetrics(map)
    // Road setbacks are filled with footprint-clamped frontage buildings
    // instead of being left as bare ground (see avenueInfillFootprint).
    // The island ground is a square of half-width 700 and the coastline
    // (foam ring) is a circle at radius 690 - the outer skyline must stay
    // inside the coast or the towers stand in the sea.
    const extent = Math.ceil(690 / step)
    const list = []
    for (let gx = -extent; gx <= extent; gx++) {
      for (let gz = -extent; gz <= extent; gz++) {
        // Lattice coordinates in the (rotated) street grid, around the island centre.
        const lu = gx * step
        const lv = gz * step
        const dist = Math.hypot(lu, lv)
        if (dist < 120) continue
        if (dist > 680) continue // stay on the island, inside the coastline
        // Avenues: reserve every strip the core road grid actually paves.
        // lu/lv are city-relative, which is the same frame as the avenue
        // centreline grid, so this works for any outerStep/coreStep pairing.
        const gapU = distanceToAvenueCenter(lu, avenuePeriod)
        const gapV = distanceToAvenueCenter(lv, avenuePeriod)
        const footprint = avenueInfillFootprint(
          gapU, gapV, { avenueWidth, sidewalk }, 12 + rng() * 10, 10 + rng() * 10,
        )
        if (!footprint) continue
        if (districtGap(cfg.layout, gx, gz)) continue
        const world = rotateAroundCity(map, lu, lv)
        // Keep the skyline on the island: the coastline (foam ring) is a circle
        // at radius 690, so a tower beyond it would stand in the sea.
        if (Math.hypot(world.x, world.z) > 680) continue
        // Keep the skyline clear of the destructible city core.
        if (Math.hypot(world.x - map.city.x, world.z - map.city.z) < 140) continue
        // District clustering: noise gaps become parks/plazas (breaks the carpet repetition)
        const cluster = Math.sin(world.x * 0.012 + missionId) * Math.cos(world.z * 0.011 - missionId) + Math.sin((world.x + world.z) * 0.007)
        // Per-mission bias: the skyline grows towards one bearing and thins out
        // on the opposite side, so every mission has a recognisable silhouette.
        const bearing = Math.atan2(world.x, world.z)
        const bias = Math.cos(bearing - map.outerBias) * 0.16
        if (rng() < THREE.MathUtils.clamp(0.16 + cluster * 0.18 + bias + layoutDensity(cfg.layout), 0.04, 0.6)) continue
        const roll = rng()
        const industrial = cfg.layout === 'industrial-yard' || cfg.layout === 'refinery'
        const kind = industrial
          ? roll < 0.48 ? 0 : roll < 0.82 ? 1 : 2
          : roll < 0.62 ? 0 : roll < 0.86 ? 1 : 2
        const supertallChance = cfg.layout === 'tower-district' || cfg.layout === 'dense-financial' || cfg.layout === 'megacity' ? 0.18 : 0.06
        const supertall = !footprint.clamped && rng() < supertallChance
        const baseHeight = supertall ? 100 + rng() * 45 : 18 + rng() * cfg.farH
        let h = baseHeight * layoutHeight(cfg.layout, Math.hypot(gx, gz))
        // Squeezed frontage lots become low-rise shops/podiums instead of
        // impossibly thin towers squeezed against the kerb.
        if (footprint.clamped) h = Math.min(h, 20 + rng() * 18)
        list.push({
          x: world.x + (rng() - 0.5) * 2 * footprint.jitter,
          z: world.z + (rng() - 0.5) * 2 * footprint.jitter, h,
          w: footprint.w, d: footprint.d,
          roofH: 5 + rng() * 10, crown: kind === 0 && rng() < 0.34,
          // Supertall towers get a narrower upper tier: a cheap instanced
          // second mass that breaks up the "one extruded box" silhouette.
          setback: supertall && rng() < 0.72,
          supertall,
          roofType: rng(),
          color: pixelArt
            ? NEOTIX_WALLS[Math.floor(rng() * NEOTIX_WALLS.length)]
            : mutedColor(rng() < 0.44 ? NEUTRAL_COLORS[Math.floor(rng() * NEUTRAL_COLORS.length)] : cfg.colors[Math.floor(rng() * cfg.colors.length)], 0.38),
          kind,
        })
      }
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId, pixelArt])

  useEffect(() => {
    // One static grid per mission, shared by dragon steering and shot occlusion.
    const grid = buildFarCityGrid(far)
    gameRef.farBuildings = far
    gameRef.farCityGrid = grid
    gameRef.farGrid = grid
    return () => {
      if (gameRef.farBuildings === far) gameRef.farBuildings = []
      if (gameRef.farCityGrid === grid) gameRef.farCityGrid = null
      if (gameRef.farGrid === grid) gameRef.farGrid = null
    }
  }, [far])

  // Districts: cluster noise creates gaps/parks so the ring isn't a uniform carpet.
  // Boxes are split by material response: tall/stepped towers read as glass,
  // low blocks as painted concrete.
  const boxes = useMemo(() => far.filter((b) => b.kind === 0), [far])
  const glassBoxes = useMemo(() => boxes.filter((b) => b.h > 58 || b.setback), [boxes])
  const stoneBoxes = useMemo(() => boxes.filter((b) => !(b.h > 58 || b.setback)), [boxes])
  const cyls = useMemo(() => far.filter((b) => b.kind === 1), [far])
  const spires = useMemo(() => far.filter((b) => b.kind === 2), [far])
  // A crown and a setback both add a roof mass; emitting both interpenetrates
  // them. The taller setback wins, and the beacon rides whichever roof remains.
  const crowns = useMemo(() => boxes.filter((b) => b.crown && !b.setback), [boxes])
  const litTowers = useMemo(() => far.filter((b) => b.h > 72), [far])
  const plinths = useMemo(() => far.filter((b) => b.kind !== 2), [far])
  const parapets = useMemo(() => boxes.filter((b) => !b.crown && !b.setback), [boxes])
  const gear = useMemo(() => boxes.filter((b) => !b.crown && farHash(b, 1) > 0.36).slice(0, 150), [boxes])
  const penthouses = useMemo(() => boxes.filter((b) => !b.crown && b.h > 34 && farHash(b, 2) > 0.58).slice(0, 90), [boxes])
  const helipads = useMemo(() => boxes.filter((b) => !b.crown && b.h > 58 && farHash(b, 3) > 0.82).slice(0, 36), [boxes])
  const masts = useMemo(() => boxes.filter((b) => b.h > 78 && farHash(b, 4) > 0.64).slice(0, 48), [boxes])
  // A supertall's upper tier must continue its body's shape language: boxes get
  // stacked slabs, round towers get a narrower drum, spires extend their taper.
  // Mixing these (a box dropped on a cylinder) was the visible mismatch.
  const boxSetbacks = useMemo(() => far.filter((b) => b.setback && b.kind === 0), [far])
  const boxSetbacksTall = useMemo(() => boxSetbacks.filter((b) => b.h > 88), [boxSetbacks])
  const boxSetbacksShort = useMemo(() => boxSetbacks.filter((b) => b.h <= 88), [boxSetbacks])
  const roundSetbacks = useMemo(() => far.filter((b) => b.setback && b.kind === 1), [far])
  const spireExtensions = useMemo(() => far.filter((b) => b.setback && b.kind === 2), [far])
  const tierH = (b) => 12 + b.h * 0.16

  useLayoutEffect(() => {
    // Far towers are placed on the rotated street lattice but their instance
    // boxes are axis-aligned by default. Turn them with the grid so their
    // footprints (and the setback clearance) line up with the avenues.
    const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.map.rotationY)
    const fill = (mesh, list, roof = false) => {
      if (!mesh) return
      const m = new THREE.Matrix4(), col = new THREE.Color()
      list.forEach((b, i) => {
        const h = roof ? b.roofH : b.h
        const y = roof ? b.h + h * 0.5 : h * 0.5
        m.compose(new THREE.Vector3(b.x, y, b.z), rotation, new THREE.Vector3(roof ? b.w * 0.7 : b.w, h, roof ? b.d * 0.7 : b.d))
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, col.set(b.color))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    fill(glassRef.current, glassBoxes)
    fill(stoneRef.current, stoneBoxes)
    fill(cylRef.current, cyls)
    fill(spireRef.current, spires)
    fill(crownRef.current, crowns, true)

    const fillAt = (mesh, list, place, tint) => {
      if (!mesh) return
      const m = new THREE.Matrix4(), col = new THREE.Color()
      list.forEach((b, i) => {
        const { p, s } = place(b)
        m.compose(p, rotation, s)
        mesh.setMatrixAt(i, m)
        if (tint && mesh.instanceColor) mesh.setColorAt(i, col.set(tint(b)))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    const v3 = (x, y, z) => new THREE.Vector3(x, y, z)
    // A setback tower's *roof* is the top of its upper tier, not the base
    // height used by the collision contract. Rooftop props must ride that roof
    // or they end up buried inside the extra mass.
    const roofY = (b) => b.h + (b.setback ? tierH(b) : 0)
    const roofK = (b) => (b.setback ? 0.58 : 1)

    // Ground plinth/collar: every far tower gets a wider base so it reads as
    // founded in the block instead of dropped onto the pavement.
    fillAt(plinthRef.current, plinths, (b) => ({
      p: v3(b.x, 0.7, b.z), s: v3(b.w + 1.8, 1.4, b.d + 1.8),
    }))

    // Raised parapet / roof band on flat-top boxes.
    fillAt(parapetRef.current, parapets, (b) => ({
      p: v3(b.x, b.h + 0.35, b.z), s: v3(b.w + 0.45, 0.7, b.d + 0.45),
    }))

    // Rooftop kit: HVAC blocks, mechanical penthouses, helipads, comms masts.
    // Offsets and sizes follow the upper tier's narrower footprint on setback
    // towers so nothing overhangs or sinks into the mass below.
    fillAt(gearRef.current, gear, (b) => {
      const k = roofK(b)
      return {
        p: v3(b.x + (farHash(b, 5) - 0.5) * b.w * k * 0.34, roofY(b) + 0.8, b.z + (farHash(b, 6) - 0.5) * b.d * k * 0.34),
        s: v3(b.w * k * 0.2, 1.6, b.d * k * 0.2),
      }
    })
    fillAt(penthouseRef.current, penthouses, (b) => {
      const k = roofK(b)
      return {
        p: v3(b.x - b.w * k * 0.1, roofY(b) + 1.5, b.z + b.d * k * 0.08),
        s: v3(b.w * k * 0.38, 3.0, b.d * k * 0.3),
      }
    })
    fillAt(helipadRef.current, helipads, (b) => {
      const k = roofK(b)
      return {
        p: v3(b.x + b.w * k * 0.16, roofY(b) + 0.08, b.z - b.d * k * 0.12),
        s: v3(b.w * k * 0.55, 1, b.d * k * 0.55),
      }
    })
    fillAt(mastRef.current, masts, (b) => {
      const k = roofK(b)
      return {
        p: v3(b.x + b.w * k * 0.18, roofY(b) + 5.4, b.z - b.d * k * 0.12),
        s: v3(1, 9 + farHash(b, 7) * 5, 1),
      }
    })

    // Rectangular towers: a crisp stacked slab with shoulder cornices.
    fillAt(corniceRef.current, boxSetbacks, (b) => ({
      p: v3(b.x, b.h + 0.35, b.z), s: v3(b.w * 0.72, 0.7, b.d * 0.72),
    }))
    fillAt(setbackRef.current, boxSetbacksShort, (b) => ({
      p: v3(b.x, b.h + tierH(b) * 0.5, b.z), s: v3(b.w * 0.62, tierH(b), b.d * 0.62),
    }), (b) => b.color)
    // The tall variant runs the FULL extra height (matching the published
    // collision roof); the shoulder below is a projecting belt course, not a
    // false roof. Without this the top cap floated above a shortened tower.
    fillAt(upperRef.current, boxSetbacksTall, (b) => ({
      p: v3(b.x, b.h + tierH(b) * 0.5, b.z), s: v3(b.w * 0.55, tierH(b), b.d * 0.55),
    }), (b) => b.color)
    fillAt(shoulderRef.current, boxSetbacksTall, (b) => ({
      p: v3(b.x, b.h + tierH(b) * 0.58, b.z), s: v3(b.w * 0.7, 0.5, b.d * 0.7),
    }))
    fillAt(topRef.current, boxSetbacks, (b) => ({
      p: v3(b.x, b.h + tierH(b) + 0.35, b.z), s: v3(b.w * 0.52, 0.7, b.d * 0.52),
    }))

    // Round towers: a narrower drum in the same profile, capped by a shallow
    // disc so the silhouette terminates smoothly instead of squaring off.
    fillAt(roundRef.current, roundSetbacks, (b) => ({
      p: v3(b.x, b.h + tierH(b) * 0.5, b.z), s: v3(b.w * 0.6, tierH(b), b.d * 0.6),
    }), (b) => b.color)
    fillAt(roundCapRef.current, roundSetbacks, (b) => ({
      p: v3(b.x, b.h + tierH(b) + 0.5, b.z), s: v3(b.w * 0.66, 1, b.d * 0.66),
    }))

    // Spires: continue the same tapered profile, then a small finial.
    fillAt(spireExtRef.current, spireExtensions, (b) => ({
      // Same x/z scale as the body so the taper's base radius meets the top of
      // the lower spire exactly — no notch where the two meshes join.
      p: v3(b.x, b.h + tierH(b) * 0.5, b.z), s: v3(b.w, tierH(b), b.d),
    }), (b) => b.color)
    fillAt(finialRef.current, spireExtensions, (b) => ({
      p: v3(b.x, b.h + tierH(b) + 0.8, b.z), s: v3(1, 1, 1),
    }))

    const lm = lightRef.current
    if (lm) {
      const m = new THREE.Matrix4()
      litTowers.forEach((b, i) => {
        const top = b.h + (b.crown ? b.roofH : b.setback ? tierH(b) : 0) + (b.h > 78 && farHash(b, 4) > 0.64 ? 10 : 0)
        m.compose(new THREE.Vector3(b.x, top + 1.5, b.z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1))
        lm.setMatrixAt(i, m)
      })
      lm.instanceMatrix.needsUpdate = true
    }
  }, [boxSetbacks, boxSetbacksShort, boxSetbacksTall, boxes, crowns, cyls, far, gear, glassBoxes, helipads, litTowers, masts, parapets, penthouses, plinths, roundSetbacks, spireExtensions, spires, stoneBoxes])

  useFrame((state) => {
    if (lightRef.current) lightRef.current.material.emissiveIntensity = 0.7 + Math.sin(state.clock.elapsedTime * 2.5) * 0.3
  })

  // One material family per body shape. Upper tiers reuse the body's material
  // so the step reads as architecture, not a different building glued on.
  const panelMat = useMemo(() => facadeBaseAO(new THREE.MeshPhysicalMaterial({
    roughness: 0.3,
    metalness: 0.42,
    map: panelTexture(),
    normalMap: normalFrom(panelTexture(), 2),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: roughnessFrom(panelTexture(), { contrast: 1.4, floor: 0.2 }),
    bumpMap: bumpFrom(panelTexture(), 0.5),
    bumpScale: 0.2,
    clearcoat: 0.3,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.15,
  }), { height: 14, floor: 0.5 }), [])
  const capMat = useMemo(() => facadeBaseAO(new THREE.MeshStandardMaterial({
    roughness: 0.86,
    metalness: 0.06,
    map: concreteTexture(),
    normalMap: normalFrom(concreteTexture(), 2),
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: roughnessFrom(concreteTexture(), { contrast: 1.3, floor: 0.6 }),
    bumpMap: bumpFrom(concreteTexture(), 0.6),
    bumpScale: 0.28,
    envMapIntensity: 0.78,
  }), { height: 8, floor: 0.66 }), [])
  const gearMat = useMemo(() => new THREE.MeshStandardMaterial({
    roughness: 0.6,
    metalness: 0.32,
    color: '#87919a',
    map: panelTexture(),
    bumpMap: bumpFrom(panelTexture(), 0.4),
    bumpScale: 0.16,
    envMapIntensity: 0.9,
  }), [])
  const helipadMat = useMemo(() => new THREE.MeshStandardMaterial({
    map: helipadTexture(),
    roughness: 0.72,
    metalness: 0.12,
    envMapIntensity: 0.8,
  }), [])
  // The directional shadow camera only covers the core (±350 m), so far
  // skyline casters would be clipped at best and still cost a shadow draw each.
  // They receive the core's shadows but never cast — pure GPU savings in flight.
  return (
    <group>
      <instancedMesh ref={glassRef} args={[undefined, undefined, glassBoxes.length]} material={farGlassMaterial} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={stoneRef} args={[undefined, undefined, stoneBoxes.length]} material={farConcreteMaterial} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={cylRef} args={[undefined, undefined, cyls.length]} material={panelMat} receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 1, 12]} />
      </instancedMesh>
      <instancedMesh ref={spireRef} args={[undefined, undefined, spires.length]} material={panelMat} receiveShadow>
        <cylinderGeometry args={[0.22, 0.55, 1, 4]} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[undefined, undefined, crowns.length]} material={capMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={plinthRef} args={[undefined, undefined, plinths.length]} material={capMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={parapetRef} args={[undefined, undefined, parapets.length]} material={capMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={gearRef} args={[undefined, undefined, gear.length]} material={gearMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={penthouseRef} args={[undefined, undefined, penthouses.length]} material={gearMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={helipadRef} args={[undefined, undefined, helipads.length]} material={helipadMat} receiveShadow>
        {/* A flat cylinder, not a circle: the disc must lie in the XZ plane,
            and the top cap is the only face that carries the "H" marking. */}
        <cylinderGeometry args={[0.5, 0.5, 0.12, 24]} />
      </instancedMesh>
      <instancedMesh ref={mastRef} args={[undefined, undefined, masts.length]} material={gearMat}>
        <cylinderGeometry args={[0.1, 0.16, 1, 6]} />
      </instancedMesh>
      <instancedMesh ref={setbackRef} args={[undefined, undefined, boxSetbacksShort.length]} material={farGlassMaterial} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={upperRef} args={[undefined, undefined, boxSetbacksTall.length]} material={farGlassMaterial} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={shoulderRef} args={[undefined, undefined, boxSetbacksTall.length]} material={capMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={topRef} args={[undefined, undefined, boxSetbacks.length]} material={capMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={corniceRef} args={[undefined, undefined, boxSetbacks.length]} material={capMat} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={roundRef} args={[undefined, undefined, roundSetbacks.length]} material={panelMat} receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 1, 12]} />
      </instancedMesh>
      <instancedMesh ref={roundCapRef} args={[undefined, undefined, roundSetbacks.length]} material={capMat} receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 1, 12]} />
      </instancedMesh>
      <instancedMesh ref={spireExtRef} args={[undefined, undefined, spireExtensions.length]} material={panelMat} receiveShadow>
        <cylinderGeometry args={[0.12, 0.22, 1, 4]} />
      </instancedMesh>
      <instancedMesh ref={finialRef} args={[undefined, undefined, spireExtensions.length]}>
        <sphereGeometry args={[0.55, 6, 6]} />
        <meshStandardMaterial roughness={0.4} metalness={0.45} color="#d8b26a" emissive="#8a6420" emissiveIntensity={0.35} />
      </instancedMesh>
      <instancedMesh ref={lightRef} args={[undefined, undefined, litTowers.length]}>
        <sphereGeometry args={[0.45, 6, 6]} />
        <meshStandardMaterial roughness={0.5} color="#ff7460" emissive="#e63727" emissiveIntensity={0.7} />
      </instancedMesh>
      {/* Non-destructive Windland-inspired set dressing. It never enters
          gameRef.buildings or the far-city occlusion grid. */}
      <OuterSetDressing missionId={missionId} far={far} pixelArt={pixelArt} />
    </group>
  )
}

const NORMAL_SCALE = [0.85, 0.85]

// Building mass. All shapes are mapped with the shared facade module at a fixed
// texel density, so a 90 m tower and a 9 m house both get real storey-high
// windows instead of one stretched texture.
//
// Material response is archetype-driven: stepped office towers are glass
// (smooth, reflective, strong environment response), brutalist blocks and
// warehouses are matte concrete, and every facade gets a subtle world-space
// ground AO/weathering gradient from facadeBaseAO().
function BuildingMass({ building, maps, mainRef, windowGlow = '#ffd9a0', lowQuality = false }) {
  const b = building
  // Low tier keeps the facade module (same shared texture set the far skyline
  // uses) but drops clearcoat: it is the most expensive part of the physical
  // material and invisible at that DPR anyway.
  const Material = lowQuality ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial
  const makeMaterial = (color, overrides = {}) => {
    const material = new Material({
      map: maps.map,
      normalMap: maps.normal,
      roughnessMap: maps.rough,
      bumpMap: maps.bump,
      bumpScale: 0.3,
      emissiveMap: maps.glow,
      color,
      emissive: b.lit ? windowGlow : '#8fb6c9',
      emissiveIntensity: b.lit ? 0.32 : 0.055,
      roughness: 0.7,
      metalness: 0.06,
      normalScale: new THREE.Vector2(...NORMAL_SCALE),
      envMapIntensity: 0.9,
      ...(lowQuality ? {} : { clearcoat: 0.08, clearcoatRoughness: 0.6 }),
      ...overrides,
    })
    return facadeBaseAO(material, { height: 12, floor: 0.56 })
  }

  const glass = b.shape === 7 || b.shape === 8
  const concrete = b.shape === 1 || b.shape === 2 || b.shape === 12
  const surfaceMaterial = useMemo(() => makeMaterial(b.color, glass
    ? {
        roughness: 0.15,
        metalness: 0.7,
        envMapIntensity: 1.4,
        normalScale: new THREE.Vector2(0.5, 0.5),
        bumpScale: 0.18,
        ...(lowQuality ? {} : { clearcoat: 0.5, clearcoatRoughness: 0.12 }),
      }
    : concrete
      ? {
          roughness: 0.85,
          metalness: 0.1,
          envMapIntensity: 0.78,
          bumpScale: 0.42,
          ...(lowQuality ? {} : { clearcoat: 0.02, clearcoatRoughness: 0.8 }),
        }
      : {}), [b.color, b.lit, b.shape, lowQuality, maps, windowGlow])
  const trimMaterial = useMemo(() => makeMaterial(b.trim, concrete
    ? {
        roughness: 0.88,
        metalness: 0.08,
        envMapIntensity: 0.75,
        ...(lowQuality ? {} : { clearcoat: 0.02, clearcoatRoughness: 0.8 }),
      }
    : {
        roughness: 0.52,
        metalness: 0.24,
        envMapIntensity: 0.95,
        ...(lowQuality ? {} : { clearcoat: 0.12, clearcoatRoughness: 0.5 }),
      }),
  [b.trim, b.lit, b.shape, lowQuality, maps, windowGlow])

  useEffect(() => () => surfaceMaterial.dispose(), [surfaceMaterial])
  useEffect(() => () => trimMaterial.dispose(), [trimMaterial])

  if (b.shape === 7) {
    // Tiered glass mass: plinth, stepped volumes, shoulder ledges and a raised
    // parapet are merged into one geometry, so the whole landmark is one draw
    // call. Collision keeps using b.blockH (h + 4.3 for this shape).
    return (
      <mesh ref={mainRef} castShadow receiveShadow geometry={tieredTowerGeometry(b.w, b.h, b.w, 3)} material={surfaceMaterial} />
    )
  }

  if (b.shape === 8) {
    const drumH = b.h * 0.72
    const spireH = b.h - drumH
    return (
      <group>
        <mesh ref={mainRef} castShadow receiveShadow position={[0, drumH / 2, 0]} geometry={facadeCylinder(b.w / 2, drumH, 12)} material={surfaceMaterial} />
        <mesh castShadow position={[0, drumH + spireH / 2, 0]} geometry={facadeSpire(b.w * 0.46, spireH, 12)}>
          <meshPhysicalMaterial color={b.trim} roughness={0.34} metalness={0.55} envMapIntensity={1.35} clearcoat={0.32} clearcoatRoughness={0.2} />
        </mesh>
      </group>
    )
  }

  if (b.shape === 3) {
    return (
      <mesh ref={mainRef} castShadow receiveShadow position={[0, b.h / 2, 0]} geometry={facadeCylinder(b.w / 2, b.h, 16)} material={surfaceMaterial} />
    )
  }

  if (b.shape === 12) {
    // Industrial warehouse: low wide body + loading canopy, with the pitched
    // shingle roof added by BuildingExtras.
    return (
      <mesh ref={mainRef} castShadow receiveShadow geometry={warehouseGeometry(b.w, b.h, b.w)} material={surfaceMaterial} />
    )
  }

  // Windland-inspired archetypes (Neotix / pixel-art theme only).
  if (b.shape === 9) {
    const bands = Math.max(3, Math.min(7, Math.round(b.h / 8)))
    return (
      <group>
        <mesh ref={mainRef} castShadow receiveShadow position={[0, b.h / 2, 0]} geometry={facadeCylinder(b.w / 2, b.h, 14)} material={surfaceMaterial} />
        {Array.from({ length: bands }, (_, i) => (
          <mesh key={i} position={[0, (b.h * (i + 1)) / (bands + 1), 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[b.w * 0.51, 0.34, 4, 14]} />
            <meshStandardMaterial color={i % 2 ? b.trim : NEOTIX_REVEALS[i % NEOTIX_REVEALS.length]} roughness={0.72} />
          </mesh>
        ))}
        <mesh castShadow position={[0, b.h + 0.4, 0]}>
          <cylinderGeometry args={[b.w * 0.52, b.w * 0.52, 0.8, 14]} />
          <meshStandardMaterial color={NEOTIX_REVEALS[0]} roughness={0.8} />
        </mesh>
      </group>
    )
  }

  if (b.shape === 10) {
    const bands = Math.max(2, Math.min(6, Math.round(b.h / 10)))
    return (
      <group>
        <mesh ref={mainRef} castShadow receiveShadow position={[0, b.h / 2, 0]} geometry={facadeBox(b.w, b.h, b.w)} material={surfaceMaterial} />
        {Array.from({ length: bands }, (_, i) => (
          <mesh key={i} position={[0, (b.h * (i + 1)) / (bands + 1), 0]}>
            <boxGeometry args={[b.w * 1.03, 0.7, b.w * 1.03]} />
            <meshStandardMaterial color={i % 2 ? b.trim : NEOTIX_REVEALS[i % NEOTIX_REVEALS.length]} roughness={0.75} />
          </mesh>
        ))}
        <mesh position={[b.w * 0.51, b.h * 0.5, 0]}>
          <boxGeometry args={[0.14, b.h * 0.94, b.w * 0.3]} />
          <meshStandardMaterial color={b.trim} roughness={0.6} emissive={b.trim} emissiveIntensity={0.12} />
        </mesh>
      </group>
    )
  }

  if (b.shape === 11) {
    return (
      <group>
        <mesh ref={mainRef} castShadow receiveShadow position={[0, b.h / 2, 0]} geometry={facadeBox(b.w, b.h, b.w)} material={surfaceMaterial} />
        <mesh castShadow position={[0, b.h + 0.3, 0]}>
          <boxGeometry args={[b.w * 1.05, 0.6, b.w * 1.05]} />
          <meshStandardMaterial color={b.trim} roughness={0.7} />
        </mesh>
        <mesh position={[b.w * 0.28, b.h + 1.1, 0]}>
          <boxGeometry args={[b.w * 0.3, 1.2, b.w * 0.4]} />
          <meshStandardMaterial color={NEOTIX_REVEALS[1]} roughness={0.8} />
        </mesh>
      </group>
    )
  }

  if (b.shape === 5) {
    const { radius, drumHeight, domeHeight } = domeLayout(b)
    return (
      <group>
        <mesh ref={mainRef} castShadow receiveShadow position={[0, drumHeight / 2, 0]} geometry={facadeCylinder(radius, drumHeight, 26)} material={surfaceMaterial} />
        <mesh castShadow position={[0, drumHeight, 0]} scale={[1, domeHeight / radius, 1]} geometry={domeShellGeometry(radius)}>
          <meshPhysicalMaterial color={b.trim} metalness={0.72} roughness={0.3} envMapIntensity={1.3} clearcoat={0.35} clearcoatRoughness={0.25} />
        </mesh>
      </group>
    )
  }

  if (b.shape === 1) {
    return (
      <group>
        <mesh ref={mainRef} castShadow receiveShadow position={[0, b.h * 0.31, 0]} geometry={facadeBox(b.w, b.h * 0.62, b.w)} material={surfaceMaterial} />
        <mesh castShadow receiveShadow position={[0, b.h * 0.62 + b.h * 0.19, 0]} geometry={facadeBox(b.w * 0.7, b.h * 0.38, b.w * 0.7)} material={trimMaterial} />
        <mesh castShadow position={[0, b.h * 0.94, 0]} geometry={facadeBox(b.w * 0.45, b.h * 0.12, b.w * 0.45)} material={trimMaterial} />
      </group>
    )
  }

  if (b.shape === 2) {
    return (
      <group>
        <mesh ref={mainRef} castShadow receiveShadow position={[-b.w * 0.2, b.h / 2, 0]} geometry={facadeBox(b.w * 0.7, b.h, b.w)} material={surfaceMaterial} />
        <mesh castShadow receiveShadow position={[b.w * 0.32, b.h * 0.34, b.w * 0.14]} geometry={facadeBox(b.w * 0.55, b.h * 0.68, b.w * 0.6)} material={trimMaterial} />
      </group>
    )
  }

  return (
    <mesh ref={mainRef} castShadow receiveShadow position={[0, b.h / 2, 0]} geometry={facadeBox(b.w, b.h, b.w)} material={surfaceMaterial} />
  )
}

const LANDMARK_CELL = { gx: 2, gz: -2 }

function City({ missionId = 1 }) {
  const pixelArt = useGameStore((s) => s.pixelArt)
  const buildingGroups = useRef(new Map())
  const flameRefs = useRef(new Map())
  const mainRefs = useRef(new Map())
  const cfg = regionConfig(missionId)
  const weather = weatherForMission(missionId)
  const front = Math.ceil((missionId || 1) / 5)
  const lowQuality = useQualityTier().shadowMap === 0
  const maps = useMemo(() => facadeMaps(), [])
  // Biome-specific window glow: Front 1 warm amber, Front 2 crisp cyan, Front 3 molten orange/red.
  const windowGlow = front === 2 ? '#7dd3fc' : front === 3 ? '#ff5500' : '#ffd9a0'
  const towerColor = front === 2 ? '#7ba8c6' : front === 3 ? '#2c2422' : '#c19a72'
  const parkColor = front === 2 ? '#b8ddf5' : front === 3 ? '#221b19' : '#3d7a4a'

  // Detailed core (destructible) — seeded per mission so every mission map is
  // different. The core sits on the mission's city spot (a different side of
  // the island for every mission) and its grid is aligned with the avenues.
  const { buildings, trees, parks, plazas, landmark, streets } = useMemo(() => {
    const rng = mulberry32(cfg.seed)
    const map = cfg.map
    const step = cfg.map.coreStep || cfg.step
    const extent = cfg.map.coreExtent || 4
    const landmarkCell = cfg.map.landmark || [LANDMARK_CELL.gx, LANDMARK_CELL.gz]
    const industrial = cfg.layout === 'industrial-yard' || cfg.layout === 'refinery'
    const residential = !['industrial-yard', 'refinery', 'dense-financial', 'megacity', 'tower-district'].includes(cfg.layout)
    const citadel = cfg.layout === 'ice-fortress' || cfg.layout === 'dragon-citadel'
    // The destructible core used to top out at roughly half the height of the
    // instanced skyline behind it, so it read as a miniature model. Lift the
    // core masses toward the surrounding towers without changing footprints
    // (and therefore streets, collisions or avenue clearance).
    const coreHeightScale = 1.28

    // Street widths are derived from the block size so sidewalks never eat the
    // building footprints: lots, kerbs and avenues share one lattice.
    const { localWidth, sidewalk, maxFootprint } = coreStreetMetrics(map)

    const list = []
    const parks = []
    const plazas = []
    const treeSpots = []

    for (let gx = -extent; gx <= extent; gx++) {
      for (let gz = -extent; gz <= extent; gz++) {
        if (Math.abs(gx) < 1 && Math.abs(gz) < 1) continue
        if (gx === landmarkCell[0] && gz === landmarkCell[1]) continue
        if (districtGap(cfg.layout, gx, gz)) continue
        // Lattice position around the city core, then rotated into the world.
        const lu = gx * step + (rng() - 0.5) * 1.6
        const lv = gz * step + (rng() - 0.5) * 1.6
        const { x, z } = rotateAroundCity(map, lu, lv)
        if (rng() < THREE.MathUtils.clamp(cfg.skip + layoutDensity(cfg.layout), 0.02, 0.72)) {
          // Empty lots become pocket parks/plazas instead of bare ground.
          if (rng() > 0.42) {
            parks.push({ x, z, w: step * 0.68 })
            const t = 2 + Math.floor(rng() * 3)
            for (let i = 0; i < t; i++) {
              const a = rng() * Math.PI * 2
              const r = step * (0.12 + rng() * 0.2)
              treeSpots.push({ pos: [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], s: 0.7 + rng() * 0.5, tint: '#3f8f5a' })
            }
          }
          continue
        }
        const h = (cfg.hMin + rng() * cfg.hVar) * layoutHeight(cfg.layout, Math.hypot(gx, gz)) * coreHeightScale
        const w = Math.min(maxFootprint, (industrial ? 11 : 9) + rng() * (industrial ? 8 : 7))
        const color = pixelArt
          ? NEOTIX_WALLS[Math.floor(rng() * NEOTIX_WALLS.length)]
          : mutedColor(rng() < 0.42
            ? NEUTRAL_COLORS[Math.floor(rng() * NEUTRAL_COLORS.length)]
            : cfg.colors[Math.floor(rng() * cfg.colors.length)])
        const trim = pixelArt
          ? NEOTIX_ACCENTS[Math.floor(rng() * NEOTIX_ACCENTS.length)]
          : cfg.colors[Math.floor(rng() * cfg.colors.length)]
        const shapeRoll = rng()
        let shape
        if (pixelArt) {
          // Neotix vocabulary: banded drums, striped slabs and low blocks, plus
          // the stepped glass tower, the spired drum and — in the yards — the
          // pitched-roof warehouse. The stylised shapes stay the majority.
          shape = industrial
            ? shapeRoll < 0.22 ? 12 : shapeRoll < 0.38 ? 9 : shapeRoll < 0.52 ? 10
              : shapeRoll < 0.64 ? 11 : shapeRoll < 0.76 ? 3 : shapeRoll < 0.88 ? 1
                : shapeRoll < 0.95 ? 6 : 0
            : shapeRoll < 0.2 ? 9 : shapeRoll < 0.36 ? 10 : shapeRoll < 0.5 ? 11
              : shapeRoll < 0.62 ? 3 : shapeRoll < 0.74 ? 7 : shapeRoll < 0.82 ? 8
                : shapeRoll < 0.9 ? 1 : shapeRoll < 0.96 ? 6 : 0
        } else if (industrial) {
          shape = shapeRoll < 0.18 ? 12 : shapeRoll < 0.36 ? 0 : shapeRoll < 0.56 ? 1 : shapeRoll < 0.72 ? 2 : shapeRoll < 0.88 ? 3 : 4
        } else if (citadel) {
          shape = shapeRoll < 0.16 ? 5 : shapeRoll < 0.32 ? 8 : shapeRoll < 0.48 ? 1 : shapeRoll < 0.63 ? 0 : shapeRoll < 0.76 ? 3 : shapeRoll < 0.9 ? 2 : 4
        } else if (residential) {
          shape = shapeRoll < 0.34 ? 0 : shapeRoll < 0.47 ? 1 : shapeRoll < 0.58 ? 2 : shapeRoll < 0.66 ? 3 : shapeRoll < 0.74 ? 4 : shapeRoll < 0.89 ? 6 : shapeRoll < 0.96 ? 7 : 5
        } else {
          shape = shapeRoll < 0.26 ? 7 : shapeRoll < 0.46 ? 0 : shapeRoll < 0.62 ? 1 : shapeRoll < 0.76 ? 3 : shapeRoll < 0.88 ? 8 : shapeRoll < 0.96 ? 2 : 4
        }
        let height = h
        let width = w
        if (shape === 11) {
          // Low-rise blocks: the Windland diorama's ground-level shops.
          height = 9 + rng() * 7
          width = Math.min(width, 12)
        } else if (shape === 9) {
          height *= 1.08
        } else if (shape === 10) {
          height *= 1.16
        } else if (shape === 6) {
          // Low-rise houses keep a human scale next to the towers.
          height = 8 + rng() * 5
          width = Math.min(width, 11)
        } else if (shape === 12) {
          // Industrial warehouses: wide, low and gabled, so the yard reads as
          // logistics rather than another office block.
          height = 10 + rng() * 6
          width = Math.min(maxFootprint, 15 + rng() * 6)
        } else if (shape === 5) {
          // Domed civic halls need a footprint wide enough for the drum, but
          // must stay inside the lot so the colonnade clears the kerb.
          width = Math.min(11, step * 0.55)
          height = 20 + rng() * 12
        } else if (shape === 7) {
          // Stepped office towers read as the tallest masses in the core.
          height *= 1.25
        } else if (shape === 8) {
          height *= 1.1
        } else if (!industrial && !citadel && rng() < 0.12) {
          // Occasional landmark-height tower breaks up the skyline.
          height *= 1.55
        }
        // Visible roofs (gables, pyramids, domes, water tanks, billboards)
        // sit above the box height. Publish the real solid top so the plane
        // cannot clip through them.
        // Tiered/spired/banded shapes already got their extra height above;
        // multiplying by 1.25 again here used to publish an invisible column
        // of solid air over their roofs.
        const roofTop = shape === 6 ? height * 1.6
          : shape === 12 ? height + height * 0.34 + 1.8
          : shape === 4 ? height * 1.3 + 3.5
            : shape === 5 ? height + width * 0.45
              : height + 4.3
        list.push({
          id: `${gx}-${gz}`, x, z, h: height, w: width, d: width, blockH: roofTop,
          color, trim, shape,
          roof: Math.floor(rng() * 3), seed: 1 + Math.floor(rng() * 1e6),
          lit: rng() > 0.35, burning: false, burnTimer: 0, rubble: false,
        })
      }
    }

    // Layouts whose district gap strips the centre still get a readable civic
    // heart: paved plaza tiles around (but never on) the control tower cell.
    // These are decorative flats — no rng() calls, no destructible buildings,
    // so mission balance and avenue geometry are untouched.
    if (districtGap(cfg.layout, 0, 0)) {
      for (const [gx, gz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const p = rotateAroundCity(map, gx * step, gz * step)
        plazas.push({ x: p.x, z: p.z, w: step * 0.56 })
      }
    }

    // Street trees sit on the kerb line of the local grid, in the world frame.
    const half = (extent + 0.4) * step
    for (let k = -extent - 1; k < extent + 1; k++) {
      const v = (k + 0.5) * step
      for (let d = -half; d <= half; d += 24) {
        for (const side of [-1, 1]) {
          if (rng() > 0.4) continue
          const lat = side * (localWidth / 2 + sidewalk * 0.4)
          const p = rotateAroundCity(map, d + (rng() - 0.5) * 4, v + lat)
          treeSpots.push({ pos: [p.x, 0, p.z], s: 0.65 + rng() * 0.45, tint: rng() > 0.5 ? '#2f8f4e' : '#3f8f5a' })
        }
        if (rng() > 0.6) {
          const p = rotateAroundCity(map, v + (rng() > 0.5 ? 1 : -1) * (localWidth / 2 + sidewalk * 0.4), d + (rng() - 0.5) * 4)
          treeSpots.push({ pos: [p.x, 0, p.z], s: 0.6 + rng() * 0.4, tint: '#2f8f4e' })
        }
      }
    }

    const domeColor = cfg.name === 'Golden Storm' ? '#d9b04a' : cfg.name === 'Frozen Sky' ? '#bfe6f5' : '#c98a3e'
    const landmarkPos = rotateAroundCity(map, landmarkCell[0] * step, landmarkCell[1] * step)
    const landmark = {
      x: landmarkPos.x, z: landmarkPos.z, rotationY: map.rotationY,
      width: Math.min(12, step * 0.55), height: 26,
      color: cfg.colors[0], domeColor,
    }

    // Avenues every five core blocks. The shared generator also drives the
    // outer skyline gaps, traffic and pedestrians, so nothing lands off-road.
    const coreU = map.city.x * map.cos + map.city.z * map.sin
    const coreV = -map.city.x * map.sin + map.city.z * map.cos
    const avenueLines = getCityAvenueLines(map)
    const localLines = []
    for (let k = -extent - 1; k < extent + 1; k++) {
      localLines.push({ axis: 'u', offset: coreV + (k + 0.5) * step, centre: coreU, length: half * 2, width: localWidth })
      localLines.push({ axis: 'v', offset: coreU + (k + 0.5) * step, centre: coreV, length: half * 2, width: localWidth })
    }

    return {
      buildings: list,
      trees: treeSpots,
      parks,
      plazas,
      landmark,
      streets: { avenueLines, localLines, localWidth, sidewalk },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId, pixelArt])

  useEffect(() => {
    gameRef.buildings = buildings
    // Same broadphase the far skyline uses, so dragon steering and the safety
    // clamp can see the destructible core's real roof heights too.
    const coreGrid = buildFarCityGrid(buildings)
    gameRef.coreCityGrid = coreGrid
    return () => {
      if (gameRef.buildings === buildings) gameRef.buildings = []
      if (gameRef.coreCityGrid === coreGrid) gameRef.coreCityGrid = null
    }
  }, [buildings])

  // The control tower and civic dome occupy cells the core generator skips,
  // so they need their own colliders or the plane clips straight through them.
  useEffect(() => {
    const colliders = [
      { x: cfg.map.city.x, z: cfg.map.city.z, w: 34, d: 34, h: 60 },
      { x: landmark.x, z: landmark.z, w: landmark.width + 6, d: landmark.width + 6, h: landmark.height + 12 },
    ]
    gameRef.landmarkColliders = colliders
    return () => { if (gameRef.landmarkColliders === colliders) gameRef.landmarkColliders = [] }
  }, [cfg.map.city.x, cfg.map.city.z, landmark])

  useFrame((state, dt) => {
    const ease = 1 - Math.exp(-Math.min(dt, 0.05) * 6)
    for (const b of buildings) {
      const flame = flameRefs.current.get(b.id)
      const main = mainRefs.current.get(b.id)
      const building = buildingGroups.current.get(b.id)
      if (building) {
        // Structures crumble over a beat instead of snapping: the mass sinks
        // and tips while the rooftop props fold into the rubble silhouette.
        const targetScale = b.rubble ? 0.18 : 1
        building.scale.y += (targetScale - building.scale.y) * ease
        if (Math.abs(building.scale.y - targetScale) < 0.001) building.scale.y = targetScale
        const targetTilt = b.rubble ? 0.055 : 0
        building.rotation.z += (targetTilt - building.rotation.z) * ease * 0.8
      }
      if (flame) {
        flame.visible = b.burning && !b.rubble
        if (b.burning) {
          // Flame grows with the drain ramp so the player can read intensity.
          const intensity = fireIntensity(b.burnTimer, b.burnMax)
          const s = intensity * (1 + Math.sin(state.clock.elapsedTime * 10 + b.x) * 0.25)
          flame.scale.set(s, intensity * (1 + Math.sin(state.clock.elapsedTime * 12 + b.z) * 0.3), s)
          flame.rotation.y += 0.03
        }
      }
      if (main) {
        const m = main.material
        if (m) {
          const state_key = b.rubble ? 'rubble' : b.burning ? 'burning' : b.lit ? 'lit' : 'dark'
          if (main.userData._state !== state_key) {
            main.userData._state = state_key
            m.color.set(b.rubble ? '#3f3f46' : b.burning ? '#7c2d12' : b.color)
            if ('emissiveIntensity' in m) {
              m.emissiveIntensity = b.rubble ? 0.05 : b.burning ? 0.2 : b.lit ? 0.32 : 0.1
            }
          }
          // Occupied towers breathe: a slow, tiny office-light shimmer.
          if (main.userData._state === 'lit') {
            m.emissiveIntensity = 0.32 + Math.sin(state.clock.elapsedTime * 0.9 + b.seed * 0.004) * 0.04
          } else if (main.userData._state === 'burning') {
            // Firelight dances across the burning shell.
            m.color.set('#7c2d12').multiplyScalar(0.82 + Math.sin(state.clock.elapsedTime * 9 + b.x) * 0.18)
          }
        }
      }
    }
  })

  // Ground surface: the island sheet, kept in the rotated street frame.
  const groundTexture = useMemo(() => {
    const tex = front === 2 ? snowGroundTexture() : front === 3 ? volcanicGroundTexture() : streetTexture()
    tex.repeat.set(25, 25)
    return tex
  }, [front])

  const avenueRoadTexture = useMemo(() => {
    return front === 2 ? iceRoadTexture() : front === 3 ? magmaRoadTexture() : roadTexture()
  }, [front])

  // Roads, sidewalks and intersection plates are merged into one draw call per
  // surface. Sidewalks are split around crossings so zebra paint stays visible.
  const paved = useMemo(() => {
    const avenuePieces = []
    const asphaltPieces = []
    const sidewalkPieces = []
    const parkPieces = []
    const plazaPieces = []
    const kioskPieces = []
    const planterPieces = []
    const { avenueLines, localLines, sidewalk } = streets

    const place = (geometry, line) => {
      const along = line.axis === 'u'
      geometry.translate(
        along ? line.centre : line.offset,
        ROAD_THICKNESS / 2,
        along ? line.offset : line.centre,
      )
      return geometry
    }

    for (const line of avenueLines) {
      const g = roadGeometry(line.length, line.width, line.axis === 'u' ? 'x' : 'z')
      avenuePieces.push(place(g, line))
    }
    for (const line of localLines) {
      const g = roadGeometry(line.length, line.width, line.axis === 'u' ? 'x' : 'z')
      projectFlatUVs(g, 16)
      g.translate(0, -0.01, 0)
      asphaltPieces.push(place(g, line))
    }

    const uAves = avenueLines.filter((l) => l.axis === 'u')
    const vAves = avenueLines.filter((l) => l.axis === 'v')
    for (const u of uAves) {
      for (const v of vAves) {
        const g = new THREE.BoxGeometry(v.width + 2, ROAD_THICKNESS, u.width + 2)
        projectFlatUVs(g, 15)
        g.translate(v.offset, ROAD_THICKNESS / 2 + 0.012, u.offset)
        asphaltPieces.push(g)
      }
    }

    // Kerbs: split every sidewalk run at each crossing street so junctions
    // stay open for the zebra crossings and traffic turning in.
    const allLines = [...avenueLines, ...localLines]
    for (const line of allLines) {
      const along = line.axis === 'u'
      const start = line.centre - line.length / 2
      const end = line.centre + line.length / 2
      const cuts = allLines
        .filter((other) => (along ? other.axis === 'v' : other.axis === 'u'))
        .filter((other) => other.offset > start && other.offset < end)
        .map((other) => ({ at: other.offset, gap: other.width / 2 + sidewalk + 0.6 }))
        .sort((a, b) => a.at - b.at)
      for (const side of [-1, 1]) {
        const lat = side * (line.width / 2 + sidewalk / 2)
        let cursor = start
        const emit = (a, b) => {
          const length = b - a
          if (length < 3) return
          const g = new THREE.BoxGeometry(along ? length : sidewalk, 0.26, along ? sidewalk : length)
          projectFlatUVs(g, 4)
          const mid = (a + b) / 2
          g.translate(
            along ? mid : line.offset + lat,
            0.13,
            along ? line.offset + lat : mid,
          )
          sidewalkPieces.push(g)
        }
        for (const cut of cuts) {
          if (cut.at - cut.gap > cursor) emit(cursor, cut.at - cut.gap)
          cursor = Math.max(cursor, cut.at + cut.gap)
        }
        emit(cursor, end)
      }
    }

    for (const park of parks) {
      const g = new THREE.BoxGeometry(park.w, 0.12, park.w)
      projectFlatUVs(g, 6)
      g.translate(park.x, 0.06, park.z)
      parkPieces.push(g)
    }

    for (const plaza of plazas) {
      const g = new THREE.BoxGeometry(plaza.w, 0.14, plaza.w)
      projectFlatUVs(g, 4)
      g.translate(plaza.x, 0.07, plaza.z)
      plazaPieces.push(g)
      // Low civilian mass: kiosks and planters give the civic gap a readable
      // silhouette without becoming destructible targets.
      const kiosk = new THREE.BoxGeometry(plaza.w * 0.32, 2.6, plaza.w * 0.32)
      kiosk.translate(plaza.x, 1.3, plaza.z)
      kioskPieces.push(kiosk)
      const planter = new THREE.CylinderGeometry(plaza.w * 0.13, plaza.w * 0.13, 0.9, 8)
      planter.translate(plaza.x + plaza.w * 0.29, 0.45, plaza.z + plaza.w * 0.29)
      planterPieces.push(planter)
    }

    const merge = (pieces) => {
      if (!pieces.length) return null
      const merged = mergeGeometries(pieces, false)
      pieces.forEach((p) => p.dispose())
      return merged
    }
    return {
      avenues: merge(avenuePieces),
      asphalt: merge(asphaltPieces),
      sidewalks: merge(sidewalkPieces),
      parks: merge(parkPieces),
      plazas: merge(plazaPieces),
      kiosks: merge(kioskPieces),
      planters: merge(planterPieces),
    }
  }, [streets, parks, plazas])

  return (
    <group>
      <Mountains missionId={missionId} />
      <CloudSea weather={weather} />
      <SkyExtras missionId={missionId} />
      {!lowQuality && <Searchlights />}
      {!lowQuality && <Birds />}
      <FarCity missionId={missionId} pixelArt={pixelArt} />
      {!lowQuality && <Flags map={cfg.map} />}
      {/* Animated foam ring at the island edge */}
      <mesh position={[0, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[690, 720, 64]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      {/* Ocean beyond the island */}
      <Ocean missionId={missionId} />
      {/* Ground, street grid and kerbs, rotated per mission so every map has its
          own street orientation. The square island still covers the whole disc
          after a rotation, so the coastline never breaks. */}
      <group rotation-y={cfg.map.rotationY}>
        <mesh receiveShadow position={[0, -0.5, 0]}>
          <boxGeometry args={[1400, 1, 1400]} />
          <meshStandardMaterial roughness={0.9} metalness={0.03} color={cfg.groundTint} map={groundTexture} />
        </mesh>
        {paved.avenues && (
          <mesh geometry={paved.avenues} receiveShadow>
            <meshPhysicalMaterial
              map={avenueRoadTexture}
              normalMap={normalFrom(asphaltTexture(), 1.1)}
              roughnessMap={roughnessFrom(asphaltTexture(), { contrast: 1.3, floor: 0.35, ceil: 0.9 })}
              normalScale={[0.6, 0.6]}
              roughness={front === 2 ? 0.45 : front === 3 ? 0.8 : 0.72}
              metalness={front === 2 ? 0.12 : front === 3 ? 0.25 : 0.08}
              clearcoat={front === 2 ? 0.6 : 0.2}
              clearcoatRoughness={0.35}
              envMapIntensity={0.75}
            />
          </mesh>
        )}
        {paved.asphalt && (
          <mesh geometry={paved.asphalt} receiveShadow>
            <meshStandardMaterial
              map={front === 2 ? avenueRoadTexture : asphaltTexture()}
              normalMap={normalFrom(asphaltTexture(), 1.1)}
              normalScale={[0.5, 0.5]}
              roughness={front === 2 ? 0.6 : 0.82}
              metalness={0.04}
              envMapIntensity={0.6}
            />
          </mesh>
        )}
        {paved.sidewalks && (
          <mesh geometry={paved.sidewalks} receiveShadow>
            <meshStandardMaterial
              map={sidewalkTexture()}
              normalMap={normalFrom(sidewalkTexture(), 0.9)}
              roughnessMap={roughnessFrom(sidewalkTexture(), { contrast: 1.2, floor: 0.55 })}
              normalScale={[0.4, 0.4]}
              roughness={0.86}
              metalness={0.03}
              color={front === 2 ? '#dbeefe' : front === 3 ? '#574843' : '#ffffff'}
            />
          </mesh>
        )}
        {paved.parks && (
          <mesh geometry={paved.parks} receiveShadow>
            <meshStandardMaterial color={parkColor} roughness={front === 2 ? 0.4 : 0.95} metalness={front === 2 ? 0.1 : 0.02} />
          </mesh>
        )}
        {paved.plazas && (
          <mesh geometry={paved.plazas} receiveShadow>
            <meshStandardMaterial
              map={sidewalkTexture()}
              normalMap={normalFrom(sidewalkTexture(), 0.8)}
              roughnessMap={roughnessFrom(sidewalkTexture(), { contrast: 1.1, floor: 0.5 })}
              normalScale={[0.4, 0.4]}
              roughness={0.88}
              metalness={0.04}
              color={front === 2 ? '#dbeefe' : front === 3 ? '#6b584b' : '#e8e2d4'}
            />
          </mesh>
        )}
        {paved.kiosks && (
          <mesh geometry={paved.kiosks} castShadow receiveShadow>
            <meshStandardMaterial roughness={0.7} metalness={0.08} color={front === 2 ? '#bfe3fa' : front === 3 ? '#b45309' : '#d9b04a'} />
          </mesh>
        )}
        {paved.planters && (
          <mesh geometry={paved.planters} receiveShadow>
            <meshStandardMaterial roughness={0.9} color={front === 2 ? '#4a7a6a' : '#3f7048'} />
          </mesh>
        )}
        <StreetFurniture avenueLines={streets.avenueLines} localLines={streets.localLines} />
        <Traffic lines={streets.avenueLines} />
        <Pedestrians lines={streets.avenueLines} sidewalk={streets.sidewalk} />
      </group>

      {/* Visual Impact Crater blast basin for crater layout (M6) */}
      {cfg.layout === 'impact-crater' && (
        <group position={[cfg.map.city.x, 0.04, cfg.map.city.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[25, 230, 48]} />
            <meshStandardMaterial color={front === 2 ? '#8bb3d1' : '#292321'} roughness={0.85} transparent opacity={0.65} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[20, 85, 40]} />
            <meshStandardMaterial color={front === 2 ? '#6c96b8' : '#1a1413'} roughness={0.92} transparent opacity={0.78} depthWrite={false} />
          </mesh>
          {/* Outer blast rim ridge */}
          <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[225, 255, 48]} />
            <meshStandardMaterial color={front === 2 ? '#dbeffc' : '#443834'} roughness={0.75} />
          </mesh>
        </group>
      )}

      {/* City control tower - marks the heart of the district */}
      <group name="city-control-tower" position={[cfg.map.city.x, 0, cfg.map.city.z]} rotation-y={cfg.map.rotationY}>
        <mesh castShadow receiveShadow position={[0, 1, 0]}><cylinderGeometry args={[15, 16, 2, 12]} /><meshStandardMaterial roughness={0.82} color={front === 2 ? '#647e94' : front === 3 ? '#1f1a19' : '#716d63'} /></mesh>
        {/* Missions whose centre district gap strips the inner ring get a
            paved dais and lit ring, so the plaza reads as a civic heart. */}
        {districtGap(cfg.layout, 0, 0) && (
          <group>
            <mesh receiveShadow position={[0, 0.18, 0]}>
              <cylinderGeometry args={[21, 22, 0.6, 16]} />
              <meshStandardMaterial roughness={0.86} color={front === 2 ? '#9fb8c8' : front === 3 ? '#4a3c33' : '#a49c8c'} />
            </mesh>
            <mesh position={[0, 0.52, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <torusGeometry args={[20, 0.55, 5, 28]} />
              <meshStandardMaterial color={windowGlow} emissive={windowGlow} emissiveIntensity={0.45} roughness={0.55} />
            </mesh>
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI * 2) / 8
              return (
                <mesh key={i} position={[Math.cos(a) * 22, 0.9, Math.sin(a) * 22]}>
                  <sphereGeometry args={[0.5, 8, 6]} />
                  <meshStandardMaterial color={windowGlow} emissive={windowGlow} emissiveIntensity={0.6} roughness={0.5} />
                </mesh>
              )
            })}
          </group>
        )}
        <mesh castShadow receiveShadow position={[0, 13, 0]} geometry={facadeCylinder(11, 22, 12)}>
          <meshPhysicalMaterial
            map={maps.map}
            normalMap={maps.normal}
            roughnessMap={maps.rough}
            emissiveMap={maps.glow}
            emissive={windowGlow}
            emissiveIntensity={0.5}
            color={towerColor}
            roughness={0.66}
            metalness={0.08}
            clearcoat={0.1}
            clearcoatRoughness={0.5}
            envMapIntensity={0.9}
          />
        </mesh>
        <mesh castShadow position={[0, 27, 0]}><cylinderGeometry args={[7, 10, 8, 10]} /><meshStandardMaterial roughness={0.62} color={front === 2 ? '#8ca9bf' : front === 3 ? '#342b29' : '#827d70'} /></mesh>
        <mesh castShadow position={[0, 40, 0]}><cylinderGeometry args={[4, 7, 18, 8]} /><meshStandardMaterial roughness={0.68} metalness={0.08} color={front === 2 ? '#a4bfd4' : front === 3 ? '#453835' : '#667a83'} /></mesh>
        <mesh castShadow position={[0, 50, 0]}><cylinderGeometry args={[6, 6, 3, 10]} /><meshStandardMaterial roughness={0.62} color={front === 2 ? '#7498b5' : front === 3 ? '#5a2d1d' : '#b98559'} /></mesh>
        {[0, 1, 2].map((floor) => (
          <mesh key={floor} position={[0, 5 + floor * 7, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[10.8 - floor * 1.4, 0.32, 5, 10]} />
            <meshStandardMaterial roughness={0.6} color={front === 2 ? '#bfe3fa' : front === 3 ? '#ff6600' : '#d3b27e'} />
          </mesh>
        ))}
        <Beacon front={front} />
      </group>

      <CivicDome
        lowQuality={lowQuality}
        landmark={{ ...landmark, map: maps.map, normalMap: maps.normal, roughnessMap: maps.rough, glowMap: maps.glow }}
      />
      <Trees trees={trees} />
      <Signage buildings={buildings} rotationY={cfg.map.rotationY} />

      {buildings.map((b) => (
        <group key={b.id} ref={(el) => { if (el) buildingGroups.current.set(b.id, el) }} position={[b.x, 0, b.z]} rotation-y={cfg.map.rotationY}>
          <BuildingMass
            building={b}
            maps={maps}
            lowQuality={lowQuality}
            windowGlow={windowGlow}
            mainRef={(el) => { if (el) mainRefs.current.set(b.id, el) }}
          />
          {/* Low tier keeps the silhouette props (plinths, parapets, roofs, roof
              plant) and drops the per-floor trim, see detailPieces(). */}
          <BuildingExtras building={b} simple={lowQuality} />
          <mesh ref={(el) => { if (el) flameRefs.current.set(b.id, el) }} visible={false} position={[0, b.h + 4, 0]}>
            <coneGeometry args={[b.w * 0.55, 8, 6]} />
            <meshStandardMaterial roughness={0.4} metalness={0.1} color="#ff6600" emissive="#ff4400" emissiveIntensity={2.5} />
          </mesh>
        </group>
      ))}
      <RooftopLife buildings={buildings} />
    </group>
  )
}

// Scene re-renders on every laser/fireball/burst event. The city only depends
// on missionId, so skip reconciling its ~70 buildings and far skyline.
export default memo(City)
