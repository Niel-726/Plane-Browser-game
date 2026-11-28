import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import {
  pixelPanelTexture, aircraftLiveryTexture,
  propBlurTexture, normalFrom, roughnessFrom, bumpFrom,
} from './textures.js'
import { upgradeModelMaterials, tuneTexture, useQualityTier } from './quality.js'
import { useGameStore } from '../store.js'
import { gameRef } from './gameRef.js'
import ModelAssetBoundary from './ModelAssetBoundary.jsx'
import {
  twistedBlade, spinnerGeometry, bevelBox, cannonBarrel,
  continuousFuselage, createAirfoilWing, createTailFin, pylonGeometry,
  navLensGeometry, canopyGeometry, spineGeometry, wingStation,
  fuselageRadiusAt, hullTopAt, fuselageProfile,
} from './aircraftGeometry.js'
import biplaneModelUrl from '../../models/stylized_ww1_plane.glb?url'
import spitfireModelUrl from '../../models/supermarine_spitfire.glb?url'

const AIRCRAFT_MODEL_URLS = [biplaneModelUrl, spitfireModelUrl, spitfireModelUrl, spitfireModelUrl, spitfireModelUrl]
const BODY = '#354454'
const GLASS = '#22343c'
const GUNMETAL = '#2a2d34'
const HULL_SCALE = 0.84
const DEG = Math.PI / 180

// Exact retro palettes for the pixel-art presentation. The shared panel map is
// greyscale, so multiplying it by these colours keeps the livery readable
// instead of tinting a random camo sheet (which washed out to blue/olive).
const PIXEL_PAINT = [
  { base: '#b9c2c6', top: '#dde1dc', shade: '#5b6a52', metal: '#8b959b' }, // Sparrow: silver + olive anti-glare
  { base: '#2f353e', top: '#454f5a', shade: '#181c22', metal: '#79838c' }, // Falcon: obsidian / gunmetal
  { base: '#6b6b45', top: '#92906a', shade: '#414c35', metal: '#8b9499' }, // Hurricane: RAF brown / green
  { base: '#17314e', top: '#2b4a6d', shade: '#0d1e33', metal: '#87939e' }, // Corsair: deep navy
  { base: '#465548', top: '#6a7862', shade: '#2b382e', metal: '#88949b' }, // Tempest: dark green / ocean grey
]

function pixelPalette(spec) {
  return PIXEL_PAINT[spec.id] || PIXEL_PAINT[0]
}

// ── Per-airframe silhouette specification ────────────────────────────────────
// One continuous wing per side (root at the centreline), a complete empennage,
// and a full landing gear. All measurements are world units; the fuselage is
// 4–5 units long and the wings are 7–9 units across.
const AIRFRAME_SPECS = [
  {
    id: 0, name: 'Sparrow Mk I', paint: '#9aa3a8',
    fuselage: [0.86, 0.72, 4.35], cowlRadius: 0.42, cowlLength: 0.62, noseLength: 0.5,
    wing: {
      span: 3.75, rootChord: 1.55, tipChord: 1.02, thickness: 0.16,
      y: -0.26, z: 0.18, dihedralDeg: 2, sweepBack: 0.02, tipRound: 0.38, sections: 14,
    },
    upperWing: {
      span: 7.0, rootChord: 1.5, tipChord: 1.0, thickness: 0.12,
      y: 1.02, z: 0.02, dihedralDeg: 0, sweepBack: 0.03, tipRound: 0.4,
      centered: true, cutout: { width: 0.55, depth: 0.42 }, sections: 22,
    },
    tail: { z: 4.1, stabZ: 4.0, stabSpan: 1.15, stabChord: 0.82, finHeight: 1.0, finRoot: 0.9, finTip: 0.4, gear: 'skid' },
    prop: { blades: 2, length: 1.5, spinner: 0.5 },
    guns: [{ x: 1.5, kind: 'mg' }],
    gear: { x: 0.95, track: 0.18, wheel: 0.26, spoked: true, vStrut: true, doors: false },
    canopy: { type: 'open', z: 0.35, width: 0.3, height: 0.22, length: 0.72 },
    ordnance: [{ kind: 'bomb', x: 2.55 }],
    biplane: true, radial: true, antiGlare: true, exhaustSoot: true,
    metalness: 0.45, roughness: 0.5,
  },
  {
    id: 1, name: 'Falcon V2', paint: '#2a2f38',
    fuselage: [0.8, 0.66, 5.1], cowlRadius: 0.36, cowlLength: 0.9, noseLength: 0.95,
    wing: {
      span: 3.9, rootChord: 1.55, tipChord: 0.85, thickness: 0.12,
      y: -0.16, z: 0.1, dihedralDeg: 5, sweepBack: 0.2, tipRound: 0.3, sections: 16,
    },
    tail: { z: 4.8, stabZ: 4.65, stabSpan: 1.2, stabChord: 0.82, finHeight: 1.05, finRoot: 0.9, finTip: 0.38, gear: 'wheel' },
    prop: { blades: 3, length: 1.65, spinner: 0.48 },
    guns: [{ x: 1.25, kind: 'mg' }, { x: 1.8, kind: 'mg' }],
    gear: { x: 0.95, track: 0.18, wheel: 0.28, doors: true },
    canopy: { type: 'teardrop', z: 0.55, width: 0.3, height: 0.3, length: 1.15, frames: [0.18, 0.82] },
    ordnance: [{ kind: 'tank', x: 2.15, always: true }, { kind: 'missile', x: 2.95 }],
    razorback: true, invasion: true, ventralScoop: true, dropTanks: true, exhaustSoot: true,
    metalness: 0.65, roughness: 0.28, gloss: true,
  },
  {
    id: 2, name: 'Hawker Hurricane', paint: '#5a5a3c',
    fuselage: [1.02, 0.88, 4.5], cowlRadius: 0.52, cowlLength: 0.8, noseLength: 0.42,
    wing: {
      span: 3.55, rootChord: 1.9, tipChord: 1.05, thickness: 0.2,
      y: -0.24, z: 0.18, dihedralDeg: 4, sweepBack: 0.02, tipRound: 0.32, sections: 16,
    },
    tail: { z: 4.3, stabZ: 4.15, stabSpan: 1.3, stabChord: 0.9, finHeight: 1.25, finRoot: 1.0, finTip: 0.42, gear: 'wheel' },
    prop: { blades: 3, length: 1.7, spinner: 0.46 },
    guns: [
      { x: 1.1, kind: 'mg' }, { x: 1.6, kind: 'mg' },
      { x: 2.1, kind: 'mg' }, { x: 2.6, kind: 'mg' },
    ],
    gear: { x: 1.05, track: 0.2, wheel: 0.3, doors: true },
    canopy: { type: 'greenhouse', z: 0.3, width: 0.34, height: 0.36, length: 1.3, frames: [0.12, 0.32, 0.55, 0.8] },
    ordnance: [{ kind: 'bomb', x: 2.3 }],
    radiator: true, humpedSpine: true, exhaustSoot: true,
    metalness: 0.3, roughness: 0.58,
  },
  {
    id: 3, name: 'F4U Corsair', paint: '#10223a',
    fuselage: [1.02, 0.9, 4.85], cowlRadius: 0.6, cowlLength: 1.0, noseLength: 0.5,
    wing: {
      span: 4.7, rootChord: 1.85, tipChord: 0.85, thickness: 0.16,
      y: -0.36, z: 0.2, dihedralDeg: 3, sweepBack: 0.06, tipRound: 0.3,
      gull: { breakT: 0.36, innerDeg: 5, outerDeg: 11 }, sections: 22,
    },
    tail: { z: 4.6, stabZ: 4.45, stabSpan: 1.35, stabChord: 0.9, finHeight: 1.35, finRoot: 1.0, finTip: 0.4, gear: 'wheel' },
    prop: { blades: 3, length: 1.95, spinner: 0.55 },
    guns: [{ x: 1.35, kind: 'mg' }, { x: 1.9, kind: 'mg' }, { x: 2.45, kind: 'mg' }],
    gear: { x: 1.15, track: 0.22, wheel: 0.34, doors: true },
    canopy: { type: 'teardrop', z: 0.95, width: 0.32, height: 0.3, length: 1.2, frames: [0.16] },
    ordnance: [{ kind: 'hvar', x: 2.8, count: 2, spacing: 0.18 }],
    wingIntakes: true, cowlFlaps: true, radial: true, saltWear: true, exhaustSoot: true,
    metalness: 0.65, roughness: 0.35,
  },
  {
    id: 4, name: 'Tempest Mk.II', paint: '#3f4d42',
    fuselage: [1.04, 0.86, 5.0], cowlRadius: 0.64, cowlLength: 0.95, noseLength: 0.5,
    wing: {
      span: 3.9, rootChord: 1.85, tipChord: 0.85, thickness: 0.15,
      y: -0.2, z: 0.18, dihedralDeg: 3, sweepBack: 0.04, elliptical: true,
      tipRound: 0.18, sections: 22,
    },
    tail: { z: 4.75, stabZ: 4.6, stabSpan: 1.35, stabChord: 0.95, finHeight: 1.3, finRoot: 1.05, finTip: 0.42, gear: 'wheel' },
    prop: { blades: 4, length: 1.85, spinner: 0.58 },
    guns: [{ x: 1.5, kind: 'cannon' }, { x: 2.15, kind: 'cannon' }],
    gear: { x: 1.15, track: 0.22, wheel: 0.32, doors: true },
    canopy: { type: 'bubble', z: 0.6, width: 0.32, height: 0.3, length: 1.1, frames: [] },
    ordnance: [{ kind: 'rp3', x: 2.7, count: 2, spacing: 0.2 }],
    radial: true, dorsalFillet: true, heavyRacks: true, exhaustSoot: true,
    metalness: 0.5, roughness: 0.38,
  },
]

function specFor(id) {
  return AIRFRAME_SPECS[id] || AIRFRAME_SPECS[0]
}

// World-Z chain for the nose. The lathe's local +Y maps to world −Z.
function noseChain(spec) {
  const p = fuselageProfile(spec)
  return {
    ...p,
    hullNoseZ: 0.3 - p.hullNose,
    cowlFrontZ: 0.3 - p.cowlFront,
    noseTipZ: 0.3 - p.noseTip,
  }
}

// ── Shared material factory ──────────────────────────────────────────────────
// Materials are cached per airframe/presentation/tier. Meshes reference them
// via `material={...}` so R3F batches by program instead of allocating one
// material object per primitive.
const _materialCache = new Map()
function shadeColor(hex, factor) {
  const value = Number.parseInt(hex.slice(1), 16)
  if (!Number.isFinite(value)) return BODY
  const channels = [16, 8, 0].map((shift) => Math.round(((value >> shift) & 0xff) * factor))
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

function airframeMaterials(spec, paintColor, trim, pixelArt, tier) {
  const palette = pixelPalette(spec)
  const tint = pixelArt ? palette.base : (spec.paint || paintColor)
  const key = `${spec.id}|${tint}|${trim}|${pixelArt ? 'p' : 'r'}|${tier.postFx ? 1 : 0}|${tier.shadowMap >= 2048 ? 1 : 0}`
  if (_materialCache.has(key)) return _materialCache.get(key)

  const skin = pixelArt ? pixelPanelTexture() : aircraftLiveryTexture(spec.id)
  const normal = normalFrom(skin, pixelArt ? 1.6 : 0.42)
  const rough = roughnessFrom(skin, { contrast: pixelArt ? 1.2 : 0.8, floor: pixelArt ? 0.35 : 0.18 })
  const bump = bumpFrom(skin, 0.55)
  for (const tex of [skin, normal, rough, bump]) tuneTexture(tex, tier.anisotropy)

  const surfaceProps = {
    map: skin,
    roughnessMap: rough,
    normalMap: pixelArt || !tier.postFx ? null : normal,
    bumpMap: pixelArt || !tier.postFx ? bump : null,
    bumpScale: 0.035,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: pixelArt ? 0.82 : spec.roughness || 0.5,
    metalness: pixelArt ? 0.02 : spec.metalness || 0.34,
    envMapIntensity: pixelArt ? 0.35 : 1.7,
    color: pixelArt ? tint : '#ffffff',
    flatShading: pixelArt,
  }
  const Paint = pixelArt || !tier.postFx ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial
  const paint = new Paint({
    ...surfaceProps,
    ...(pixelArt || !tier.postFx ? {} : { clearcoat: spec.gloss ? 0.55 : 0.28, clearcoatRoughness: 0.2 }),
  })
  const light = new Paint({ ...surfaceProps, color: pixelArt ? palette.top : '#e8eef2' })
  const metal = new THREE.MeshStandardMaterial({
    color: pixelArt ? palette.metal : '#89959c',
    metalness: pixelArt ? 0.2 : 0.82, roughness: pixelArt ? 0.6 : 0.34,
    envMapIntensity: pixelArt ? 0.5 : 1.3,
  })
  const frame = new THREE.MeshStandardMaterial({
    color: pixelArt ? palette.shade : shadeColor(tint, 0.55),
    metalness: pixelArt ? 0.15 : 0.65, roughness: pixelArt ? 0.7 : 0.35,
    envMapIntensity: pixelArt ? 0.5 : 1.2,
  })
  const gunmetal = new THREE.MeshStandardMaterial({ color: GUNMETAL, metalness: 0.9, roughness: 0.35, envMapIntensity: 1.1 })
  const exhaust = new THREE.MeshStandardMaterial({ color: '#1b1d20', metalness: 0.8, roughness: 0.35, envMapIntensity: 1.0 })
  const trimMat = new THREE.MeshStandardMaterial({
    color: trim, metalness: 0.45, roughness: 0.42,
    emissive: pixelArt ? '#000000' : trim, emissiveIntensity: pixelArt ? 0 : 0.06,
  })
  const rubber = new THREE.MeshStandardMaterial({ color: '#14171a', metalness: 0.08, roughness: 0.9 })
  // Prop blades are lighter than tire rubber — pure black blades read as a
  // helicopter rotor when seen above the nose during a climb.
  const prop = new THREE.MeshStandardMaterial({
    color: pixelArt ? palette.shade : '#4c4a44', metalness: 0.12, roughness: 0.6,
  })
  const leather = new THREE.MeshStandardMaterial({ color: '#4a3326', metalness: 0.04, roughness: 0.85 })
  const glass = new THREE.MeshPhysicalMaterial({
    color: GLASS, metalness: 0.1, roughness: 0.15,
    transparent: true, opacity: 0.75,
    transmission: tier.postFx && tier.shadowMap >= 2048 ? 0.35 : 0,
    thickness: 0.1, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.05,
    envMapIntensity: 2.4, depthWrite: false, side: THREE.DoubleSide,
  })
  const lensRed = new THREE.MeshStandardMaterial({ color: '#ff2b1e', emissive: '#ff2010', emissiveIntensity: 1.1, roughness: 0.3 })
  const lensGreen = new THREE.MeshStandardMaterial({ color: '#3cff82', emissive: '#12d875', emissiveIntensity: 1.1, roughness: 0.3 })
  const soot = new THREE.MeshStandardMaterial({
    color: '#171512', transparent: true, opacity: 0.3, depthWrite: false,
    roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  const marking = (color) => new THREE.MeshStandardMaterial({
    color, metalness: 0.15, roughness: 0.5, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  })
  const insigniaBlue = marking('#1b3a6b')
  const insigniaWhite = marking('#e8e6dc')
  const insigniaRed = marking('#b3202a')
  const ordnance = new THREE.MeshStandardMaterial({ color: '#4d5a44', metalness: 0.35, roughness: 0.55 })
  const ordnanceTip = new THREE.MeshStandardMaterial({ color: '#2a2d34', metalness: 0.6, roughness: 0.4 })

  const mats = {
    paint, light, metal, frame, gunmetal, exhaust, trim: trimMat, rubber, prop, leather,
    glass, lensRed, lensGreen, soot, insigniaBlue, insigniaWhite, insigniaRed,
    ordnance, ordnanceTip,
  }
  _materialCache.set(key, mats)
  return mats
}

// ── Small shared details ─────────────────────────────────────────────────────
// Straight structural member between two anchor points. Used for biplane
// struts, rigging, oleo legs, torque links and tail forks.
function Strut({ from, to, radius = 0.03, material }) {
  const { mid, length, quat } = useMemo(() => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    return {
      mid: a.clone().add(b).multiplyScalar(0.5),
      length: dir.length(),
      quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()),
    }
  }, [from, to])
  return (
    <mesh castShadow position={mid.toArray()} quaternion={quat} material={material} dispose={null}>
      <cylinderGeometry args={[radius, radius, length, 8]} />
    </mesh>
  )
}

// Crisp three-colour roundel seated on the real wing skin. The disc normal is
// aligned to the local dihedral so the edges never sink into the airfoil.
function Roundel({ spec, mats, side, x, wing }) {
  const source = wing || spec.wing
  const w = source.centered ? { ...source, span: source.span * 0.5 } : source
  const t = THREE.MathUtils.clamp(x / w.span, 0, 1)
  const st = wingStation(w, t)
  const dihedral = w.gull
    ? (t > w.gull.breakT ? (w.gull.outerDeg ?? w.dihedralDeg) : (w.gull.innerDeg ?? w.dihedralDeg))
    : w.dihedralDeg
  const normal = new THREE.Vector3(-side * Math.tan(dihedral * DEG), 1, 0).normalize()
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
  // NACA half-thickness at mid-chord is 0.4405 × chord × t/c. Seat the disc
  // 5 mm above that so the whole face clears the skin without floating.
  const surface = 0.4405 * st.chord * st.thicknessRatio
  return (
    <group
      position={[side * x, w.y + st.y + surface + 0.005, w.z + st.z]}
      quaternion={quat}
    >
      <mesh material={mats.insigniaBlue} dispose={null}><circleGeometry args={[0.3, 26]} /></mesh>
      <mesh position={[0, 0, 0.0015]} material={mats.insigniaWhite} dispose={null}><circleGeometry args={[0.2, 26]} /></mesh>
      <mesh position={[0, 0, 0.003]} material={mats.insigniaRed} dispose={null}><circleGeometry args={[0.098, 22]} /></mesh>
    </group>
  )
}

// RAF fin flash on both faces of the vertical tail.
function FinFlash({ spec, mats, baseY }) {
  const tail = spec.tail
  const x = 0.13 / 2 + 0.026
  const y = baseY + tail.finHeight * 0.36
  const z = tail.z + tail.finRoot * 0.1
  const bands = [mats.insigniaBlue, mats.insigniaWhite, mats.insigniaRed]
  return [-1, 1].map((side) => (
    <group key={side} position={[side * x, y, z]} rotation={[0, side * Math.PI / 2, 0]}>
      {bands.map((material, i) => (
        <mesh key={i} position={[(i - 1) * 0.121, 0, 0]} material={material} dispose={null}>
          <planeGeometry args={[0.12, tail.finHeight * 0.42]} />
        </mesh>
      ))}
    </group>
  ))
}

// ── Fuselage, cowl and surface details ───────────────────────────────────────
function Fuselage({ spec, mats }) {
  const chain = noseChain(spec)
  const r = spec.cowlRadius
  const hull = continuousFuselage(`hull-${spec.id}`, spec)
  const exhaustZ = chain.cowlFrontZ + 0.28
  return (
    <group name="fuselage">
      <mesh
        castShadow receiveShadow geometry={hull} rotation={[-Math.PI / 2, 0, 0]}
        scale={[1, 1, HULL_SCALE]} position={[0, 0, 0.3]}
        material={mats.paint} dispose={null}
      />
      {/* Cowl lip and rear cowl seam */}
      <mesh position={[0, 0, chain.cowlFrontZ]} scale={[1, HULL_SCALE, 1]} material={mats.metal} dispose={null}>
        <torusGeometry args={[r * 0.8, 0.022, 8, 30]} />
      </mesh>
      <mesh position={[0, 0, chain.hullNoseZ]} scale={[1, HULL_SCALE, 1]} material={mats.gunmetal} dispose={null}>
        <torusGeometry args={[r * 1.07, 0.02, 8, 30]} />
      </mesh>
      {/* Radial engine cylinder heads peeking out of the cowl */}
      {spec.radial && Array.from({ length: 9 }, (_, i) => {
        const a = (i * Math.PI * 2) / 9
        return (
          <group key={`cyl-${i}`} position={[0, 0, chain.cowlFrontZ + 0.12]} rotation={[0, 0, -a]}>
            <mesh position={[0, r * 0.63 * HULL_SCALE, 0]} material={mats.gunmetal} dispose={null}>
              <cylinderGeometry args={[0.05, 0.07, 0.22, 8]} />
            </mesh>
          </group>
        )
      })}
      {/* Exhaust stacks: dark gunmetal with a sooty opening */}
      {[-1, 1].map((side) => [0, 1, 2].map((i) => {
        const z = exhaustZ + i * 0.17
        const x = fuselageRadiusAt(spec, z) + 0.006
        return (
          <group key={`ex-${side}-${i}`} position={[side * x, 0.03, z]}>
            <mesh rotation={[0.55, 0, side * 0.22]} material={mats.exhaust} dispose={null}>
              <cylinderGeometry args={[0.042, 0.058, 0.24, 8]} />
            </mesh>
            <mesh position={[0, -0.02, 0.115]} material={mats.gunmetal} dispose={null}>
              <circleGeometry args={[0.038, 8]} />
            </mesh>
          </group>
        )
      }))}
      {spec.exhaustSoot && [-1, 1].map((side) => (
        <mesh
          key={`soot-${side}`} position={[side * (fuselageRadiusAt(spec, 0.55) + 0.004), 0.0, 1.05]}
          rotation={[0, side * Math.PI / 2, 0]} material={mats.soot} dispose={null}
        >
          <planeGeometry args={[1.0, 0.22]} />
        </mesh>
      ))}
      {/* Fuselage roundels */}
      {[-1, 1].map((side) => {
        const z = 1.25
        const radius = fuselageRadiusAt(spec, z) + 0.012
        return (
          <group key={`roundel-${side}`} position={[side * radius, 0.04, z]} rotation={[0, side * Math.PI / 2, 0]}>
            <mesh material={mats.insigniaBlue} dispose={null}><circleGeometry args={[0.24, 24]} /></mesh>
            <mesh position={[0, 0, 0.0015]} material={mats.insigniaWhite} dispose={null}><circleGeometry args={[0.16, 24]} /></mesh>
            <mesh position={[0, 0, 0.003]} material={mats.insigniaRed} dispose={null}><circleGeometry args={[0.078, 20]} /></mesh>
          </group>
        )
      })}
      {/* Falcon invasion stripes */}
      {spec.invasion && Array.from({ length: 6 }, (_, i) => {
        const z = 1.55 + i * 0.16
        const radius = fuselageRadiusAt(spec, z) + 0.006
        return (
          <mesh
            key={`stripe-${i}`} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}
            scale={[1, 1, HULL_SCALE]} material={i % 2 === 0 ? mats.insigniaWhite : mats.gunmetal} dispose={null}
          >
            <cylinderGeometry args={[radius, radius, 0.1, 24, 1, true]} />
          </mesh>
        )
      })}
      {/* Hurricane fabric ribs over the rear fuselage */}
      {spec.humpedSpine && Array.from({ length: 8 }, (_, i) => {
        const z = 1.4 + i * 0.28
        const radius = fuselageRadiusAt(spec, z) + 0.004
        return (
          <mesh
            key={`rib-${i}`} position={[0, 0, z]} scale={[1, HULL_SCALE, 1]}
            material={mats.frame} dispose={null}
          >
            <torusGeometry args={[radius, 0.007, 5, 26]} />
          </mesh>
        )
      })}
      {/* Hurricane ventral radiator */}
      {spec.radiator && (
        <group position={[0, -0.56, 0.55]}>
          <mesh castShadow geometry={bevelBox(0.52, 0.3, 1.25, 0.12)} material={mats.paint} dispose={null} />
          <mesh position={[0, 0.0, -0.64]} geometry={bevelBox(0.4, 0.2, 0.04, 0.01)} material={mats.gunmetal} dispose={null} />
          <mesh position={[0, -0.02, 0.64]} rotation={[0.35, 0, 0]} geometry={bevelBox(0.36, 0.06, 0.24, 0.02)} material={mats.light} dispose={null} />
        </group>
      )}
      {/* Falcon ventral intake */}
      {spec.ventralScoop && (
        <group position={[0, -0.63, 0.4]}>
          <mesh geometry={bevelBox(0.32, 0.24, 0.95, 0.08)} material={mats.paint} dispose={null} />
          <mesh position={[0, 0.0, -0.49]} geometry={bevelBox(0.24, 0.14, 0.03, 0.01)} material={mats.gunmetal} dispose={null} />
        </group>
      )}
      {/* Corsair wing-root oil-cooler intakes */}
      {spec.wingIntakes && [-1, 1].map((side) => {
        const x = side * 0.95
        const z = spec.wing.z - spec.wing.rootChord * 0.5 + 0.2
        return (
          <group key={`intake-${side}`} position={[x, spec.wing.y - 0.04, z]}>
            <mesh geometry={bevelBox(0.32, 0.22, 0.62, 0.06)} material={mats.paint} dispose={null} />
            <mesh position={[0, 0, -0.32]} geometry={bevelBox(0.23, 0.14, 0.03, 0.01)} material={mats.gunmetal} dispose={null} />
          </group>
        )
      })}
      {/* Corsair cowl flaps */}
      {spec.cowlFlaps && Array.from({ length: 9 }, (_, i) => {
        const a = (i * Math.PI * 2) / 9
        return (
          <group
            key={`flap-${i}`}
            position={[Math.sin(a) * r * 1.08, Math.cos(a) * r * 1.08 * HULL_SCALE, chain.hullNoseZ + 0.06]}
            rotation={[0.22, 0, -a]}
          >
            <mesh position={[0, 0.14, 0]} geometry={bevelBox(0.16, 0.28, 0.03, 0.01)} material={mats.paint} dispose={null} />
          </group>
        )
      })}
    </group>
  )
}

// ── Canopies, cockpit interiors and dorsal spines ────────────────────────────
function Canopy({ spec, mats }) {
  const c = spec.canopy
  const top = hullTopAt(spec, c.z)
  const baseY = top - 0.03

  if (c.type === 'open') {
    const rimY = top - 0.02
    return (
      <group name="canopy">
        <mesh
          position={[0, rimY, c.z]} rotation={[Math.PI / 2, 0, 0]}
          scale={[c.width / 0.3, c.length / 0.7, 1]} material={mats.leather} dispose={null}
        >
          <torusGeometry args={[0.3, 0.035, 8, 28]} />
        </mesh>
        {/* Dark cockpit opening seated flush inside the coaming */}
        <mesh
          position={[0, rimY + 0.002, c.z]} rotation={[-Math.PI / 2, 0, 0]}
          scale={[c.width / 0.3, c.length / 0.7, 1]} material={mats.gunmetal} dispose={null}
        >
          <circleGeometry args={[0.295, 28]} />
        </mesh>
        {/* Framed windscreen */}
        <group position={[0, rimY + 0.15, c.z - c.length * 0.42]}>
          <mesh rotation={[-0.3, 0, 0]} material={mats.glass} dispose={null}>
            <planeGeometry args={[0.5, 0.22]} />
          </mesh>
          {[0.12, -0.11].map((y) => (
            <mesh key={y} position={[0, y, 0]} geometry={bevelBox(0.52, 0.025, 0.025, 0.008)} material={mats.frame} dispose={null} />
          ))}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.25, 0, 0]} geometry={bevelBox(0.025, 0.24, 0.025, 0.008)} material={mats.frame} dispose={null} />
          ))}
        </group>
        {/* Seat and headrest rise above the coaming so they read from outside */}
        <mesh position={[0, rimY + 0.035, c.z]} geometry={bevelBox(0.26, 0.07, 0.3, 0.03)} material={mats.leather} dispose={null} />
        <mesh position={[0, rimY + 0.13, c.z + 0.18]} rotation={[-0.12, 0, 0]} geometry={bevelBox(0.26, 0.24, 0.07, 0.02)} material={mats.leather} dispose={null} />
        <mesh position={[0, rimY + 0.26, c.z + 0.3]} geometry={bevelBox(0.2, 0.16, 0.14, 0.03)} material={mats.leather} dispose={null} />
        <mesh position={[0, rimY + 0.07, c.z - 0.28]} geometry={bevelBox(0.28, 0.12, 0.05, 0.01)} material={mats.gunmetal} dispose={null} />
      </group>
    )
  }

  const geo = canopyGeometry(`canopy-${spec.id}`, {
    width: c.width, height: c.height, length: c.length, taper: 0.32,
  })
  const frames = c.frames || []
  const arch = (u) => {
    const shape = Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp(u, 0.001, 0.999)), 0.58)
    return {
      w: c.width * shape * (1 - 0.32 * u),
      h: c.height * shape,
      z: c.z + (u - 0.5) * c.length,
    }
  }
  const sill = arch(0.06)
  return (
    <group name="canopy">
      <mesh castShadow={false} geometry={geo} position={[0, baseY, c.z]} material={mats.glass} dispose={null} />
      {/* Painted metal canopy arches */}
      {frames.map((u, i) => {
        const f = arch(u)
        return (
          <mesh
            key={`arch-${i}`} position={[0, baseY, f.z]}
            scale={[f.w + 0.006, f.h + 0.006, 1]} material={mats.frame} dispose={null}
          >
            <torusGeometry args={[1, 0.045, 6, 22, Math.PI]} />
          </mesh>
        )
      })}
      {/* Longitudinal top rail follows the canopy crown */}
      {frames.length > 1 && frames.slice(1).map((u, i) => {
        const a = arch(frames[i]), b = arch(u)
        return (
          <Strut
            key={`rail-${i}`} from={[0, baseY + a.h + 0.012, a.z]}
            to={[0, baseY + b.h + 0.012, b.z]} radius={0.016} material={mats.frame}
          />
        )
      })}
      {/* Greenhouse side rails along the sill */}
      {c.type === 'greenhouse' && [-1, 1].map((side) => frames.slice(1).map((u, i) => {
        const a = arch(frames[i]), b = arch(u)
        return (
          <Strut
            key={`side-${side}-${i}`} from={[side * (a.w - 0.004), baseY + 0.02, a.z]}
            to={[side * (b.w - 0.004), baseY + 0.02, b.z]} radius={0.012} material={mats.frame}
          />
        )
      }))}
      {/* Windscreen sill */}
      <mesh position={[0, baseY + 0.02, sill.z]} scale={[sill.w + 0.008, sill.h * 0.7 + 0.008, 1]} material={mats.frame} dispose={null}>
        <torusGeometry args={[1, 0.04, 6, 20, Math.PI]} />
      </mesh>
      {/* Interior: dark tub, seat, backrest, headrest, instrument panel */}
      <mesh position={[0, baseY + 0.02, c.z]} geometry={bevelBox(0.26, 0.035, c.length * 0.5, 0.012)} material={mats.gunmetal} dispose={null} />
      <mesh position={[0, baseY + 0.045, c.z + 0.02]} geometry={bevelBox(0.24, 0.07, 0.26, 0.02)} material={mats.leather} dispose={null} />
      <mesh position={[0, baseY + 0.1, c.z + 0.16]} rotation={[-0.15, 0, 0]} geometry={bevelBox(0.24, 0.26, 0.06, 0.02)} material={mats.leather} dispose={null} />
      <mesh position={[0, baseY + 0.13, c.z + c.length * 0.26]} geometry={bevelBox(0.2, 0.16, 0.14, 0.03)} material={mats.leather} dispose={null} />
      <mesh position={[0, baseY + 0.09, c.z - c.length * 0.26]} geometry={bevelBox(0.24, 0.12, 0.05, 0.01)} material={mats.gunmetal} dispose={null} />
      {/* Rear fairing blends the bubble into the fuselage */}
      <mesh position={[0, baseY + 0.03, c.z + c.length * 0.52]} rotation={[-0.18, 0, 0]} geometry={bevelBox(c.width * 0.9, 0.1, 0.5, 0.03)} material={mats.paint} dispose={null} />
    </group>
  )
}

function DorsalSpine({ spec, mats }) {
  const c = spec.canopy
  const tail = spec.tail
  let opts
  if (spec.razorback) {
    opts = { startZ: c.z + c.length * 0.42, endZ: tail.z, height: 0.36, width: 0.34, curve: 0.85 }
  } else if (spec.humpedSpine) {
    opts = { startZ: c.z + c.length * 0.42, endZ: tail.z, height: 0.5, width: 0.46, curve: 0.55 }
  } else if (spec.dorsalFillet) {
    opts = { startZ: tail.z - 1.5, endZ: tail.z, height: 0.24, width: 0.26, curve: 0.7 }
  } else {
    return null
  }
  return (
    <mesh
      castShadow
      geometry={spineGeometry(`spine-${spec.id}`, spec, opts)}
      material={mats.paint} dispose={null}
    />
  )
}

// ── Wings, ailerons, guns and wingtip details ────────────────────────────────
function Wing({ spec, mats, side, upgrades, socketRefs, gunGlowRef, gunGlowMat, flapRef, vortexRef, upgradeRefs }) {
  const w = spec.wing
  const geo = createAirfoilWing(`wing-${spec.id}`, { ...w, mirror: side < 0 })
  const aileronX = Math.min(w.span * 0.7, 2.35)
  const at = wingStation(w, aileronX / w.span)
  const aileronChord = Math.max(0.24, Math.min(0.4, at.chord * 0.26))
  const aileronSpan = Math.min(1.35, w.span * 0.3)
  const aileronSweep = w.gull ? 0 : w.sweepBack
  const aileronDihedral = w.gull
    ? ((aileronX / w.span) > w.gull.breakT
      ? (w.gull.outerDeg ?? w.dihedralDeg)
      : (w.gull.innerDeg ?? w.dihedralDeg))
    : w.dihedralDeg
  const roundelX = Math.min(w.span * 0.58, 2.3)

  return (
    <group name={`wing-${side < 0 ? 'port' : 'starboard'}`}>
      <mesh geometry={geo} position={[0, w.y, w.z]} material={mats.paint} castShadow receiveShadow dispose={null} />
      {/* Smooth ellipsoid root fairing instead of a rectangular box */}
      <mesh position={[side * 0.42, w.y - 0.01, w.z]} scale={[0.5, 0.24, 0.85]} material={mats.paint} castShadow dispose={null}>
        <sphereGeometry args={[1, 18, 12]} />
      </mesh>
      {/* Hinged aileron/flap */}
      <group ref={flapRef} position={[side * aileronX, w.y + at.y, w.z + at.z + at.chord * 0.5 - 0.02]}>
        <mesh
          castShadow
          geometry={createAirfoilWing(`aileron-${spec.id}`, {
            span: aileronSpan, rootChord: aileronChord, tipChord: aileronChord * 0.72,
            thickness: 0.08, mirror: side < 0, tipRound: 0.45, sections: 7,
            dihedralDeg: aileronDihedral, sweepBack: aileronSweep,
          })}
          position={[0, 0, aileronChord * 0.5]} material={mats.light} dispose={null}
        />
        <mesh position={[side * aileronSpan * 0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.gunmetal} dispose={null}>
          <cylinderGeometry args={[0.012, 0.012, aileronSpan, 6]} />
        </mesh>
      </group>
      <Roundel spec={spec} mats={mats} side={side} x={roundelX} />
      {/* Wing-embedded guns. Only the barrels protrude from the leading edge. */}
      {spec.guns.map((mount, i) => {
        const idx = side < 0 ? i : spec.guns.length + i
        const isCannon = mount.kind === 'cannon'
        const radius = isCannon ? 0.1 : 0.062
        const length = isCannon ? 1.0 : 0.62
        const st = wingStation(w, mount.x / w.span)
        const leZ = w.z + st.z - st.chord * 0.5
        const gunY = w.y + st.y + 0.01
        const muzzleZ = -length * 0.82
        return (
          <group key={`gun-${i}`} position={[side * mount.x, gunY, leZ]}>
            <mesh
              castShadow rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -length * 0.32]}
              geometry={cannonBarrel(`gun-${spec.id}-${mount.kind}`, { radius, length, brake: isCannon })}
              material={mats.gunmetal} dispose={null}
            />
            <object3D
              name="muzzleSocket"
              ref={(el) => { if (socketRefs?.current) socketRefs.current[idx] = el }}
              position={[0, 0, muzzleZ]}
            />
            {gunGlowMat && (
              <group ref={i === 0 && side < 0 ? gunGlowRef : undefined} position={[0, 0, muzzleZ]}>
                <mesh material={gunGlowMat} dispose={null}><sphereGeometry args={[0.16, 8, 6]} /></mesh>
              </group>
            )}
          </group>
        )
      })}
      {/* Wingtip navigation lens */}
      {(() => {
        const st = wingStation(w, 0.995)
        return (
          <mesh
            position={[side * (w.span - 0.005), w.y + st.y, w.z + st.z]}
            rotation={[0, 0, -side * Math.PI / 2]}
            geometry={navLensGeometry(`nav-${spec.id}`, 0.026)}
            material={side < 0 ? mats.lensRed : mats.lensGreen} dispose={null}
          />
        )
      })()}
      <Ordnance spec={spec} mats={mats} side={side} upgrades={upgrades} upgradeRefs={upgradeRefs} />
      {/* Gun-pod upgrade, seated on a pylon under the wing */}
      {upgrades.gun >= 1 && (() => {
        const x = Math.min(w.span * 0.82, 3.0)
        const st = wingStation(w, x / w.span)
        const skinY = w.y + st.y - st.halfThickness
        return (
          <group
            name="gunPods"
            ref={(el) => { if (upgradeRefs?.current) upgradeRefs.current.gun[side < 0 ? 0 : 1] = el }}
            position={[side * x, skinY, w.z + st.z]}
          >
            <mesh geometry={pylonGeometry(`pod-${spec.id}`, 0.22, 0.06)} material={mats.metal} dispose={null} />
            <mesh position={[0, -0.34, -0.2]} rotation={[Math.PI / 2, 0, 0]} material={mats.gunmetal} dispose={null}>
              <cylinderGeometry args={[0.1, 0.13, 1.1, 12]} />
            </mesh>
            <mesh position={[0, -0.34, -0.82]} rotation={[Math.PI / 2, 0, 0]} material={mats.exhaust} dispose={null}>
              <cylinderGeometry args={[0.035, 0.045, 0.5, 8]} />
            </mesh>
          </group>
        )
      })()}
      <mesh
        ref={vortexRef} visible={false} position={[side * (w.span * 0.92), w.y + 0.1, 1.4]}
        rotation={[Math.PI / 2, 0, 0]} dispose={null}
      >
        <coneGeometry args={[0.3, 3.4, 6]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.3} depthWrite={false} />
      </mesh>
    </group>
  )
}

// ── Complete empennage: stabilisers, elevators, fin, rudder and tail gear ────
function Tail({ spec, mats, elevRef, rudderRef }) {
  const t = spec.tail
  const finRearZ = t.z + t.finRoot * 0.5
  // Seat the fin on the lowest hull point under its root chord so the tapered
  // rear fuselage can never leave a gap beneath it.
  const baseY = Math.min(hullTopAt(spec, t.z), hullTopAt(spec, finRearZ)) - 0.07
  const stabY = baseY + 0.01
  const finThickness = 0.13
  const fin = createTailFin(`fin-${spec.id}`, {
    height: t.finHeight, rootChord: t.finRoot, tipChord: t.finTip, thickness: finThickness,
  })
  const rudder = createTailFin(`rudder-${spec.id}`, {
    height: t.finHeight * 0.96, rootChord: 0.34, tipChord: 0.2, thickness: 0.06,
  })
  const stab = createAirfoilWing(`stab-${spec.id}`, {
    span: t.stabSpan * 2, rootChord: t.stabChord, tipChord: t.stabChord * 0.55,
    thickness: 0.1, centered: true, tipRound: 0.4, sections: 12,
  })
  const elevChord = Math.min(0.36, t.stabChord * 0.4)
  const hingeZ = t.stabZ + t.stabChord * 0.5 - 0.02

  return (
    <group name="tail">
      <mesh castShadow geometry={stab} position={[0, stabY, t.stabZ]} material={mats.light} dispose={null} />
      <mesh position={[0, stabY, hingeZ]} rotation={[0, 0, Math.PI / 2]} material={mats.gunmetal} dispose={null}>
        <cylinderGeometry args={[0.012, 0.012, t.stabSpan * 2, 8]} />
      </mesh>
      <group ref={elevRef} position={[0, stabY, hingeZ]}>
        {[-1, 1].map((side) => (
          <mesh
            key={side} castShadow
            geometry={createAirfoilWing(`elev-${spec.id}`, {
              span: t.stabSpan * 0.94, rootChord: elevChord, tipChord: elevChord * 0.7,
              thickness: 0.07, mirror: side < 0, tipRound: 0.45, sections: 7,
            })}
            position={[0, 0, elevChord * 0.5]} material={mats.paint} dispose={null}
          />
        ))}
      </group>
      <mesh castShadow geometry={fin} position={[0, baseY, t.z]} material={mats.light} dispose={null} />
      <FinFlash spec={spec} mats={mats} baseY={baseY} />
      <group ref={rudderRef} position={[0, baseY, finRearZ]}>
        <mesh castShadow geometry={rudder} position={[0, 0, 0.12]} material={mats.paint} dispose={null} />
      </group>
      {[0.22, 0.52, 0.82].flatMap((f) => [-1, 1].map((side) => (
        <mesh
          key={`${f}-${side}`}
          position={[side * 0.073, baseY + t.finHeight * f, finRearZ - 0.02]}
          geometry={bevelBox(0.035, 0.055, 0.07, 0.008)} material={mats.gunmetal} dispose={null}
        />
      )))}
      <TailGear spec={spec} mats={mats} />
    </group>
  )
}

function TailGear({ spec, mats }) {
  const t = spec.tail
  const bottom = -hullTopAt(spec, t.z - 0.2) + 0.02
  if (t.gear === 'skid') {
    return (
      <group>
        <Strut from={[0, bottom, t.z - 0.2]} to={[0, -0.42, t.z + 0.18]} radius={0.028} material={mats.metal} />
        <mesh position={[0, -0.43, t.z + 0.18]} rotation={[0.12, 0, 0]} geometry={bevelBox(0.07, 0.05, 0.45, 0.02)} material={mats.gunmetal} dispose={null} />
      </group>
    )
  }
  const axleY = -0.38
  const axleZ = t.z - 0.15
  return (
    <group>
      <Strut from={[0, bottom, t.z - 0.3]} to={[0, axleY, axleZ]} radius={0.026} material={mats.metal} />
      {[-1, 1].map((side) => (
        <Strut
          key={side} from={[side * 0.05, axleY + 0.08, axleZ]}
          to={[side * 0.06, axleY, axleZ]} radius={0.012} material={mats.gunmetal}
        />
      ))}
      <mesh position={[0, axleY, axleZ]} rotation={[0, 0, Math.PI / 2]} material={mats.rubber} dispose={null}>
        <cylinderGeometry args={[0.1, 0.1, 0.08, 14]} />
      </mesh>
      <mesh position={[0, axleY, axleZ]} rotation={[0, Math.PI / 2, 0]} material={mats.rubber} dispose={null}>
        <torusGeometry args={[0.09, 0.025, 6, 16]} />
      </mesh>
      <mesh position={[0, axleY, axleZ]} rotation={[0, 0, Math.PI / 2]} material={mats.metal} dispose={null}>
        <cylinderGeometry args={[0.045, 0.045, 0.1, 10]} />
      </mesh>
    </group>
  )
}

// ── Landing gear: oleo, torque links, hub, wheel and open bay door ───────────
function Wheel({ radius, width, mats, spoked, side }) {
  return (
    <group>
      <mesh castShadow rotation={[0, 0, Math.PI / 2]} material={mats.rubber} dispose={null}>
        <cylinderGeometry args={[radius * 0.82, radius * 0.82, width, 20]} />
      </mesh>
      <mesh castShadow rotation={[0, Math.PI / 2, 0]} material={mats.rubber} dispose={null}>
        <torusGeometry args={[radius * 0.8, radius * 0.2, 8, 22]} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} material={mats.metal} dispose={null}>
        <cylinderGeometry args={[radius * 0.45, radius * 0.45, width + 0.02, 16]} />
      </mesh>
      <mesh rotation={[0, Math.PI / 2, 0]} material={mats.gunmetal} dispose={null}>
        <torusGeometry args={[radius * 0.5, 0.012, 5, 18]} />
      </mesh>
      <mesh position={[side * (width / 2 + 0.015), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.gunmetal} dispose={null}>
        <cylinderGeometry args={[radius * 0.2, radius * 0.2, 0.03, 12]} />
      </mesh>
      {spoked && Array.from({ length: 6 }, (_, i) => (
        <group key={i} rotation={[i * Math.PI / 6, 0, 0]}>
          <mesh position={[side * (width / 2 + 0.006), radius * 0.4, 0]} material={mats.metal} dispose={null}>
            <cylinderGeometry args={[0.01, 0.01, radius * 0.78, 5]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function LandingGear({ spec, mats, side }) {
  const w = spec.wing
  const g = spec.gear
  const st = wingStation(w, g.x / w.span)
  const attachX = side * g.x
  const attachY = w.y + st.y - st.halfThickness - 0.02
  const attachZ = w.z + st.z - 0.02
  const axleX = side * (g.x + (g.track || 0.18))
  const axleY = -0.95
  const axleZ = attachZ + 0.16
  const mid = [side * (g.x + (g.track || 0.18) * 0.5), (attachY + axleY) * 0.5, (attachZ + axleZ) * 0.5]

  return (
    <group name={`gear-${side}`}>
      {/* Main oleo: chrome upper, painted lower */}
      <Strut from={[attachX, attachY, attachZ]} to={[axleX, axleY, axleZ]} radius={0.048} material={mats.metal} />
      <Strut from={mid} to={[axleX, axleY, axleZ]} radius={0.036} material={mats.paint} />
      {/* Drag link back into the wing */}
      <Strut from={[attachX, attachY, attachZ - 0.32]} to={[axleX, axleY, axleZ]} radius={0.026} material={mats.metal} />
      {/* Torque links */}
      <Strut from={[mid[0], mid[1], mid[2] + 0.02]} to={[axleX, axleY + 0.2, axleZ]} radius={0.013} material={mats.gunmetal} />
      <Strut from={[axleX, axleY + 0.2, axleZ]} to={[axleX, axleY + 0.38, axleZ - 0.08]} radius={0.013} material={mats.gunmetal} />
      {/* Axle + complete wheel */}
      <mesh position={[axleX, axleY, axleZ]} rotation={[0, 0, Math.PI / 2]} material={mats.gunmetal} dispose={null}>
        <cylinderGeometry args={[0.035, 0.035, 0.32, 8]} />
      </mesh>
      <group position={[axleX, axleY, axleZ]}>
        <Wheel radius={g.wheel} width={g.wheel * 0.42} mats={mats} spoked={g.spoked} side={side} />
      </group>
      {/* Open gear bay door, hinged along the wing skin inboard of the leg */}
      {g.doors && (
        <group position={[attachX - side * 0.06, attachY - 0.02, attachZ + 0.02]} rotation={[0.12, 0, -side * 0.35]}>
          <mesh position={[0, -0.24, 0]} geometry={bevelBox(0.035, 0.46, 0.34, 0.012)} material={mats.paint} dispose={null} />
          <mesh rotation={[0, 0, Math.PI / 2]} material={mats.gunmetal} dispose={null}>
            <cylinderGeometry args={[0.018, 0.018, 0.36, 6]} />
          </mesh>
        </group>
      )}
      {/* Sparrow V-strut gear */}
      {g.vStrut && (
        <>
          <Strut from={[side * 0.32, -0.3, attachZ - 0.18]} to={[axleX, axleY, axleZ]} radius={0.03} material={mats.metal} />
          <Strut from={[side * 0.72, attachY - 0.04, attachZ + 0.28]} to={[axleX, axleY, axleZ]} radius={0.026} material={mats.metal} />
        </>
      )}
    </group>
  )
}

// ── Underwing stores: tanks, bombs, missiles, HVAR/RP-3 rails ────────────────
function Store({ kind, mats, y }) {
  if (kind === 'tank') {
    return (
      <group position={[0, y, 0]}>
        <mesh castShadow rotation={[Math.PI / 2, 0, 0]} material={mats.metal} dispose={null}>
          <capsuleGeometry args={[0.16, 0.7, 6, 16]} />
        </mesh>
        <mesh position={[0, 0, -0.5]} rotation={[-Math.PI / 2, 0, 0]} material={mats.metal} dispose={null}>
          <coneGeometry args={[0.16, 0.3, 16]} />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const a = i * Math.PI / 2
          return (
            <mesh
              key={i} position={[Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.4]}
              rotation={[0, 0, -a]} geometry={bevelBox(0.03, 0.18, 0.16, 0.005)}
              material={mats.gunmetal} dispose={null}
            />
          )
        })}
      </group>
    )
  }
  if (kind === 'bomb') {
    return (
      <group position={[0, y, 0]}>
        <mesh castShadow rotation={[Math.PI / 2, 0, 0]} material={mats.ordnance} dispose={null}>
          <capsuleGeometry args={[0.12, 0.55, 6, 14]} />
        </mesh>
        <mesh position={[0, 0, -0.42]} rotation={[-Math.PI / 2, 0, 0]} material={mats.ordnance} dispose={null}>
          <coneGeometry args={[0.12, 0.25, 14]} />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const a = i * Math.PI / 2
          return (
            <mesh
              key={i} position={[Math.sin(a) * 0.11, Math.cos(a) * 0.11, 0.3]}
              rotation={[0, 0, -a]} geometry={bevelBox(0.025, 0.16, 0.2, 0.005)}
              material={mats.gunmetal} dispose={null}
            />
          )
        })}
      </group>
    )
  }
  // Rocket / missile / HVAR / RP-3
  const big = kind === 'missile'
  const r = big ? 0.1 : 0.065
  const len = big ? 0.7 : 0.5
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, 0.09, 0]} geometry={bevelBox(0.07, 0.035, 0.8, 0.01)} material={mats.gunmetal} dispose={null} />
      <mesh castShadow rotation={[Math.PI / 2, 0, 0]} material={mats.ordnance} dispose={null}>
        <cylinderGeometry args={[r, r, len, 12]} />
      </mesh>
      <mesh position={[0, 0, -len / 2 - 0.08]} rotation={[-Math.PI / 2, 0, 0]} material={mats.ordnanceTip} dispose={null}>
        <coneGeometry args={[r, 0.22, 12]} />
      </mesh>
      <mesh position={[0, 0, len / 2]} rotation={[-Math.PI / 2, 0, 0]} material={mats.gunmetal} dispose={null}>
        <circleGeometry args={[r * 0.8, 10]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const a = i * Math.PI / 2
        return (
          <mesh
            key={i} position={[Math.sin(a) * (r + 0.04), Math.cos(a) * (r + 0.04), len * 0.32]}
            rotation={[0, 0, -a]} geometry={bevelBox(0.02, 0.14, 0.16, 0.004)}
            material={mats.gunmetal} dispose={null}
          />
        )
      })}
    </group>
  )
}

function Ordnance({ spec, mats, side, upgrades, upgradeRefs }) {
  if (!spec.ordnance?.length) return null
  const w = spec.wing
  const upgradeIndex = spec.ordnance.findIndex((o) => !o.always)
  return (
    <group>
      {spec.ordnance.map((o, oi) => {
        if (!o.always && upgrades.rocket < 1) return null
        const st = wingStation(w, o.x / w.span)
        const skinY = w.y + st.y - st.halfThickness
        const count = o.count || 1
        const spacing = o.spacing || 0.18
        const pylonLen = o.kind === 'tank' ? 0.3 : 0.22
        return (
          <group
            key={oi}
            name={oi === upgradeIndex ? 'rocketPods' : undefined}
            ref={oi === upgradeIndex ? (el) => { if (upgradeRefs?.current) upgradeRefs.current.rocketPods[side < 0 ? 0 : 1] = el } : undefined}
            position={[side * o.x, skinY, w.z + st.z]}
          >
            {Array.from({ length: count }, (_, i) => {
              const x = (i - (count - 1) / 2) * spacing
              return (
                <group key={i} position={[x, 0, 0]}>
                  <mesh geometry={pylonGeometry(`ord-${spec.id}-${oi}-${i}`, pylonLen, 0.055)} material={mats.metal} dispose={null} />
                  <Store kind={o.kind} mats={mats} y={-pylonLen - 0.1} />
                </group>
              )
            })}
          </group>
        )
      })}
    </group>
  )
}

// ── Propeller, spinner and exhaust assembly ─────────────────────────────────
function Propulsion({ spec, mats, propRef, blurRef, pixelArt, tier }) {
  const chain = noseChain(spec)
  const propZ = chain.noseTipZ - 0.04
  const spinnerLen = spec.cowlRadius * 1.15
  const bladeGeo = twistedBlade(`blade-${spec.id}`, {
    length: spec.prop.length,
    rootChord: spec.prop.blades === 4 ? 0.3 : 0.26,
    twist: 0.5,
  })
  return (
    <group name="propulsion">
      {/* Shaft bridges the cowl nose to the spinner */}
      <mesh
        position={[0, 0, (chain.cowlFrontZ + chain.noseTipZ) / 2]}
        rotation={[Math.PI / 2, 0, 0]} material={mats.metal} dispose={null}
      >
        <cylinderGeometry args={[spec.cowlRadius * 0.14, spec.cowlRadius * 0.18, spec.noseLength + 0.1, 12]} />
      </mesh>
      <group ref={propRef} position={[0, 0, propZ]}>
        {Array.from({ length: spec.prop.blades }, (_, i) => {
          const angle = (i * Math.PI * 2) / spec.prop.blades
          return (
            <mesh
              key={i} castShadow position={[Math.sin(angle) * 0.06, Math.cos(angle) * 0.06, 0.02]}
              rotation={[0, 0, -angle]} geometry={bladeGeo} material={mats.prop} dispose={null}
            />
          )
        })}
        <mesh position={[0, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]} material={mats.gunmetal} dispose={null}>
          <cylinderGeometry args={[spec.cowlRadius * 0.22, spec.cowlRadius * 0.22, 0.22, 16]} />
        </mesh>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.88]}
          geometry={spinnerGeometry(`spinner-${spec.id}`, spec.cowlRadius * spec.prop.spinner, spinnerLen)}
          material={mats.metal} dispose={null}
        />
      </group>
      {!pixelArt && (
        <mesh ref={blurRef} position={[0, 0, propZ + 0.02]} renderOrder={2} dispose={null}>
          <circleGeometry args={[spec.prop.length * 0.95, 32]} />
          <meshBasicMaterial
            map={propBlurTexture()} transparent opacity={0} depthWrite={false}
            depthTest blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide} toneMapped={false}
          />
        </mesh>
      )}
    </group>
  )
}

// ── Sparrow biplane upper wing and rigging ──────────────────────────────────
function BiplaneRig({ spec, mats, pixelArt }) {
  const upper = spec.upperWing
  const upperGeo = createAirfoilWing(`upper-${spec.id}`, upper)
  const lowerSurface = (x) => {
    const st = wingStation(spec.wing, x / spec.wing.span)
    return [spec.wing.y + st.y + st.halfThickness * 0.8, spec.wing.z + st.z]
  }
  return (
    <group name="biplane-rig">
      <mesh castShadow receiveShadow geometry={upperGeo} position={[0, upper.y, upper.z]} material={mats.light} dispose={null} />
      {[-1, 1].map((side) => (
        <Roundel key={`upper-roundel-${side}`} spec={spec} mats={mats} side={side} x={2.55} wing={upper} />
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Cabane struts: fuselage shoulder → upper-wing underside */}
          {[0.12, 0.68].map((cz, j) => (
            <Strut
              key={`cabane-${j}`} from={[side * 0.34, hullTopAt(spec, cz) - 0.12, cz]}
              to={[side * 0.52, upper.y - 0.01, cz + upper.z]} radius={0.032} material={mats.metal}
            />
          ))}
          {/* Interplane struts: lower-wing top → upper-wing underside */}
          {[1.35, 2.85].map((sx, j) => {
            const [ly, lz] = lowerSurface(sx)
            return (
              <Strut
                key={`inter-${j}`} from={[side * sx, ly, lz]}
                to={[side * sx, upper.y - 0.02, upper.z + lz * 0.5]} radius={0.034} material={mats.metal}
              />
            )
          })}
          {/* Cross-braced rigging wires */}
          {!pixelArt && [1.35, 2.85].map((sx, j) => {
            const [ly, lz] = lowerSurface(sx)
            return (
              <Strut
                key={`wire-${j}`} from={[side * 0.5, upper.y - 0.02, upper.z + 0.1]}
                to={[side * sx, ly + 0.01, lz + 0.2]} radius={0.006} material={mats.rubber}
              />
            )
          })}
        </group>
      ))}
    </group>
  )
}

// ── Main procedural assembly ─────────────────────────────────────────────────
function ProceduralAircraftModel({
  aircraft, upgrades, pixelArt, propRef, elevRef, rudderRef, flapL, flapR,
  vortexL, vortexR, gunGlowMat, gunGlowRef, gunMuzzleRefs,
}) {
  const tier = useQualityTier()
  const rootRef = useRef(null)
  const blurRef = useRef(null)
  const upgradeRefs = useRef({ armorPlating: [], rocketPods: [], gun: [], engineBoosters: [] })
  const reduceMotion = useGameStore((s) => s.reduceMotion)
  const spec = specFor(aircraft?.id ?? 0)
  const paintColor = aircraft?.color || BODY
  const trim = aircraft?.trim || '#c62828'
  const mats = airframeMaterials(spec, paintColor, trim, pixelArt, tier)

  useFrame(() => {
    if (!blurRef.current) return
    // Start the blur at cruise throttle so the propeller reads as a spinning
    // disc instead of two helicopter-like blades during climb/dive.
    const t = 0.45 + THREE.MathUtils.clamp((gameRef.throttle || 0) - 0.4, 0, 0.6) * 0.5
    blurRef.current.material.opacity = reduceMotion ? 0 : t
  })

  // Standardised gameplay/hangar hooks on the returned THREE.Group.
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    root.userData.propeller = propRef?.current || null
    root.userData.propBlurDisc = blurRef.current || null
    const registered = (gunMuzzleRefs?.current || []).filter(Boolean)
    // Hangar previews do not pass gunMuzzleRefs; discover the named sockets so
    // every airframe group still exposes the same userData contract.
    const discovered = []
    if (!registered.length) root.traverse((child) => { if (child.name === 'muzzleSocket') discovered.push(child) })
    root.userData.muzzleSockets = registered.length ? registered : discovered
    root.userData.upgradeMeshes = {
      armorPlating: upgradeRefs.current.armorPlating.filter(Boolean),
      rocketPods: upgradeRefs.current.rocketPods.filter(Boolean),
      gun: upgradeRefs.current.gun.filter(Boolean),
      engineBoosters: upgradeRefs.current.engineBoosters.filter(Boolean),
    }
    return () => {
      root.userData.propeller = null
      root.userData.propBlurDisc = null
      root.userData.muzzleSockets = []
      root.userData.upgradeMeshes = {}
    }
  }, [propRef, gunMuzzleRefs, upgrades.armor, upgrades.rocket, upgrades.gun, upgrades.engine])

  return (
    <group ref={rootRef} dispose={null}>
      <Fuselage spec={spec} mats={mats} />
      <Canopy spec={spec} mats={mats} />
      <DorsalSpine spec={spec} mats={mats} />
      <group name="wings">
        {[-1, 1].map((side) => (
          <Wing
            key={side} spec={spec} mats={mats} side={side} upgrades={upgrades}
            socketRefs={gunMuzzleRefs} gunGlowRef={gunGlowRef} gunGlowMat={gunGlowMat}
            flapRef={side < 0 ? flapL : flapR} vortexRef={side < 0 ? vortexL : vortexR}
            upgradeRefs={upgradeRefs}
          />
        ))}
      </group>
      {spec.biplane && <BiplaneRig spec={spec} mats={mats} pixelArt={pixelArt} />}
      <Tail spec={spec} mats={mats} elevRef={elevRef} rudderRef={rudderRef} />
      <Propulsion spec={spec} mats={mats} propRef={propRef} blurRef={blurRef} pixelArt={pixelArt} tier={tier} />
      {[-1, 1].map((side) => <LandingGear key={side} spec={spec} mats={mats} side={side} />)}
      <group name="details">
        {upgrades.armor >= 1 && (
          <group name="armorPlating" ref={(el) => { upgradeRefs.current.armorPlating[0] = el }}>
            {[0.8, 0.2, -0.4].map((z) => (
              <mesh
                key={z} position={[0, hullTopAt(spec, z) + 0.012, z]}
                geometry={bevelBox(spec.cowlRadius * 0.9, 0.03, 0.5, 0.01)}
                material={pixelArt ? mats.light : mats.metal} dispose={null}
              />
            ))}
            {[-1, 1].map((side) => (
              <mesh
                key={side} position={[side * (fuselageRadiusAt(spec, 0.2) + 0.012), 0.02, 0.2]}
                rotation={[0, side * 0.05, 0]} geometry={bevelBox(0.03, spec.cowlRadius * 0.5, 0.9, 0.01)}
                material={pixelArt ? mats.light : mats.metal} dispose={null}
              />
            ))}
          </group>
        )}
        {upgrades.engine >= 2 && [-1, 1].map((side) => (
          <mesh
            key={side} name="engineBoosters"
            ref={(el) => { upgradeRefs.current.engineBoosters[side < 0 ? 0 : 1] = el }}
            position={[side * (fuselageRadiusAt(spec, 2.0) + 0.08), -0.02, 2.0]}
            geometry={bevelBox(0.18, 0.14, 0.55, 0.04)}
            material={mats.metal} dispose={null}
          />
        ))}
      </group>
    </group>
  )
}

// ── Optional GLB comparison path (?glb=1) ────────────────────────────────────
function normalizedName(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function findModelPart(root, patterns) {
  let match = null
  root.traverse((child) => {
    if (match || !child.name) return
    const name = normalizedName(child.name)
    if (patterns.some((pattern) => pattern.test(name))) match = child
  })
  return match
}

function LoadedAircraftModel({ modelUrl, pixelArt, propRef, elevRef, rudderRef, flapL, flapR }) {
  const rootRef = useRef(null)
  const { scene, animations } = useGLTF(modelUrl)
  const model = useMemo(() => {
    const clonedModel = cloneSkeleton(scene)
    clonedModel.updateWorldMatrix(true, true)
    const bounds = new THREE.Box3().setFromObject(clonedModel)
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    const maxDimension = Math.max(size.x, size.y, size.z)
    if (Number.isFinite(maxDimension) && maxDimension > 0) {
      const normalizationScale = 8 / maxDimension
      const wingSpanScale = modelUrl === biplaneModelUrl ? 2 : 1
      clonedModel.scale.set(normalizationScale * wingSpanScale, normalizationScale, normalizationScale)
      clonedModel.position.set(
        -center.x * normalizationScale * wingSpanScale,
        -center.y * normalizationScale,
        -center.z * normalizationScale,
      )
    }
    return clonedModel
  }, [scene, modelUrl])
  const modelRef = useRef()
  const { actions } = useAnimations(animations, modelRef)

  useEffect(() => {
    const action = Object.values(actions)[0]
    action?.reset().fadeIn(0.25).play()
    return () => { Object.values(actions).forEach((currentAction) => currentAction?.stop()) }
  }, [actions])

  useLayoutEffect(() => {
    model.traverse((child) => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true } })
    upgradeModelMaterials(model, {
      envMapIntensity: pixelArt ? 1.25 : 1.9,
      roughnessFloor: pixelArt ? 0.22 : 0.12,
      clearcoat: pixelArt ? 0 : 0.2,
    })
    const bindings = [
      [propRef, [/propeller/, /^prop$/, /propassembly/]],
      [elevRef, [/elevator/, /elevators/, /tailplane/]],
      [rudderRef, [/rudder/]],
      [flapL, [/leftaileron/, /aileronleft/, /leftflap/, /flapleft/, /^aileronl$/, /^flapl$/]],
      [flapR, [/rightaileron/, /aileronright/, /rightflap/, /flapright/, /^aileronr$/, /^flapr$/]],
    ]
    for (const [ref, patterns] of bindings) { if (ref) ref.current = findModelPart(model, patterns) }
    const root = rootRef.current
    if (root) {
      root.userData.propeller = propRef?.current || null
      root.userData.propBlurDisc = null
      root.userData.muzzleSockets = []
      root.userData.upgradeMeshes = {}
    }
    return () => {
      for (const [ref] of bindings) { if (ref) ref.current = null }
      if (root) {
        root.userData.propeller = null
        root.userData.muzzleSockets = []
        root.userData.upgradeMeshes = {}
      }
    }
  }, [model, pixelArt, propRef, elevRef, rudderRef, flapL, flapR])

  return (
    <group ref={rootRef} rotation={[0, Math.PI, 0]}>
      <primitive ref={modelRef} object={model} dispose={null} />
    </group>
  )
}

// Procedural-first rendering. Append ?glb=1 to A/B compare the imported models.
const glbComparisonMode = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).has('glb')

export default function AircraftModel(props) {
  const pixelArt = useGameStore((s) => s.pixelArt)
  const proceduralFallback = <ProceduralAircraftModel {...props} pixelArt={pixelArt} />
  if (!glbComparisonMode) return proceduralFallback
  const modelUrl = AIRCRAFT_MODEL_URLS[props.aircraft?.id] || biplaneModelUrl
  return (
    <ModelAssetBoundary fallback={proceduralFallback}>
      <Suspense fallback={proceduralFallback}>
        <LoadedAircraftModel {...props} modelUrl={modelUrl} pixelArt={pixelArt} />
      </Suspense>
    </ModelAssetBoundary>
  )
}

if (glbComparisonMode) {
  useGLTF.preload(biplaneModelUrl)
  useGLTF.preload(spitfireModelUrl)
}
