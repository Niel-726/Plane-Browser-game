import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Cached, shared procedural geometry for every airframe. All factories are
// deterministic and keyed, so switching aircraft/tier never leaks GPU buffers.
const _cache = new Map()
function cached(key, build) {
  if (!_cache.has(key)) _cache.set(key, build())
  return _cache.get(key)
}

const AIRFOIL_POINTS = 20
const HULL_HEIGHT_SCALE = 0.84
const DEG = Math.PI / 180

// Remapping (sx,sy,sz)→(sz,sy,sx) swaps two axes and is a mirror transform,
// so ExtrudeGeometry's triangle winding must be flipped once.
function flipWinding(geo) {
  for (const name of ['position', 'normal', 'uv']) {
    const attr = geo.getAttribute(name)
    if (!attr) continue
    const n = attr.itemSize
    for (let i = 0; i < attr.count; i += 3) {
      for (let k = 0; k < n; k++) {
        const a = attr.getComponent(i + 1, k)
        attr.setComponent(i + 1, k, attr.getComponent(i + 2, k))
        attr.setComponent(i + 2, k, a)
      }
    }
    attr.needsUpdate = true
  }
}

function flipTriangles(index) {
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i + 1]
    index[i + 1] = index[i + 2]
    index[i + 2] = a
  }
}

// NACA-style symmetric thickness at a normalised chord position (0..1).
function thickness(x, ratio) {
  const t = Math.max(0.02, ratio)
  return 5 * t * (0.2969 * Math.sqrt(Math.max(0, x)) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
}

// Airfoil cross-section. Returns points [chordX, normalisedHalfThickness] with
// chordX centred on 0, ordered leading edge → trailing edge over the top, then
// back along the bottom.
function airfoilRing(segments = AIRFOIL_POINTS) {
  const ring = []
  const half = segments / 2
  for (let j = 0; j < segments; j++) {
    const upper = j < half
    const f = upper ? j / (half - 1) : (segments - j - 1) / (half - 1)
    const x = (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, f)))) * 0.5
    ring.push([x - 0.5, thickness(x, 1) * (upper ? 1 : -1)])
  }
  return ring
}

// Shared planform sampler. Both the geometry and every bolt-on detail use this
// so guns, gear, pylons and markings always sit on the real skin.
export function wingStation(wing = {}, t = 0) {
  const {
    span = 1, rootChord = 1, tipChord = 0.7, thickness: ratio = 0.14,
    sweepBack = 0, dihedralDeg = 0, elliptical = false, tipRound = 0,
    twistDeg = 0, gull = null,
  } = wing
  const tc = THREE.MathUtils.clamp(t, 0, 1)
  let chord = elliptical
    ? tipChord + (rootChord - tipChord) * Math.sqrt(Math.max(0, 1 - tc * tc))
    : rootChord + (tipChord - rootChord) * tc
  let round = 1
  if (tipRound > 0 && tc > 1 - tipRound) {
    const k = (tc - (1 - tipRound)) / tipRound
    round = Math.sqrt(Math.max(0.0004, 1 - k * k))
    chord *= round
  }
  let y = Math.tan(dihedralDeg * DEG) * span * tc
  if (gull) {
    const b = THREE.MathUtils.clamp(gull.breakT ?? 0.36, 0.05, 0.95)
    const inner = Math.tan((gull.innerDeg ?? dihedralDeg) * DEG)
    const outer = Math.tan((gull.outerDeg ?? dihedralDeg) * DEG)
    y = tc <= b
      ? inner * span * tc
      : inner * span * b + outer * span * (tc - b)
  }
  const thicknessRatio = ratio * (0.86 + 0.14 * round)
  return {
    x: span * tc,
    t: tc,
    chord,
    round,
    y,
    z: sweepBack * span * tc,
    twist: twistDeg * DEG * tc,
    thicknessRatio,
    // Peak half-thickness of the NACA section (at ~30% chord).
    halfThickness: 0.5 * chord * thicknessRatio,
  }
}

// Smooth, tapered, optionally elliptical/gull wing. Span runs along local X,
// chord along Z, thickness along Y. The root is at x=0 so mirrored halves meet
// inside the fuselage with no seam. `centered` builds one full-span surface.
export function createAirfoilWing(key, opts = {}) {
  const {
    span = 1, rootChord = 1, tipChord = 0.7, thickness = 0.14,
    sweepBack = 0, dihedralDeg = 0, mirror = false, sections = 12,
    tipRound = 0, elliptical = false, twistDeg = 0, uvScale = 0.5,
    centered = false, cutout = null, gull = null,
  } = opts
  const cacheKey = `airfoilWing|${key}|${mirror ? 1 : 0}|${centered ? 1 : 0}|${JSON.stringify(opts)}`
  return cached(cacheKey, () => {
    const ring = airfoilRing()
    const n = ring.length
    const halfSpan = centered ? span * 0.5 : span
    const pos = [], uv = [], side = []
    const stationOpts = { span: halfSpan, rootChord, tipChord, thickness, sweepBack, dihedralDeg, tipRound, elliptical, twistDeg, gull }

    for (let i = 0; i <= sections; i++) {
      const u = i / sections
      const t = centered ? Math.abs(u * 2 - 1) : u
      const st = wingStation(stationOpts, t)
      const x = centered ? (u * 2 - 1) * halfSpan : (mirror ? -1 : 1) * span * u
      const cut = cutout ? Math.max(0, 1 - Math.abs(x) / cutout.width) : 0
      const cos = Math.cos(st.twist), sin = Math.sin(st.twist)
      ring.forEach(([cx, cy], j) => {
        let dz = cx * st.chord
        if (cut > 0) {
          // Notch the trailing edge only, leaving the leading edge intact.
          const te = THREE.MathUtils.clamp((cx + 0.1) / 0.55, 0, 1)
          dz -= cutout.depth * cut * te * te
        }
        const dy = cy * st.chord * st.thicknessRatio
        const rz = dz * cos - dy * sin + st.z
        const ry = dz * sin + dy * cos
        pos.push(x, st.y + ry, rz)
        uv.push((x + (centered ? halfSpan : 0)) * uvScale, (cx + 0.5) * st.chord * uvScale)
      })
    }

    for (let i = 0; i < sections; i++) {
      for (let j = 0; j < n; j++) {
        const a = i * n + j, b = i * n + ((j + 1) % n)
        const c = (i + 1) * n + j, d = (i + 1) * n + ((j + 1) % n)
        side.push(a, c, b, b, c, d)
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(side)
    geo.computeVertexNormals()
    // A wing's top surface must face +Y. Flip once if the loft came out inside.
    const probe = Math.floor(sections / 2) * n + Math.floor(n / 4)
    if (geo.getAttribute('normal').getY(probe) < 0) {
      flipTriangles(side)
      geo.setIndex(side)
      geo.computeVertexNormals()
    }

    // Caps keep the tip watertight without changing the lofted surface.
    const index = [...side]
    const cap = (ringStart, outward) => {
      let cx = 0, cy = 0, cz = 0, cu = 0, cv = 0
      for (let j = 0; j < n; j++) {
        const p = ringStart + j
        cx += pos[p * 3]; cy += pos[p * 3 + 1]; cz += pos[p * 3 + 2]
        cu += uv[p * 2]; cv += uv[p * 2 + 1]
      }
      cx /= n; cy /= n; cz /= n; cu /= n; cv /= n
      const ci = pos.length / 3
      pos.push(cx, cy, cz); uv.push(cu, cv)
      for (let j = 0; j < n; j++) {
        const a = ringStart + j, b = ringStart + ((j + 1) % n)
        const ax = pos[a * 3] - cx, ay = pos[a * 3 + 1] - cy, az = pos[a * 3 + 2] - cz
        const bx = pos[b * 3] - cx, by = pos[b * 3 + 1] - cy, bz = pos[b * 3 + 2] - cz
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
        if (nx * outward[0] + ny * outward[1] + nz * outward[2] >= 0) index.push(ci, a, b)
        else index.push(ci, b, a)
      }
    }
    if (centered) {
      cap(0, [-1, 0, 0])
      cap(sections * n, [1, 0, 0])
    } else {
      cap(0, [mirror ? 1 : -1, 0, 0])
      cap(sections * n, [mirror ? -1 : 1, 0, 0])
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  })
}

// Twisted, tapered propeller blade: span along Y, chord along X, thin in Z.
export function twistedBlade(key, { length = 1.5, rootChord = 0.26, tipChord = 0.05, twist = 0.45, sections = 8 } = {}) {
  return cached(`blade|${key}|${length}|${rootChord}|${tipChord}|${twist}|${sections}`, () => {
    const ring = airfoilRing(12)
    const n = ring.length
    const pos = [], uv = [], idx = []
    for (let i = 0; i <= sections; i++) {
      const t = i / sections
      const taper = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04))
      const chord = rootChord + (tipChord - rootChord) * t
      const thick = 0.13 * taper + 0.02
      const twistRad = twist * (1 - t)
      const y = length * t
      ring.forEach(([cx, cy], j) => {
        const px = cx * chord
        const py = cy * chord * thick
        pos.push(px * Math.cos(twistRad) - py * Math.sin(twistRad), y, px * Math.sin(twistRad) + py * Math.cos(twistRad))
        uv.push(t, j / n)
      })
    }
    for (let i = 0; i < sections; i++) {
      for (let j = 0; j < n; j++) {
        const a = i * n + j, b = i * n + ((j + 1) % n)
        const c = (i + 1) * n + j, d = (i + 1) * n + ((j + 1) % n)
        idx.push(a, b, c, b, d, c)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  })
}

// Control points for the single continuous fuselage lathe. Local +Y maps to
// world −Z after rotation={[-π/2,0,0]}, so world Z = 0.3 − localY.
export function fuselageProfile(spec) {
  const L = spec.fuselage[2]
  const r = spec.cowlRadius
  const hullNose = (L / 2 + 0.4) * 0.68
  const cowlFront = hullNose + spec.cowlLength
  const noseTip = cowlFront + spec.noseLength
  const control = [
    [0.01, -L * 1.08], [r * 0.25, -L * 0.96], [r * 0.42, -L * 0.8],
    [r * 0.55, -L * 0.65], [r * 0.85, -L * 0.45], [r, -L * 0.18],
    [r * 1.02, 0], [r * 1.03, hullNose * 0.55], [r * 1.06, hullNose],
    [r * 1.08, hullNose + spec.cowlLength * 0.3],
    [r * 1.02, hullNose + spec.cowlLength * 0.72],
    [r * 0.78, cowlFront],
    [r * 0.68, cowlFront + spec.noseLength * 0.35],
    [r * 0.56, cowlFront + spec.noseLength * 0.72],
    [r * 0.46, noseTip],
  ]
  return { L, r, hullNose, cowlFront, noseTip, control }
}

// Approximate lathe radius at a world-Z station. Good enough to seat canopies,
// spines and armor with a deliberate 2–3 cm overlap.
export function fuselageRadiusAt(spec, z) {
  const { control } = fuselageProfile(spec)
  const y = 0.3 - z
  if (y <= control[0][1]) return control[0][0]
  for (let i = 1; i < control.length; i++) {
    if (y <= control[i][1]) {
      const [r0, y0] = control[i - 1]
      const [r1, y1] = control[i]
      const f = (y - y0) / Math.max(1e-5, y1 - y0)
      return r0 + (r1 - r0) * f
    }
  }
  return control[control.length - 1][0]
}

export function hullTopAt(spec, z) {
  return fuselageRadiusAt(spec, z) * HULL_HEIGHT_SCALE
}

// Single continuous fuselage: one smooth lathe spline from tail tip to spinner
// seat. No separate hull/cowl/ogive stack and no bulging nose sphere.
export function continuousFuselage(key, spec) {
  return cached(`fuselage|${key}`, () => {
    const { control } = fuselageProfile(spec)
    const curve = new THREE.CatmullRomCurve3(
      control.map(([radius, y]) => new THREE.Vector3(radius, y, 0)),
      false, 'centripetal', 0.5,
    )
    const points = curve.getPoints(64).map((p) => new THREE.Vector2(Math.max(0.012, p.x), p.y))
    const geo = new THREE.LatheGeometry(points, 40)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  })
}

// Rounded vertical tail fin / rudder from a 2D extruded profile.
export function createTailFin(key, { height = 1, rootChord = 1, tipChord = 0.5, thickness = 0.08 } = {}) {
  return cached(`tailFin|${key}|${height}|${rootChord}|${tipChord}|${thickness}`, () => {
    const shape = new THREE.Shape()
    shape.moveTo(-rootChord * 0.5, 0)
    shape.lineTo(rootChord * 0.5, 0)
    shape.lineTo(rootChord * 0.5, height * 0.5)
    shape.quadraticCurveTo(rootChord * 0.5, height, tipChord * 0.1, height)
    shape.quadraticCurveTo(-rootChord * 0.35, height * 0.92, -rootChord * 0.5, height * 0.62)
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness, bevelEnabled: true, bevelThickness: thickness * 0.15,
      bevelSize: thickness * 0.12, bevelSegments: 2, curveSegments: 8,
    })
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const sx = pos.getX(i), sy = pos.getY(i), sz = pos.getZ(i)
      pos.setXYZ(i, sz - thickness * 0.5, sy, sx)
    }
    pos.needsUpdate = true
    flipWinding(geo)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  })
}

// Sculpted teardrop canopy: an elliptical arch swept along Z with a rounded
// plan taper. Glass is added separately; this is the transparent shell only.
export function canopyGeometry(key, { width = 0.32, height = 0.3, length = 1.1, taper = 0.3, rings = 18, segments = 14 } = {}) {
  return cached(`canopy|${key}|${width}|${height}|${length}|${taper}|${rings}|${segments}`, () => {
    const pos = [], uv = [], idx = []
    const cols = segments + 1
    for (let i = 0; i <= rings; i++) {
      const u = i / rings
      const shape = Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp(u, 0.001, 0.999)), 0.58)
      const w = width * shape * (1 - taper * u)
      const h = height * shape
      const z = (u - 0.5) * length
      for (let j = 0; j <= segments; j++) {
        const a = -Math.PI / 2 + Math.PI * (j / segments)
        pos.push(Math.sin(a) * w, Math.cos(a) * h, z)
        uv.push(u, j / segments)
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segments; j++) {
        const a = i * cols + j, b = a + 1, c = (i + 1) * cols + j, d = c + 1
        idx.push(a, c, b, b, c, d)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const probe = Math.floor(rings / 2) * cols + Math.floor(segments / 2)
    if (geo.getAttribute('normal').getY(probe) < 0) {
      flipTriangles(idx)
      geo.setIndex(idx)
      geo.computeVertexNormals()
    }
    geo.computeBoundingSphere()
    return geo
  })
}

// Raised dorsal fairing (razorback spine, Hurricane turtle deck, Tempest
// fillet). The bottom edge follows the real hull top and the section tapers
// toward the fin, so it can never float above the tapering rear fuselage.
export function spineGeometry(key, spec, {
  startZ = 0, endZ = 1, height = 0.4, width = 0.34,
  startHeight = 0.015, curve = 0.75, taperWidth = 0.72, steps = 12,
} = {}) {
  return cached(`spine|${key}|${startZ}|${endZ}|${height}|${width}|${startHeight}|${curve}|${taperWidth}`, () => {
    const bottom = [], top = []
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const z = startZ + (endZ - startZ) * u
      const base = hullTopAt(spec, z) - 0.06
      const h = startHeight + (height - startHeight) * Math.pow(u, curve)
      bottom.push([z, base])
      top.push([z, base + h])
    }
    const shape = new THREE.Shape()
    shape.moveTo(bottom[0][0], bottom[0][1])
    for (const [z, y] of bottom.slice(1)) shape.lineTo(z, y)
    for (const [z, y] of top.slice().reverse()) shape.lineTo(z, y)
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width, bevelEnabled: true, bevelThickness: 0.018,
      bevelSize: 0.016, bevelSegments: 2, curveSegments: 3,
    })
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const sx = pos.getX(i), sy = pos.getY(i), sz = pos.getZ(i)
      const u = THREE.MathUtils.clamp((sx - startZ) / Math.max(1e-5, endZ - startZ), 0, 1)
      // Narrow the fairing toward the fin so its end wall disappears into it.
      pos.setXYZ(i, (sz - width * 0.5) * (1 - taperWidth * u), sy, sx)
    }
    pos.needsUpdate = true
    flipWinding(geo)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  })
}

// Slim vertical pylon: wider along the chord, embedded at both ends.
export function pylonGeometry(key, length = 0.45, width = 0.07) {
  return cached(`pylon|${key}|${length}|${width}`, () => {
    const geo = new THREE.CylinderGeometry(width * 0.7, width, length, 4)
    geo.rotateY(Math.PI / 4)
    geo.scale(1, 1, 2.4)
    geo.translate(0, -length / 2, 0)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  })
}

// Flush teardrop navigation lens, tiny radius per the art spec.
export function navLensGeometry(key, radius = 0.025) {
  return lathe(`navLens|${key}|${radius}`, [
    [0.001, -radius * 0.6], [radius * 0.7, -radius * 0.2],
    [radius, radius * 0.2], [0.001, radius * 1.1],
  ], 10)
}

// Lathe helper. Points MUST ascend in Y: descending profiles render inside-out.
export function lathe(key, points, segments = 32) {
  return cached(`lathe|${key}`, () => {
    const ordered = points.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y)).sort((a, b) => a.y - b.y)
    const geo = new THREE.LatheGeometry(ordered, segments)
    geo.computeBoundingSphere()
    return geo
  })
}

export function spinnerGeometry(key, radius = 0.3, length = 0.6) {
  return lathe(`spinner|${key}|${radius}|${length}`, [
    [0.001, -length * 0.28], [radius * 0.74, -length * 0.24], [radius, -length * 0.1],
    [radius * 0.86, length * 0.18], [radius * 0.48, length * 0.38], [0.001, length * 0.5],
  ], 24)
}

export function bevelBox(w, h, d, r = 0.06) {
  const rad = Math.max(0.015, Math.min(r, w * 0.45, h * 0.45, d * 0.45))
  const key = `box|${Math.round(w * 50)}|${Math.round(h * 50)}|${Math.round(d * 50)}|${Math.round(rad * 100)}`
  return cached(key, () => new RoundedBoxGeometry(w, h, d, 2, rad))
}

// Small helper: a tapered cannon barrel + muzzle brake, cached per caliber.
export function cannonBarrel(key, { radius = 0.09, length = 1.5, brake = true } = {}) {
  return cached(`cannon|${key}|${radius}|${length}|${brake ? 1 : 0}`, () => {
    const parts = [
      new THREE.CylinderGeometry(radius, radius * 1.22, length, 14, 1, true),
    ]
    if (brake) {
      const b = new THREE.CylinderGeometry(radius * 1.45, radius * 1.45, length * 0.12, 14, 1, true)
      b.translate(0, -length * 0.5 + length * 0.06, 0)
      parts.push(b)
    }
    // Cylinders are open-ended; close the muzzle with a tiny disc.
    const cap = new THREE.CircleGeometry(radius * 0.92, 14)
    cap.rotateX(Math.PI / 2)
    cap.translate(0, -length * 0.5, 0)
    parts.push(cap)
    const merged = mergeGeometries(parts, false)
    parts.forEach((p) => p.dispose())
    merged.computeVertexNormals()
    return merged
  })
}

export function clearAircraftGeometryCache() {
  _cache.forEach((g) => g?.dispose?.())
  _cache.clear()
}
