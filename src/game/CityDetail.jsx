import { useMemo, useRef, useLayoutEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from './balance.js'
import { domeShellGeometry, facadeCylinder, gableRoofGeometry, roofCapGeometry } from './cityGeometry.js'
import { roofTileTexture, signMaps, normalFrom, roughnessFrom, helipadTexture } from './textures.js'

// Structural detail for the city: everything that used to be a dozen separate
// meshes per building (plinths, bands, aerials, water tanks, balconies, roof
// gear) is merged into ONE vertex-coloured geometry per building. Detail goes
// up, draw calls go down.

let _detailMaterial = null
export function detailMaterial() {
  if (!_detailMaterial) {
    _detailMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.64,
      metalness: 0.24,
      envMapIntensity: 0.95,
    })
  }
  return _detailMaterial
}

function addPiece(list, geometry, color, position, rotation) {
  const geo = geometry.clone()
  geo.deleteAttribute('uv')
  geo.deleteAttribute('uv1')
  geo.deleteAttribute('uv2')
  if (position || rotation) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...(position || [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotation || [0, 0, 0]))),
      new THREE.Vector3(1, 1, 1),
    )
    geo.applyMatrix4(matrix)
  }
  const count = geo.attributes.position.count
  const colors = new Float32Array(count * 3)
  const c = new THREE.Color(color)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  list.push(geo)
  return geo
}

// Dome metrics shared by the mass meshes (City) and the dome detail here, so
// the drum, shell and lantern always line up.
export function domeLayout(b) {
  const radius = b.w / 2
  const drumHeight = b.h * 0.55
  const domeHeight = radius * 0.82
  return { radius, drumHeight, domeHeight, apex: drumHeight + domeHeight }
}

function detailPieces(b, simple = false) {
  const list = []
  const w = b.w
  const half = w / 2
  const h = b.h
  const rng = mulberry32(((b.seed || 1) * 2654435761) >>> 0)
  const trim = b.trim || '#9aa3aa'
  const stone = '#8a9298'
  const lightStone = '#c3c9cd'
  const darkMetal = '#4d555c'

  const roofed = b.shape === 0 || b.shape === 1 || b.shape === 2 || b.shape === 3 || b.shape === 7
    || b.shape === 9 || b.shape === 10 || b.shape === 11
  const topW = b.shape === 1 || b.shape === 2 ? w * 0.7 : b.shape === 7 ? w * 0.68 : w
  const topX = b.shape === 2 ? -w * 0.2 : 0

  // Shadow plinth the building stands on, with two entrance steps.
  addPiece(list, new THREE.BoxGeometry(w + 1.8, 0.55, w + 1.8), stone, [0, 0.28, 0])
  addPiece(list, new THREE.BoxGeometry(w * 0.42, 0.2, 1.1), lightStone, [0, 0.6, half + 0.9])
  addPiece(list, new THREE.BoxGeometry(w * 0.36, 0.2, 0.6), stone, [0, 0.8, half + 0.55])

  // Ground-level ambient occlusion / weathering. Three thin skirts fade from
  // road grime at the pavement to the plinth tone, so the base of every facade
  // settles into the street instead of meeting it with a hard seam.
  addPiece(list, new THREE.BoxGeometry(w + 2.1, 0.14, w + 2.1), '#454b50', [0, 0.07, 0])
  addPiece(list, new THREE.BoxGeometry(w + 2.0, 0.12, w + 2.0), '#596066', [0, 0.2, 0])
  addPiece(list, new THREE.BoxGeometry(w + 1.9, 0.1, w + 1.9), '#6f777c', [0, 0.31, 0])

  // Round towers get a machined base collar rather than a square skirt.
  if (b.shape === 3) {
    addPiece(list, new THREE.CylinderGeometry(half + 0.95, half + 1.1, 1.1, 20), stone, [0, 0.55, 0])
  }

  // Ground-floor entrance: frame, recessed doors, canopy on struts. Warehouses
  // use their own loading-dock doors + canopy instead, so skip the shopfront.
  if (b.shape !== 12) {
    addPiece(list, new THREE.BoxGeometry(3.2, 3.7, 0.12), lightStone, [0, 2.2, half + 0.02])
    addPiece(list, new THREE.BoxGeometry(2.5, 3.1, 0.16), '#242c33', [0, 2.0, half + 0.1])
    addPiece(list, new THREE.BoxGeometry(0.12, 3.1, 0.16), lightStone, [0, 2.0, half + 0.14])
    addPiece(list, new THREE.BoxGeometry(4.6, 0.22, 2.0), trim, [0, 4.25, half + 0.95])
    addPiece(list, new THREE.BoxGeometry(0.12, 3.8, 0.12), darkMetal, [-2.1, 2.1, half + 1.8])
    addPiece(list, new THREE.BoxGeometry(0.12, 3.8, 0.12), darkMetal, [2.1, 2.1, half + 1.8])
  }

  if (roofed) {
    if (b.shape === 3) {
      // Round tower: a machined cornice ring instead of a square parapet.
      addPiece(list, new THREE.TorusGeometry(half + 0.12, 0.24, 6, 24), lightStone, [0, h - 0.4, 0], [Math.PI / 2, 0, 0])
      addPiece(list, roofCapGeometry(half + 0.05, 20), '#494f55', [0, h + 0.02, 0])
    } else {
      // Roof parapet ring reads as a real roofline from the air.
      addPiece(list, new THREE.BoxGeometry(topW + 0.9, 1.0, 0.5), lightStone, [topX, h + 0.5, topW / 2 + 0.2])
      addPiece(list, new THREE.BoxGeometry(topW + 0.9, 1.0, 0.5), lightStone, [topX, h + 0.5, -topW / 2 - 0.2])
      addPiece(list, new THREE.BoxGeometry(0.5, 1.0, topW + 0.9), lightStone, [topX + topW / 2 + 0.2, h + 0.5, 0])
      addPiece(list, new THREE.BoxGeometry(0.5, 1.0, topW + 0.9), lightStone, [topX - topW / 2 - 0.2, h + 0.5, 0])
      // Roof deck: gravel planting area inside the parapet.
      addPiece(list, new THREE.BoxGeometry(topW - 0.6, 0.12, topW - 0.6), '#494f55', [topX, h + 0.02, 0])
    }
  }

  // Facade architecture for the tall flat towers: floor bands, corner piers,
  // balconies. Kept out of the low-rise houses, and out of the low tier where
  // the merged prop budget only keeps the silhouette-defining pieces.
  if (!simple && b.shape === 0 && h > 16) {
    const bands = Math.min(7, Math.max(1, Math.floor((h - 4) / 9)))
    for (let i = 1; i <= bands; i++) {
      addPiece(list, new THREE.BoxGeometry(w + 0.24, 0.2, w + 0.24), lightStone, [0, 4 + i * 8.5, 0])
    }
    if (h > 26) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        addPiece(list, new THREE.BoxGeometry(0.55, h - 2, 0.55), trim, [sx * (half - 0.1), h / 2, sz * (half - 0.1)])
      }
      const balconyFloors = Math.min(3, Math.floor(h / 14))
      for (let i = 0; i < balconyFloors; i++) {
        const y = 7 + i * 9
        addPiece(list, new THREE.BoxGeometry(w * 0.56, 0.16, 1.3), lightStone, [0, y, half + 0.62])
        addPiece(list, new THREE.BoxGeometry(w * 0.56, 0.65, 0.08), darkMetal, [0, y + 0.4, half + 1.24])
      }
    }
  }

  // Brutalist blocks (shapes 1/2): deep vertical concrete fins and a heavy
  // floor band, so the matte material reads as board-formed mass rather than a
  // plain painted box.
  if (!simple && (b.shape === 1 || b.shape === 2) && h > 16) {
    const finW = 0.55
    for (const sx of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        addPiece(list, new THREE.BoxGeometry(finW, h * 0.58, finW), stone,
          [sx * (half - 0.15), h * 0.32, i * half * 0.44])
      }
    }
    const bands = Math.min(4, Math.max(1, Math.floor(h / 12)))
    for (let i = 1; i <= bands; i++) {
      addPiece(list, new THREE.BoxGeometry(w + 0.3, 0.3, w + 0.3), lightStone,
        [0, 3 + i * (h * 0.5) / bands, 0])
    }
  }

  // Service pipe running down one side, a common city detail.
  if (!simple) addPiece(list, new THREE.CylinderGeometry(0.14, 0.14, h * 0.92, 6), darkMetal, [half + 0.12, h * 0.46, -half * 0.35])

  // Rooftop programme varies per building.
  const gearOffset = 0.22 + rng() * 0.18
  if (b.shape === 4) {
    // Pyramidal roof with a finial.
    addPiece(list, new THREE.ConeGeometry(w * 0.78, h * 0.3, 4), trim, [0, h + h * 0.15, 0], [0, Math.PI / 4, 0])
    addPiece(list, new THREE.CylinderGeometry(0.1, 0.1, 3.4, 6), darkMetal, [0, h * 1.3 + 1.7, 0])
    addPiece(list, new THREE.SphereGeometry(0.38, 8, 6), '#c8a24c', [0, h * 1.3 + 3.5, 0])
  } else if (b.shape === 6) {
    // Low-rise house: the gable itself is a separate tiled mesh in
    // BuildingExtras; the merged detail keeps chimney and porch step.
    addPiece(list, new THREE.BoxGeometry(0.9, 2.6, 0.9), '#8e5d4a', [half * 0.5, h + h * 0.42, -half * 0.35])
    addPiece(list, new THREE.BoxGeometry(1.1, 0.16, 1.1), '#5c4034', [half * 0.5, h + h * 0.62, -half * 0.35])
  } else if (b.shape === 12) {
    // Industrial warehouse: roller doors under the dock canopy, roof vents and
    // a small plant room. The pitched shingle roof is added in BuildingExtras.
    for (let i = -1; i <= 1; i++) {
      addPiece(list, new THREE.BoxGeometry(2.4, 3.4, 0.16), '#3a4248', [i * w * 0.22, 1.9, half + 0.08])
      addPiece(list, new THREE.BoxGeometry(2.7, 0.18, 0.24), '#8a9298', [i * w * 0.22, 3.72, half + 0.1])
    }
    for (let i = 0; i < 3; i++) {
      addPiece(list, new THREE.CylinderGeometry(0.34, 0.38, 0.8, 8), '#7c858c',
        [topX - topW * 0.26 + i * topW * 0.26, h + 0.6, -topW * 0.16])
    }
    addPiece(list, new THREE.BoxGeometry(w * 0.28, 2.2, w * 0.2), '#8b949a', [topX + w * 0.26, h + 1.1, w * 0.18])
  } else if (b.shape === 5) {
    const dome = domeLayout(b)
    addPiece(list, new THREE.TorusGeometry(dome.radius + 0.35, 0.34, 6, 24), '#c8a24c', [0, dome.drumHeight, 0], [Math.PI / 2, 0, 0])
    addPiece(list, new THREE.CylinderGeometry(1.5, 1.8, 2.4, 8), '#c8a24c', [0, dome.apex + 0.4, 0])
    addPiece(list, new THREE.SphereGeometry(0.5, 8, 6), '#f2d98a', [0, dome.apex + 2.4, 0])
  } else if (b.roof === 1) {
    // Water tank on a leg frame. Height is capped so its apex stays inside the
    // published blockH (h + 4.3) instead of becoming an invisible collision
    // obstacle above the visible roof.
    const r = w * 0.19
    const tankH = Math.min(w * 0.34, 1.6)
    const capH = Math.min(w * 0.12, 0.7)
    const tankY = h + 1.7 + tankH / 2
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      addPiece(list, new THREE.BoxGeometry(0.18, 1.7, 0.18), darkMetal, [topX + sx * r * 0.72, h + 0.85, sz * r * 0.72])
    }
    addPiece(list, new THREE.CylinderGeometry(r, r, tankH, 12), '#8a6242', [topX, tankY, 0])
    addPiece(list, new THREE.ConeGeometry(r * 1.08, capH, 12), '#5f4530', [topX, tankY + tankH / 2 + capH / 2, 0])
  } else if (b.roof === 2) {
    // Roof garden: planting bed and a few trees.
    addPiece(list, new THREE.BoxGeometry(topW * 0.62, 0.24, topW * 0.62), '#3f7048', [topX, h + 0.16, 0])
    for (let i = 0; i < 3; i++) {
      const tx = topX + (rng() - 0.5) * topW * 0.44
      const tz = (rng() - 0.5) * topW * 0.44
      addPiece(list, new THREE.CylinderGeometry(0.1, 0.14, 1.2, 5), '#6b4a30', [tx, h + 0.85, tz])
      addPiece(list, new THREE.ConeGeometry(0.9, 2.0, 6), i % 2 ? '#2f8f4e' : '#3aa35c', [tx, h + 2.3, tz])
    }
  } else {
    // Standard plant room: two AC blocks and an exhaust vent.
    addPiece(list, new THREE.BoxGeometry(1.9, 0.9, 1.4), '#9aa2a8', [topX - topW * gearOffset, h + 0.5, topW * gearOffset])
    addPiece(list, new THREE.BoxGeometry(1.4, 0.8, 1.2), '#7c858c', [topX + topW * gearOffset, h + 0.45, -topW * gearOffset * 0.8])
    addPiece(list, new THREE.CylinderGeometry(0.42, 0.42, 0.5, 10), '#5a6269', [topX + topW * 0.08, h + 0.3, 0])
  }

  // Mechanical penthouse on tall flat roofs. It stays below the published
  // blockH (h + 4.3) so the collision volume still matches the visible top.
  if (roofed && b.shape !== 3 && h > 24 && rng() > 0.4) {
    const pw = topW * 0.34
    const pd = topW * 0.24
    const ph = 1.7 + rng() * 0.7
    const px = topX + topW * 0.12
    const pz = -topW * 0.12
    addPiece(list, new THREE.BoxGeometry(pw, ph, pd), '#8d969c', [px, h + ph / 2 + 0.2, pz])
    for (let i = 0; i < 3; i++) {
      addPiece(list, new THREE.BoxGeometry(pw + 0.14, 0.14, pd + 0.14), '#5d666c',
        [px, h + 0.5 + i * 0.55, pz])
    }
    // Communications spire is only added where the mass has headroom above
    // the roof (shape 7 publishes a much taller blockH).
    if (b.shape === 7) {
      const mastH = 5 + rng() * 5
      addPiece(list, new THREE.CylinderGeometry(0.09, 0.16, mastH, 6), darkMetal,
        [px + pw * 0.34, h + ph + mastH / 2 + 0.2, pz])
      for (let i = 0; i < 3; i++) {
        addPiece(list, new THREE.BoxGeometry(1.2 - i * 0.3, 0.09, 0.09), darkMetal,
          [px + pw * 0.34, h + ph + 1.2 + i * mastH * 0.24, pz])
      }
      addPiece(list, new THREE.SphereGeometry(0.32, 8, 6), '#ff5a4a',
        [px + pw * 0.34, h + ph + mastH + 0.4, pz])
    }
  }

  // Taller towers carry a solar array and, on some, a rooftop billboard. Both
  // are folded into the same merged vertex-coloured geometry (no extra calls).
  if (!simple && h > 30) {
    for (let i = 0; i < 3; i++) {
      addPiece(list, new THREE.BoxGeometry(2.4, 0.14, 1.6), '#213b52',
        [topX + (i - 1) * 2.9, h + 1.1, -topW * 0.22], [0.24, 0, 0])
    }
    if (rng() > 0.52) {
      addPiece(list, new THREE.BoxGeometry(0.16, 3.2, 0.16), darkMetal,
        [topX + topW * 0.26, h + 1.6, 0])
      addPiece(list, new THREE.BoxGeometry(4.2, 1.8, 0.14), trim,
        [topX + topW * 0.26, h + 3.4, 0])
    }
  }

  return list
}

const _geometryCache = new Map()

export function buildingDetailGeometry(b, simple = false) {
  const key = `${simple ? 's' : 'f'}|${b.shape}|${b.w.toFixed(1)}|${b.h.toFixed(1)}|${b.trim}|${b.roof}|${b.seed}`
  if (_geometryCache.has(key)) return _geometryCache.get(key)
  const pieces = detailPieces(b, simple)
  const merged = pieces.length ? mergeGeometries(pieces, false) : null
  pieces.forEach((p) => p.dispose())
  // Evict a slice rather than clearing everything: a full clear made the next
  // frame rebuild every building detail at once, which showed up as a hitch.
  if (_geometryCache.size > 400) {
    let toEvict = 50
    for (const key of _geometryCache.keys()) {
      if (toEvict-- <= 0) break
      _geometryCache.delete(key)
    }
  }
  _geometryCache.set(key, merged)
  return merged
}

export function BuildingExtras({ building, simple = false }) {
  const geometry = useMemo(() => buildingDetailGeometry(building, simple), [building, simple])
  const gable = building.shape === 6
    ? { w: building.w * 1.08, h: building.h * 0.6, y: building.h + 0.05 }
    : building.shape === 12
      ? { w: building.w * 1.02, h: building.h * 0.34, y: building.h + 0.3 }
      : null
  if (!geometry) return null
  return (
    <group>
      <mesh geometry={geometry} material={detailMaterial()} castShadow receiveShadow />
      {gable && (
        <mesh
          geometry={gableRoofGeometry(gable.w, gable.h, gable.w)}
          castShadow receiveShadow
          position={[0, gable.y, 0]}
        >
          <meshStandardMaterial
            map={roofTileTexture()}
            normalMap={normalFrom(roofTileTexture(), 1.4)}
            roughnessMap={roughnessFrom(roofTileTexture(), { contrast: 1.2, floor: 0.7, ceil: 1 })}
            roughness={0.95}
            metalness={0.02}
          />
        </mesh>
      )}
    </group>
  )
}

// ---- Shopfront signage ---------------------------------------------------
// One instanced panel per street-facing building. The emissive layer makes
// shopfronts glow on ash/night maps without needing a light per building.
let _signMaterial = null
function signMaterial() {
  if (!_signMaterial) {
    const maps = signMaps()
    _signMaterial = new THREE.MeshStandardMaterial({
      map: maps.map,
      emissiveMap: maps.glow,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.7,
      roughness: 0.55,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  }
  return _signMaterial
}

export function Signage({ buildings = [], rotationY = 0 }) {
  const meshRef = useRef()
  const list = useMemo(
    () => buildings.filter((b) => b.h > 11 && b.shape !== 8).slice(0, 96),
    [buildings],
  )

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const p = new THREE.Vector3()
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotationY, 0))
    const s = new THREE.Vector3()
    const col = new THREE.Color()
    const accents = ['#ffffff', '#ffd9a8', '#cfe8ff', '#d9f2d0']
    list.forEach((b, i) => {
      const out = b.w / 2 + 0.38
      p.set(b.x + Math.sin(rotationY) * out, 4.6, b.z + Math.cos(rotationY) * out)
      s.set(Math.min(1.15, b.w / 9), 1, 1)
      m.compose(p, q, s)
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, col.set(accents[i % accents.length]))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [list, rotationY])

  if (!list.length) return null
  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, list.length]}
      material={signMaterial()}
      frustumCulled={false}
    >
      <planeGeometry args={[6, 1.8]} />
    </instancedMesh>
  )
}

// ---- Instanced helper ----------------------------------------------------
function InstancedSet({ count, fill, meshRef, castShadow = false, receiveShadow = false, children }) {
  const localRef = useRef()
  const ref = meshRef || localRef
  useLayoutEffect(() => {
    if (!ref.current || !count) return
    fill(ref.current)
  }, [count, fill, ref])
  if (!count) return null
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow={castShadow} receiveShadow={receiveShadow}>
      {children}
    </instancedMesh>
  )
}

// ---- Trees ---------------------------------------------------------------
// One instanced trunk + one instanced canopy replaces two meshes per tree.
export function Trees({ trees }) {
  const list = trees || []
  const fill = useMemo(() => (mesh) => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const color = new THREE.Color()
    const leaf = mesh.userData.isLeaf
    list.forEach((t, i) => {
      const [x, y, z] = t.pos
      const s = t.s || 1
      if (leaf) {
        m.compose(new THREE.Vector3(x, y + 3.6 * s, z), q, new THREE.Vector3(s, s, s))
        mesh.setColorAt(i, color.set(t.tint || '#2f8f4e'))
      } else {
        m.compose(new THREE.Vector3(x, y + 1.3 * s, z), q, new THREE.Vector3(s, s, s))
      }
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [list])

  const trunkRef = useRef()
  const leafRef = useRef()
  useLayoutEffect(() => {
    if (trunkRef.current) { trunkRef.current.userData.isLeaf = false; fill(trunkRef.current) }
    if (leafRef.current) { leafRef.current.userData.isLeaf = true; fill(leafRef.current) }
  }, [fill])

  if (!list.length) return null
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[undefined, undefined, list.length]} castShadow>
        <cylinderGeometry args={[0.26, 0.38, 2.6, 6]} />
        <meshStandardMaterial roughness={0.8} metalness={0.02} color="#6b4a30" />
      </instancedMesh>
      <instancedMesh ref={leafRef} args={[undefined, undefined, list.length]} castShadow>
        <icosahedronGeometry args={[1.1, 0]} />
        <meshStandardMaterial roughness={0.82} metalness={0.02} color="#ffffff" flatShading />
      </instancedMesh>
    </group>
  )
}

// ---- Street furniture ----------------------------------------------------
const CAR_COLORS = ['#c0392b', '#2d6fa8', '#d9a441', '#e8e8e8', '#3d8b64', '#1f2937', '#7b4fa0']

export function StreetFurniture({ avenueLines = [], localLines = [] }) {
  const redRef = useRef()
  const amberRef = useRef()
  const greenRef = useRef()

  const data = useMemo(() => {
    const lamps = []
    const hydrants = []
    const benches = []
    const planters = []
    const cars = []
    const signals = []
    const crosswalks = []
    const bollards = []
    const bins = []

    // Lamps line the avenues, staggered on alternating sides.
    for (const line of avenueLines) {
      const alongX = line.axis === 'u'
      const start = -line.length / 2 + 40
      for (let d = start; d < line.length / 2 - 40; d += 64) {
        if (Math.abs(d) < 14) continue // keep intersections clear
        const side = ((d / 64) | 0) % 2 === 0 ? 1 : -1
        // Derive the offset from the actual avenue width (it is block-size
        // dependent now) instead of the old hard-coded 18 m half-width.
        const lat = side * (line.width / 2 + 1.35)
        lamps.push(alongX
          ? { x: line.centre + d, z: line.offset + lat }
          : { x: line.offset + lat, z: line.centre + d })
      }
    }

    // Avenue intersections: zebra crossings and signal heads.
    for (const u of avenueLines.filter((l) => l.axis === 'u')) {
      for (const v of avenueLines.filter((l) => l.axis === 'v')) {
        const x = v.offset
        const z = u.offset
        const halfU = u.width / 2
        const halfV = v.width / 2
        const gapU = Math.max(1.1, halfU / 3.2)
        const gapV = Math.max(1.1, halfV / 3.2)
        if (Math.abs(u.offset) > 260 || Math.abs(v.offset) > 260) continue
        if (signals.length < 16) signals.push({ x: x + halfV + 1.6, z: z + halfU + 1.6 })
        for (let s = -2; s <= 2; s++) {
          bollards.push({ x: x + s * 2.2, z: z + halfU + 3.4 })
          bollards.push({ x: x + halfV + 3.4, z: z + s * 2.2 })
        }
        for (let arm = 0; arm < 4; arm++) {
          for (let s = -3; s <= 3; s++) {
            const stripe = { x, z, rotation: arm % 2 ? Math.PI / 2 : 0 }
            if (arm === 0) { stripe.x = x + s * gapV; stripe.z = z + halfU + 1.4 }
            if (arm === 1) { stripe.x = x + halfV + 1.4; stripe.z = z + s * gapU }
            if (arm === 2) { stripe.x = x + s * gapV; stripe.z = z - halfU - 1.4 }
            if (arm === 3) { stripe.x = x - halfV - 1.4; stripe.z = z + s * gapU }
            crosswalks.push(stripe)
          }
        }
      }
    }

    // Sidewalk clutter along the local streets around the core.
    const rng = mulberry32(0x51c7a3)
    for (const line of localLines) {
      const halfRoad = line.width / 2
      for (let d = -line.length / 2 + 12; d < line.length / 2 - 12; d += 22) {
        const alongX = line.axis === 'u'
        const lat = (rng() > 0.5 ? 1 : -1) * (halfRoad + 1.15)
        const x = alongX ? line.centre + d : line.offset + lat
        const z = alongX ? line.offset + lat : line.centre + d
        const roll = rng()
        if (roll < 0.34) hydrants.push({ x, z })
        else if (roll < 0.62) benches.push({ x, z, rotation: alongX ? 0 : Math.PI / 2 })
        else planters.push({ x, z, s: 0.8 + rng() * 0.5 })
        if (rng() > 0.55) {
          cars.push({
            x: alongX ? line.centre + d + 6 : line.offset - halfRoad + 1.7,
            z: alongX ? line.offset - halfRoad + 1.7 : line.centre + d + 6,
            rotation: alongX ? 0 : Math.PI / 2,
            color: CAR_COLORS[(rng() * CAR_COLORS.length) | 0],
          })
        }
      }
    }

    benches.forEach((p, i) => { if (i % 2 === 0) bins.push({ x: p.x + 1.7, z: p.z }) })
    return { lamps, hydrants, benches, planters, cars, signals, crosswalks, bollards, bins }
  }, [avenueLines, localLines])

  const fillSimple = (items, y) => (mesh) => {
    const m = new THREE.Matrix4()
    items.forEach((p, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(p.x, y, p.z))
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  const fillLamps = useMemo(() => fillSimple(data.lamps, 3.2), [data])
  const fillLampHeads = useMemo(() => fillSimple(data.lamps, 6.5), [data])
  const fillHydrants = useMemo(() => fillSimple(data.hydrants, 0.55), [data])
  const fillBenches = useMemo(() => (mesh) => {
    const m = new THREE.Matrix4()
    data.benches.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, 0.55, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rotation, 0)), new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  }, [data])
  const fillPlanters = useMemo(() => (mesh) => {
    const m = new THREE.Matrix4()
    data.planters.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, 0.55, p.z), new THREE.Quaternion(), new THREE.Vector3(p.s, p.s, p.s))
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  }, [data])
  const fillCars = useMemo(() => (mesh) => {
    const m = new THREE.Matrix4()
    const color = new THREE.Color()
    data.cars.forEach((c, i) => {
      m.compose(new THREE.Vector3(c.x, 0.72, c.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.rotation, 0)), new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, color.set(c.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [data])
  const fillCarGlass = useMemo(() => (mesh) => {
    const m = new THREE.Matrix4()
    data.cars.forEach((c, i) => {
      m.compose(new THREE.Vector3(c.x, 1.16, c.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.rotation, 0)), new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  }, [data])
  const fillSignals = useMemo(() => (mesh) => {
    const m = new THREE.Matrix4()
    data.signals.forEach((p, i) => {
      mesh.setMatrixAt(i, m.makeTranslation(p.x, 5.4, p.z))
    })
    mesh.instanceMatrix.needsUpdate = true
  }, [data])
  const fillSignalPoles = useMemo(() => fillSimple(data.signals, 2.6), [data])
  const fillBollards = useMemo(() => fillSimple(data.bollards, 0.55), [data])
  const fillBins = useMemo(() => fillSimple(data.bins, 0.5), [data])

  const crosswalkGeometry = useMemo(() => {
    if (!data.crosswalks.length) return null
    const pieces = data.crosswalks.map((c) => {
      const g = new THREE.BoxGeometry(1.1, 0.03, 4.2)
      g.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(c.x, 0.19, c.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.rotation, 0)),
        new THREE.Vector3(1, 1, 1),
      ))
      g.deleteAttribute('uv')
      return g
    })
    const merged = mergeGeometries(pieces, false)
    pieces.forEach((p) => p.dispose())
    return merged
  }, [data])

  // Traffic signals cycle together: cheap life in the streets below.
  useFrame((state) => {
    const t = state.clock.elapsedTime % 12
    const phase = t < 5 ? 0 : t < 6.5 ? 1 : 2
    if (redRef.current) redRef.current.material.emissiveIntensity = phase === 0 ? 2.4 : 0.12
    if (amberRef.current) amberRef.current.material.emissiveIntensity = phase === 1 ? 2.4 : 0.12
    if (greenRef.current) greenRef.current.material.emissiveIntensity = phase === 2 ? 2.4 : 0.12
  })

  return (
    <group>
      {crosswalkGeometry && (
        <mesh geometry={crosswalkGeometry}>
          <meshStandardMaterial roughness={0.72} metalness={0.02} color="#d9dcda" />
        </mesh>
      )}
      <InstancedSet count={data.lamps.length} fill={fillLamps} castShadow>
        <cylinderGeometry args={[0.11, 0.16, 6.2, 6]} />
        <meshStandardMaterial roughness={0.45} metalness={0.55} color="#3b434a" />
      </InstancedSet>
      <InstancedSet count={data.lamps.length} fill={fillLampHeads}>
        <sphereGeometry args={[0.42, 8, 6]} />
        <meshStandardMaterial roughness={0.35} color="#fff3c4" emissive="#ffdf8a" emissiveIntensity={1.5} />
      </InstancedSet>
      <InstancedSet count={data.hydrants.length} fill={fillHydrants} castShadow>
        <cylinderGeometry args={[0.16, 0.22, 1.1, 6]} />
        <meshStandardMaterial roughness={0.5} metalness={0.3} color="#c0392b" />
      </InstancedSet>
      <InstancedSet count={data.benches.length} fill={fillBenches} castShadow>
        <boxGeometry args={[2.2, 0.6, 0.7]} />
        <meshStandardMaterial roughness={0.7} metalness={0.15} color="#7a5236" />
      </InstancedSet>
      <InstancedSet count={data.planters.length} fill={fillPlanters} castShadow>
        <cylinderGeometry args={[0.75, 0.6, 1.1, 8]} />
        <meshStandardMaterial roughness={0.75} color="#4f7a52" />
      </InstancedSet>
      <InstancedSet count={data.cars.length} fill={fillCars} castShadow>
        <boxGeometry args={[1.9, 0.75, 4.1]} />
        <meshStandardMaterial roughness={0.32} metalness={0.55} color="#ffffff" />
      </InstancedSet>
      <InstancedSet count={data.cars.length} fill={fillCarGlass}>
        <boxGeometry args={[1.7, 0.55, 2.1]} />
        <meshStandardMaterial roughness={0.12} metalness={0.4} color="#1b2530" />
      </InstancedSet>
      <InstancedSet count={data.bollards.length} fill={fillBollards} castShadow>
        <cylinderGeometry args={[0.22, 0.26, 1.1, 8]} />
        <meshStandardMaterial roughness={0.62} metalness={0.28} color="#4b5563" />
      </InstancedSet>
      <InstancedSet count={data.bins.length} fill={fillBins} castShadow>
        <cylinderGeometry args={[0.34, 0.28, 1, 8]} />
        <meshStandardMaterial roughness={0.74} metalness={0.12} color="#35543f" />
      </InstancedSet>
      <InstancedSet count={data.signals.length} fill={fillSignalPoles} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 5.2, 6]} />
        <meshStandardMaterial roughness={0.45} metalness={0.55} color="#2c3339" />
      </InstancedSet>
      <InstancedSet count={data.signals.length} fill={fillSignals} meshRef={redRef}>
        <sphereGeometry args={[0.22, 8, 6]} />
        <meshStandardMaterial color="#ff3b30" emissive="#ff1a0d" emissiveIntensity={2.4} roughness={0.35} />
      </InstancedSet>
      <InstancedSet count={data.signals.length} fill={fillSignals} meshRef={amberRef}>
        <sphereGeometry args={[0.22, 8, 6]} />
        <meshStandardMaterial color="#ffb020" emissive="#ff9500" emissiveIntensity={0.12} roughness={0.35} />
      </InstancedSet>
      <InstancedSet count={data.signals.length} fill={fillSignals} meshRef={greenRef}>
        <sphereGeometry args={[0.22, 8, 6]} />
        <meshStandardMaterial color="#34c759" emissive="#0fbf4a" emissiveIntensity={0.12} roughness={0.35} />
      </InstancedSet>
    </group>
  )
}

// ---- Rooftop life --------------------------------------------------------
// Antenna masts with pulsing aviation beacons, HVAC fans that actually spin,
// and marked helipads on the flat-top towers.
export function RooftopLife({ buildings }) {
  const beaconRef = useRef()
  const mastRef = useRef()
  const fanRef = useRef()
  const padRef = useRef()
  const padBaseRef = useRef()

  const data = useMemo(() => {
    const beacons = []
    const fans = []
    const pads = []
    for (const b of buildings) {
      if (b.h < 26) continue
      // Taller / more important towers get a taller comms mast, and the beacon
      // rides its top so the light never floats below the visible aerial.
      // Keep the beacon sphere inside blockH (h + 4.3). The far skyline can
      // afford taller aerials; the destructible core has a real collider.
      const tallMast = b.h > 38 && (b.shape === 7 || b.shape === 0) && b.seed % 3 === 0
      const mastH = tallMast ? 3.3 : 3.0
      beacons.push({ x: b.x, z: b.z, y: b.h + mastH + 0.4, mastH })
      if (b.h > 34 && fans.length < 40) {
        fans.push({ x: b.x + b.w * 0.24, z: b.z - b.w * 0.18, y: b.h + 0.95, speed: 1.4 + (b.h % 7) * 0.2, phase: b.seed % 6 })
      }
      const flatTop = b.shape === 0 || b.shape === 7 || b.shape === 10 || b.shape === 11
      if (flatTop && b.h > 52 && b.w > 9 && b.seed % 4 === 0 && pads.length < 18) {
        pads.push({ x: b.x + b.w * 0.17, z: b.z - b.w * 0.13, y: b.h + 0.2, s: b.w * 0.3 })
      }
    }
    return { beacons, fans, pads }
  }, [buildings])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    if (mastRef.current) {
      data.beacons.forEach((b, i) => {
        m.compose(new THREE.Vector3(b.x, b.y - b.mastH / 2 - 0.4, b.z), q, new THREE.Vector3(1, b.mastH, 1))
        mastRef.current.setMatrixAt(i, m)
      })
      mastRef.current.instanceMatrix.needsUpdate = true
    }
    if (beaconRef.current) {
      data.beacons.forEach((b, i) => beaconRef.current.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z)))
      beaconRef.current.instanceMatrix.needsUpdate = true
    }
    if (fanRef.current) {
      data.fans.forEach((f, i) => fanRef.current.setMatrixAt(i, m.makeTranslation(f.x, f.y, f.z)))
      fanRef.current.instanceMatrix.needsUpdate = true
    }
    if (padBaseRef.current) {
      data.pads.forEach((p, i) => {
        m.compose(new THREE.Vector3(p.x, p.y - 0.1, p.z), q, new THREE.Vector3(p.s, 1, p.s))
        padBaseRef.current.setMatrixAt(i, m)
      })
      padBaseRef.current.instanceMatrix.needsUpdate = true
    }
    if (padRef.current) {
      data.pads.forEach((p, i) => {
        m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, 1, p.s))
        padRef.current.setMatrixAt(i, m)
      })
      padRef.current.instanceMatrix.needsUpdate = true
    }
  }, [data])

  const temp = useMemo(() => ({
    m: new THREE.Matrix4(),
    p: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    up: new THREE.Vector3(0, 1, 0),
    one: new THREE.Vector3(1, 1, 1),
  }), [])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (beaconRef.current) {
      beaconRef.current.material.emissiveIntensity = 1.2 + Math.sin(t * 2.6) * 1.0
    }
    const fans = fanRef.current
    if (fans && data.fans.length) {
      const { m, p, q, up, one } = temp
      for (let i = 0; i < data.fans.length; i++) {
        const f = data.fans[i]
        p.set(f.x, f.y, f.z)
        q.setFromAxisAngle(up, t * f.speed + f.phase)
        m.compose(p, q, one)
        fans.setMatrixAt(i, m)
      }
      fans.instanceMatrix.needsUpdate = true
    }
  })

  if (!data.beacons.length) return null
  return (
    <group>
      <instancedMesh ref={mastRef} args={[undefined, undefined, data.beacons.length]}>
        <cylinderGeometry args={[0.09, 0.14, 1, 5]} />
        <meshStandardMaterial roughness={0.45} metalness={0.6} color="#39424a" />
      </instancedMesh>
      <instancedMesh ref={beaconRef} args={[undefined, undefined, data.beacons.length]}>
        <sphereGeometry args={[0.5, 8, 6]} />
        <meshStandardMaterial color="#ff5a4a" emissive="#ff2a17" emissiveIntensity={1.6} roughness={0.4} />
      </instancedMesh>
      {data.fans.length > 0 && (
        <instancedMesh ref={fanRef} args={[undefined, undefined, data.fans.length]}>
          <boxGeometry args={[1.7, 0.08, 0.34]} />
          <meshStandardMaterial roughness={0.5} metalness={0.4} color="#8d959c" />
        </instancedMesh>
      )}
      {data.pads.length > 0 && (
        <>
          <instancedMesh ref={padBaseRef} args={[undefined, undefined, data.pads.length]} receiveShadow>
            <cylinderGeometry args={[0.5, 0.5, 0.16, 20]} />
            <meshStandardMaterial roughness={0.85} metalness={0.12} color="#5a6167" />
          </instancedMesh>
          <instancedMesh ref={padRef} args={[undefined, undefined, data.pads.length]} receiveShadow>
            <cylinderGeometry args={[0.5, 0.5, 0.1, 24]} />
            <meshStandardMaterial map={helipadTexture()} roughness={0.7} metalness={0.12} envMapIntensity={0.8} />
          </instancedMesh>
        </>
      )}
    </group>
  )
}

// ---- Civic dome landmark -------------------------------------------------
// The region's civic building: colonnaded drum, gilded ribbed dome, lantern.
export function CivicDome({ landmark, lowQuality }) {
  const lanternRef = useRef()
  const layout = useMemo(() => domeLayout({ w: landmark.width, h: landmark.height }), [landmark])
  const domeMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: landmark.domeColor || '#d4af37',
    metalness: 0.85,
    roughness: 0.26,
    envMapIntensity: 1.5,
  }), [landmark.domeColor])

  const structure = useMemo(() => {
    const pieces = []
    const { radius, drumHeight, domeHeight } = layout
    // Stepped base.
    for (let i = 0; i < 3; i++) {
      addPiece(pieces, new THREE.CylinderGeometry(radius + 1.6 - i * 0.7, radius + 1.6 - i * 0.7, 0.5, 28), '#b9b1a0', [0, 0.25 + i * 0.5, 0])
    }
    // Colonnade.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      addPiece(pieces, new THREE.CylinderGeometry(0.42, 0.5, drumHeight - 2.4, 8), '#cdc4b0',
        [Math.cos(a) * (radius + 1.0), (drumHeight - 2.4) / 2 + 1.4, Math.sin(a) * (radius + 1.0)])
    }
    // Dome ribs follow the same flattened hemisphere as the shell.
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.TorusGeometry(radius * 0.995, 0.22, 4, 16, Math.PI)
      rib.scale(1, domeHeight / radius, 1)
      addPiece(pieces, rib, '#b59332', [0, drumHeight, 0], [0, (i / 8) * Math.PI, 0])
    }
    // Entablature ring at the top of the colonnade.
    addPiece(pieces, new THREE.TorusGeometry(radius + 1.15, 0.36, 6, 30), '#cdc4b0', [0, drumHeight - 1.2, 0], [Math.PI / 2, 0, 0])
    const merged = mergeGeometries(pieces, false)
    pieces.forEach((p) => p.dispose())
    return merged
  }, [layout])

  useFrame((state) => {
    if (lanternRef.current) {
      lanternRef.current.material.emissiveIntensity = 1.6 + Math.sin(state.clock.elapsedTime * 1.8) * 0.8
      lanternRef.current.rotation.y += 0.002
    }
  })

  return (
    <group position={[landmark.x, 0, landmark.z]} rotation-y={landmark.rotationY}>
      <mesh geometry={structure} material={detailMaterial()} castShadow receiveShadow />
      {/* Drum carries the same facade tile as the rest of the city. */}
      <mesh
        position={[0, layout.drumHeight / 2 + 1.2, 0]}
        geometry={facadeCylinder(layout.radius, layout.drumHeight - 2.4, 28)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          map={landmark.map}
          normalMap={landmark.normalMap}
          roughnessMap={landmark.roughnessMap}
          emissiveMap={landmark.glowMap}
          emissive="#ffd8a0"
          emissiveIntensity={0.7}
          color={landmark.color || '#e6dfcd'}
          roughness={0.68}
          metalness={0.06}
          clearcoat={0.12}
          clearcoatRoughness={0.5}
          envMapIntensity={0.9}
        />
      </mesh>
      <mesh position={[0, layout.drumHeight, 0]} scale={[1, layout.domeHeight / layout.radius, 1]} geometry={domeShellGeometry(layout.radius)} material={domeMaterial} castShadow />
      {/* Lantern at the apex. */}
      <mesh ref={lanternRef} position={[0, layout.apex + 1.6, 0]}>
        <cylinderGeometry args={[0.5, 0.7, 1.6, 8]} />
        <meshStandardMaterial color="#ffe9a8" emissive="#ffcf5c" emissiveIntensity={2} roughness={0.3} metalness={0.4} />
      </mesh>
      {!lowQuality && (
        <mesh position={[0, layout.apex + 0.8, 0]}>
          <sphereGeometry args={[1.15, 12, 8]} />
          <meshStandardMaterial color="#f4e3ad" emissive="#ffdd88" emissiveIntensity={1.1} roughness={0.35} metalness={0.5} />
        </mesh>
      )}
    </group>
  )
}
