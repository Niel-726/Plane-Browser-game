import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { skyGlowTexture } from './textures.js'

// Gradient sky dome (BackSide sphere, fog-proof) — world-fixed at origin.
// The gradient is built from five atmospheric layers (below-horizon, haze,
// low sky, mid sky, zenith) and then a directional sun glow is baked into the
// vertex colours, so the horizon brightens towards the sun instead of being a
// flat horizontal band.
const PALETTES = {
  ash: {
    stops: ['#1a1518', '#7a4a33', '#4a332c', '#57433d', '#1c1920'],
    sun: '#ff6b35', dir: [0.56, 0.42, -0.66], halo: 0.26,
  },
  blizzard: {
    stops: ['#6c8ba4', '#dcebf3', '#9dc2d8', '#557f9e', '#27466a'],
    sun: '#e0f2fe', dir: [0.62, 0.5, -0.6], halo: 0.22,
  },
  storm: {
    stops: ['#2a3746', '#9aa5ae', '#6b7c8e', '#3a4a5e', '#1e2b3d'],
    sun: '#c3ccd8', dir: [0.3, 0.35, -0.88], halo: 0.16,
  },
  clear: {
    stops: ['#3a5a72', '#d8e8f0', '#9ec2d8', '#5f93bd', '#24486f'],
    sun: '#fff3b0', dir: [0.6, 0.45, -0.66], halo: 0.3,
  },
}

const RADIUS = 1600
// Layer boundaries in normalised dome height (-1..1).
const BOUNDS = [-0.06, 0.08, 0.36]

function mixThree(c, a, b, t) {
  return c.copy(a).lerp(b, THREE.MathUtils.clamp(t, 0, 1))
}

export default function SkyDome({ weather }) {
  const haloRef = useRef()
  // Each mission variant tints the lower atmosphere toward its own sky/fog
  // colour; the upper gradient keeps the region's identity.
  const preset = useMemo(() => {
    const base = PALETTES[weather?.type] || PALETTES.storm
    if (!weather?.bg) return base
    const bg = new THREE.Color(weather.bg)
    const tint = (hex, amount) => `#${new THREE.Color(hex).lerp(bg, amount).getHexString()}`
    return {
      ...base,
      stops: [tint(base.stops[0], 0.35), tint(base.stops[1], 0.3), ...base.stops.slice(2)],
    }
  }, [weather?.type, weather?.bg])

  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(RADIUS, 48, 32)
    const pos = g.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const [below, horizon, low, mid, top] = preset.stops.map((hex) => new THREE.Color(hex))
    const sunColor = new THREE.Color(preset.sun)
    const sunDir = new THREE.Vector3(...preset.dir).normalize()
    const c = new THREE.Color()
    const v = new THREE.Vector3()

    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / RADIUS
      if (y < BOUNDS[0]) {
        mixThree(c, below, horizon, (y + 1) / (BOUNDS[0] + 1))
      } else if (y < BOUNDS[1]) {
        mixThree(c, horizon, low, (y - BOUNDS[0]) / (BOUNDS[1] - BOUNDS[0]))
      } else if (y < BOUNDS[2]) {
        mixThree(c, low, mid, (y - BOUNDS[1]) / (BOUNDS[2] - BOUNDS[1]))
      } else {
        mixThree(c, mid, top, (y - BOUNDS[2]) / (1 - BOUNDS[2]))
      }
      // Directional bloom: a tight highlight around the sun bearing plus a
      // wide warm wash that reaches the horizon haze.
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize()
      const d = Math.max(0, v.dot(sunDir))
      const glow = Math.pow(d, 26) * 0.55 + Math.pow(d, 5) * 0.12
      c.r += sunColor.r * glow
      c.g += sunColor.g * glow
      c.b += sunColor.b * glow
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [preset])

  const haloPos = useMemo(() => {
    const d = new THREE.Vector3(...preset.dir).normalize().multiplyScalar(RADIUS * 0.86)
    return [d.x, d.y, d.z]
  }, [preset])

  useFrame((state) => {
    if (haloRef.current) {
      haloRef.current.material.opacity = preset.halo * (0.9 + Math.sin(state.clock.elapsedTime * 0.35) * 0.1)
    }
  })

  return (
    <group renderOrder={-10}>
      <mesh geometry={geo} renderOrder={-10}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Broad atmospheric halo. The sharp sun disc itself lives in SkyExtras
          (City.jsx); this layer only softens the sky around it. */}
      <sprite ref={haloRef} position={haloPos} scale={[720, 720, 1]} renderOrder={-9}>
        <spriteMaterial
          map={skyGlowTexture()}
          color={preset.sun}
          transparent
          opacity={preset.halo}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  )
}
