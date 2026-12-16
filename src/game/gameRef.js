import * as THREE from 'three'

export const gameRef = {
  planeGroup: null,
  planePos: new THREE.Vector3(0, 160, 320),
  // Decaying impulse from building and dragon impacts; integrated in Plane.jsx.
  knockVel: new THREE.Vector3(),
  planeQuaternion: new THREE.Quaternion(),
  forward: new THREE.Vector3(0, 0, -1),
  // Live muzzle sockets registered by the aircraft model. Each is an
  // Object3D at a visible gun tip; Scene.jsx spawns tracers from these.
  gunMuzzles: null,
  // Centre of the city district for the current mission (the arena and the
  // radar are centred on it, and it moves to a different side of the island
  // for every mission).
  cityCenter: new THREE.Vector3(0, 0, 0),
  aimTargetId: null,
  aimTargetPos: null,
  lastLeadLockId: null,
  aimTargetScale: 1,
  keys: { KeyW: false, KeyS: false, KeyA: false, KeyD: false, KeyQ: false, KeyE: false, ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false, ShiftLeft: false },
  // Skyfang-style: mouse aim + steer (click once to take control), free reticle
  reticleX: 0,
  reticleY: 0,
  // Damped pointer NDC, advanced once per frame by Scene.jsx. All aim
  // consumers read these instead of the raw mouse values above.
  aimX: 0,
  aimY: 0,
  mouseControl: false,
  firing: false, // LMB held
  precision: false, // RMB held — precision aim
  rocketRequested: false, // F key
  recenterRequested: false, // R key
  evasiveRequested: 0, // -1 Q, +1 E
  evasiveCd: 0,
  evasiveTime: 0,
  throttle: 0.65,
  boost: 100,
  boosting: false,
  rocketCd: 0,
  buildings: [],
  farBuildings: [],
  farCityGrid: null,
  farGrid: null,
  crashFlash: 0,
  damageAmount: 0,
  damageMsgT: 0,
  shakeTime: 0,
  lasers: [],
  fireballs: [],
  fireballVersion: 0,
  dragons: [],
  particles: [],
  spawned: 0,
  kills: 0,
  // Run stats for the results screen. Shots are individual tracer rounds;
  // cleanTime is seconds since the airframe last took damage.
  shotsFired: 0,
  shotsHit: 0,
  cleanTime: 0,
  bestCleanTime: 0,
  // Current endless wave behaviour modifier (see endlessWaveModifier).
  endlessMod: 'none',
  spawnTimer: 0,
  fireCooldown: 0,
  // Gun heat bank (see weapons.js): sustained fire overheats and locks the guns.
  gunHeat: 0,
  gunOverheated: false,
  overheatMsgT: 0,
  crashCooldown: 0,
  collisionCooldown: 0,
  nextId: 1,
  timeElapsed: 0,
  frameMs: 16,
  bossPhase: 1,
  lastBossPhase: 1,
  outOfBounds: false,
  // Initial spawn is outside the coastline. Suppress the return warning and
  // arena clamp until the plane has actually entered the combat zone once.
  approachGrace: true,
  airspeed: 0,
  altitude: 0,
}

// QA/debug handle: lets puppeteer diagnostics sample live dragon/plane positions
if (typeof window !== 'undefined') window.__game = gameRef

export function resetGameRef(spawn = null) {
  if (spawn) {
    gameRef.planePos.set(spawn.x, spawn.y, spawn.z)
    if (spawn.yaw !== undefined) {
      // Face the city: forward is local -Z rotated by the spawn yaw.
      gameRef.forward.set(-Math.sin(spawn.yaw), 0, -Math.cos(spawn.yaw))
      gameRef.planeQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), spawn.yaw)
    }
    gameRef.altitude = Math.round(spawn.y * 12)
    gameRef.airspeed = 135
  } else {
    gameRef.planePos.set(0, 160, 320)
    gameRef.planeQuaternion.identity()
    gameRef.forward.set(0, 0, -1)
    gameRef.altitude = 1920
    gameRef.airspeed = 135
  }
  gameRef.knockVel.set(0, 0, 0)
  gameRef.lasers = []
  gameRef.fireballs = []
  gameRef.fireballVersion = 0
  gameRef.dragons = []
  gameRef.particles = []
  gameRef.spawned = 0
  gameRef.kills = 0
  gameRef.shotsFired = 0
  gameRef.shotsHit = 0
  gameRef.cleanTime = 0
  gameRef.bestCleanTime = 0
  gameRef.endlessMod = 'none'
  gameRef.spawnTimer = 0
  gameRef.fireCooldown = 0
  gameRef.gunHeat = 0
  gameRef.gunOverheated = false
  gameRef.overheatMsgT = 0
  gameRef.damageMsgT = 0
  gameRef.crashCooldown = 0
  gameRef.collisionCooldown = 0
  gameRef.outOfBounds = false
  gameRef.approachGrace = true
  gameRef.timeElapsed = 0
  gameRef.throttle = 0.65
  gameRef.boost = 100
  gameRef.rocketCd = 0
  gameRef.reticleX = 0
  gameRef.reticleY = 0
  gameRef.aimX = 0
  gameRef.aimY = 0
  gameRef.mouseControl = false
  gameRef.firing = false
  gameRef.precision = false
  gameRef.rocketRequested = false
  gameRef.recenterRequested = false
  gameRef.evasiveRequested = 0
  gameRef.evasiveCd = 0
  gameRef.evasiveTime = 0
  gameRef.aimTargetId = null
  gameRef.aimTargetPos = null
  gameRef.lastLeadLockId = null
  gameRef.aimTargetScale = 1
  gameRef.bossPhase = 1
  gameRef.lastBossPhase = 1
  gameRef.keys = { KeyW: false, KeyS: false, KeyA: false, KeyD: false, KeyQ: false, KeyE: false, ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false, ShiftLeft: false }
  gameRef.buildings.forEach((b) => {
    b.burning = false; b.burnTimer = 0; b.burnMax = 0; b.igniterId = null; b.rubble = false
  })
}

// Dev-only handle for headless validation of live flight state (collision,
// spawn, sockets). It is stripped from production builds.
if (import.meta.env.DEV && typeof window !== 'undefined') window.__gameRef = gameRef
