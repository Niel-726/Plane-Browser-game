import { Suspense, useState, useEffect, useRef, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import City from './City.jsx'
import Plane from './Plane.jsx'
import Dragon from './Dragon.jsx'
import Laser from './Laser.jsx'
import Fireball from './Fireball.jsx'
import ParticleBurst from './ParticleBurst.jsx'
import { gameRef, resetGameRef } from './gameRef.js'
import { advanceAim } from './aimSmoothing.js'
import { useGameStore } from '../store.js'
import { AIRCRAFT, difficultyMods, bossForMission, weatherForMission } from '../config/aircraft.js'
import { mapIdForMission } from '../config/missions.js'
import { rankPerks } from '../config/pilotRanks.js'
import { calcDragonHp, mapConfig, dragonHitRadius, dragonDamageMultiplier, killPayout, planeHitDamage, endlessWaveModifier } from './balance.js'
import { GUN_HEAT, LASER_SPEED, ROCKET_SPEED, addGunHeat, coolGunHeat, gunCoolRate, airspeedCoolFactor, burningBuildingOnRay } from './weapons.js'
import { leadIndicator } from '../systems/LeadIndicatorSystem.js'
import { fireDrainPerSecond } from './fire.js'
import { rocketCooldown } from './upgradeStats.js'
import { raidApproachPoint, keepDragonClear } from './dragonRouting.js'
import { PLANE_KNOCK, setKnockback } from './knockback.js'
import { staggerDragon } from './dragonBehaviour.js'
import { firstBuildingHit, firstBuildingHitT } from './projectileOcclusion.js'
import { audio } from './audio.js'
import Weather from './Weather.jsx'
import SkyDome from './SkyDome.jsx'
import { useQualityTier, pixelGranularity, autoTierAfter } from './quality.js'
import { PixelPalette } from './PixelPalette.jsx'
import { PixelOutline } from './PixelOutline.jsx'
import { Clouds, Cloud } from '@react-three/drei'
import { EffectComposer, Vignette, ChromaticAberration, SMAA, N8AO, Pixelation } from '@react-three/postprocessing'
import { RadialBlur, WarmGrade } from './FlightGrade.jsx'
import { BlendFunction } from 'postprocessing'
import { skyEnvironmentTexture } from './textures.js'

const _ray = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _bulletDir = new THREE.Vector3()
const _leadMuzzle = new THREE.Vector3()
const _leadDelta = new THREE.Vector3()
const _leadShooter = { position: new THREE.Vector3(), velocity: new THREE.Vector3() }
const _aimPoint = new THREE.Vector3()
const _impact = new THREE.Vector3()
const _fireSeg = new THREE.Vector3()
const _firePoint = new THREE.Vector3()
const _zAxis = new THREE.Vector3(0, 0, 1)
const _gunOffset = new THREE.Vector3()
const _douseDir = new THREE.Vector3()

const DEFAULT_BOSS_THEME = { name: 'Elder Serpent', body: '#6d3b2a', dark: '#3b1f16', breath: '#f97316', scale: 4.6 }

// Procedural sky -> PMREM environment. A canvas equirect (zenith gradient,
// horizon band, sun lobe, cloud streaks) is prefiltered by PMREMGenerator and
// assigned to scene.environment, so glass towers and metal airframes reflect
// the actual mission sky instead of a neutral studio probe.
function SkyEnvironment({ weather }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const tier = useQualityTier()
  const texture = useMemo(
    () => skyEnvironmentTexture(weather, Math.max(256, tier.envResolution * 2)),
    [weather, tier.envResolution],
  )
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    pmrem.compileEquirectangularShader()
    const target = pmrem.fromEquirectangular(texture)
    const previous = scene.environment
    const previousIntensity = scene.environmentIntensity
    scene.environment = target.texture
    scene.environmentIntensity = weather.type === 'storm' ? 0.7 : weather.type === 'ash' ? 0.85 : 1
    return () => {
      scene.environment = previous
      scene.environmentIntensity = previousIntensity
      target.dispose()
      pmrem.dispose()
    }
  }, [gl, scene, texture, weather.type])
  return null
}

export default function Scene() {
  const phase = useGameStore((s) => s.phase)
  const paused = useGameStore((s) => s.paused)
  const mission = useGameStore((s) => s.currentMission)
  const mapId = mapIdForMission(mission)
  const isEndless = useGameStore((s) => s.isEndless)
  const runId = useGameStore((s) => s.runId)
  const pixelArt = useGameStore((s) => s.pixelArt)
  const pixelSize = useGameStore((s) => s.pixelSize)
  const fov = useGameStore((s) => s.fov)
  const reduceMotion = useGameStore((s) => s.reduceMotion)
  const renderDpr = useThree((s) => s.viewport.dpr)
  const tier = useQualityTier()
  const [lasers, setLasers] = useState([])
  const [fireballs, setFireballs] = useState([])
  const [dragons, setDragons] = useState([])
  const [bursts, setBursts] = useState([])
  const timeAcc = useRef(0)
  const lastSecond = useRef(-1)
  // Frame-time sample for stepping 'auto' down a tier (see useFrame).
  const perfSample = useRef({ seconds: 0, frames: 0, done: false })
  const lastFireballVersion = useRef(0)
  const cityDrainAcc = useRef(0)
  // Drop target states when the sortie ends (return to hangar/menu).
  useEffect(() => () => leadIndicator.clear(), [])
  useEffect(() => {
    if (phase !== 'playing') leadIndicator.clear()
  }, [phase])
  const lastCity = useRef(100)
  const lastPlane = useRef(100)

  useEffect(() => {
    // The map places the city on a different side of the island every mission,
    // so the player entry point (and the arena centre) follow the mission.
    const map = mapConfig(mapIdForMission(mission))
    gameRef.cityCenter.set(map.city.x, 0, map.city.z)
    resetGameRef(map.spawn)
    setLasers([]); setDragons([]); setBursts([]); setFireballs([])
    timeAcc.current = 0; lastSecond.current = -1; lastFireballVersion.current = 0
    cityDrainAcc.current = 0
    perfSample.current = { seconds: 0, frames: 0, done: false }
    lastCity.current = useGameStore.getState().cityHealth
    lastPlane.current = useGameStore.getState().planeHealth
    // NOTE: gameRef.buildings / farBuildings are owned by <City>, which is
    // keyed by mission id and repopulates them in its own effect. This effect
    // runs AFTER the child's effect (React flushes child effects first), so
    // clearing the lists here would wipe the freshly-built city - leaving the
    // dragons with no raid targets and the city unattackable.
  }, [runId, mission?.id, mission?.mapId])

  const spawnBurst = (origin, color = '#ff6600', count = 16) => {
    const id = gameRef.nextId++
    setBursts((b) => [...b, { id, origin: origin.clone(), color, count }])
  }

  useFrame((state, dt) => {
    const clamped = Math.min(dt, 0.05)
    // Track the pointer in menus and pause too. Gating the filter to gameplay
    // froze the crosshair while paused and made it glide from a stale point
    // on resume.
    const aim = useGameStore.getState()
    // Sensitivity is applied to mouse deltas while pointer-locked; only the
    // unlocked absolute fallback needs the gain here.
    const locked = typeof document !== 'undefined' && !!document.pointerLockElement
    advanceAim(gameRef, gameRef.reticleX, gameRef.reticleY, clamped, {
      sensitivity: locked ? 1 : aim.aimSensitivity,
      smoothing: aim.aimSmoothing,
      deadzone: locked ? 0 : aim.aimDeadzone,
    })
    // Phase 0 audit: publish renderer stats for F3 overlay (throttled)
    gameRef._statsTick = (gameRef._statsTick || 0) + dt
    if (gameRef._statsTick > 0.5) {
      gameRef._statsTick = 0
      gameRef.rendererInfo = { calls: state.gl.info.render.calls, tris: state.gl.info.render.triangles, geoms: state.gl.info.memory.geometries, tex: state.gl.info.memory.textures }
    }
    if (phase !== 'playing' || paused || !mission) return
    // Automatic quality can only guess from device specs, and an embedded copy
    // (itch) starts with no saved setting. Measure the first seconds of a sortie
    // and drop to the low tier once, instead of leaving a weak machine at 20fps.
    const perf = perfSample.current
    if (!perf.done) {
      perf.seconds += Math.min(dt, 0.25)
      perf.frames += 1
      const drop = autoTierAfter(perf.frames, perf.seconds, useGameStore.getState().quality)
      if (perf.seconds >= 4) perf.done = true
      if (drop) { perf.done = true; useGameStore.getState().setQuality(drop) }
    }
    gameRef.timeElapsed += clamped
    // Longest clean stretch for the results screen: time since the airframe
    // last took a hit (fireball, ram or masonry).
    gameRef.cleanTime += clamped
    if (gameRef.cleanTime > gameRef.bestCleanTime) gameRef.bestCleanTime = gameRef.cleanTime
    gameRef.fireCooldown -= clamped
    gameRef.rocketCd -= clamped
    gameRef.collisionCooldown -= clamped

    const store = useGameStore.getState()
    const mods = difficultyMods(store.difficulty)
    const ac = AIRCRAFT[store.selectedAircraft] || AIRCRAFT[0]
    const gunLvl = store.upgrades.gun
    const rocketLvl = store.upgrades.rocket
    const perks = rankPerks(store.xp)
    const gunDamage = ac.gunDamage * (1 + gunLvl * 0.3) * (1 + (perks.gunBonus || 0))
    // Balance pass: let every gun level change cadence (old 0.08s floor made
    // levels 4-5 purely numerical on most aircraft).
    const fireRate = Math.max(0.06, ac.fireRate - gunLvl * 0.01)
    const gunCooling = gunCoolRate(gunLvl) * (1 + (perks.coolBonus || 0)) * airspeedCoolFactor(gameRef.throttle)
    const rocketCdMax = rocketCooldown(rocketLvl, store.xp)
    const rocketCd = Math.round(Math.max(0, gameRef.rocketCd) * 10) / 10
    if (store.rocketCd !== rocketCd) store.setRocketCd(rocketCd)
    // HUD reload bar must use the actual (upgrade + perk adjusted) cooldown.
    if (store.rocketCdMax !== rocketCdMax) store.setRocketCdMax(rocketCdMax)

    // No countdown timer — you lose only when city health is depleted.
    // Endless still counts up survival time for score.
    timeAcc.current += clamped
    const elapsedSeconds = Math.floor(timeAcc.current)
    if (mission.endless && store.timeLeft !== elapsedSeconds) store.setTimeLeft(elapsedSeconds)

    // Sync fireballs pushed by dragons
    if (gameRef.fireballVersion !== lastFireballVersion.current) {
      lastFireballVersion.current = gameRef.fireballVersion
      setFireballs([...gameRef.fireballs])
    }

    // ---- Spawning (keep dragons inside the 650m arena and visible on approach) ----
    // Endless waves switch one behaviour knob every 8 spawns.
    gameRef.endlessMod = endlessWaveModifier(gameRef.spawned, !!mission.endless)
    gameRef.spawnTimer -= clamped
    const endlessScale = mission.endless ? Math.max(0.6, 1.6 - timeAcc.current / 180) : 1
    const spawnInterval = (mission.id === 15 ? 0.5 : 2.2) * mods.spawnMul * endlessScale
    const heavyDragons = mission.dragonHealth >= 4
    const maxAlive = store.difficulty === 'Rookie'
      ? (heavyDragons ? 4 : 6)
      : store.difficulty === 'Ace'
        ? (heavyDragons ? 8 : 12)
        : (heavyDragons ? 6 : 9)
    const cap = mission.endless ? Infinity : mission.dragonCount
    if (gameRef.spawned < cap && gameRef.spawnTimer <= 0 && gameRef.dragons.length < maxAlive) {
      gameRef.spawnTimer = spawnInterval
      const closeupQa = typeof window !== 'undefined' && window.location.hash.includes('closeup')
      let spawnPosition
      if (closeupQa) {
        // QA hook: launches dragons on the flight lane so they pass through chase cam
        spawnPosition = new THREE.Vector3(
          gameRef.cityCenter.x,
          158,
          gameRef.cityCenter.z + 280 - Math.min(2, gameRef.spawned) * 70,
        )
      }
      const raidCandidates = gameRef.buildings.filter((building) => !building.rubble && !building.burning)
      const targetBuilding = raidCandidates.length
        ? raidCandidates[Math.floor(Math.random() * raidCandidates.length)]
        : null
      if (!closeupQa) {
        // Spawn just inside the island/radar limit rather than deep outside the
        // map: off-map dragons would be unshootable. The extra distance (~150m)
        // plus a cruise intercept window gives a readable engagement phase.
        const angle = Math.random() * Math.PI * 2
        const distance = 600 + Math.random() * 40
        const altitude = 205 + Math.random() * 30
        let sx = gameRef.cityCenter.x + Math.cos(angle) * distance
        let sz = gameRef.cityCenter.z + Math.sin(angle) * distance
        const worldR = Math.hypot(sx, sz)
        if (worldR > 640) { sx = (sx / worldR) * 640; sz = (sz / worldR) * 640 }
        spawnPosition = new THREE.Vector3(sx, altitude, sz)
      }
      // A spawn radius of ~600 m can land on top of a supertall footprint;
      // make sure no dragon is ever born inside masonry.
      keepDragonClear(spawnPosition, gameRef.coreCityGrid, gameRef.farCityGrid)
      // First fly to a holding point 260m from the city. Raid assignment is
      // handled by Dragon.jsx after modeTimer expires and fire pressure allows.
      const outward = new THREE.Vector3(
        spawnPosition.x - gameRef.cityCenter.x, 0,
        spawnPosition.z - gameRef.cityCenter.z,
      )
      if (outward.lengthSq() < 0.001) outward.set(1, 0, 0)
      outward.normalize().multiplyScalar(260)
      const raidTarget = closeupQa
        ? new THREE.Vector3(0, 150, -280)
        : new THREE.Vector3(gameRef.cityCenter.x + outward.x, 185, gameRef.cityCenter.z + outward.z)
      const initialHeading = raidTarget
        ? raidTarget.clone().sub(spawnPosition).normalize()
        : gameRef.planePos.clone().sub(spawnPosition).normalize()
      const bossTheme = bossForMission(mission.id)
      // isBoss can be true without a bossTheme (endless mode, or mission 15
      // before a theme is defined), so never read bossTheme properties
      // unguarded - fall back to a default serpent palette instead.
      const isBoss = !!bossTheme || mission.id === 15 || (mission.endless && gameRef.spawned > 0 && gameRef.spawned % 15 === 0)
      const isFinalBoss = mission.id === 15
      const boss = bossTheme || DEFAULT_BOSS_THEME
      const endlessHpMul = mission.endless ? 1 + Math.floor(timeAcc.current / 60) * 0.3 : 1
      // Enemy variants: wyvern (fast/small), drake (armored/tanky), dragon (standard), serpent (boss)
      let variant = 'dragon'
      if (!isBoss) {
        const roll = Math.random()
        if (mission.dragonHealth >= 4 || roll < 0.12) variant = 'drake'
        else if (roll < 0.2) variant = 'nightfury'
        else if (roll < 0.27) variant = 'zipple'
        else if (roll < 0.33) variant = 'trihead'
        else if (roll < 0.4) variant = 'nadder'
        else if (roll < 0.46) variant = 'gronckle'
        else if (roll < 0.76) variant = 'dragon'
        else variant = 'wyvern'
      } else variant = 'serpent'
      if (closeupQa) variant = ['nadder', 'nightmare', 'zipple'][Math.min(2, gameRef.spawned)] || 'nadder'
      const variantScale = { wyvern: 2.8, drake: 3.1, nightfury: 2.2, zipple: 2.6, trihead: 2.9, nadder: 2.3, gronckle: 3.3, nightmare: 2.7 }[variant] || 2.4 + Math.random() * 0.6
      const variantSpeed = { wyvern: 1.15, drake: 0.75, nightfury: 1.5, zipple: 0.95, trihead: 0.9, nadder: 1.1, gronckle: 0.65, nightmare: 1.05 }[variant] || 1
      const hp = calcDragonHp({ mission, variant, isBoss, healthMul: mods.health, endlessMul: endlessHpMul })
      // Bosses spawn at their own altitude; init the lead tracker from the
      // actual position so frame one does not report a huge false velocity.
      const initialPos = new THREE.Vector3(spawnPosition.x, isBoss ? 130 : spawnPosition.y, spawnPosition.z)
      const dragon = {
        id: gameRef.nextId++,
        pos: initialPos,
        heading: initialHeading,
        waypoint: raidTarget,
        mode: 'cruise',
        modeTimer: 3,
        targetBuilding: null,
        fireTimer: 0.8 + Math.random() * 0.8,
        health: hp,
        maxHealth: hp,
        speed: mission.dragonSpeed * mods.speed * variantSpeed,
        // True per-frame velocity is measured from position deltas; heading×speed
        // is not the real displacement (wing blend + combat-phase multipliers).
        leadVel: new THREE.Vector3(),
        leadPrev: initialPos.clone(),
        scale: isBoss ? (boss.scale || 3.4) : variantScale,
        // Wing stroke offset is animation-only; combat phase lives separately
        // so health-phase changes can never snap the wings mid-stroke.
        wingOffset: Math.random() * Math.PI * 2,
        flash: 0, isBoss, isFinalBoss, variant,
        // Only bosses wear the serpent palette; regular dragons keep their
        // per-variant colours (Dragon.jsx falls back to those when unset).
        bodyColor: isBoss ? boss.body : undefined,
        darkColor: isBoss ? boss.dark : undefined,
        breathColor: isBoss ? boss.breath : undefined,
        bossName: isBoss ? boss.name : undefined,
      }
      gameRef.spawned += 1
      gameRef.dragons = [...gameRef.dragons, dragon]
      setDragons(gameRef.dragons)
      store.setDragonsLeft(mission.endless ? gameRef.dragons.length : (cap - gameRef.spawned) + gameRef.dragons.length)
    }

    // ---- Predictive lead system: ballistic intercept + lock-on state ----
    gameRef.camera = state.camera
    const width = typeof window !== 'undefined' ? window.innerWidth : 1920
    const height = typeof window !== 'undefined' ? window.innerHeight : 1080
    leadIndicator.setViewport(width, height)
    leadIndicator.setCrosshair(
      ((gameRef.aimX || 0) * 0.5 + 0.5) * width,
      (-(gameRef.aimY || 0) * 0.5 + 0.5) * height,
    )
    leadIndicator.setEnabled(!!store.aimAssist && !store.paused)
    // Measure the real displacement each dragon achieved this frame. Using
    // heading×speed underestimates travel by ~14×, which put the lead circle
    // almost on top of the target instead of ahead of it.
    const step = Math.max(clamped, 1e-4)
    // Raw frame deltas inherit waypoint switches, knockback and wall clamps,
    // which kicked the lead circle. Clamp impossible spikes, then blend.
    const velAlpha = 1 - Math.exp(-12 * step)
    for (const d of gameRef.dragons) {
      if (!d.leadVel) { d.leadVel = new THREE.Vector3(); d.leadPrev = d.pos.clone() }
      _leadDelta.copy(d.pos).sub(d.leadPrev).divideScalar(step)
      const maxVel = Math.max(200, (d.speed || 10) * 30)
      if (_leadDelta.lengthSq() > maxVel * maxVel) _leadDelta.setLength(maxVel)
      d.leadVel.lerp(_leadDelta, velAlpha)
      d.leadPrev.copy(d.pos)
    }
    // Bullets leave the gun muzzles (first socket when available), not the
    // fuselage centre — use that same origin for the intercept solution.
    const muzzle = gameRef.gunMuzzles?.find(Boolean)
    if (muzzle) muzzle.getWorldPosition(_leadMuzzle)
    else _leadMuzzle.copy(gameRef.planePos)
    _leadShooter.position.copy(_leadMuzzle)
    // Bullets in this game do not inherit airspeed; keep velocity at zero.
    _leadShooter.velocity.set(0, 0, 0)
    leadIndicator.update(clamped, state.camera, _leadShooter, gameRef.dragons)
    gameRef.aimTargetId = leadIndicator.lockedTargetId
    gameRef.aimTargetPos = leadIndicator.lockedContact?.leadWorld || null
    gameRef.aimTargetScale = 1
    if (leadIndicator.lockedTargetId !== gameRef.lastLeadLockId) {
      if (leadIndicator.lockedTargetId) audio.lock()
      gameRef.lastLeadLockId = leadIndicator.lockedTargetId
    }

    // ---- Gun heat: banks while the trigger is held, vents when it is not.
    // A locked bank keeps venting even if the trigger stays down, then re-arms
    // below GUN_HEAT.rearmAt so holding through a vent cannot chain-lock.
    gameRef.gunHeat = coolGunHeat(gameRef.gunHeat, clamped, {
      triggerHeld: gameRef.firing,
      locked: gameRef.gunOverheated,
      coolRate: gunCooling,
    })
    if (gameRef.gunOverheated && gameRef.gunHeat <= GUN_HEAT.rearmAt) gameRef.gunOverheated = false

    // ---- Machine guns: LMB, raycast from free reticle, twin streams converge ----
    if (gameRef.firing && !gameRef.gunOverheated && gameRef.fireCooldown <= 0) {
      gameRef.fireCooldown = fireRate
      // Fire along the exact NDC point the reticle is drawn at, so the
      // visible crosshair, the lead solver and the bullets never disagree.
      _ray.set(gameRef.aimX || 0, gameRef.aimY || 0, 0.5).unproject(state.camera)
      _dir.copy(_ray).sub(state.camera.position).normalize()
      _aimPoint.copy(state.camera.position).addScaledVector(_dir, 320)
      // Tracer heat is the bank *before* this volley's own heat is added.
      const shotHeat = gameRef.gunHeat / GUN_HEAT.capacity
      // Sockets are the visible muzzle tips from AircraftModel: 1/2/3 per wing
      // depending on the airframe. Fall back to the old twin offset if the
      // model has not registered them yet (GLB A/B path or first frame).
      const sockets = gameRef.gunMuzzles?.filter(Boolean)
      const volleyCount = sockets?.length || 2
      const perShotDamage = (gunDamage * 2) / volleyCount
      for (let i = 0; i < volleyCount; i++) {
        let gunPos
        if (sockets) {
          sockets[i].getWorldPosition(_gunOffset)
          gunPos = _gunOffset.clone()
        } else {
          const side = i === 0 ? -1 : 1
          const aircraftScale = gameRef.planeGroup?.scale.x || 1
          _gunOffset.set(side * 2.2, -0.2, 0.5).multiplyScalar(aircraftScale).applyQuaternion(gameRef.planeQuaternion)
          gunPos = gameRef.planePos.clone().add(_gunOffset)
        }
        _bulletDir.copy(_aimPoint).sub(gunPos).normalize()
        // Subtle 2° nudge toward the predicted lead point only while locked.
        const shotDir = leadIndicator.applyBulletMagnetism(gunPos, _bulletDir)
        const vel = shotDir.clone().multiplyScalar(LASER_SPEED)
        const quat = new THREE.Quaternion().setFromUnitVectors(_zAxis, vel.clone().normalize())
        gameRef.lasers.push({ id: gameRef.nextId++, pos: gunPos, prevPos: gunPos.clone(), vel, velSq: vel.lengthSq(), quat, life: 3.5, maxLife: 3.5, damage: perShotDamage, isRocket: false, heat: shotHeat })
      }
      gameRef.shotsFired += volleyCount
      setLasers([...gameRef.lasers])
      audio.laser()
      // Bank the volley's heat; a full bank locks the guns until they vent.
      gameRef.gunHeat = addGunHeat(gameRef.gunHeat, gunLvl)
      if (gameRef.gunHeat >= GUN_HEAT.capacity) {
        gameRef.gunOverheated = true
        gameRef.overheatMsgT = 1.8
        audio.overheat()
      }
    }

    // ---- Sky rocket: F key — always available, needs reticle near a target (no free auto-lock) ----
    if (gameRef.rocketRequested) {
      gameRef.rocketRequested = false
      if (gameRef.rocketCd > 0) {
        gameRef.rocketMsg = `Reloading ${Math.ceil(gameRef.rocketCd)}s`
        gameRef.rocketMsgT = 1.2
      } else {
        // Lock along the same NDC point the reticle is drawn at.
        _ray.set(gameRef.aimX || 0, gameRef.aimY || 0, 0.5).unproject(state.camera)
        _dir.copy(_ray).sub(state.camera.position).normalize()
        // Find dragon nearest to the ray within lock cone
        let best = null, bestDistSq = Infinity
        for (const d of gameRef.dragons) {
          _ray.copy(d.pos).sub(state.camera.position)
          const along = _ray.dot(_dir)
          if (along < 10 || along > 700) continue
          _impact.copy(state.camera.position).addScaledVector(_dir, along)
          const distSq = _impact.distanceToSquared(d.pos)
          const lockRange = 26 * (d.scale || 1) * (mods.rocketLock / 0.25) * Math.max(1, along / 220)
          if (distSq >= lockRange * lockRange || distSq >= bestDistSq) continue
          // Defer the expensive city scan until after the cone/range checks.
          if (firstBuildingHitT(state.camera.position, d.pos, gameRef.buildings, 0, gameRef.farGrid) >= 0) continue
          bestDistSq = distSq
          best = d
        }
        const aircraftScale = gameRef.planeGroup?.scale.x || 1
        const nose = gameRef.planePos.clone().addScaledVector(gameRef.forward, 3 * aircraftScale)
        if (best) {
          gameRef.rocketCd = rocketCdMax
          const vel = _dir.clone().multiplyScalar(ROCKET_SPEED)
          const quat = new THREE.Quaternion().setFromUnitVectors(_zAxis, _dir.clone())
          gameRef.lasers.push({ id: gameRef.nextId++, pos: nose, prevPos: nose.clone(), vel, velSq: vel.lengthSq(), quat, life: 6, maxLife: 6, damage: 12 * (1 + rocketLvl * 0.3) * (1 + (perks.rocketDamage || 0)), isRocket: true, targetId: best.id })
          gameRef.shotsFired += 1
          setLasers([...gameRef.lasers])
          audio.rocket(); audio.lock()
          spawnBurst(nose, '#ff6600', 6)
        } else {
          // No dragon in the cone: spend the rocket's cooldown on saving a
          // burning rooftop instead. The trade is the point - one or the other.
          const fire = burningBuildingOnRay(state.camera.position, _dir, gameRef.buildings)
          if (!fire) {
            gameRef.rocketMsg = 'NO LOCK — aim at a dragon or burning building'
            gameRef.rocketMsgT = 1.2
          } else {
            gameRef.rocketCd = rocketCdMax
            _douseDir.set(fire.x, (fire.blockH ?? fire.h ?? 0) - 1, fire.z).sub(nose).normalize()
            const vel = _douseDir.clone().multiplyScalar(ROCKET_SPEED)
            const quat = new THREE.Quaternion().setFromUnitVectors(_zAxis, _douseDir.clone())
            gameRef.lasers.push({ id: gameRef.nextId++, pos: nose, prevPos: nose.clone(), vel, velSq: vel.lengthSq(), quat, life: 6, maxLife: 6, damage: 0, isRocket: true, douse: true })
            gameRef.shotsFired += 1
            setLasers([...gameRef.lasers])
            audio.rocket()
            spawnBurst(nose, '#ff6600', 6)
            gameRef.rocketMsg = 'ROCKET AWAY — FIRE BREAK'
            gameRef.rocketMsgT = 1.2
          }
        }
      }
    }
    gameRef.rocketMsgT = Math.max(0, (gameRef.rocketMsgT || 0) - clamped)
    gameRef.overheatMsgT = Math.max(0, (gameRef.overheatMsgT || 0) - clamped)
    gameRef.dragons.forEach((d) => { if (d.flash > 0) d.flash -= clamped * 6 })

    // Engine exhaust puffs + rocket smoke trails (throttled: max 1 per 4 frames to avoid burst storm)
    if (bursts.length < 18 && Math.random() < clamped * 5) {
      const exhaustPos = gameRef.planePos.clone().addScaledVector(gameRef.forward, -3.5)
      exhaustPos.y -= 0.2
      spawnBurst(exhaustPos, '#9ca3af', 2)
    }
    if (bursts.length < 18) {
      for (const l of gameRef.lasers) {
        if (l.isRocket && Math.random() < clamped * 10) spawnBurst(l.pos.clone(), '#d1d5db', 2)
      }
    }

    // Expired lasers / fireballs (cull by lifetime and generous world bounds; dragons can engage far out)
    const prevL = gameRef.lasers.length
    gameRef.lasers = gameRef.lasers.filter((l) => l.life > 0 && l.pos.length() < 1400)
    if (gameRef.lasers.length !== prevL) setLasers(gameRef.lasers)
    const prevF = gameRef.fireballs.length
    gameRef.fireballs = gameRef.fireballs.filter((f) => f.life > 0 && f.pos.length() < 1400)
    if (gameRef.fireballs.length !== prevF) setFireballs([...gameRef.fireballs])

    // ---- Collision: lasers vs dragons (sphere approx aligned to visual size, incl. GLB models) ----
    let dragonsChanged = false, lasersChanged = false
    const deadL = new Set(), deadD = new Set()
    for (const laser of gameRef.lasers) {
      if (deadL.has(laser.id)) continue
      // A shot must stop at the first building in its path. Test the segment it
      // travelled this frame so fast rounds cannot tunnel through a facade.
      const from = laser.prevPos || laser.pos
      const buildingHit = firstBuildingHit(from, laser.pos, gameRef.buildings, 0.4, gameRef.farGrid)
      if (buildingHit) {
        deadL.add(laser.id)
        _impact.copy(from).lerp(laser.pos, buildingHit.t)
        spawnBurst(_impact, laser.isRocket ? '#ff8800' : '#ffd27a', laser.isRocket ? 14 : 5)
        // A douse rocket puts out the rooftop it strikes instead of damaging it.
        const hitBuilding = buildingHit.b
        if (laser.douse && hitBuilding?.burning) {
          hitBuilding.burning = false; hitBuilding.burnTimer = 0; hitBuilding.burnMax = 0; hitBuilding.igniterId = null
          gameRef.shotsHit += 1
          spawnBurst(new THREE.Vector3(hitBuilding.x, (hitBuilding.blockH ?? hitBuilding.h ?? 0) + 3, hitBuilding.z), '#dbeafe', 20)
          gameRef.rocketMsg = 'FIRE DOUSED'
          gameRef.rocketMsgT = 1.2
        }
        continue
      }
      for (const dragon of gameRef.dragons) {
        if (deadD.has(dragon.id)) continue
        const s = dragon.scale || 1
        // Models are normalized large (procedural rendered at 1.75x group; GLB normalized to ~14u max dim),
        // so collision must be much larger than the old 1.9*s AABB to match what players see.
        const hitRadius = dragonHitRadius({
          scale: s, isBoss: dragon.isBoss, isFinalBoss: dragon.isFinalBoss,
          isRocket: laser.isRocket, gunRadius: mods.gunRadius || 1,
        })
        const dx = laser.pos.x - dragon.pos.x, dy = laser.pos.y - dragon.pos.y, dz = laser.pos.z - dragon.pos.z
        if (dx * dx + dy * dy + dz * dz < hitRadius * hitRadius) {
          deadL.add(laser.id)
          gameRef.shotsHit += 1
          // Drake plating halves guns; the Dragon King resists them further.
          // Rockets ignore both armour types.
          const armorMul = dragonDamageMultiplier({
            variant: dragon.variant,
            isRocket: laser.isRocket,
            isFinalBoss: dragon.isFinalBoss,
          })
          dragon.health -= (laser.damage || 1) * armorMul
          dragon.flash = 1
          // Hit reaction: a short flinch (slower, lower-amplitude wing beat),
          // not the frantic 'break' sprint that made every hit look erratic.
          staggerDragon(dragon)
          spawnBurst(dragon.pos, laser.isRocket ? '#ff8800' : '#ff6600', laser.isRocket ? 22 : 10)
          dragonsChanged = true
          if (dragon.health <= 0) {
            deadD.add(dragon.id)
            spawnBurst(dragon.pos, '#e30613', 22)
            spawnBurst(dragon.pos, '#ffcc00', 10)
            audio.explosion()
            gameRef.kills += 1
            store.setKills(gameRef.kills)
            // Endless is an unbounded faucet: decay the per-kill reward over a
            // ten-minute run so farming it cannot trivialise the upgrade economy.
            const endlessDecay = mission.endless ? Math.max(0.35, 1 - timeAcc.current / 600) : 1
            store.earnCoins(killPayout({
              isFinalBoss: dragon.isFinalBoss, coinMul: mods.coinMul, decay: endlessDecay,
            }))
          }
          break
        }
      }
    }
    if (deadL.size) { gameRef.lasers = gameRef.lasers.filter((l) => !deadL.has(l.id)); lasersChanged = true }
    if (deadD.size) {
      // Fire ownership: dousing the dragon that lit a rooftop puts that fire
      // out. This gives the player a clear counter to the old permanent burn.
      for (const b of gameRef.buildings) {
        if (b.burning && b.igniterId != null && deadD.has(b.igniterId)) {
          b.burning = false; b.burnTimer = 0; b.burnMax = 0; b.igniterId = null
          spawnBurst(new THREE.Vector3(b.x, b.h + 2, b.z), '#dbeafe', 10)
        }
      }
      gameRef.dragons = gameRef.dragons.filter((d) => !deadD.has(d.id)); dragonsChanged = true
    }

    // ---- Fireballs vs plane AND city buildings (ignite → burn → rubble) ----
    for (const f of gameRef.fireballs) {
      const fr = f.big ? 5 : 3
      if ((gameRef.evadeInvuln || 0) > 0) continue // evade dodge negates fireballs
      // Sweep the segment travelled this frame. Endpoint-only checks let a
      // fast fireball skip right through a facade, and raw `h` ignored the
      // stepped/setback roof published as `blockH`.
      const from = f.prevPos || f.pos
      _fireSeg.copy(f.pos).sub(from)
      const segLenSq = _fireSeg.lengthSq()
      const buildingHit = firstBuildingHit(from, f.pos, gameRef.buildings, fr * 0.6, gameRef.farGrid)

      // Where the plane lies on that segment, so a wall between it and the
      // dragon really blocks the shot.
      let planeT = 1, planeDist = Infinity
      if (segLenSq > 1e-6) {
        planeT = THREE.MathUtils.clamp(_firePoint.copy(gameRef.planePos).sub(from).dot(_fireSeg) / segLenSq, 0, 1)
        planeDist = _firePoint.copy(from).addScaledVector(_fireSeg, planeT).distanceTo(gameRef.planePos)
      } else {
        planeDist = from.distanceTo(gameRef.planePos)
      }
      const planeFirst = planeDist < fr + 2 && (!buildingHit || buildingHit.t > planeT + 0.02)
      if (planeFirst) {
        f.life = 0
        spawnBurst(f.pos, '#ff6600', 16)
        const dmg = planeHitDamage(store.difficulty)
        const hp = store.planeHealth - dmg
        gameRef.damageAmount = dmg
        gameRef.damageMsgT = 0.9
        gameRef.cleanTime = 0
        store.setPlaneHealth(hp)
        if (hp <= 0) { store.defeat(); return }
        continue
      }
      if (buildingHit) {
        f.life = 0
        _impact.copy(from).lerp(f.pos, buildingHit.t)
        spawnBurst(_impact, '#ff6600', f.big ? 26 : 10)
        const b = buildingHit.b
        if (f.big && b && !b.rubble && !b.burning && gameRef.buildings.includes(b)) {
          b.burning = true; b.burnTimer = 9; b.burnMax = 9
          b.igniterId = f.sourceId || null
          spawnBurst(new THREE.Vector3(b.x, b.blockH + 3, b.z), '#ff8800', 18)
        }
      }
    }

    // ---- Plane vs dragon collision (bigger radius, knock apart, shake + flash, cooldown) ----
    if (gameRef.collisionCooldown <= 0) {
      for (const d of gameRef.dragons) {
        if (gameRef.planePos.distanceTo(d.pos) < 2.2 * (d.scale || 1) + 2) {
          gameRef.collisionCooldown = 1.5
          gameRef.crashFlash = 0.45
          gameRef.shakeTime = 0.2
          const hp = store.planeHealth - 8
          gameRef.damageAmount = 8
          gameRef.damageMsgT = 0.9
          gameRef.cleanTime = 0
          store.setPlaneHealth(hp)
          d.health -= 3; d.flash = 1; staggerDragon(d, 1.1); dragonsChanged = true
          _dir.copy(d.pos).sub(gameRef.planePos).normalize()
          d.knockVel = _dir.clone().multiplyScalar(22) // smooth impulse, decays in Dragon loop (no teleport)
          // Bounce the plane away with the same decaying impulse used for
          // buildings; the instant 6 m shove used to tunnel into walls.
          setKnockback(gameRef.knockVel, -_dir.x, 0, -_dir.z, PLANE_KNOCK.speed * 0.85)
          if (gameRef.planeGroup) {
            gameRef.planeGroup.position.copy(gameRef.planePos)
            // The roll kick is the worst motion-sickness cue; skip it entirely
            // when the player has asked for reduced motion.
            if (!store.reduceMotion) gameRef.planeGroup.rotation.z += _dir.x * 0.15
          }
          spawnBurst(gameRef.planePos, '#ffcc00', 18)
          spawnBurst(d.pos, '#e30613', 12)
          if (hp <= 0) { store.defeat(); return }
          if (d.health <= 0) { deadD.add(d.id); spawnBurst(d.pos, '#e30613', 22); gameRef.kills += 1; store.setKills(gameRef.kills); store.earnCoins(killPayout({ coinMul: mods.coinMul })) }
          break
        }
      }
      if (deadD.size) { gameRef.dragons = gameRef.dragons.filter((x) => !deadD.has(x.id)); dragonsChanged = true }
    }

    // ---- Burning buildings: tick, drain city, collapse to rubble ----
    const burning = []
    for (const b of gameRef.buildings) {
      if (b.burning && !b.rubble) {
        burning.push(b)
        b.burnTimer -= clamped
        if (bursts.length < 22 && Math.random() < clamped * 0.8) spawnBurst(new THREE.Vector3(b.x, b.h + 3, b.z), '#ff6600', 3)
        if (bursts.length < 22 && Math.random() < clamped * 0.5) spawnBurst(new THREE.Vector3(b.x, b.h + 8, b.z), '#6b7280', 3) // smoke column
        if (b.burnTimer <= 0) { b.burning = false; b.burnMax = 0; b.igniterId = null; b.rubble = true; spawnBurst(new THREE.Vector3(b.x, b.h / 2, b.z), '#78716c', 16) }
      }
    }
    if (burning.length > 0) {
      // Ramped, capped drain: a new fire starts small and several fires can
      // never stack into an unavoidable city-wide time bomb.
      cityDrainAcc.current += fireDrainPerSecond(burning, mods.cityDrain * (1 - (perks.drainResist || 0))) * clamped
      if (cityDrainAcc.current >= 1) {
        const drain = Math.floor(cityDrainAcc.current)
        cityDrainAcc.current -= drain
        lastCity.current = store.cityHealth - drain
        store.setCityHealth(lastCity.current)
        if (lastCity.current <= 0) { store.defeat(); return }
      }
    }

    // M14 Breach Protocol: a dragon that reaches the core ends the sortie.
    // The mission description promises this, so it has to actually exist.
    if (mission.coreBreach) {
      for (const d of gameRef.dragons) {
        const dx = d.pos.x - gameRef.cityCenter.x
        const dz = d.pos.z - gameRef.cityCenter.z
        if (dx * dx + dz * dz < 60 * 60) {
          spawnBurst(d.pos, '#e30613', 30)
          store.setCityHealth(0)
          store.defeat()
          return
        }
      }
    }

    // Copy the array so memoized dragon components see a new reference on
    // health/spawn changes; no per-frame allocation happens here.
    if (dragonsChanged) setDragons([...gameRef.dragons])
    if (lasersChanged) setLasers(gameRef.lasers)

    const left = mission.endless ? gameRef.dragons.length : (cap - gameRef.spawned) + gameRef.dragons.length
    if (left !== store.dragonsLeft) store.setDragonsLeft(left)

    if (!mission.endless && gameRef.spawned >= cap && gameRef.dragons.length === 0 && gameRef.kills >= cap) {
      store.victory({
        elapsed: timeAcc.current,
        accuracy: gameRef.shotsFired ? Math.min(1, gameRef.shotsHit / gameRef.shotsFired) : null,
        clean: gameRef.bestCleanTime,
      })
    }
  })

  const handleBurstDone = (id) => setBursts((b) => b.filter((x) => x.id !== id))
  const weather = useMemo(() => weatherForMission(mapId), [mapId])
  const storm = weather.type === 'storm'

  // Pixel size is defined in CSS pixels; the composer works in render pixels.
  // Both follow the selected FOV so the art keeps the same pixel density.
  const pixelGranularityPx = pixelGranularity(pixelSize, renderDpr, fov)
  const postEffects = []
  if (tier.postFx) {
    // Pixelation quantises the image afterwards, so AA/AO passes are invisible
    // there but still cost several ms. Skip them in pixel-art mode.
    if (tier.ao && !pixelArt) postEffects.push(<N8AO key="ao" aoRadius={24} intensity={1.6} halfRes distanceFalloff={1.2} />)
    if (!pixelArt) postEffects.push(<SMAA key="smaa" />)
    // Bloom used to live here. On several WebGL implementations its mip chain
    // renders the whole composer output black (reproduced in headless Chrome),
    // including the opening frame of every sortie. Emissive materials and the
    // environment lights already carry the glow, so the pass is omitted.
    if (pixelArt) {
      postEffects.push(<Pixelation key="pixelation" granularity={pixelGranularityPx} />)
      postEffects.push(<PixelOutline key="outline" granularity={pixelGranularityPx} strength={0.72} threshold={0.13} />)
      // Keep the original 24 colour bands, but use a gentle dither so flat sky
      // gradients do not turn into a dense checkerboard at coarse pixel scales.
      postEffects.push(<PixelPalette key="palette" levels={24} strength={0.25} granularity={pixelGranularityPx} />)
    } else {
      postEffects.push(<ChromaticAberration key="ca" blendFunction={BlendFunction.NORMAL} offset={[0.0006, 0.0006]} />)
      // Boost-only grade from the plane-art reference. Both effects idle at
      // zero, so normal flight keeps true snow/city colours.
      if (!reduceMotion) {
        postEffects.push(<RadialBlur key="radial-blur" />)
        postEffects.push(<WarmGrade key="warm-grade" />)
      }
    }
    postEffects.push(<Vignette key="vignette" eskil={false} offset={0.25} darkness={0.55} />)
  }

  return (
    <>
      <ambientLight intensity={storm ? 0.26 : 0.34} />
      <hemisphereLight args={[storm ? '#64748b' : '#bde0ff', storm ? '#1f2937' : '#3a5f2a', storm ? 0.28 : 0.38]} />
      <directionalLight
        position={[95, 55, 32]}
        intensity={storm ? 1.25 : 2.05}
        castShadow={tier.shadowMap > 0}
        shadow-mapSize-width={tier.shadowMap}
        shadow-mapSize-height={tier.shadowMap}
        shadow-camera-near={1}
        shadow-camera-left={-350}
        shadow-camera-right={350}
        shadow-camera-top={350}
        shadow-camera-bottom={-350}
        shadow-camera-far={600}
        shadow-bias={-0.00035}
        shadow-normalBias={0.12}
        shadow-radius={tier.shadowRadius}
        onUpdate={(l) => l.shadow.camera.updateProjectionMatrix()}
      />
      <directionalLight position={[-50, 30, -60]} intensity={storm ? 0.24 : 0.45} color="#7dd3fc" />
      {/* Warm ground bounce (Blender-style indirect light) */}
      <directionalLight position={[20, -30, 10]} intensity={storm ? 0.1 : 0.24} color="#d9b28a" />
      {/* Fog starts farther out so the upgraded skyline and second mountain
          ridge stay legible before they dissolve into the haze. */}
      <fog attach="fog" args={[weather.fog, storm ? 170 : 260, storm ? 1600 : 2600]} />
      <color attach="background" args={[weather.bg]} />
      <SkyDome weather={weather} />
      {/* Procedural sky/horizon PMREM environment (no external HDR). Glass
          towers, gunmetal undersides and wet asphalt all reflect the mission's
          actual sky colour; the probe is rebuilt per weather. */}
      <SkyEnvironment weather={weather} />
      {tier.cloudCount > 0 && (
        <Clouds limit={tier.cloudCount * 50}>
          <Cloud seed={1} scale={2.4} volume={mission && mission.id >= 6 ? 5 : 8} color={storm ? '#5d6a7c' : '#ffffff'} fade={120} bounds={[280, 16, 280]} position={[0, 95, 0]} speed={0.12} />
          {tier.cloudCount > 1 && <Cloud seed={7} scale={2} volume={mission && mission.id >= 6 ? 4 : 6} color={storm ? '#4d5866' : '#cbd5e1'} fade={100} bounds={[240, 14, 240]} position={[80, 115, -60]} speed={0.09} />}
          {tier.cloudCount > 2 && (!mission || mapId < 11) && <Cloud seed={13} scale={3} volume={mission && mapId >= 6 ? 6 : 10} color={storm ? '#5d6a7c' : '#e2e8f0'} fade={140} bounds={[320, 20, 320]} position={[-60, 170, 40]} speed={0.06} />}
        </Clouds>
      )}
      {/* No key: remounting City on mission change duplicated its whole R3F
          subtree in the scene (measured ~480 meshes / 1300 draw calls per
          sortie). City is fully re-seeded from missionId. */}
      <City missionId={mapId} />
      <Weather weather={weather} />
      <Plane key={mapId} />
      {dragons.map((d) => (
        <Suspense key={d.id} fallback={null}>
          <Dragon data={d} health={d.health} />
        </Suspense>
      ))}
      {lasers.map((l) => <Laser key={l.id} data={l} />)}
      {fireballs.map((f) => <Fireball key={f.id} data={f} />)}
      {bursts.map((b) => <ParticleBurst key={b.id} burst={b} onDone={handleBurstDone} />)}
      {/* Cinematic / pixel post — tier-driven so low-end devices keep frame rate.
          The low tier has no composer; it uses the DPR + CSS pixelation path. */}
      {tier.postFx && <EffectComposer multisampling={0}>{postEffects}</EffectComposer>}
    </>
  )
}
