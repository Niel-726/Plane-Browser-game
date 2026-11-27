import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { panelTexture, camoTexture, vintageCamoTexture, aircraftLiveryTexture, propBlurTexture, normalFrom, roughnessFrom } from './textures.js'
import { upgradeModelMaterials, tuneTexture, useQualityTier } from './quality.js'
import { useGameStore } from '../store.js'
import { gameRef } from './gameRef.js'
import ModelAssetBoundary from './ModelAssetBoundary.jsx'
import biplaneModelUrl from '../../models/stylized_ww1_plane.glb?url'
import spitfireModelUrl from '../../models/supermarine_spitfire.glb?url'

const AIRCRAFT_MODEL_URLS = [biplaneModelUrl, spitfireModelUrl, spitfireModelUrl, spitfireModelUrl, spitfireModelUrl]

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

// Shared beveled airframe geometry cache — sculpted edges like a Blender model
const _bevels = new Map()
function beveledBoxGeometry(w, h, d, r = 0.08) {
  const rad = Math.max(0.02, Math.min(r, w * 0.45, h * 0.45, d * 0.45))
  const key = `${Math.round(w * 20)}|${Math.round(h * 20)}|${Math.round(d * 20)}|${Math.round(rad * 40)}`
  if (!_bevels.has(key)) _bevels.set(key, new RoundedBoxGeometry(w, h, d, 2, rad))
  return _bevels.get(key)
}

const BODY = '#354454'
const PANEL = '#aebdca'
const GLASS = '#70a9c5'

const AIRFRAME_SHAPES = [
  {
    fuselage: [0.92, 0.76, 4.55],
    cowling: 0.68,
    tailSpan: 2.55,
    finHeight: 1.22,
    propBlades: 2,
    wing: [
      { x: 1.38, width: 2.8, chord: 1.82, y: -0.27, z: 0.2 },
      { x: 3.12, width: 1.04, chord: 1.35, y: -0.3, z: 0.34 },
    ],
    guns: [1.82],
  },
  {
    fuselage: [0.84, 0.7, 4.95],
    cowling: 0.58,
    tailSpan: 2.25,
    finHeight: 1.14,
    propBlades: 3,
    wing: [
      { x: 1.45, width: 2.85, chord: 1.5, y: -0.26, z: 0.2 },
      { x: 3.35, width: 1.1, chord: 1.08, y: -0.28, z: 0.34 },
    ],
    guns: [1.65, 2.28],
  },
  {
    fuselage: [1.02, 0.84, 4.4],
    cowling: 0.72,
    tailSpan: 2.7,
    finHeight: 1.28,
    propBlades: 3,
    wing: [
      { x: 1.22, width: 2.45, chord: 2.18, y: -0.28, z: 0.24 },
      { x: 2.96, width: 1.15, chord: 1.88, y: -0.3, z: 0.36 },
      { x: 3.72, width: 0.55, chord: 1.42, y: -0.31, z: 0.4 },
    ],
    guns: [1.5, 2.08],
  },
  {
    fuselage: [1.02, 0.86, 4.8],
    cowling: 0.76,
    tailSpan: 2.7,
    finHeight: 1.34,
    propBlades: 3,
    wing: [
      { x: 1.18, width: 2.2, chord: 1.8, y: -0.38, z: 0.2 },
      { x: 2.74, width: 1.65, chord: 1.55, y: -0.1, z: 0.32, dihedral: 0.16 },
      { x: 3.82, width: 0.62, chord: 1.2, y: 0.04, z: 0.38, dihedral: 0.12 },
    ],
    guns: [1.52, 2.06, 2.6],
  },
  {
    fuselage: [1, 0.82, 4.9],
    cowling: 0.78,
    tailSpan: 2.85,
    finHeight: 1.3,
    propBlades: 4,
    wing: [
      { x: 1.32, width: 2.65, chord: 2.05, y: -0.27, z: 0.2 },
      { x: 3.15, width: 1.35, chord: 1.66, y: -0.29, z: 0.34 },
      { x: 4.04, width: 0.45, chord: 1.18, y: -0.3, z: 0.4 },
    ],
    guns: [1.65, 2.22, 2.78],
  },
]

function shadeColor(hex, factor) {
  const value = Number.parseInt(hex.slice(1), 16)
  if (!Number.isFinite(value)) return BODY
  const channels = [16, 8, 0].map((shift) => Math.round(((value >> shift) & 0xff) * factor))
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

function ProceduralAircraftModel({ aircraft, upgrades, pixelArt, propRef, elevRef, rudderRef, flapL, flapR, vortexL, vortexR, gunGlowMat, gunGlowRef }) {
  const tier = useQualityTier()
  const propBlurRef = useRef(null)
  const reduceMotion = useGameStore((s) => s.reduceMotion)
  // Throttle lives in gameRef at frame rate — never subscribe to store.throttle
  // here or the whole airframe would re-render on every mouse-wheel notch.
  useFrame(() => {
    if (!propBlurRef.current) return
    const t = THREE.MathUtils.clamp((gameRef.throttle || 0) - 0.5, 0, 0.5) * 0.8
    propBlurRef.current.opacity = reduceMotion ? 0 : t
  })
  const trim = aircraft?.trim || '#c62828'
  const paint = aircraft?.color || BODY
  const body = shadeColor(paint, 0.48)
  const bodyLight = shadeColor(paint, 0.66)
  const shape = AIRFRAME_SHAPES[aircraft?.id] || AIRFRAME_SHAPES[0]
  const [fuselageWidth, fuselageHeight, fuselageLength] = shape.fuselage
  const isBiplane = aircraft?.id === 0
  const cowlingColor = isBiplane ? '#344a35' : aircraft?.id === 3 ? body : '#c62828'
  const propellerColor = isBiplane ? '#543b27' : aircraft?.id === 3 ? '#242b31' : '#754521'
  // Sculpted lathe fuselage: fullness held through mid-body, smooth tapers both
  // ends, and a front ring matched to the engine cowling so parts flow together.
  const fusRadius = shape.fuselage[0] * 0.5
  const fusHalf = shape.fuselage[2] / 2 + 0.4
  const cowlJunctionY = fusHalf * 0.69
  const cowlLength = 0.82
  const cowlFrontY = cowlJunctionY + cowlLength
  const noseMouthY = cowlFrontY + 0.57
  const { fuselageGeo, noseGeo, radiusAt } = useMemo(() => {
    const r = fusRadius
    const half = fusHalf
    const profile = [
      [r * 0.98, half * 0.69],   // cowling junction ring — engine section continues this radius
      [r, half * 0.46],
      [r, half * 0.12],
      [r * 0.98, -half * 0.11],
      [r * 0.9, -half * 0.34],
      [r * 0.76, -half * 0.55],
      [r * 0.6, -half * 0.71],
      [r * 0.4, -half * 0.83],
      [r * 0.22, -half * 0.915],
      [0.02, -half * 0.995],
    ]
    // LatheGeometry only winds an outward-facing hull for profiles ascending
    // along Y. Both profiles here are authored nose-first (descending), so
    // order them before lathing — a descending profile renders inside-out
    // and the body vanishes behind backface culling.
    const lathe = (pts) => {
      const ordered = pts.map(([rx, y]) => new THREE.Vector2(rx, y)).sort((a, b) => a.y - b.y)
      return new THREE.LatheGeometry(ordered, 40)
    }
    // Hull radius at a lathe-frame y — seats surface details on the skin
    const radiusAt = (y) => {
      if (y >= profile[0][1]) return profile[0][0]
      for (let i = 1; i < profile.length; i++) {
        if (y >= profile[i][1]) {
          const [r0, y0] = profile[i - 1]
          const [r1, y1] = profile[i]
          return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1)
        }
      }
      return profile[profile.length - 1][0]
    }
    return {
      fuselageGeo: lathe(profile),
      // Nose cone (ogive) in the same lathe frame so its base ring exactly
      // continues the cowling taper; the spinner seats in its mouth.
      noseGeo: lathe([
        [r * 0.62, cowlFrontY],
        [r * 0.55, cowlFrontY + 0.13],
        [r * 0.46, cowlFrontY + 0.25],
        [r * 0.36, cowlFrontY + 0.37],
        [r * 0.35, noseMouthY],
      ]),
      radiusAt,
    }
  }, [shape])
  const propellerBladeGeo = useMemo(() => {
    const blade = new THREE.Shape()
    blade.moveTo(-0.15, -0.68)
    blade.quadraticCurveTo(-0.09, -0.27, -0.04, 0.12)
    blade.quadraticCurveTo(0.01, 0.5, 0.13, 0.72)
    blade.quadraticCurveTo(0.2, 0.76, 0.21, 0.68)
    blade.quadraticCurveTo(0.12, 0.19, 0.16, -0.22)
    blade.quadraticCurveTo(0.18, -0.54, 0.15, -0.68)
    blade.closePath()
    const geometry = new THREE.ExtrudeGeometry(blade, { depth: 0.075, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 })
    geometry.translate(0, 0, -0.0375)
    return geometry
  }, [])
  // PBR surface maps are cached by key in textures.js, so switching presentation
  // mode only builds one extra normal/roughness pair and never leaks textures.
  // Realistic mode uses the aircraft-only riveted skin; pixel mode keeps the
  // shared panel sheet untouched (City.jsx depends on it).
  const panel = panelTexture()
  const skin = pixelArt ? panel : aircraftLiveryTexture(aircraft?.id ?? 0)
  const surfaceMaps = {
    normal: normalFrom(skin, pixelArt ? 1.6 : 0.42),
    roughness: roughnessFrom(skin, { contrast: pixelArt ? 1.2 : 0.8, floor: pixelArt ? 0.35 : 0.18 }),
  }
  if (!pixelArt) {
    tuneTexture(surfaceMaps.normal, tier.anisotropy)
    tuneTexture(surfaceMaps.roughness, tier.anisotropy)
    tuneTexture(skin, tier.anisotropy)
  }

  // Reference recipe (R3F-takes-flight plane art): layered base colour +
  // roughness variation + clearcoat, lit by IBL. Pixel mode keeps its chunky
  // camo/nearest-filter look; realistic mode reads as painted metal.
  const mat = (color, extra = {}) => {
    const painted = extra.map !== null
    const props = {
      // Realistic mode uses the generated livery as the actual paint colour;
      // multiplying it by the airframe tint made the dark schemes nearly black.
      color: painted && !pixelArt ? '#ffffff' : (isBiplane && painted ? '#c5c6ad' : color),
      roughness: pixelArt ? (isBiplane ? 0.78 : 0.58) : (isBiplane ? 0.62 : 0.42),
      metalness: pixelArt ? (isBiplane ? 0.04 : 0.14) : (isBiplane ? 0.12 : 0.34),
      map: painted ? (pixelArt ? (isBiplane ? vintageCamoTexture() : camoTexture()) : skin) : null,
      roughnessMap: surfaceMaps.roughness,
      normalMap: surfaceMaps.normal,
      normalScale: pixelArt ? [0.5, 0.5] : [0.22, 0.22],
      flatShading: false,
      envMapIntensity: pixelArt ? 0.85 : 1.7,
    }
    if (painted && !pixelArt) {
      props.clearcoat = 0.3
      props.clearcoatRoughness = 0.22
    }
    return painted && !pixelArt
      ? <meshPhysicalMaterial {...props} {...extra} />
      : <meshStandardMaterial {...props} {...extra} />
  }

  return (
    <group>
      {/* Sculpted lathe fuselage (teardrop taper) replacing stacked boxes */}
      <mesh castShadow receiveShadow geometry={fuselageGeo} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.84]} position={[0, 0, 0.3]}>
        {mat(body)}
      </mesh>
      {/* Dorsal spine: squashed capsule flowing off the canopy deck */}
      <mesh castShadow position={[0, 0.3, 0.55]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.41]}>
        <capsuleGeometry args={[0.405, 1.79, 6, 20]} />
        {mat(bodyLight)}
      </mesh>
      {/* Panel seams: shallow arcs that follow the sculpted hull skin */}
      {[-1.15, -0.67, -0.19, 0.29, 0.77].map((z, i) => {
        const R = radiusAt(0.3 - z) + 0.005
        return (
          <mesh key={`panel-seam-${i}`} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.84]}>
            <cylinderGeometry args={[R, R, 0.026, 12, 1, true, Math.PI - 0.85, 1.7]} />
            {mat('#243340', { map: null, normalMap: null, bumpMap: null, roughness: 0.95 })}
          </mesh>
        )
      })}

      {/* Engine cowling: tapered ring matched to the fuselage front ring, plus ogive nose */}
      <mesh castShadow position={[0, 0, 0.3 - cowlJunctionY - cowlLength / 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.84]}>
        <cylinderGeometry args={[fusRadius * 0.62, fusRadius * 0.99, cowlLength, 28]} />
        {mat(cowlingColor)}
      </mesh>
      <mesh castShadow geometry={noseGeo} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.84]} position={[0, 0, 0.3]}>
        {mat(cowlingColor)}
      </mesh>
      <mesh position={[0, 0, 0.3 - cowlJunctionY]} scale={[1, 0.86, 1]}>
        <torusGeometry args={[fusRadius * 0.99, 0.022, 8, 28]} />
        {mat('#39434c', { map: null, normalMap: null, bumpMap: null, metalness: 0.35, roughness: 0.5 })}
      </mesh>
      {aircraft?.id === 2 && (
        <mesh position={[0, 0.38, 1.54]} rotation={[0.18, 0, 0]} geometry={beveledBoxGeometry(0.5, 0.32, 1.05, 0.08)}>
          {mat('#263541')}
        </mesh>
      )}

      {isBiplane ? (
        <>
          {[-0.82, 0.42].map((z) => (
            <group key={`open-cockpit-${z}`} position={[0, 0.39, z]}>
              <mesh>
                <cylinderGeometry args={[0.31, 0.34, 0.16, 20, 1, true]} />
                {mat('#252a24', { map: null, normalMap: null, bumpMap: null, side: THREE.DoubleSide })}
              </mesh>
              <mesh position={[0, 0.02, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.32, 0.045, 8, 24]} />
                {mat('#73583a', { map: null, normalMap: null, bumpMap: null })}
              </mesh>
              <mesh position={[0, -0.08, 0.08]}><sphereGeometry args={[0.16, 14, 10]} />{mat('#b58d67', { map: null, normalMap: null, bumpMap: null })}</mesh>
              <mesh position={[0, 0.12, 0.09]}><sphereGeometry args={[0.2, 14, 10]} />{mat('#3a342b', { map: null, normalMap: null, bumpMap: null })}</mesh>
            </group>
          ))}
        </>
      ) : (
        <>
          <mesh castShadow position={[0, 0.56, -0.72]} rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 1, 0.92]}>
            <capsuleGeometry args={[0.36, 0.95, 8, 24]} />
            <meshPhysicalMaterial
              color={GLASS}
              transparent
              opacity={pixelArt ? 0.38 : 0.28}
              roughness={pixelArt ? 0.03 : 0.02}
              metalness={0.05}
              clearcoat={1}
              clearcoatRoughness={pixelArt ? 0.03 : 0.05}
              envMapIntensity={pixelArt ? 2.8 : 3.4}
              iridescence={pixelArt ? 0 : 0.18}
              reflectivity={1}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Canopy framing: opaque metal hoops so the glass reads as a built
              assembly rather than a translucent capsule. Realistic mode only. */}
          {!pixelArt && (
            <group>
              {[-1, 1].map((side) => (
                <mesh key={`canopy-rail-${side}`} position={[side * 0.36, 0.56, -0.72]} rotation={[0, Math.PI / 2, 0]}>
                  <torusGeometry args={[0.36, 0.02, 6, 18, Math.PI]} />
                  <meshStandardMaterial color="#1a252e" metalness={0.7} roughness={0.32} />
                </mesh>
              ))}
              {[-1.16, -0.28].map((z) => (
                <mesh key={`canopy-bow-${z}`} position={[0, 0.88, z]} geometry={beveledBoxGeometry(0.72, 0.045, 0.045, 0.015)}>
                  <meshStandardMaterial color="#1a252e" metalness={0.7} roughness={0.32} />
                </mesh>
              ))}
            </group>
          )}
          <mesh position={[0, 0.365, -0.72]} geometry={beveledBoxGeometry(0.82, 0.05, 1.5, 0.025)}>{mat('#263541', { map: null, normalMap: null, bumpMap: null })}</mesh>
          <mesh position={[0, 0.46, -0.16]} geometry={beveledBoxGeometry(0.46, 0.34, 0.46, 0.08)}>{mat('#252a30')}</mesh>
          <mesh position={[0, 0.58, -0.48]}><sphereGeometry args={[0.18, 16, 12]} />{mat('#d7b58b')}</mesh>
        </>
      )}

      {/* Broad, squared-off wing panels with stepped outer sections */}
      {[-1, 1].map((side) => (
        <group key={`wing-${side}`}>
          {shape.wing.map((segment, i) => (
            <group
              key={`wing-segment-${i}`}
              position={[side * segment.x, segment.y, segment.z]}
              rotation={[0, 0, side * (segment.dihedral || 0)]}
            >
              <mesh castShadow receiveShadow geometry={beveledBoxGeometry(segment.width, segment.th ?? (0.3 - i * 0.08), segment.chord, 0.08)}>
                {mat(i === 0 ? body : bodyLight)}
              </mesh>
              {[0.1, 0.55].map((frac, k) => (
                <mesh key={k} position={[0, (segment.th ?? (0.3 - i * 0.08)) * 0.55, segment.chord * (0.5 - frac)]}>
                  <boxGeometry args={[segment.width * 0.82, 0.02, segment.chord * 0.06]} />
                  {mat(i === 0 ? PANEL : trim, { map: null, normalMap: null, bumpMap: null })}
                </mesh>
              ))}
              <mesh position={[0, (segment.th ?? (0.3 - i * 0.08)) * 0.45, segment.chord * 0.44]}>
                <boxGeometry args={[segment.width * 0.8, 0.045, segment.chord * 0.12]} />{mat(body)}
              </mesh>
            </group>
          ))}
          <mesh ref={side < 0 ? flapL : flapR} position={[side * 1.35, -0.1, 0.93]} geometry={beveledBoxGeometry(2.1, 0.1, 0.32, 0.04)}>
            {mat(bodyLight)}
          </mesh>
          {aircraft?.id !== 3 && (
            <group position={[side * 2.05, -0.12, 0.45]} rotation={[-Math.PI / 2, 0, 0]}>
              <mesh><cylinderGeometry args={[0.4, 0.4, 0.045, 20]} />{mat('#263541', { map: null, normalMap: null, bumpMap: null })}</mesh>
              <mesh position={[0, 0, 0.03]}><cylinderGeometry args={[0.27, 0.27, 0.05, 20]} />{mat(PANEL, { map: null, normalMap: null, bumpMap: null })}</mesh>
              <mesh position={[0, 0, 0.06]}><cylinderGeometry args={[0.13, 0.13, 0.05, 20]} />{mat(trim, { map: null, normalMap: null, bumpMap: null })}</mesh>
            </group>
          )}
          {shape.guns.map((gunX) => (
            <group key={`wing-gun-${gunX}`} position={[side * gunX, -0.12, 0]}>
              <mesh castShadow position={[0, 0, -0.76]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.075, 0.095, 1.55, 16]} />{mat('#202a33', { map: null, normalMap: null, bumpMap: null, metalness: 0.25, roughness: 0.45 })}
              </mesh>
              <mesh position={[0, 0, -1.55]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.09, 0.09, 0.08, 16]} />{mat('#8d9ba4', { map: null, normalMap: null, bumpMap: null })}
              </mesh>
            </group>
          ))}
          <mesh position={[side * 3.48, -0.13, 0.3]} geometry={beveledBoxGeometry(0.14, 0.08, 0.52, 0.03)}>
            {mat('#f2f0e9', { map: null, normalMap: null, bumpMap: null, roughness: 0.35, emissive: '#f2f0e9', emissiveIntensity: 0.08 })}
          </mesh>
          <mesh ref={side < 0 ? vortexL : vortexR} visible={false} position={[side * 3.5, 0, 1.75]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.3, 3.4, 6]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.3} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* Wing-root fairings blend the wing panels into the hull shoulders */}
      {[-1, 1].map((side) => (
        <mesh key={`wing-root-${side}`} castShadow position={[side * (fusRadius - 0.06), -0.21, shape.wing[0].z]} geometry={beveledBoxGeometry(0.62, 0.3, shape.wing[0].chord * 0.9, 0.12)}>
          {mat(bodyLight)}
        </mesh>
      ))}
      {isBiplane && (
        <group>
          {[-1, 1].map((side) => (
            <group key={`upper-wing-${side}`}>
              {shape.wing.map((segment, i) => (
                <group
                  key={i}
                  position={[side * segment.x, segment.y + 1.03, segment.z]}
                  rotation={[0, 0, side * (segment.dihedral || 0)]}
                >
                  <mesh castShadow receiveShadow geometry={beveledBoxGeometry(segment.width, 0.2, segment.chord, 0.08)}>
                    {mat(i === 0 ? body : bodyLight)}
                  </mesh>
                  {[0.1, 0.55].map((frac, k) => (
                    <mesh key={k} position={[0, 0.12, segment.chord * (0.5 - frac)]}>
                      <boxGeometry args={[segment.width * 0.82, 0.025, segment.chord * 0.06]} />
                      {mat(k ? trim : PANEL, { map: null, normalMap: null, bumpMap: null })}
                    </mesh>
                  ))}
                </group>
              ))}
            </group>
          ))}
          {[-1, 1].flatMap((side) => [-0.38, 0.55].map((z) => (
            <mesh key={`wing-strut-${side}-${z}`} position={[side * 1.85, 0.18, z]} rotation={[0, 0, side * -0.12]}>
              <cylinderGeometry args={[0.045, 0.055, 1.28, 8]} />
              {mat('#73583a', { map: null, normalMap: null, bumpMap: null })}
            </mesh>
          )))}
          {[-1, 1].flatMap((side) => [-0.38, 0.55].map((z) => (
            <mesh key={`wing-wire-${side}-${z}`} position={[side * 2.45, 0.18, z]} rotation={[0, 0, side * 0.38]}>
              <cylinderGeometry args={[0.012, 0.012, 1.38, 5]} />
              {mat('#c0a77d', { map: null, normalMap: null, bumpMap: null, metalness: 0.32 })}
            </mesh>
          )))}
        </group>
      )}

      {/* Propeller: spinner seats in the nose mouth, blades emerge through it */}
      <group ref={propRef} position={[0, 0, 0.3 - noseMouthY - 0.055]}>
        {Array.from({ length: shape.propBlades }, (_, i) => {
          const angle = (i * Math.PI * 2) / shape.propBlades
          return (
          <mesh key={i} castShadow position={[Math.sin(angle) * 0.74, Math.cos(angle) * 0.74, 0]} rotation={[0, 0, -angle]} geometry={propellerBladeGeo}>
            {mat(propellerColor, { map: null, normalMap: null, bumpMap: null, roughness: 0.44, metalness: 0.08, side: THREE.DoubleSide })}
          </mesh>
          )
        })}
        {!pixelArt && tier.postFx && (
          <mesh ref={propBlurRef} position={[0, 0, 0.02]} renderOrder={2}>
            <circleGeometry args={[1.05, 32]} />
            <meshBasicMaterial map={propBlurTexture()} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        )}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -0.26]}>
          <coneGeometry args={[fusRadius * 0.36, 0.72, 24]} />{mat(isBiplane ? '#7c6744' : '#c62828', { map: null, normalMap: null, bumpMap: null, metalness: 0.25, roughness: 0.35 })}
        </mesh>
      </group>

      {/* Conventional single-engine tail seated on the tail cone, with animated control surfaces */}
      <mesh castShadow position={[0, -0.05, 0.3 + fusHalf * 0.8]} geometry={beveledBoxGeometry(shape.tailSpan, 0.16, 0.78, 0.06)}>{mat(bodyLight)}</mesh>
      <mesh ref={elevRef} position={[0, 0.02, 0.3 + fusHalf * 0.8 + 0.3]} geometry={beveledBoxGeometry(shape.tailSpan, 0.12, 0.32, 0.05)}>{mat(PANEL)}</mesh>
      <mesh castShadow position={[0, shape.finHeight * 0.42, 0.3 + fusHalf * 0.79]} geometry={beveledBoxGeometry(0.24, shape.finHeight, 0.9, 0.07)}>{mat(bodyLight)}</mesh>
      <mesh ref={rudderRef} position={[0, shape.finHeight * 0.47, 0.3 + fusHalf * 0.79 + 0.32]} geometry={beveledBoxGeometry(0.16, shape.finHeight * 0.58, 0.34, 0.05)}>{mat(PANEL)}</mesh>
      <mesh position={[0, -0.3, 0.3 + fusHalf * 0.84]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.16, 0.5, 16]} />{mat('#66727a', { map: null, normalMap: null, bumpMap: null })}
      </mesh>

      {/* Landing gear, compact radiator and service details */}
      {[-1, 1].map((side) => (
        <group key={`gear-${side}`} position={[side * 1.2, -0.48, -0.34]}>
          <mesh rotation={[0, 0, -side * 0.22]} geometry={beveledBoxGeometry(0.12, 0.76, 0.14, 0.04)}>{mat('#66727a', { map: null, normalMap: null, bumpMap: null })}</mesh>
          <mesh position={[0, -0.43, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.25, 0.25, 0.18, 20]} />{mat('#171d22', { map: null, normalMap: null, bumpMap: null, roughness: 0.8 })}</mesh>
        </group>
      ))}
      <mesh position={[0, -0.32, 0.3 + fusHalf * 0.62]} geometry={beveledBoxGeometry(0.38, 0.23, 0.7, 0.07)}>{mat('#202a33')}</mesh>
      {[-1, 1].map((side) => (
        <mesh key={`exhaust-${side}`} position={[side * (fusRadius - 0.06), -0.05, 0.3 - cowlJunctionY + 0.12]} geometry={beveledBoxGeometry(0.22, 0.26, 0.62, 0.06)}>
          {mat('#202a33', { map: null, normalMap: null, bumpMap: null, metalness: 0.4, roughness: 0.5 })}
        </mesh>
      ))}
      {/* Realistic-only service wear: soot falls aft of each exhaust stack, and
          small inset access panels break up the otherwise flat fuselage skin. */}
      {!pixelArt && (
        <group>
          {[-1, 1].map((side) => (
            <mesh key={`soot-${side}`} position={[side * (fusRadius - 0.01), -0.06, 0.3 - cowlJunctionY - 0.3]} geometry={beveledBoxGeometry(0.03, 0.4, 0.86, 0.01)}>
              <meshStandardMaterial color="#211f1c" transparent opacity={0.34} depthWrite={false} roughness={0.95} polygonOffset polygonOffsetFactor={-1} />
            </mesh>
          ))}
          {[-1, 1].flatMap((side) => [-0.2, 0.62].map((z) => (
            <mesh key={`hatch-${side}-${z}`} position={[side * fusRadius * 0.95, 0.06, z]} geometry={beveledBoxGeometry(0.022, 0.24, 0.4, 0.008)}>
              <meshStandardMaterial color={bodyLight} metalness={0.32} roughness={0.46} envMapIntensity={1.5} polygonOffset polygonOffsetFactor={-1} />
            </mesh>
          )))}
        </group>
      )}
      {[-1, 1].map((side) => (
        <mesh key={`navigation-light-${side}`} position={[side * (shape.wing[shape.wing.length - 1].x + shape.wing[shape.wing.length - 1].width / 2 - 0.08), -0.18, 0.36]}>
          <sphereGeometry args={[0.09, 12, 10]} />
          {mat(side < 0 ? '#ff4b3e' : '#50d890', { map: null, normalMap: null, bumpMap: null, emissive: side < 0 ? '#ff2010' : '#12d875', emissiveIntensity: 0.8 })}
        </mesh>
      ))}

      {upgrades.gun >= 1 && [-1, 1].map((side) => (
        <mesh key={`upgrade-gun-${side}`} position={[side * 3.25, -0.42, -0.15]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.13, 0.17, 1.55 + upgrades.gun * 0.2, 16]} />{mat('#263541', { map: null, normalMap: null, bumpMap: null, metalness: 0.3, roughness: 0.45 })}
        </mesh>
      ))}
      {upgrades.armor >= 1 && (
        <group>
          <mesh position={[0, 0.32, 0.8]} geometry={beveledBoxGeometry(1.04, 0.18, 1.3, 0.05)}>{mat('#9aa8b1')}</mesh>
          {[-1, 1].map((side) => <mesh key={side} position={[side * 1.55, -0.1, 0.2]} geometry={beveledBoxGeometry(1.55, 0.12, 1.08, 0.04)}>{mat('#9aa8b1')}</mesh>)}
        </group>
      )}
      {upgrades.engine >= 2 && [-1, 1].map((side) => (
        <mesh key={`engine-upgrade-${side}`} position={[side * 0.48, -0.45, 2.42]} geometry={beveledBoxGeometry(0.22, 0.12, 0.58, 0.04)}>
          {mat('#89959c', { map: null, normalMap: null, bumpMap: null, metalness: 0.3 })}
        </mesh>
      ))}
      {upgrades.rocket >= 1 && [-1, 1].map((side) => (
        <group key={`rocket-${side}`} position={[side * 2.75, -0.48, 0.12]}>
          <mesh geometry={beveledBoxGeometry(0.48, 0.38, 1.45, 0.08)}>{mat('#596a75')}</mesh>
          {[0, 1].map((i) => (
            <mesh key={i} position={[(i - 0.5) * 0.2, -0.02, -0.78]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.09, 0.11, 0.28, 14]} />{mat('#d94b2f', { map: null, normalMap: null, bumpMap: null, emissive: '#a32612', emissiveIntensity: 0.15 })}
            </mesh>
          ))}
        </group>
      ))}
      {/* Barrel heat glow. One additive material shared by every muzzle, hidden
          while cold; Plane.jsx drives opacity/colour from the gun heat bank. */}
      {gunGlowMat && (
        <group ref={gunGlowRef} visible={false}>
          {[-1, 1].map((side) => shape.guns.map((gunX) => (
            <group key={`heat-glow-${side}-${gunX}`} position={[side * gunX, -0.12, 0]}>
              <mesh material={gunGlowMat} position={[0, 0, -1.26]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.14, 0.12, 1.05, 8, 1, true]} />
              </mesh>
              <mesh material={gunGlowMat} position={[0, 0, -1.58]}>
                <sphereGeometry args={[0.19, 8, 6]} />
              </mesh>
            </group>
          )))}
        </group>
      )}
    </group>
  )
}

function LoadedAircraftModel({ modelUrl, pixelArt, propRef, elevRef, rudderRef, flapL, flapR }) {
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
      // The supplied biplane export has a compressed wingspan.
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
    return () => {
      Object.values(actions).forEach((currentAction) => currentAction?.stop())
    }
  }, [actions])

  useLayoutEffect(() => {
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    // Bring imported PBR materials onto the same lighting response as the
    // procedural airframe: environment reflections on, max anisotropy, clamped roughness.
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
    for (const [ref, patterns] of bindings) {
      if (ref) ref.current = findModelPart(model, patterns)
    }

    return () => {
      for (const [ref] of bindings) {
        if (ref) ref.current = null
      }
    }
  }, [model, pixelArt, propRef, elevRef, rudderRef, flapL, flapR])

  return (
    // Imported aircraft face +Z; the flight controller's forward axis is -Z.
    <group rotation={[0, Math.PI, 0]}>
      <primitive ref={modelRef} object={model} dispose={null} />
    </group>
  )
}

// Procedural-first rendering: the sculpted PBR airframe (pointed nose, oblong
// bubble canopy, beveled detail parts) is what players see. Append ?glb=1 to
// the URL to A/B compare the imported Maya models (biplane/Spitfire).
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
