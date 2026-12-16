import { Suspense, memo, useRef, useMemo, useLayoutEffect, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { gameRef } from './gameRef.js'
import { useGameStore } from '../store.js'
import { upgradeModelMaterials, useQualityTier } from './quality.js'
import { raidApproachPoint, avoidCityBuildings, keepDragonClear, wallEscapeDirection, pickRoamWaypoint } from './dragonRouting.js'
import { applyKnockback, DRAGON_KNOCK, setKnockback } from './knockback.js'
import ModelAssetBoundary from './ModelAssetBoundary.jsx'
import { createFlightRig, wingLift } from './dragonFlightRig.js'
import { resolveStagger, chooseIdleMode, raidCooldownAfterRaid, shouldCommitSwoop, SWOOP_BREAK_DISTANCE, HUNT_CHANCE } from './dragonBehaviour.js'
import { dragonPathSpeed } from './dragonFlight.js'
import { advanceFlightPhase } from './flightPhase.js'
import { useDragonModel, getDragonGltf, DRAGON_MODEL_URLS } from './dragonAssets.js'
import brownDragonModelUrl from '../../models/mountain_dragon.glb?url'
import greenDragonModelUrl from '../../models/black_dragon_with_idle_animation.glb?url'

function normalizedName(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '')
}

const preparedDragonCache = new Map()
// Deep-cloning a ~480-mesh GLB on every spawn caused visible long-task hitches.
// Recycle clones instead: the pool warms up over the first wave, then spawns
// become essentially free.
const dragonModelPool = new Map()
const inUseDragonModels = new Set()
const DRAGON_POOL_LIMIT = 16

function acquireDragonModel(key, prototype) {
  let pool = dragonModelPool.get(key)
  if (!pool) { pool = []; dragonModelPool.set(key, pool) }
  // Never hand out an object another dragon still owns. Reparenting a shared
  // Object3D makes the previous dragon vanish from the scene.
  let model = null
  while (pool.length) {
    const candidate = pool.pop()
    if (!inUseDragonModels.has(candidate)) { model = candidate; break }
  }
  if (!model) model = cloneSkeleton(prototype)
  inUseDragonModels.add(model)
  if (model.parent) model.parent.remove(model)
  model.visible = true
  restoreDragonPose(model, prototype)
  return model
}

function releaseDragonModel(key, model) {
  if (!inUseDragonModels.delete(model)) return // already released
  if (model.parent) model.parent.remove(model)
  const pool = dragonModelPool.get(key) || []
  if (pool.length < DRAGON_POOL_LIMIT) pool.push(model)
  dragonModelPool.set(key, pool)
}

// Called by the hangar asset preload. One clone per idle slice keeps the main
// thread responsive while filling the pool before the first sortie.
export function prewarmDragonModels() {
  const variants = [
    { url: DRAGON_MODEL_URLS.brown, isGreen: false, key: `${DRAGON_MODEL_URLS.brown}:b` },
    { url: DRAGON_MODEL_URLS.green, isGreen: true, key: `${DRAGON_MODEL_URLS.green}:g` },
  ]
  const queue = []
  for (const v of variants) {
    const gltf = getDragonGltf(v.url)
    if (!gltf) continue
    const prototype = prepareDragonPrototype(gltf.scene, v.isGreen)
    for (let i = 0; i < 8; i++) queue.push({ key: v.key, prototype })
  }
  const step = () => {
    const job = queue.shift()
    if (!job) return
    const pool = dragonModelPool.get(job.key) || []
    if (pool.length < DRAGON_POOL_LIMIT) {
      pool.push(cloneSkeleton(job.prototype))
      dragonModelPool.set(job.key, pool)
    }
    const idle = window.requestIdleCallback
    if (idle) idle(step, { timeout: 50 })
    else setTimeout(step, 0)
  }
  step()
}

function prepareDragonPrototype(scene, isGreen) {
  const key = `${scene.uuid}:${isGreen ? 'g' : 'b'}`
  if (preparedDragonCache.has(key)) return preparedDragonCache.get(key)

  const prototype = cloneSkeleton(scene)
  prototype.traverse((child) => {
    if (isGreen && child.name === 'Plane') {
      child.visible = false
      return
    }
    if (!child.isMesh) return
    // Shadow policy is applied per instance by LoadedDragon; leaving these off
    // on the prototype avoids ~480 shadow casters in the shadow pass.
    child.castShadow = false
    child.receiveShadow = false
    // Clone materials once on the prototype so per-instance clones inherit ready-to-use materials.
    if (Array.isArray(child.material)) child.material = child.material.map((material) => material?.clone?.() || material)
    else if (child.material) child.material = child.material.clone()
    if (isGreen && child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material]
      materials.forEach((material) => {
        if (!material) return
        if (material.color) material.color.set('#a8dc78')
        if ('metalness' in material) material.metalness = Math.min(material.metalness, 0.25)
        if ('roughness' in material) material.roughness = Math.max(material.roughness, 0.65)
      })
    }
  })

  // Apply imported-material normalization once per prototype (instances clone from this).
  upgradeModelMaterials(prototype, { envMapIntensity: 1.1, roughnessFloor: 0.3 })

  prototype.updateWorldMatrix(true, true)
  const bounds = new THREE.Box3().setFromObject(prototype)
  const size = bounds.getSize(new THREE.Vector3())
  const center = bounds.getCenter(new THREE.Vector3())
  const maxDimension = Math.max(size.x, size.y, size.z)
  if (Number.isFinite(maxDimension) && maxDimension > 0) {
    const normalizationScale = 14 / maxDimension
    prototype.scale.setScalar(normalizationScale)
    let anchor = null
    prototype.traverse((child) => {
      if (!anchor && normalizedName(child.name).includes('pelvis')) anchor = child
    })
    prototype.updateWorldMatrix(true, true)
    const anchorPosition = anchor ? anchor.getWorldPosition(new THREE.Vector3()) : center
    prototype.position.copy(anchorPosition).negate()
  }

  // Remember the bind pose so a recycled clone cannot hand its twisted last
  // frame to the next dragon as the rig's "rest" pose.
  const bindPose = new Map()
  prototype.traverse((o) => {
    if (o.isBone && o.name && !bindPose.has(o.name)) bindPose.set(o.name, o.quaternion.clone())
  })
  prototype.userData.bindPose = bindPose
  preparedDragonCache.set(key, prototype)
  return prototype
}

function restoreDragonPose(model, prototype) {
  const bindPose = prototype?.userData?.bindPose
  if (bindPose) {
    model.traverse((o) => {
      if (!o.isBone) return
      const rest = bindPose.get(o.name)
      if (rest) o.quaternion.copy(rest)
    })
  }
  model.traverse((o) => {
    if (!o.isMesh) return
    const materials = Array.isArray(o.material) ? o.material : [o.material]
    for (const material of materials) {
      if (material?.emissive) material.emissiveIntensity = 0.025
    }
  })
}

function LoadedDragon({ data, modelUrl, isGreen }) {
  // The dragon is ALWAYS the imported GLB. The models are downloaded and
  // parsed up-front (see dragonAssets.js) and the mission launch is gated on
  // them being ready, so this never suspends for long - and never falls back
  // to a placeholder dragon.
  const gltf = useDragonModel(modelUrl)
  const poolKey = `${modelUrl}:${isGreen ? 'g' : 'b'}`
  const model = useMemo(() => {
    const prototype = prepareDragonPrototype(gltf.scene, isGreen)
    return acquireDragonModel(poolKey, prototype)
  }, [gltf.scene, isGreen, poolKey])
  const releaseTimer = useRef(null)
  useEffect(() => {
    // StrictMode and mission restarts run cleanup then immediately remount.
    // Defer the release by a tick so a remount can cancel it — otherwise the
    // same model is returned to the pool while still in use.
    if (releaseTimer.current) { clearTimeout(releaseTimer.current); releaseTimer.current = null }
    return () => {
      releaseTimer.current = setTimeout(() => {
        releaseTimer.current = null
        releaseDragonModel(poolKey, model)
      }, 0)
    }
  }, [poolKey, model])

  // Shadow policy: low/medium get no dragon shadows at all. Even on high only
  // the two skinned body meshes cast — the old code cast from every one of the
  // ~480 submeshes, doubling draw calls in the shadow pass.
  const tier = useQualityTier()
  useLayoutEffect(() => {
    const cast = tier.shadowMap >= 2048
    model.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = cast && !!o.isSkinnedMesh
      o.receiveShadow = false
      // The GLB's bind-pose bounds do not track the procedural wing/tail rig.
      // Without this, animated dragons can be frustum-culled while on screen.
      o.frustumCulled = false
    })
  }, [model, tier.shadowMap])

  // Procedural flight rig on the imported skeleton.
  //
  // The bundled GLB clips are ground-locomation takes (mountain_dragon's
  // "Take 001" is a 96s walk cycle with 262 tracks / 688k keyframes, and the
  // black dragon's "Scene" clip has 708 tracks). Playing them made the dragons
  // look like they were crawling through the air and cost hundreds of track
  // evaluations per dragon per frame. The rig animates the same skeleton with
  // an authored wing stroke instead, so it is both cheaper and reads as flight.
  const flightRig = useMemo(
    () => createFlightRig(model, isGreen ? 'green' : 'brown'),
    [model, isGreen],
  )

  const modelRef = useRef()

  return <AnimatedDragon data={data} model={model} modelRef={modelRef} flightRig={flightRig} />
}

const smooth01 = (t) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u) }
// Eased in, eased out over the 1.15 s dodge so steering and bank start and end
// together instead of popping on the first frame.
function dodgeEnvelope(timer) {
  const u = 1 - Math.min(1, timer / 1.15)
  return smooth01(u / 0.18) * smooth01((1 - u) / 0.3)
}

const _dir = new THREE.Vector3()
const _look = new THREE.Vector3()
const _target = new THREE.Vector3()
const _turnVector = new THREE.Vector3()
const _turnAxis = new THREE.Vector3()
const _orientation = new THREE.Object3D()
const _localX = new THREE.Vector3(1, 0, 0)
const _localZ = new THREE.Vector3(0, 0, 1)
const _roll = new THREE.Quaternion()
const _pitch = new THREE.Quaternion()
const _turnRotation = new THREE.Quaternion()
const _separation = new THREE.Vector3()
const _contact = new THREE.Vector3()
const _mouthOffset = new THREE.Vector3(0, 1, -3)
const _mouthPosition = new THREE.Vector3()
const _fireVelocity = new THREE.Vector3()
const _leadPosition = new THREE.Vector3()
const BODY_SCALE_RADII = [0.46, 0.52, 0.59, 0.64, 0.67, 0.68, 0.66, 0.63, 0.6, 0.56, 0.51, 0.45]
const BODY_SCALE_HEIGHTS = [0.42, 0.47, 0.53, 0.57, 0.6, 0.61, 0.6, 0.57, 0.54, 0.5, 0.46, 0.4]
// Wing-beat effort per flight state.
// flapSpeed is in radians/second of wing phase, so one full up+down stroke
// takes 2*PI / flapSpeed seconds.
//
// 'stagger' is the HIT reaction: a dragon that takes a hit should falter, not
// beat its wings frantically. It uses a slower, lower-amplitude, head-down beat
// so the hit reads as a stagger rather than a burst of speed.
const MODE_TARGETS = {
  cruise: { flapSpeed: 2.65, flapAmp: 0.78, headPitch: 0 },
  hunt: { flapSpeed: 3.05, flapAmp: 0.9, headPitch: -0.08 },
  raid: { flapSpeed: 2.25, flapAmp: 0.72, headPitch: -0.2 },
  break: { flapSpeed: 3.2, flapAmp: 0.95, headPitch: 0.08 },
  swoop: { flapSpeed: 3.25, flapAmp: 0.92, headPitch: 0.14 },
  stagger: { flapSpeed: 1.55, flapAmp: 0.42, headPitch: 0.34 },
}

// The imported GLB dragons are large, heavy creatures: they beat their wings
// far more slowly and deliberately than the light procedural dragon. This
// scales the wing phase for the GLB rig only (the procedural path is
// unaffected), turning a ~2.4s stroke into a ~3.8s one.
const GLB_FLAP_SCALE = 0.62

const BREATH = { nightfury: '#a855f7', zipple: '#22c55e', trihead: '#fb923c', nadder: '#f97316', gronckle: '#f97316', nightmare: '#ef4444' }

function pickWaypoint() {
  // Free-roam across the whole arena in the sky, centred on the city district
  // (which sits on a different side of the island for every mission).
  const c = gameRef.cityCenter
  const cx = c ? c.x : 0, cz = c ? c.z : 0
  // Cruise above the (now taller) core roofs; building steering still applies
  // to the rare supertall, but dragons should not be aimed at street level.
  return new THREE.Vector3(cx + (Math.random() - 0.5) * 900, 165 + Math.random() * 75, cz + (Math.random() - 0.5) * 900)
}

function pickRaidExitWaypoint(data, building) {
  const outward = new THREE.Vector3(data.pos.x - building.x, 0, data.pos.z - building.z)
  if (outward.lengthSq() < 0.001) outward.set(data.heading?.x || 0, 0, data.heading?.z || -1)
  outward.normalize()
  // Far enough out that the dragon actually leaves the core before turning
  // back, instead of orbiting the rooftop it just set alight.
  const distance = 150 + Math.random() * 110
  return new THREE.Vector3(
    building.x + outward.x * distance,
    Math.max(data.pos.y + 35, building.h + 65),
    building.z + outward.z * distance,
  )
}

// One ignition path for both the raid arrival and the fire stream, so the
// endless 'firestorm' spread can never be bypassed by one of the two sites.
function igniteBuilding(data, building) {
  const b = building
  if (!b || b.rubble || b.burning) return
  b.burning = true; b.burnTimer = 12; b.burnMax = 12; b.igniterId = data.id
  // Firestorm waves spread each ignition to the nearest untouched neighbour,
  // so saving one rooftop is no longer the whole answer.
  if (gameRef.endlessMod !== 'firestorm') return
  let nearest = null
  let nearestDistSq = 70 * 70
  for (const other of gameRef.buildings) {
    if (other === b || other.rubble || other.burning) continue
    const dx = other.x - b.x, dz = other.z - b.z
    const dSq = dx * dx + dz * dz
    if (dSq < nearestDistSq) { nearestDistSq = dSq; nearest = other }
  }
  if (nearest) {
    nearest.burning = true; nearest.burnTimer = 9; nearest.burnMax = 9; nearest.igniterId = data.id
  }
}



function AnimatedDragon({ data, model = null, modelRef = null, flightRig = null }) {
  const group = useRef()
  const barRef = useRef()
  const modelMaterials = useRef([])
  const modelFlashState = useRef(false)
  const blend = useRef({ flapSpeed: 2, flapAmp: 0.45, headPitch: 0, speed: 1, bank: 0 })
  const rigAcc = useRef(0)
  const rigWarm = useRef(false)
  const prevDir = useRef(new THREE.Vector3(0, 0, -1))
  if (!data.waypoint) data.waypoint = pickWaypoint()
  if (!data.mode) data.mode = 'cruise'
  if (data.fireTimer === undefined) data.fireTimer = 2 + Math.random() * 3
  if (data.modeTimer === undefined) data.modeTimer = 4 + Math.random() * 5
  if (data.flapPhase === undefined) data.flapPhase = 0

  useLayoutEffect(() => {
    if (!model) return undefined

    model.traverse((child) => {
      if (child.isMesh && child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        for (const material of materials) {
          if (material.emissive) material.emissiveIntensity = 0.025
          modelMaterials.current.push(material)
        }
      }
    })
    return () => {
      modelMaterials.current = []
    }
  }, [model])

  useFrame((state, dt) => {
    const g = group.current
    if (!g) return
    const store = useGameStore.getState()
    if (store.paused) return
    const clampedDt = Math.min(dt, 0.05)
    let speedMul = 1
    if (data.isBoss) {
      const pct = data.health / data.maxHealth
      // Combat phase is kept separate from the immutable wing-stroke offset.
      data.combatPhase = pct > 0.66 ? 1 : pct > 0.33 ? 2 : 3
      speedMul = data.combatPhase === 1 ? 1 : data.combatPhase === 2 ? 1.3 : 1.6
      gameRef.bossPhase = data.combatPhase
    }

    // A raid target stays valid while the dragon flinches, so the flinch can
    // never cancel an ongoing attack.
    const hasRaidTarget = !!data.targetBuilding && !data.targetBuilding.rubble && !data.targetBuilding.burning

    // --- Hit reaction (stagger) -------------------------------------------
    // The stagger runs on its own timer (never the raid timer) and draws from a
    // per-burst budget, so continuous fire cannot stun-lock the dragon.
    if (data.mode === 'stagger') {
      data.staggerTimer = (data.staggerTimer || 0) - clampedDt
      if (data.staggerTimer <= 0) {
        data.mode = resolveStagger(data, hasRaidTarget)
        if (data.mode === 'cruise') {
          data.targetBuilding = null
          data.waypoint = pickWaypoint()
          data.modeTimer = 1
        } else {
          data.modeTimer = Math.max(data.modeTimer || 0, 0.5)
        }
      }
    } else {
      // The stagger budget recovers while the dragon flies normally.
      data.staggerUsed = Math.max(0, (data.staggerUsed || 0) - clampedDt)
    }

    // Post-raid cooldown: a dragon that just burned a building roams the outer
    // ring for a while before it may raid again. Bosses stay aggressive.
    data.raidCooldown = Math.max(0, (data.raidCooldown || 0) - clampedDt)

    const activeRaidTarget = data.mode === 'raid' && hasRaidTarget
    if (data.mode === 'raid' && !activeRaidTarget) data.modeTimer = 0
    if (data.mode !== 'stagger') {
      data.modeTimer -= clampedDt
      if (data.modeTimer <= 0) {
        if (activeRaidTarget) {
          data.modeTimer = 12
        } else {
          const candidates = gameRef.buildings.filter((building) => !building.rubble && !building.burning)
          // Fire-pressure cap: limit how many dragons may be raiding/igniting
          // at once. Distance alone only delays the burn plateau; this keeps
          // mature fires below the drain cap during large waves.
          let burningCount = 0
          let raiderCount = 0
          let hunterCount = 0
          for (const b of gameRef.buildings) if (b.burning && !b.rubble) burningCount++
          for (const other of gameRef.dragons) {
            if (other !== data && other.mode === 'raid') raiderCount++
            if (other.mode === 'hunt') hunterCount++
          }
          const raidReady = data.isBoss || data.raidCooldown <= 0
          // Endless 'raid-surge' waves allow one extra simultaneous raider.
          const raidLimit = gameRef.endlessMod === 'raid-surge' ? 4 : 3
          if (raidReady && candidates.length && burningCount < 2 && raiderCount < raidLimit) {
            data.mode = 'raid'
            data.targetBuilding = candidates[Math.floor(Math.random() * candidates.length)]
            data.waypoint = raidApproachPoint(data.pos, data.targetBuilding, data.heading)
            data.modeTimer = 12
          } else {
            const idle = chooseIdleMode({
              isBoss: !!data.isBoss,
              planeDistance: data.pos.distanceTo(gameRef.planePos),
              // Keep at least one dragon on city duty, so a small wave cannot
              // turn into a full pack chasing the plane.
              canHunt: hunterCount < gameRef.dragons.length - 1,
              // 'hunt-pack' waves make the chase the default, not the exception.
              huntChance: gameRef.endlessMod === 'hunt-pack' ? 0.8 : HUNT_CHANCE,
            })
            data.targetBuilding = null
            if (idle === 'hunt') {
              data.mode = 'hunt'
              data.modeTimer = 5 + Math.random() * 3
              data.fireTimer = 0.5
              data.huntTime = 0
            } else {
              data.mode = 'cruise'
              data.waypoint = pickRoamWaypoint(gameRef.cityCenter)
              data.modeTimer = 5
            }
          }
        }
      }
    }

    if (data.mode === 'hunt') {
      data.huntTime = (data.huntTime || 0) + clampedDt
      _target.copy(gameRef.planePos).addScaledVector(gameRef.forward, 45)
      const planeDistance = data.pos.distanceTo(gameRef.planePos)
      if (planeDistance < SWOOP_BREAK_DISTANCE) {
        data.mode = 'break'; data.modeTimer = 2.5; data.waypoint = pickRoamWaypoint(gameRef.cityCenter); data.fireTimer = 0
      } else if (shouldCommitSwoop({ mode: data.mode, huntTime: data.huntTime, planeDistance })) {
        // Close chase for a few seconds -> commit to an attack run.
        data.mode = 'swoop'
        data.modeTimer = 3.2
        data.fireTimer = 0.2
      }
    } else if (data.mode === 'swoop') {
      // Committed attack run: chase the aircraft itself, volley at close range,
      // then peel away so the pass can be dodged and punished.
      _target.copy(gameRef.planePos)
      if (data.pos.distanceTo(_target) < SWOOP_BREAK_DISTANCE) {
        data.mode = 'break'
        data.modeTimer = 3.5
        data.waypoint = pickRoamWaypoint(gameRef.cityCenter)
        data.fireTimer = 0
      }
    } else if (data.mode === 'raid' && data.targetBuilding && !data.targetBuilding.rubble) {
      const b = data.targetBuilding
      // Stage beside and above the roof so the dragon never flies through the building.
      _target.copy(data.waypoint || raidApproachPoint(data.pos, b, data.heading))
      if (data.pos.distanceTo(_target) < 26) {
        igniteBuilding(data, b)
        // No re-ignition extension: every fire has a fixed lifespan, so a
        // dragon orbiting a rooftop can no longer create a permanent drain.
        data.mode = 'break'
        data.modeTimer = 6 + Math.random() * 4
        data.waypoint = pickRaidExitWaypoint(data, b)
        data.targetBuilding = null
        // Roam window before the next city run; bosses ignore it.
        data.raidCooldown = data.isBoss ? 0 : raidCooldownAfterRaid()
      }
    } else if (data.mode === 'break' || data.mode === 'stagger') {
      _target.copy(data.waypoint)
    } else {
      _target.copy(data.waypoint)
      if (data.pos.distanceTo(_target) < 25) { data.waypoint = pickWaypoint(); data.modeTimer = Math.min(data.modeTimer, 2) }
    }

    // --- Evasion: dodge incoming lasers + plane course (barrel-roll evade) ---
    data.dodgeTimer = Math.max(0, (data.dodgeTimer || 0) - clampedDt)
    if (data.dodgeTimer <= 0) {
      let threat = false
      let threatX = 0, threatZ = 0
      for (const l of gameRef.lasers) {
        if (l.isRocket) continue
        const dx = data.pos.x - l.pos.x
        const dy = data.pos.y - l.pos.y
        const dz = data.pos.z - l.pos.z
        const distanceSq = dx * dx + dy * dy + dz * dz
        if (distanceSq >= 90 * 90) continue
        const velocitySq = l.velSq || (l.velSq = l.vel.lengthSq())
        const dot = dx * l.vel.x + dy * l.vel.y + dz * l.vel.z
        // Squared form: avoid a sqrt per laser per dragon every frame.
        if (dot > 0 && dot * dot > 0.49 * distanceSq * velocitySq) {
          threat = true; threatX = dx; threatZ = dz; break
        }
      }
      const planeDx = gameRef.planePos.x - data.pos.x
      const planeDy = gameRef.planePos.y - data.pos.y
      const planeDz = gameRef.planePos.z - data.pos.z
      const planeDistanceSq = planeDx * planeDx + planeDy * planeDy + planeDz * planeDz
      const planeDot = planeDx * gameRef.forward.x + planeDy * gameRef.forward.y + planeDz * gameRef.forward.z
      if (planeDistanceSq < 110 * 110 && planeDot < 0 && planeDot * planeDot > 0.49 * planeDistanceSq) {
        threat = true; threatX = planeDx; threatZ = planeDz
      }
      if (threat) {
        data.dodgeTimer = 1.15
        if (!data.dodgeDir) data.dodgeDir = new THREE.Vector3()
        const hx = data.heading?.x || 0, hz = data.heading?.z || 0
        const bx = hz, bz = -hx
        // Roll away from the incoming threat rather than by dragon id parity.
        data.dodgeRoll = (hz * threatX - hx * threatZ) >= 0 ? 1 : -1
        data.dodgeDir.set(bx, 0, bz)
        if (data.dodgeDir.lengthSq() < 0.01) data.dodgeDir.set(1, 0, 0)
        data.dodgeDir.multiplyScalar(data.dodgeRoll).normalize()
      }
    }

    // After a wall contact, fly tangentially along the face and climb above
    // the roof for a short window. An impulse alone made dragons ping-pong
    // back into the same tower while their heading still pointed at it.
    const wallActive = data.wallCd > 0 && data.wallNormal
    if (wallActive) {
      const escape = wallEscapeDirection(data.wallNormal, data.heading, data.wallTop, data.pos.y)
      _dir.set(escape.x, escape.y, escape.z)
    } else {
      _dir.copy(_target).sub(data.pos)
    }
    if (_dir.lengthSq() > 0.01) {
      _dir.normalize()
      if (!wallActive) {
        // Deflect around BOTH skylines before other steering so dragons approach
        // the core over rooftops instead of through core or outer towers.
        // Ignore the dragon's own raid target: otherwise the target tower itself
        // is the tallest "threat" and steering fights the approach waypoint.
        const avoid = avoidCityBuildings(data.pos, _dir, data, gameRef.coreCityGrid, gameRef.farCityGrid, clampedDt, data.targetBuilding)
        if (avoid) _dir.add(avoid).normalize()
      }
      if (data.dodgeTimer > 0 && data.dodgeDir) {
        _dir.addScaledVector(data.dodgeDir, 0.42 * dodgeEnvelope(data.dodgeTimer))
      }
      for (const other of gameRef.dragons) {
        if (other === data) continue
        const dSq = data.pos.distanceToSquared(other.pos)
        if (dSq > 0.0001 && dSq < 24 * 24) {
          const d = Math.sqrt(dSq)
          _separation.subVectors(data.pos, other.pos).multiplyScalar((24 - d) / (24 * d) * 0.2)
          _dir.add(_separation)
        }
      }
      _dir.normalize()
      if (!data.heading) data.heading = _dir.clone()
      const maxTurn = (data.mode === 'hunt' ? 2.2 : 1.6) * clampedDt
      const turnAngle = data.heading.angleTo(_dir)
      if (turnAngle > 0.0001) {
        _turnAxis.crossVectors(data.heading, _dir)
        if (_turnAxis.lengthSq() < 0.000001) {
          _turnAxis.set(0, 1, 0)
          if (Math.abs(data.heading.y) > 0.95) _turnAxis.set(1, 0, 0)
          _turnAxis.crossVectors(data.heading, _turnAxis)
        }
        _turnAxis.normalize()
        _turnRotation.setFromAxisAngle(_turnAxis, Math.min(turnAngle, maxTurn))
        data.heading.applyQuaternion(_turnRotation).normalize()
      }
      // Smooth speed instead of a step at 60 m / on hit. The damped state is
      // persistent so a mode or distance change never reads as a teleport.
      const distSq = _target.distanceToSquared(data.pos)
      const diveTarget = THREE.MathUtils.lerp(1, 1.5, THREE.MathUtils.smoothstep(distSq, 45 * 45, 75 * 75))
      const speedTarget = diveTarget * (data.mode === 'stagger' ? 0.68 : 1)
      blend.current.speed = THREE.MathUtils.damp(blend.current.speed, speedTarget, 6, clampedDt)
      const mps = dragonPathSpeed({ speed: data.speed, mode: data.mode, speedMul, blendSpeed: blend.current.speed })
      data.pos.addScaledVector(data.heading, mps * clampedDt)
    }

    // Knockback and masonry clearance are unconditional: a dragon with no
    // active waypoint (stagger, dodge settle) still has to bounce off walls.
    if (!data.knockVel) data.knockVel = new THREE.Vector3()
    applyKnockback(data.pos, data.knockVel, clampedDt, DRAGON_KNOCK)
    data.knockCd = Math.max(0, (data.knockCd || 0) - clampedDt)
    // Hard guarantee after integration; the returned normal becomes a short
    // decaying impulse so the dragon bounces away instead of sticking to the
    // wall while its heading slowly catches up.
    const contact = keepDragonClear(data.pos, gameRef.coreCityGrid, gameRef.farCityGrid)
    data.wallCd = Math.max(0, (data.wallCd || 0) - clampedDt)
    if (contact) {
      if (data.knockCd <= 0) {
        _contact.set(contact.x, DRAGON_KNOCK.lift, contact.z)
        setKnockback(data.knockVel, _contact.x, _contact.y, _contact.z, DRAGON_KNOCK.speed)
        data.knockCd = 0.35
      }
      // Pick a stable side of the wall so consecutive hits keep sliding the
      // same way instead of alternating back into the building.
      if (data.wallCd <= 0) {
        const normal = { x: contact.x, z: contact.z }
        const escape = wallEscapeDirection(normal, data.heading, contact.top, data.pos.y)
        data.wallSide = escape.side
        data.wallNormal = normal
        data.wallTop = contact.top
        data.wallCd = 1.3
        if (!data.heading) data.heading = new THREE.Vector3()
        data.heading.set(escape.x, Math.max(0.5, escape.y), escape.z).normalize()
      }
    } else if (data.wallCd <= 0) {
      data.wallNormal = null
    }
    // Broad, deliberate power strokes: flight states change effort, not erratic flap speed.
    const t = MODE_TARGETS[data.mode] || MODE_TARGETS.cruise
    const b = blend.current
    b.flapSpeed = THREE.MathUtils.damp(b.flapSpeed, t.flapSpeed, 1.5, clampedDt)
    b.flapAmp = THREE.MathUtils.damp(b.flapAmp, t.flapAmp, 1.8, clampedDt)
    b.headPitch = THREE.MathUtils.damp(b.headPitch, t.headPitch, 1.8, clampedDt)

    // Integrate the wing phase from the *current* rate. Multiplying absolute
    // elapsed time by a damped flapSpeed used to shift the phase whenever the
    // dragon changed flight state, which made the wings snap mid-stroke.
    const variantRate = data.isBoss ? 0.82 : data.variant === 'drake' ? 0.9 : 1
    const flapRate = b.flapSpeed * GLB_FLAP_SCALE * variantRate
    data.flapPhase = advanceFlightPhase(data.flapPhase, flapRate, clampedDt)
    const strokePhase = data.flapPhase + (data.wingOffset ?? 0)

    // A climbing dragon raises its nose and a diving one lowers it, so the
    // body follows the flight path instead of only yawing toward it.
    const climbRate = (data.pos.y - (data.prevY ?? data.pos.y)) / Math.max(clampedDt, 0.001)
    data.prevY = data.pos.y
    const climbPitch = THREE.MathUtils.clamp(climbRate * 0.0022, -0.22, 0.22)

    g.position.copy(data.pos)
    // Keep the health bar readable at range without letting it dominate the dragon.
    if (barRef.current) {
      barRef.current.scale.setScalar(THREE.MathUtils.clamp(state.camera.position.distanceTo(data.pos) / 120, 1, 2.2))
    }
    // Same eased lift curve as the wing bones: no more body/wing desync.
    g.position.y += wingLift(strokePhase, 1) * (data.isBoss ? 0.9 : 0.48)
    const recoil = data.flash > 0 ? Math.sin(data.flash * 12) * data.flash * 0.035 : 0
    g.scale.setScalar((data.scale || 1) * (1 + recoil))
    const heading = data.heading || _dir.set(0, 0, -1)
    // The dragon mesh faces local -Z, while Object3D.lookAt aligns local +Z.
    _look.copy(g.position).sub(heading)
    _orientation.position.copy(g.position)
    _orientation.lookAt(_look)
    const signedTurnRate = _turnVector.crossVectors(prevDir.current, heading).y / Math.max(clampedDt, 0.001)
    const dodgeBank = data.dodgeTimer > 0
      ? (data.dodgeRoll || 1) * dodgeEnvelope(data.dodgeTimer) * 0.22 : 0
    const flapRoll = wingLift(strokePhase, 1) * 0.018
    const bankTarget = THREE.MathUtils.clamp(
      -signedTurnRate * 0.28 + dodgeBank + recoil + flapRoll, -0.48, 0.48,
    )
    // Filter the bank target as well as the final quaternion; otherwise turns
    // and dodges pop even though the orientation itself is slerped.
    b.bank = THREE.MathUtils.damp(b.bank, bankTarget, 8, clampedDt)
    _roll.setFromAxisAngle(_localZ, b.bank)
    _pitch.setFromAxisAngle(_localX, b.headPitch * 0.22 + climbPitch)
    _orientation.quaternion.multiply(_roll).multiply(_pitch)
    g.quaternion.slerp(_orientation.quaternion, 1 - Math.exp(-5.5 * clampedDt))

    data.fireTimer -= clampedDt
    const diff = store.difficulty
    const fireRateMul = diff === 'Ace' ? 1.6 : diff === 'Rookie' ? 0.5 : 1.0
    const distToPlayer = data.pos.distanceTo(gameRef.planePos)
    // A committed swoop keeps shooting even through the close pass; cruising
    // dragons only open fire inside 300 m.
    if (data.fireTimer <= 0 && (distToPlayer < 300 || data.mode === 'swoop')) {
      data.fireTimer = (data.mode === 'swoop' ? 0.8 : data.isBoss && data.combatPhase === 3 ? 0.9 : 2.2) / fireRateMul
      const vel = _leadPosition.copy(gameRef.planePos).addScaledVector(gameRef.forward, 30)
        .sub(data.pos).normalize().multiplyScalar(55).clone()
      const bc = data.breathColor || BREATH[data.variant] || '#ff6600'
      const mouth = _mouthPosition.copy(_mouthOffset).applyQuaternion(g.quaternion).add(data.pos).clone()
      gameRef.fireballs.push({ id: gameRef.nextId++, sourceId: data.id, pos: mouth, vel, life: 6, hostile: true, color: bc, big: true })
      gameRef.fireballVersion += 1
      // Multi-head types fire extra volleys
      const extraHeads = data.variant === 'zipple' ? 1 : data.variant === 'trihead' ? 2 : 0
      if ((data.isBoss && data.combatPhase >= 2) || extraHeads) {
        for (let i = 0; i < 2 + extraHeads; i++) {
          const v = vel.clone(); v.x += (Math.random() - 0.5) * 12; v.y += (Math.random() - 0.5) * 8
          gameRef.fireballs.push({ id: gameRef.nextId++, sourceId: data.id, pos: data.pos.clone(), vel: v, life: 6, hostile: true, color: bc, big: true })
        }
        gameRef.fireballVersion += 1
      }
    }

    // The rig derives every bone angle from this single integrated phase, so
    // wings, membrane fingers, tail and neck stay locked together and never
    // jump when the flight state changes.
    if (flightRig) {
      // Bone matrices are expensive (wings, fingers, tail, neck). The body
      // transform still updates every frame; 30 Hz bone updates are visually
      // indistinguishable with the pixel-art presentation and halve that cost.
      rigAcc.current += clampedDt
      if (!rigWarm.current || rigAcc.current >= 1 / 30) {
        // Keep the remainder instead of discarding it, so bone updates stay
        // phase-locked to the body bob over long sessions.
        rigAcc.current -= 1 / 30
        if (!rigWarm.current) rigAcc.current = 0
        rigWarm.current = true
        flightRig.update(strokePhase, b.flapAmp)
      }
    }
    // Gameplay flash feedback on the imported materials.
    const isFlashing = data.flash > 0
    if (modelFlashState.current !== isFlashing) {
      modelFlashState.current = isFlashing
      const intensity = isFlashing ? 1.2 : 0.025
      for (const material of modelMaterials.current) {
        if (material.emissive) material.emissiveIntensity = intensity
      }
    }
    prevDir.current.copy(heading)
    // Raid fire stream: continuous fireballs at the building (destroys city)
    if (data.mode === 'raid' && data.targetBuilding && data.pos.distanceTo(_target) < 60 && Math.random() < clampedDt * 6) {
      const b = data.targetBuilding
      const mouth = _mouthPosition.copy(_mouthOffset).applyQuaternion(g.quaternion).add(data.pos).clone()
      const vel = _fireVelocity.set(b.x - mouth.x, b.h - mouth.y, b.z - mouth.z).normalize().multiplyScalar(48).clone()
      gameRef.fireballs.push({ id: gameRef.nextId++, sourceId: data.id, pos: mouth, vel, life: 4, hostile: true, color: data.breathColor || '#ff6600', big: true })
      gameRef.fireballVersion += 1
      if (data.pos.distanceTo(_target) < 35) igniteBuilding(data, b)
    }
  })

function ProceduralDragonMesh({ data, strokePhase = 0, flash = 0 }) {
  const kind = String(data.variant || 'dragon').toLowerCase()
  const isBoss = data.isBoss

  const colors = useMemo(() => {
    if (isBoss) {
      return { body: data.bodyColor || '#991b1b', dark: data.darkColor || '#450a0a', eye: data.breathColor || '#ff4400', horn: '#e2e8f0' }
    }
    if (kind === 'wyvern') return { body: '#16a34a', dark: '#14532d', eye: '#4ade80', horn: '#cbd5e1' }
    if (kind === 'drake') return { body: '#475569', dark: '#1e293b', eye: '#f97316', horn: '#94a3b8' }
    if (kind === 'nightfury') return { body: '#18181b', dark: '#09090b', eye: '#c084fc', horn: '#71717a' }
    if (kind === 'zipple') return { body: '#0d9488', dark: '#134e4a', eye: '#2dd4bf', horn: '#99f6e4' }
    if (kind === 'trihead') return { body: '#ea580c', dark: '#7c2d12', eye: '#fbbf24', horn: '#fed7aa' }
    return { body: '#b91c1c', dark: '#7f1d1d', eye: '#f97316', horn: '#e2e8f0' }
  }, [kind, isBoss, data.bodyColor, data.darkColor, data.breathColor])

  const wingAngle = Math.sin(strokePhase) * 0.72
  const wingFold = Math.cos(strokePhase) * 0.28
  const tailSwish = Math.sin(strokePhase * 0.7) * 0.35

  const bodyMat = flash > 0 ? (
    <meshBasicMaterial color="#ffffff" />
  ) : (
    <meshStandardMaterial color={colors.body} roughness={0.55} metalness={0.2} />
  )

  const darkMat = flash > 0 ? (
    <meshBasicMaterial color="#ffffff" />
  ) : (
    <meshStandardMaterial color={colors.dark} roughness={0.65} metalness={0.15} />
  )

  const eyeMat = (
    <meshBasicMaterial color={colors.eye} toneMapped={false} />
  )

  const hornMat = (
    <meshStandardMaterial color={colors.horn} roughness={0.4} metalness={0.3} />
  )

  return (
    <group rotation={[0, Math.PI, 0]}>
      {/* Torso & belly */}
      <mesh position={[0, 0, 0]} scale={[1.1, 0.9, 2.4]}>
        <sphereGeometry args={[1, 12, 10]} />
        {bodyMat}
      </mesh>
      {/* Chest plating */}
      <mesh position={[0, -0.22, 0.3]} scale={[0.85, 0.7, 1.8]}>
        <sphereGeometry args={[1, 10, 8]} />
        {darkMat}
      </mesh>

      {/* Neck & Head */}
      <group position={[0, 0.35, 1.8]} rotation={[-0.2, 0, 0]}>
        <mesh position={[0, 0.3, 0.6]} rotation={[0.4, 0, 0]} scale={[0.65, 0.55, 1.2]}>
          <cylinderGeometry args={[0.5, 0.75, 1.4, 8]} />
          {bodyMat}
        </mesh>
        {/* Head */}
        <group position={[0, 0.75, 1.2]}>
          <mesh position={[0, 0.1, 0.3]} scale={[0.68, 0.52, 1.0]}>
            <boxGeometry args={[1, 1, 1]} />
            {bodyMat}
          </mesh>
          <mesh position={[0, -0.02, 0.9]} scale={[0.54, 0.38, 0.9]}>
            <boxGeometry args={[1, 1, 1]} />
            {darkMat}
          </mesh>
          <mesh position={[0, -0.24, 0.8]} scale={[0.46, 0.18, 0.8]}>
            <boxGeometry args={[1, 1, 1]} />
            {darkMat}
          </mesh>
          {/* Horns */}
          <mesh position={[-0.32, 0.42, -0.1]} rotation={[-0.45, -0.2, -0.3]}>
            <coneGeometry args={[0.14, 1.1, 6]} />
            {hornMat}
          </mesh>
          <mesh position={[0.32, 0.42, -0.1]} rotation={[-0.45, 0.2, 0.3]}>
            <coneGeometry args={[0.14, 1.1, 6]} />
            {hornMat}
          </mesh>
          {/* Glowing Eyes */}
          <mesh position={[-0.34, 0.15, 0.5]}>
            <sphereGeometry args={[0.12, 6, 6]} />
            {eyeMat}
          </mesh>
          <mesh position={[0.34, 0.15, 0.5]}>
            <sphereGeometry args={[0.12, 6, 6]} />
            {eyeMat}
          </mesh>
        </group>
      </group>

      {/* Dorsal Spines along spine */}
      {[-0.8, -0.2, 0.4, 1.0].map((z, idx) => (
        <mesh key={idx} position={[0, 0.82, z]} rotation={[-0.25, 0, 0]}>
          <coneGeometry args={[0.12, 0.55 - idx * 0.05, 4]} />
          {hornMat}
        </mesh>
      ))}

      {/* Flapping Wings (Left and Right) */}
      <group position={[-0.8, 0.4, 0.3]} rotation={[0.1, 0, wingAngle]}>
        <mesh position={[-1.2, 0, 0]} rotation={[0, 0, 0.2]}>
          <boxGeometry args={[2.4, 0.22, 0.32]} />
          {darkMat}
        </mesh>
        <group position={[-2.3, 0, 0]} rotation={[0, 0, wingFold]}>
          <mesh position={[-1.4, 0, -0.2]}>
            <boxGeometry args={[2.8, 0.16, 0.24]} />
            {darkMat}
          </mesh>
          <mesh position={[-1.2, -0.02, -1.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3.2, 2.4]} />
            <meshStandardMaterial color={colors.dark} roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>

      <group position={[0.8, 0.4, 0.3]} rotation={[0.1, 0, -wingAngle]}>
        <mesh position={[1.2, 0, 0]} rotation={[0, 0, -0.2]}>
          <boxGeometry args={[2.4, 0.22, 0.32]} />
          {darkMat}
        </mesh>
        <group position={[2.3, 0, 0]} rotation={[0, 0, -wingFold]}>
          <mesh position={[1.4, 0, -0.2]}>
            <boxGeometry args={[2.8, 0.16, 0.24]} />
            {darkMat}
          </mesh>
          <mesh position={[1.2, -0.02, -1.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3.2, 2.4]} />
            <meshStandardMaterial color={colors.dark} roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>

      {/* Swishing Tail */}
      <group position={[0, 0.1, -1.8]} rotation={[0, tailSwish, 0]}>
        <mesh position={[0, 0, -1.0]} scale={[0.55, 0.5, 2.0]}>
          <cylinderGeometry args={[0.3, 0.6, 1, 8]} />
          {bodyMat}
        </mesh>
        <group position={[0, 0, -2.0]} rotation={[0, tailSwish * 1.3, 0]}>
          <mesh position={[0, 0, -1.0]} scale={[0.32, 0.3, 2.0]}>
            <cylinderGeometry args={[0.12, 0.3, 1, 6]} />
            {bodyMat}
          </mesh>
          <mesh position={[0, 0.1, -2.0]} rotation={[0, 0, 0]} scale={[0.1, 0.8, 1.2]}>
            <boxGeometry args={[1, 1, 1]} />
            {darkMat}
          </mesh>
        </group>
      </group>

      {/* Tucked rear legs */}
      <mesh position={[-0.55, -0.4, -0.8]} rotation={[0.6, 0, -0.2]} scale={[0.35, 0.8, 0.35]}>
        <boxGeometry args={[1, 1, 1]} />
        {darkMat}
      </mesh>
      <mesh position={[0.55, -0.4, -0.8]} rotation={[0.6, 0, 0.2]} scale={[0.35, 0.8, 0.35]}>
        <boxGeometry args={[1, 1, 1]} />
        {darkMat}
      </mesh>
    </group>
  )
}

  const s = data.scale || 1

  return (
    <group ref={group} scale={s}>
      {model ? (
        <group rotation={[0, Math.PI, 0]}>
          <primitive ref={modelRef} object={model} dispose={null} />
        </group>
      ) : (
        <ProceduralDragonMesh data={data} strokePhase={data.flapPhase || 0} flash={data.flash || 0} />
      )}
      {/* Health bar. Sized to stay legible at range; thick enough to survive
          the low-tier half-res render. */}
      <Billboard position={[0, 2.6, 0]} follow>
        <group ref={barRef}>
          <mesh>
            <planeGeometry args={[3.2, 0.4, 1, 1]} />
            <meshBasicMaterial color="#0b1220" transparent opacity={0.85} depthWrite={false} />
          </mesh>
          <mesh position={[-1.5 + (3.0 * Math.max(0, data.health / data.maxHealth)) / 2, 0, 0.06]}>
            <planeGeometry args={[3.0 * Math.max(0, data.health / data.maxHealth), 0.26, 1, 1]} />
            <meshBasicMaterial color={data.health / data.maxHealth > 0.5 ? '#37d67a' : data.health / data.maxHealth > 0.25 ? '#f59e0b' : '#ef4444'} transparent opacity={0.95} depthWrite={false} />
          </mesh>
        </group>
      </Billboard>
    </group>
  )
}

// The imported GLB is the dragon. Keep an explicit opt-out for A/B comparisons
// (the old `?glb` switch made the GLB the exception instead of the default).
const proceduralOverride = typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).has('procedural')

function DragonImpl({ data, health }) {
  const fallback = <AnimatedDragon data={data} />
  if (proceduralOverride) return fallback

  const kind = String(data.variant || data.type || '').toLowerCase()
  const isGreen = kind.includes('green') || kind === 'wyvern'
  const modelUrl = isGreen ? greenDragonModelUrl : brownDragonModelUrl
  return (
    <ModelAssetBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedDragon data={data} modelUrl={modelUrl} isGreen={isGreen} />
      </Suspense>
    </ModelAssetBoundary>
  )
}

// Laser/burst/fireball state changes re-render Scene several times a second.
// Without this memo every dragon rebuilt its whole subtree on each VFX tick.
// The primitive `health` keeps the bar live while still skipping unrelated
// renders.
export default memo(DragonImpl, (a, b) => (
  a.data === b.data && a.health === b.health && a.data.variant === b.data.variant
))

// Dragon GLBs are downloaded and parsed up-front by src/game/dragonAssets.js
// (preloadDragonAssets), and prepared prototypes are cached after first load
// to reduce per-spawn hitching.
