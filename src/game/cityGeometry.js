import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FACADE_MODULE } from './textures.js'

// Cache entries are keyed by size/mission. A plain Map grows forever across
// mission switches; evict the oldest entry once a cache passes its budget.
function capCache(cache, limit) {
  if (cache.size <= limit) return
  const oldest = cache.keys().next().value
  if (oldest === undefined) return
  const evicted = cache.get(oldest)
  // Release the GPU buffers too; deleting the Map entry alone leaks a VBO per
  // evicted variant across missions and StrictMode remounts.
  if (evicted && typeof evicted.dispose === 'function') evicted.dispose()
  cache.delete(oldest)
}

// World-space UV mapping for city geometry.
//
// Every city surface is textured with one shared tile whose world size is fixed
// (a facade module is one 7.2 x 3.6 m storey, a road tile is 18 m). Projecting
// UVs from vertex positions instead of using the primitive's 0..1 UVs means a
// 90 m tower and a 9 m house get identical texel density: windows land on real
// floors instead of being stretched over the whole facade.
export function projectFacadeUVs(geometry, { bay = FACADE_MODULE.width, floor = FACADE_MODULE.height, roof } = {}) {
  geometry.computeBoundingBox()
  // Storey bands are measured from the base of the mass, so window rows start
  // cleanly on the ground floor instead of halfway through a module.
  const base = geometry.boundingBox ? geometry.boundingBox.min.y : 0
  const pos = geometry.attributes.position
  const nor = geometry.attributes.normal
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i))
    const ny = Math.abs(nor.getY(i))
    const nz = Math.abs(nor.getZ(i))
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    let u
    let v
    if (ny > 0.72) {
      // Roof / floor plate: sample a single clean span of the wall tile so the
      // top face never shows window bands. The deck mesh covers it anyway.
      u = roof ? roof[0] : 0.02
      v = roof ? roof[1] : 0.02
    } else if (nx >= nz) {
      u = z / bay
      v = (y - base) / floor
    } else {
      u = x / bay
      v = (y - base) / floor
    }
    uv[i * 2] = u
    uv[i * 2 + 1] = v
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geometry
}

// Instanced boxes carry their size in the instance matrix, so the facade tile
// can be applied in metres in the vertex shader. This keeps the far skyline on
// the same window grid as the destructible core without per-size geometries.
export function instanceFacadeUV(material, { bay = FACADE_MODULE.width, floor = FACADE_MODULE.height } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_INSTANCING
  vec3 iScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vec3 nAbs = abs(normal);
  vec2 facadeUV;
  if (nAbs.y > 0.72) {
    facadeUV = vec2(position.x * iScale.x, position.z * iScale.z) / ${bay.toFixed(3)} + vec2(0.31, 0.03);
  } else if (nAbs.x > nAbs.z) {
    facadeUV = vec2(position.z * iScale.z, (position.y + 0.5) * iScale.y) / vec2(${bay.toFixed(3)}, ${floor.toFixed(3)});
  } else {
    facadeUV = vec2(position.x * iScale.x, (position.y + 0.5) * iScale.y) / vec2(${bay.toFixed(3)}, ${floor.toFixed(3)});
  }
  #ifdef USE_MAP
    vMapUv = facadeUV;
  #endif
  #ifdef USE_NORMALMAP
    vNormalMapUv = facadeUV;
  #endif
  #ifdef USE_ROUGHNESSMAP
    vRoughnessMapUv = facadeUV;
  #endif
  #ifdef USE_EMISSIVEMAP
    vEmissiveMapUv = facadeUV;
  #endif
  #ifdef USE_BUMPMAP
    vBumpMapUv = facadeUV;
  #endif
#endif`)
  }
  material.customProgramCacheKey = () => 'instance-facade-uv'
  return material
}

// Ground-level ambient occlusion / weathering.
//
// Real buildings darken where the facade meets the pavement: splash-back, dirt
// and the sky being occluded by the street. This injects a smooth world-space
// height falloff into the material instead of adding a transparent decal mesh
// per building, so the whole city gets the gradient for free.
export function facadeBaseAO(material, { height = 12, floor = 0.58 } = {}) {
  const previous = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    if (previous) previous.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying float vFacadeWorldY;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 facadeWorldPosition = modelMatrix * vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  facadeWorldPosition = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
#endif
vFacadeWorldY = facadeWorldPosition.y;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vFacadeWorldY;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float facadeGroundAO = smoothstep(0.0, ${height.toFixed(1)}, vFacadeWorldY);
diffuseColor.rgb *= mix(${floor.toFixed(3)}, 1.0, facadeGroundAO);`)
  }
  const previousKey = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : null
  material.customProgramCacheKey = () => `facade-ao-${height}-${floor}-${previousKey ? previousKey() : ''}`
  material.needsUpdate = true
  return material
}

// Flat surface mapping (roads, sidewalks, plaza slabs): 1 tile per `tile` metres
// on every face.
export function projectFlatUVs(geometry, tile = 18) {
  const pos = geometry.attributes.position
  const nor = geometry.attributes.normal
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i))
    const ny = Math.abs(nor.getY(i))
    const nz = Math.abs(nor.getZ(i))
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    let u
    let v
    if (ny >= nx && ny >= nz) { u = x / tile; v = z / tile }
    else if (nx >= nz) { u = z / tile; v = y / tile }
    else { u = x / tile; v = y / tile }
    uv[i * 2] = u
    uv[i * 2 + 1] = v
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geometry
}

export function scaleUV(geometry, su, sv) {
  const uv = geometry.attributes.uv
  if (!uv) return geometry
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv)
  uv.needsUpdate = true
  return geometry
}

// ---- Geometry factories --------------------------------------------------
// Cached per exact size: a city rebuilt on a new mission reuses the same
// geometry objects instead of allocating hundreds of buffers.

const _boxCache = new Map()
export function facadeBox(w, h, d, radius = null) {
  const r = radius ?? Math.max(0.25, Math.min(0.8, w * 0.035, h * 0.02, d * 0.035))
  const key = `${w.toFixed(1)}|${h.toFixed(1)}|${d.toFixed(1)}|${r.toFixed(2)}`
  if (!_boxCache.has(key)) {
    const geometry = new RoundedBoxGeometry(w, h, d, 2, r)
    projectFacadeUVs(geometry, { roof: [0.5, 0.03] })
    _boxCache.set(key, geometry)
    capCache(_boxCache, 240)
  }
  return _boxCache.get(key)
}

const _cylinderCache = new Map()
// Open-ended round tower: the sides carry the facade tile at the same texel
// density, the detail pass caps it with a roof deck.
export function facadeCylinder(radius, height, segments = 16) {
  const key = `${radius.toFixed(1)}|${height.toFixed(1)}|${segments}`
  if (!_cylinderCache.has(key)) {
    const geometry = new THREE.CylinderGeometry(radius, radius, height, segments, 1, true)
    scaleUV(geometry, (Math.PI * 2 * radius) / FACADE_MODULE.width, height / FACADE_MODULE.height)
    _cylinderCache.set(key, geometry)
    capCache(_cylinderCache, 160)
  }
  return _cylinderCache.get(key)
}

// Stepped tower mass: three stacked volumes with shrinking footprints, merged
// into one geometry so a landmark tower still costs a single draw call. Each
// tier projects its own facade module, so windows stay storey-high on the
// narrower upper tiers instead of stretching.
//
// The silhouette is deliberately architectural rather than three boxes on top
// of each other: a wider ground plinth/collar, a concrete ledge at every tier
// shoulder, and a raised parapet rim at the roof. All of it is merged, so the
// extra depth costs no additional draw calls.
const _tiered = new Map()
export function tieredTowerGeometry(w, h, d, tiers = 3, {
  plinth = true,
  ledges = true,
  parapet = true,
  shrinkStep = 0.16,
} = {}) {
  const key = `${w.toFixed(1)}|${h.toFixed(1)}|${d.toFixed(1)}|${tiers}|${plinth ? 1 : 0}${ledges ? 1 : 0}${parapet ? 1 : 0}|${shrinkStep}`
  if (!_tiered.has(key)) {
    const pieces = []
    if (plinth) {
      const g = new THREE.BoxGeometry(w + 1.6, 1.4, d + 1.6)
      g.translate(0, 0.7, 0)
      projectFacadeUVs(g, { roof: [0.5, 0.03] })
      pieces.push(g)
    }
    let y = 0
    let topW = w
    let topD = d
    for (let i = 0; i < tiers; i++) {
      const th = i === 0 ? h * 0.56 : (h * 0.44) / (tiers - 1)
      const shrink = 1 - i * shrinkStep
      topW = w * shrink
      topD = d * shrink
      const g = new THREE.BoxGeometry(topW, th, topD)
      g.translate(0, y + th / 2, 0)
      projectFacadeUVs(g, { roof: [0.5, 0.03] })
      pieces.push(g)
      y += th
      // Horizontal concrete shoulder between tiers. It reads as a real slab
      // edge and catches the key light, breaking the vertical glass streak.
      if (ledges && i < tiers - 1) {
        const ledge = new THREE.BoxGeometry(topW + 0.9, 0.42, topD + 0.9)
        ledge.translate(0, y, 0)
        projectFacadeUVs(ledge, { roof: [0.5, 0.03] })
        pieces.push(ledge)
      }
    }
    if (parapet) {
      const rim = 0.5
      const ph = 0.95
      const py = y + ph / 2
      const pieces4 = [
        [topW + rim * 2, rim, topD + rim * 2, 0, py, topD / 2 + rim / 2],
        [topW + rim * 2, rim, topD + rim * 2, 0, py, -topD / 2 - rim / 2],
        [rim, ph, topD + rim * 2, topW / 2 + rim / 2, py, 0],
        [rim, ph, topD + rim * 2, -topW / 2 - rim / 2, py, 0],
      ]
      for (const [pw, phh, pd, px, pyy, pz] of pieces4) {
        const g = new THREE.BoxGeometry(pw, phh, pd)
        g.translate(px, pyy, pz)
        projectFacadeUVs(g, { roof: [0.5, 0.03] })
        pieces.push(g)
      }
    }
    const merged = mergeGeometries(pieces, false)
    pieces.forEach((p) => p.dispose())
    _tiered.set(key, merged)
    capCache(_tiered, 80)
  }
  return _tiered.get(key)
}

// Industrial warehouse body: a low, wide mass with a loading-dock canopy and
// shallow roof plant. The pitched roof itself is a separate tiled mesh in
// BuildingExtras, because it uses the shingle material rather than the facade
// module. Body and canopy merge into one draw call.
const _warehouses = new Map()
export function warehouseGeometry(w, h, d) {
  const key = `${w.toFixed(1)}|${h.toFixed(1)}|${d.toFixed(1)}`
  if (!_warehouses.has(key)) {
    const pieces = []
    const body = new THREE.BoxGeometry(w, h, d)
    body.translate(0, h / 2, 0)
    projectFacadeUVs(body, { roof: [0.5, 0.03] })
    pieces.push(body)
    // Dock canopy along the long (front) face. It sits just above the roller
    // doors (3.4 m), not at a fraction of the building height — on a 10 m
    // warehouse h*0.56 would leave a slab floating halfway up the facade.
    const canopy = new THREE.BoxGeometry(w * 0.72, 0.34, 2.0)
    canopy.translate(0, Math.min(3.9, h * 0.34), d / 2 + 1.0)
    projectFacadeUVs(canopy, { roof: [0.5, 0.03] })
    pieces.push(canopy)
    // Parapet-less roof edge trim so the gable sits on a crisp line.
    const trim = new THREE.BoxGeometry(w + 0.3, 0.32, d + 0.3)
    trim.translate(0, h + 0.16, 0)
    projectFacadeUVs(trim, { roof: [0.5, 0.03] })
    pieces.push(trim)
    const merged = mergeGeometries(pieces, false)
    pieces.forEach((p) => p.dispose())
    _warehouses.set(key, merged)
    capCache(_warehouses, 60)
  }
  return _warehouses.get(key)
}

// Tapered spire for civic/religious landmarks. Sides carry the facade module
// at the same texel density as the drum below it.
const _spires = new Map()
export function facadeSpire(radius, height, segments = 12) {
  const key = `${radius.toFixed(1)}|${height.toFixed(1)}|${segments}`
  if (!_spires.has(key)) {
    const g = new THREE.CylinderGeometry(radius * 0.08, radius, height, segments, 5, false)
    projectFacadeUVs(g)
    _spires.set(key, g)
    capCache(_spires, 80)
  }
  return _spires.get(key)
}

const _domes = new Map()
export function domeShellGeometry(radius, segments = 28, rings = 12) {
  const key = `${radius.toFixed(1)}|${segments}|${rings}`
  if (!_domes.has(key)) {
    _domes.set(key, new THREE.SphereGeometry(radius, segments, rings, 0, Math.PI * 2, 0, Math.PI / 2))
    capCache(_domes, 40)
  }
  return _domes.get(key)
}

// Gable roof (ridge running along Z) for the low-rise houses.
const _gables = new Map()
export function gableRoofGeometry(w, h, d) {
  const key = `${w.toFixed(1)}|${h.toFixed(1)}|${d.toFixed(1)}`
  if (_gables.has(key)) return _gables.get(key)
  const hw = w / 2
  const hd = d / 2
  const verts = [
    -hw, 0, -hd, hw, 0, -hd, 0, h, -hd,
    -hw, 0, hd, hw, 0, hd, 0, h, hd,
  ]
  const idx = [
    0, 2, 1,          // rear gable
    3, 4, 5,          // front gable
    0, 3, 5, 0, 5, 2, // left slope
    1, 2, 5, 1, 5, 4, // right slope
    0, 1, 4, 0, 4, 3, // underside
  ]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  // UVs so the roof can use the tiled shingle material in BuildingExtras.
  projectFlatUVs(geometry, 3)
  _gables.set(key, geometry)
  capCache(_gables, 60)
  return geometry
}

const _caps = new Map()
export function roofCapGeometry(radius, segments = 20) {
  const key = `${radius.toFixed(1)}|${segments}`
  if (!_caps.has(key)) {
    const geometry = new THREE.CircleGeometry(radius, segments)
    geometry.rotateX(-Math.PI / 2)
    _caps.set(key, geometry)
    capCache(_caps, 40)
  }
  return _caps.get(key)
}

export const ROAD_TILE = 18
export const ROAD_THICKNESS = 0.16

// Road strip box with markings running along its length. `axis` is the world
// axis the road runs along ('x' or 'z'); markings are baked into the top face
// UVs so all avenues can share one material.
export function roadGeometry(length, width, axis = 'x') {
  const geometry = axis === 'x'
    ? new THREE.BoxGeometry(length, ROAD_THICKNESS, width)
    : new THREE.BoxGeometry(width, ROAD_THICKNESS, length)
  const pos = geometry.attributes.position
  const nor = geometry.attributes.normal
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(nor.getY(i)) > 0.9) {
      const u = axis === 'x' ? pos.getX(i) : pos.getZ(i)
      const v = axis === 'x' ? pos.getZ(i) : pos.getX(i)
      uv[i * 2] = u / ROAD_TILE
      uv[i * 2 + 1] = v / ROAD_TILE + 0.5
    } else {
      uv[i * 2] = 0.03
      uv[i * 2 + 1] = 0.03
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geometry
}
