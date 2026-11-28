import { useRef, useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameRef } from './gameRef.js'
import { useGameStore } from '../store.js'
import { AIRCRAFT } from '../config/aircraft.js'
import { rankPerks } from '../config/pilotRanks.js'
import { mapConfig } from './balance.js'
import { GUN_HEAT } from './weapons.js'
import { pointInAnyBuilding, firstBuildingHitT } from './projectileOcclusion.js'
import { resolvePlaneCollision, pushOutOfBuilding } from './buildingCollision.js'
import { useQualityTier } from './quality.js'
import AircraftRenderer from './AircraftRenderer.jsx'

import { verticalVelocity, visualPitch } from './flightControls.js'

const _forward = new THREE.Vector3()
const _moveForward = new THREE.Vector3()
const _behind = new THREE.Vector3()
const _desiredCam = new THREE.Vector3()
const _lookTarget = new THREE.Vector3()
const _prevPos = new THREE.Vector3()
// Barrel heat glow lerps from dull orange to bright yellow.
const _gunGlowCool = new THREE.Color('#ff6a00')
const _gunGlowHot = new THREE.Color('#ffd27a')

// Control surfaces ease toward their target instead of snapping with the stick,
// which reads as hydraulic actuation rather than rigid geometry.
function dampSurface(ref, axis, target, dt, rate = 9) {
  if (!ref.current) return
  const rotation = ref.current.rotation
  rotation[axis] = THREE.MathUtils.damp(rotation[axis], target, rate, dt)
}

// Collision resolution lives in a pure module so it can be tested against a
// synthetic skyline grid. Core buildings are a small array; the outer skyline
// is queried through its static XZ grid, keeping this O(cell occupancy).
function checkColliders(list, grid, g, store, from = null) {
  const extras = [
    ...(gameRef.landmarkColliders || []),
    ...(gameRef.outerColliders || []),
  ]
  let hit = resolvePlaneCollision(list, grid, g.position, 3, 2, extras)
  // Fast frames / evasive dashes can jump clear through a thin tower. If the
  // endpoint is clear but the swept segment crossed a building, stop at the
  // point of impact instead.
  if (!hit && from) {
    const t = firstBuildingHitT(from, g.position, [...list, ...extras], 3, grid)
    if (t >= 0) {
      g.position.lerpVectors(from, g.position, Math.max(0, t - 0.02))
      hit = resolvePlaneCollision(list, grid, g.position, 3, 2, extras)
      if (!hit) hit = { far: true, b: null }
    }
  }
  if (!hit) return false
  if (hit.b) pushOutOfBuilding(g.position, hit)
  if (gameRef.crashCooldown <= 0) {
    // Skyline strikes are glancing scrapes, not the heavy penalty of hitting a
    // destructible core tower. They still stop the plane going through it.
    const far = hit.far
    gameRef.crashCooldown = far ? 1.5 : 1.2
    gameRef.throttle = Math.max(0.25, gameRef.throttle - (far ? 0.15 : 0.35))
    gameRef.crashFlash = far ? 0.3 : 0.6
    gameRef.shakeTime = far ? 0.25 : 0.4
    const damage = far ? 3 : 6
    store.setPlaneHealth(store.planeHealth - damage)
    if (store.planeHealth - damage <= 0) store.defeat()
  }
  return true
}

export default function Plane() {
  const group = useRef()
  const propRef = useRef()
  const vortexL = useRef()
  const vortexR = useRef()
  const visualRef = useRef()
  const flapL = useRef()
  const flapR = useRef()
  const elevRef = useRef()
  const rudderRef = useRef()
  const gunGlowRef = useRef()
  // One Object3D per visible muzzle, registered by AircraftModel. Scene.jsx
  // uses these sockets so tracers leave the actual gun barrels, not a fixed
  // two-offset approximation.
  const gunMuzzleRefs = useRef([])
  const gunGlowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#ff6a00',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }), [])
  useEffect(() => () => gunGlowMat.dispose(), [gunGlowMat])
  const camTilt = useRef({ roll: 0, pitch: 0 })
  // The hangar camera starts over the city centre. On the first playing frame
  // place the chase camera directly at its follow position instead of lerping
  // through buildings (which produced a black opening frame).
  const cameraSnap = useRef(true)
  const phase = useGameStore((s) => s.phase)
  const paused = useGameStore((s) => s.paused)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const selectedAircraft = useGameStore((s) => s.selectedAircraft)
  const upgrades = useGameStore((s) => s.upgrades)
  const missionId = useGameStore((s) => s.currentMission?.id || 1)
  const pixelArt = useGameStore((s) => s.pixelArt)
  const tier = useQualityTier()
  useEffect(() => {
    gameRef.gunMuzzles = gunMuzzleRefs.current.filter(Boolean)
    return () => { gameRef.gunMuzzles = null }
  }, [selectedAircraft, upgrades.gun, upgrades.armor, upgrades.rocket, upgrades.engine])
  useEffect(() => { if (phase === 'playing') cameraSnap.current = true }, [phase])
  // Warm rim light borrowed from the R3F plane-art reference. Attached to the
  // visual group so it tracks the airframe; off entirely in pixel/low mode.
  const rimIntensity = !pixelArt && tier.postFx ? (tier.shadowMap >= 2048 ? 1.3 : 0.7) : 0
  const ac = AIRCRAFT[selectedAircraft] || AIRCRAFT[0]
  // Every mission places the city on a different side of the island, so the
  // player enters from a different bearing each time.
  const spawn = useMemo(() => mapConfig(missionId).spawn, [missionId])

  useEffect(() => {
    gameRef.planeGroup = group.current
    gameRef.planePos.set(spawn.x, spawn.y, spawn.z)
    gameRef.altitude = Math.round(spawn.y * 12)
    gameRef.airspeed = Math.round(40 * ac.speed * 0.65 * 3.2)
    const store = () => useGameStore.getState()
    const onDown = (e) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyC', 'KeyR'].includes(e.code)) e.preventDefault()
      if (e.code in gameRef.keys) gameRef.keys[e.code] = true
      if (e.code === 'KeyF') gameRef.rocketRequested = true // Skyfang: F = sky rockets
      if (e.code === 'KeyC') store().cycleCamera() // C = camera view
      if (e.code === 'KeyR') gameRef.recenterRequested = true // R = recenter
      if (e.code === 'KeyQ') gameRef.evasiveRequested = -1 // Q = evasive roll left
      if (e.code === 'KeyE') gameRef.evasiveRequested = 1 // E = evasive roll right
    }
    const onUp = (e) => { if (e.code in gameRef.keys) gameRef.keys[e.code] = false }
    const onMouseMove = (e) => {
      gameRef.reticleX = (e.clientX / window.innerWidth) * 2 - 1
      gameRef.reticleY = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    const onMouseDown = (e) => {
      // Fix: don't require CANVAS target (overlays/HUD sit above it).
      // Only ignore clicks on actual UI buttons.
      if (e.target?.closest?.('button')) return
      if (useGameStore.getState().phase !== 'playing') return
      gameRef.mouseControl = true // Skyfang: click once to take control
      if (e.button === 0) gameRef.firing = true // LMB = machine guns
      if (e.button === 2) gameRef.precision = true // RMB = precision aim
    }
    const onMouseUp = (e) => {
      if (e.button === 0) gameRef.firing = false
      if (e.button === 2) gameRef.precision = false
    }
    const onWheel = (e) => {
      if (useGameStore.getState().phase !== 'playing') return
      gameRef.throttle = THREE.MathUtils.clamp(gameRef.throttle + (e.deltaY < 0 ? 0.08 : -0.08), 0.25, 1)
    }
    const onCtx = (e) => { if (useGameStore.getState().phase === 'playing') e.preventDefault() }
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mouseup', onMouseUp)
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('contextmenu', onCtx)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('contextmenu', onCtx)
      if (gameRef.planeGroup === group.current) gameRef.planeGroup = null
    }
  }, [])

  useFrame((state, dt) => {
    const g = group.current
    if (!g) return
    const clampedDt = Math.min(dt, 0.05)
    gameRef.frameMs = dt * 1000

    if (phase !== 'playing' || paused) {
      if (phase !== 'playing') {
        g.position.set(spawn.x, spawn.y, spawn.z)
        g.rotation.set(0, spawn.yaw, 0)
        gameRef.planePos.copy(g.position)
        gameRef.planeQuaternion.copy(g.quaternion)
        gameRef.forward.set(-Math.sin(spawn.yaw), 0, -Math.cos(spawn.yaw))
      }
      return
    }

    const store = useGameStore.getState()
    const engineLvl = store.upgrades.engine
    const k = gameRef.keys
    _prevPos.copy(g.position)

    // Throttle: ↑/↓ + wheel only (W/S is now pitch up/down)
    if (k.ArrowUp) gameRef.throttle = Math.min(1, gameRef.throttle + clampedDt * 0.6)
    if (k.ArrowDown) gameRef.throttle = Math.max(0.25, gameRef.throttle - clampedDt * 0.6)

    // Boost: Shift
    const wantBoost = k.ShiftLeft && gameRef.boost > 1
    gameRef.boosting = wantBoost
    if (wantBoost) gameRef.boost = Math.max(0, gameRef.boost - 32 * clampedDt)
    else {
      const boostBonus = rankPerks(store.xp).boostBonus || 0
      gameRef.boost = Math.min(100, gameRef.boost + (14 + engineLvl * 3) * (1 + boostBonus) * clampedDt)
    }

    // Evasive roll Q/E
    gameRef.evasiveCd -= clampedDt
    if (gameRef.evasiveRequested !== 0 && gameRef.evasiveCd <= 0) {
      gameRef.evasiveTime = 0.55
      gameRef.evasiveCd = 2.5
      gameRef.evasiveDir = gameRef.evasiveRequested
      gameRef.evadeInvuln = 0.8 // brief fireball immunity while dodging
      // Lateral dodge impulse (real movement, not just visual roll)
      _forward.set(0, 0, -1).applyQuaternion(g.quaternion)
      const side = new THREE.Vector3(-_forward.z, 0, _forward.x) // right vector
      g.position.addScaledVector(side, gameRef.evasiveDir * 14)
      g.position.y += 3
    }
    gameRef.evadeInvuln = Math.max(0, (gameRef.evadeInvuln || 0) - clampedDt)
    gameRef.evasiveRequested = 0
    if (gameRef.evasiveTime > 0) {
      gameRef.evasiveTime -= clampedDt
      g.rotation.z += (gameRef.evasiveDir || 1) * 11 * clampedDt
      if (gameRef.evasiveTime <= 0) g.rotation.z = THREE.MathUtils.damp(g.rotation.z, 0, 8, clampedDt) // settle, no snap
    } else {
      // FREE AIM: mouse moves ONLY the reticle — plane never chases it.
      // W/S fly the plane up/down directly. The nose tilt below is cosmetic
      // feedback and is deliberately NOT used for movement, so a climb or
      // descent holds its course while you shoot a dragon beside you.
      const vertical = verticalVelocity(k)
      g.position.y += vertical * clampedDt
      g.rotation.x = THREE.MathUtils.damp(g.rotation.x, visualPitch(vertical), 6, clampedDt)
      if (k.KeyA || k.ArrowLeft) g.rotation.z += 1.9 * clampedDt
      else if (k.KeyD || k.ArrowRight) g.rotation.z -= 1.9 * clampedDt
      else g.rotation.z = THREE.MathUtils.damp(g.rotation.z, 0, 2.5, clampedDt)
      g.rotation.z = THREE.MathUtils.clamp(g.rotation.z, -1.1, 1.1)
    }
    g.rotation.y += g.rotation.z * 1.0 * clampedDt
    g.rotation.x = THREE.MathUtils.clamp(g.rotation.x, -0.75, 0.75)

    // Recenter R: level out, head back to the city
    if (gameRef.recenterRequested) {
      gameRef.recenterRequested = false
      const dx = gameRef.cityCenter.x - g.position.x, dz = gameRef.cityCenter.z - g.position.z
      const targetYaw = Math.atan2(-dx, -dz)
      g.rotation.x = 0; g.rotation.z = 0
      // Shortest-angle damp toward target yaw
      let diff = targetYaw - g.rotation.y
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      g.rotation.y += diff * 0.5
    }

    const precisionMul = gameRef.precision ? 0.55 : 1
    const speed = 40 * ac.speed * (1 + engineLvl * 0.08) * (0.55 + gameRef.throttle * 0.75) * (wantBoost ? 1.8 : 1) * precisionMul
    // Travel follows heading only — visual pitch must not bend the flight path.
    _moveForward.set(-Math.sin(g.rotation.y), 0, -Math.cos(g.rotation.y))
    g.position.addScaledVector(_moveForward, speed * clampedDt)
    // Keep the full-orientation forward for rocket spawn, exhaust and AI "six".
    _forward.set(0, 0, -1).applyQuaternion(g.quaternion)

    // Restriction: hard arena radius 650m around the city - soft warning at
    // 580m, hard clamp at 650m.
    const cx = gameRef.cityCenter.x, cz = gameRef.cityCenter.z
    const horizDist = Math.hypot(g.position.x - cx, g.position.z - cz)
    gameRef.outOfBounds = horizDist > 580
    if (horizDist > 650) {
      const s = 650 / horizDist
      g.position.x = cx + (g.position.x - cx) * s
      g.position.z = cz + (g.position.z - cz) * s
    }
    if (g.position.y < 6) { g.position.y = 6; g.rotation.x = Math.min(g.rotation.x, 0) }
    // Ceiling must clear the tallest skyline tower (blockH can reach ~275).
    if (g.position.y > 360) { g.position.y = 360; g.rotation.x = Math.max(g.rotation.x, 0) }

    // Building collisions: destructible core + far instanced city (push-out + damage, rate-limited)
    gameRef.crashCooldown -= clampedDt
    gameRef.crashFlash = Math.max(0, (gameRef.crashFlash || 0) - clampedDt)
    gameRef.shakeTime = Math.max(0, (gameRef.shakeTime || 0) - clampedDt)
    // Both the destructible core and the instanced outer skyline are solid.
    // The skyline uses its broadphase grid and real roof heights, so the plane
    // can no longer fly through the outer city blocks.
    checkColliders(gameRef.buildings, gameRef.farGrid, g, store, _prevPos)

    gameRef.planePos.copy(g.position)
    gameRef.planeQuaternion.copy(g.quaternion)
    gameRef.forward.copy(_forward)
    const throttle = Math.round(gameRef.throttle * 100) / 100
    if (store.throttle !== throttle) store.setThrottle(throttle)
    const boost = Math.round(gameRef.boost)
    if (store.boost !== boost) store.setBoost(boost)

    // Spinning propeller — speed scales with throttle
    if (propRef.current) propRef.current.rotation.z += (18 + gameRef.throttle * 35) * clampedDt
    // 3D animation: subtle airframe bob + wing flex vibration
    if (visualRef.current) {
      visualRef.current.position.y = Math.sin(state.clock.elapsedTime * 7) * 0.06
      visualRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 5.3) * 0.015
      visualRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 4.1) * 0.01
    }
    // Animated control surfaces: flaps + elevator with pitch, aileron differential with roll, rudder with yaw rate
    dampSurface(flapL, 'x', g.rotation.x * 0.6, clampedDt)
    dampSurface(flapR, 'x', g.rotation.x * 0.6, clampedDt)
    // Aileron differential (opposite deflection per wing, from roll)
    dampSurface(flapL, 'z', g.rotation.z * 0.35, clampedDt)
    dampSurface(flapR, 'z', -g.rotation.z * 0.35, clampedDt)
    dampSurface(elevRef, 'x', g.rotation.x * 0.7, clampedDt)
    dampSurface(rudderRef, 'y', THREE.MathUtils.clamp(g.rotation.z * 0.5, -0.4, 0.4), clampedDt)
    // Wing-tip vortex condensation in high-G / boost
    const highG = Math.abs(g.rotation.z) > 0.5 || wantBoost
    if (vortexL.current) vortexL.current.visible = highG
    if (vortexR.current) vortexR.current.visible = highG
    gameRef.airspeed = Math.round(speed * 3.2) // km/h for HUD
    gameRef.altitude = Math.round(g.position.y * 12)

    // Gun barrel heat: the muzzles glow from dull orange to bright yellow as
    // the bank fills, with a fast flicker once the guns are near the limit.
    const heat01 = THREE.MathUtils.clamp((gameRef.gunHeat || 0) / GUN_HEAT.capacity, 0, 1)
    const glow = Math.pow(heat01, 1.35)
    gunGlowMat.opacity = glow * (0.95 + Math.sin(state.clock.elapsedTime * 11) * 0.15 * heat01)
    gunGlowMat.color.copy(_gunGlowCool).lerp(_gunGlowHot, heat01)
    if (gunGlowRef.current) gunGlowRef.current.visible = glow > 0.02

    // Camera views (C): 0 Chase, 1 Close, 2 Wide — all external (no inside-fuselage clipping)
    const targetFov = gameRef.precision ? 36 : wantBoost ? 48 : 40
    const newFov = THREE.MathUtils.damp(state.camera.fov, targetFov, 8, clampedDt)
    if (Math.abs(newFov - state.camera.fov) > 0.01) {
      state.camera.fov = newFov
      state.camera.updateProjectionMatrix()
    }
    if (state.camera.near !== 0.5) { state.camera.near = 0.5; state.camera.updateProjectionMatrix() }
    // Evasive shake
    let shakeX = 0, shakeY = 0
    if ((gameRef.evasiveTime > 0 || gameRef.shakeTime > 0) && !store.reduceMotion) {
      const amp = gameRef.shakeTime > 0 ? 0.8 : 0.35
      shakeX = (Math.random() - 0.5) * amp
      shakeY = (Math.random() - 0.5) * amp
    }
    const follow = (factor) => {
      if (cameraSnap.current) {
        state.camera.position.copy(_desiredCam)
        cameraSnap.current = false
      } else {
        state.camera.position.lerp(_desiredCam, factor)
      }
    }
    // Keep the chase camera out of the solid skyline. Pull it toward the plane
    // first; only if every step is still blocked do we lift it above the roof.
    const clearCamera = () => {
      const solids = [...(gameRef.landmarkColliders || []), ...(gameRef.outerColliders || [])]
      const blocked = () => pointInAnyBuilding(
        gameRef.farGrid, [...(gameRef.buildings || []), ...solids],
        _desiredCam.x, _desiredCam.y, _desiredCam.z, 2,
      )
      let blocker = blocked()
      if (!blocker) return
      for (let i = 0; i < 6; i++) {
        _desiredCam.lerp(g.position, 0.22)
        blocker = blocked()
        if (!blocker) return
      }
      // Lift above the roof, then keep lifting if a taller neighbour owns the
      // same cell — otherwise the camera can still be buried in geometry.
      for (let i = 0; i < 4 && blocked(); i++) {
        _desiredCam.y = (blocker.blockH ?? blocker.h ?? 0) + 12
        blocker = blocked()
      }
    }
    if (cameraMode === 1) {
      // Close: low close-chase just behind/above canopy — plane fills frame, no clipping inside fuselage
      _behind.set(-_forward.x, 0, -_forward.z)
      if (_behind.lengthSq() < 0.001) _behind.set(0, 0, 1)
      _behind.normalize()
      _desiredCam.set(g.position.x + _behind.x * 13, g.position.y + 5.5, g.position.z + _behind.z * 13)
      clearCamera()
      follow(1 - Math.pow(0.0001, clampedDt))
      _lookTarget.copy(g.position).addScaledVector(_forward, 45)
      state.camera.up.set(_forward.x * 0.3, 1, _forward.z * 0.3) // tilt up-vector with heading to avoid flip
      state.camera.lookAt(_lookTarget)
      state.camera.rotateZ(-g.rotation.z * 0.45)
    } else if (cameraMode === 2) {
      // Wide: follow the PLANE from high behind (was staring at city centre — disorienting)
      _behind.set(-_forward.x, 0, -_forward.z)
      if (_behind.lengthSq() < 0.001) _behind.set(0, 0, 1)
      _behind.normalize()
      _desiredCam.set(g.position.x + _behind.x * 55, g.position.y + 38, g.position.z + _behind.z * 55)
      clearCamera()
      follow(1 - Math.pow(0.01, clampedDt))
      _lookTarget.copy(g.position).addScaledVector(_forward, 20)
      state.camera.up.set(0, 1, 0)
      state.camera.lookAt(_lookTarget)
    } else {
      // Tight chase: keep the aircraft prominent while retaining a view of the city.
      _behind.set(-_forward.x, 0, -_forward.z)
      if (_behind.lengthSq() < 0.001) _behind.set(0, 0, 1)
      _behind.normalize()
      _desiredCam.set(g.position.x + _behind.x * 18 + shakeX, g.position.y + 7.5 + shakeY, g.position.z + _behind.z * 18)
      clearCamera()
      follow(1 - Math.pow(0.005, clampedDt))
      _lookTarget.copy(g.position).addScaledVector(_forward, 8)
      _lookTarget.y = g.position.y
      state.camera.up.set(0, 1, 0)
      // Look-ahead toward reticle (20% weight) for aiming feel
      _lookTarget.x += (gameRef.reticleX || 0) * 3
      _lookTarget.y += (gameRef.reticleY || 0) * 2
      state.camera.lookAt(_lookTarget)
      // Camera tilt lag: catches up ~120 ms after plane roll/pitch
      camTilt.current.roll = THREE.MathUtils.damp(camTilt.current.roll, -g.rotation.z * 0.35, 8, clampedDt)
      camTilt.current.pitch = THREE.MathUtils.damp(camTilt.current.pitch, -g.rotation.x * 0.15, 8, clampedDt)
      state.camera.rotateZ(camTilt.current.roll)
      state.camera.rotateX(camTilt.current.pitch)
    }
  })

  return (
    <group ref={group} position={[spawn.x, spawn.y, spawn.z]} rotation={[0, spawn.yaw, 0]} scale={2.7}>
      <pointLight color="#dceeff" intensity={18} distance={34} decay={2} position={[0, 3, 0]} />
      <group ref={visualRef}>
      {rimIntensity > 0 && (
        <pointLight color="#f3d29a" intensity={rimIntensity} distance={11} decay={2} position={[-2, 1.4, 1.6]} />
      )}
      <AircraftRenderer
        aircraft={ac}
        upgrades={upgrades}
        propRef={propRef}
        elevRef={elevRef}
        rudderRef={rudderRef}
        flapL={flapL}
        flapR={flapR}
        vortexL={vortexL}
        vortexR={vortexR}
        gunGlowMat={gunGlowMat}
        gunGlowRef={gunGlowRef}
        gunMuzzleRefs={gunMuzzleRefs}
      />
      </group>
    </group>
  )
}
