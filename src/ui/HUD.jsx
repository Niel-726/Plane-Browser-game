import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useGameStore } from '../store.js'
import { gameRef } from '../game/gameRef.js'
import { gunHeatState } from '../game/weapons.js'
import { hudPriorityState } from '../game/hudPriority.js'
import { weatherForMission, bossForMission } from '../config/aircraft.js'

function fmt(s) {
  const v = Math.max(0, Math.ceil(s || 0))
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}
const CAM_NAMES = ['Chase', 'Close', 'Wide']

function Radar() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 160)
    return () => clearInterval(id)
  }, [])
  const SIZE = 128, CENTER = SIZE / 2, RADIUS = CENTER - 12, RANGE = 650
  const heading = Math.atan2(gameRef.forward.x, -gameRef.forward.z) * 180 / Math.PI
  const toRadar = (pos) => {
    const dx = pos.x - gameRef.planePos.x, dz = pos.z - gameRef.planePos.z
    const distance = Math.hypot(dx, dz)
    const scale = Math.min(distance, RANGE) / RANGE
    return {
      x: CENTER + (dx / (distance || 1)) * RADIUS * scale,
      y: CENTER + (dz / (distance || 1)) * RADIUS * scale,
      distance,
      outside: distance > RANGE,
      angle: Math.atan2(dx, -dz) * 180 / Math.PI,
    }
  }
  const cityP = toRadar({ x: gameRef.cityCenter?.x || 0, z: gameRef.cityCenter?.z || 0 })
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex w-32 items-center justify-between rounded-t-lg border border-b-0 border-cyan-300/25 bg-slate-950/90 px-2 py-1 text-[9px] font-bold tracking-widest text-cyan-100">
        <span>RADAR</span>
        <span className="text-slate-300">NORTH-UP · {RANGE} m</span>
      </div>
      <div className="relative overflow-hidden rounded-full border-2 border-cyan-200/55 bg-slate-950/90 shadow-[0_0_18px_rgba(34,211,238,0.16)]" style={{ width: SIZE, height: SIZE }}>
        <div className="absolute rounded-full border border-cyan-200/20" style={{ inset: CENTER - RADIUS * 0.66 }} />
        <div className="absolute rounded-full border border-cyan-200/30" style={{ inset: CENTER - RADIUS * 0.33 }} />
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-cyan-100/15" />
        <div className="absolute top-1/2 left-0 right-0 h-px bg-cyan-100/15" />
        <span className="absolute left-1/2 top-1 -translate-x-1/2 text-[9px] font-black text-white">N</span>
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[8px] font-bold text-slate-400">E</span>
        <span className="absolute left-1/2 bottom-1 -translate-x-1/2 text-[8px] font-bold text-slate-400">S</span>
        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[8px] font-bold text-slate-400">W</span>
        {cityP && (
          <div
            className="absolute z-1 h-3 w-3 rotate-45 rounded-xs border-2 border-amber-100 bg-amber-400 shadow-[0_0_7px_rgba(251,191,36,0.8)]"
            style={{ left: cityP.x - 6, top: cityP.y - 6 }}
            title={`City core · ${Math.round(cityP.distance)} m`}
          />
        )}
        {gameRef.dragons.map((d) => {
          const p = toRadar(d.pos)
          const size = d.isBoss ? 12 : d.variant === 'drake' ? 10 : 9
          return (
            <div
              key={d.id}
              className={`absolute z-2 border border-white/80 bg-rose-500 shadow-[0_0_7px_rgba(244,63,94,0.8)] ${d.isBoss ? 'animate-pulse' : ''}`}
              style={{
                left: p.x - size / 2, top: p.y - size / 2, width: size, height: size,
                clipPath: p.outside ? 'polygon(50% 0, 100% 100%, 0 100%)' : 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
                transform: p.outside ? `rotate(${p.angle}deg)` : undefined,
              }}
              title={`${d.isBoss ? 'Boss dragon' : 'Dragon'} · ${Math.round(p.distance)} m${p.outside ? ' · beyond radar range' : ''}`}
            />
          )
        })}
        {gameRef.buildings.filter((b) => b.burning).map((b) => {
          const p = toRadar({ x: b.x, z: b.z })
          return (
            <div
              key={b.id}
              className="absolute z-3 h-2.5 w-2.5 rotate-45 border border-amber-100 bg-orange-500 shadow-[0_0_6px_rgba(249,115,22,0.9)]"
              style={{ left: p.x - 5, top: p.y - 5 }}
              title={`Burning building · ${Math.round(p.distance)} m`}
            />
          )
        })}
        <div
          className="absolute z-4 left-1/2 top-1/2 h-0 w-0 border-x-[6px] border-b-13 border-x-transparent border-b-cyan-200 drop-shadow-[0_0_4px_rgba(103,232,249,0.9)]"
          style={{ transform: `translate(-50%, -50%) rotate(${heading}deg)` }}
          title="Your aircraft · nose points in your heading"
        />
      </div>
      <div className="flex w-32 flex-col items-center rounded-b-lg border border-cyan-300/20 bg-slate-950/85 px-1 py-1 text-[8px] font-semibold text-slate-200">
        <div className="flex justify-center gap-2">
          <span className="text-cyan-200">▲ YOU</span>
          <span className="text-rose-300">◆ DRAGON</span>
        </div>
        <div className="flex justify-center gap-2">
          <span className="text-amber-200">◇ CITY CORE</span>
          <span className="text-orange-300">■ FIRE</span>
        </div>
      </div>
    </div>
  )
}

function Analyst({ collapsed = false }) {
  const showAnalyst = useGameStore((s) => s.showAnalyst)
  const [msgs, setMsgs] = useState([])
  useEffect(() => {
    const id = setInterval(() => {
      const store = useGameStore.getState()
      const out = []
      const burning = gameRef.buildings.filter((b) => b.burning).length
      if (burning) out.push(`🔥 ${burning} rooftop${burning > 1 ? 's' : ''} on fire — kill the raider that lit ${burning > 1 ? 'them' : 'it'} to douse!`)
      const close = gameRef.dragons.filter((d) => d.pos.distanceTo(gameRef.planePos) < 110).length
      if (close) out.push(`⚠️ ${close} hostile${close > 1 ? 's' : ''} closing on your wing`)
      const onSix = gameRef.dragons.filter((d) => d.pos.clone().sub(gameRef.planePos).normalize().dot(gameRef.forward) < -0.5 && d.pos.distanceTo(gameRef.planePos) < 180).length
      if (onSix) out.push(`😰 Threat on your six! Break and climb!`)
      if (store.planeHealth < 30) out.push(`🛠️ Airframe critical (${store.planeHealth}%)`)
      if (store.cityHealth < 30) out.push(`🏙️ City integrity low (${store.cityHealth}%)`)
      if (gameRef.bossPhase !== gameRef.lastBossPhase) { gameRef.lastBossPhase = gameRef.bossPhase; out.push(`🐉 Boss phase ${gameRef.bossPhase}!`) }
      if (gameRef.rocketCd <= 0) out.push(`🚀 Sky rockets ready — press F near a target`)
      else out.push(`🚀 Rockets reloading (${Math.ceil(gameRef.rocketCd)}s)`)
      if (gameRef.gunOverheated) out.push(`🔥 Guns overheated — let them vent`)
      else if ((gameRef.gunHeat || 0) >= 70) out.push(`🔥 Gun heat high — ease off the trigger`)
      if (gameRef.boost < 25) out.push(`⚡ Boost low — ease off Shift`)
      if (!out.length) out.push(`✅ All clear. City holding.`)
      setMsgs(out.slice(0, 4))
    }, 600)
    return () => clearInterval(id)
  }, [])
  if (!showAnalyst || collapsed) return null
  return (
    <div className="absolute right-4 top-44 w-64 bg-slate-950/80 backdrop-blur rounded-2xl border border-cyan-400/30 p-3 pointer-events-none">
      <p className="text-[10px] tracking-widest text-cyan-300 font-bold uppercase">🎙️ Tactical Analyst <span className="text-slate-500">[H]</span></p>
      <ul className="mt-2 space-y-1">{msgs.map((m, i) => <li key={i} className="text-xs text-slate-200">{m}</li>)}</ul>
    </div>
  )
}

export default function HUD() {
  const mission = useGameStore((s) => s.currentMission)
  const cityHealth = useGameStore((s) => s.cityHealth)
  const cityMaxHealth = useGameStore((s) => s.cityMaxHealth)
  const dragonsLeft = useGameStore((s) => s.dragonsLeft)
  const timeLeft = useGameStore((s) => s.timeLeft)
  const kills = useGameStore((s) => s.kills)
  const planeHealth = useGameStore((s) => s.planeHealth)
  const planeMaxHealth = useGameStore((s) => s.planeMaxHealth)
  const throttle = useGameStore((s) => s.throttle)
  const boost = useGameStore((s) => s.boost)
  const rocketCd = useGameStore((s) => s.rocketCd)
  const paused = useGameStore((s) => s.paused)
  const showDebug = useGameStore((s) => s.showDebug)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const showTutorial = useGameStore((s) => s.showTutorial)
  const dismissTutorial = useGameStore((s) => s.dismissTutorial)
  const togglePause = useGameStore((s) => s.togglePause)
  const goHangar = useGameStore((s) => s.goHangar)
  const isEndless = useGameStore((s) => s.isEndless)
  const runCoins = useGameStore((s) => s.runCoins)
  const reticleRef = useRef()
  const [, setTick] = useState(0)
  const [bossFlash, setBossFlash] = useState(0)

  useEffect(() => {
    // Move the reticle via DOM style instead of React state: mousemove fires
    // far more often than a render is useful, and this re-rendered the whole HUD.
    const onMove = (e) => {
      const el = reticleRef.current
      if (el) { el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px` }
    }
    window.addEventListener('mousemove', onMove)
    const id = setInterval(() => {
      setTick((t) => t + 1)
      // Boss phase telegraph: screen-edge flash when the phase counter changes.
      if (gameRef.bossPhase !== gameRef.lastBossFlashPhase) {
        gameRef.lastBossFlashPhase = gameRef.bossPhase
        setBossFlash(1)
      }
    }, 250)
    return () => { window.removeEventListener('mousemove', onMove); clearInterval(id) }
  }, [])

  useEffect(() => {
    if (bossFlash <= 0) return
    const id = setTimeout(() => setBossFlash(0), 800)
    return () => clearTimeout(id)
  }, [bossFlash])

  if (!mission) return null
  const pct = cityMaxHealth ? Math.round((cityHealth / cityMaxHealth) * 100) : 0
  const planePct = planeMaxHealth ? Math.round((planeHealth / planeMaxHealth) * 100) : 0
  const barColor = pct > 50 ? 'bg-emerald-400' : pct > 25 ? 'bg-amber-400' : 'bg-red-500'
  const rocketUnlocked = isEndless || mission.id >= 4
  // Gun heat is read straight from the runtime (no per-frame store writes).
  const heat = gunHeatState(gameRef.gunHeat || 0, !!gameRef.gunOverheated)
  const heatColor = heat.overheated ? 'bg-red-500' : heat.warning ? 'bg-amber-400' : 'bg-emerald-400'
  const heatText = heat.overheated ? 'text-red-300 font-bold' : heat.warning ? 'text-amber-300' : 'text-slate-400'

  // HUD Priority Ladder: tier 1 (lock ring + telegraphs) is always visible;
  // tier 3 (analyst, control hints) folds away when the fight gets busy.
  const threatCount = gameRef.dragons?.length || 0
  const burningCount = gameRef.buildings?.filter((b) => b.burning).length || 0
  const { collapseTier3, dimTier2 } = hudPriorityState({
    threatCount, burningCount, planeHealth, planeMaxHealth,
  })
  const locked = !!gameRef.aimTargetId

  const highContrast = useGameStore((s) => s.highContrast)
  return (
    <div className={`absolute inset-0 pointer-events-none ${highContrast ? '[&_h2]:text-2xl [&_p]:text-sm' : ''}`}>
      {/* Single screen-space aim-assist circle, sized to the target's apparent scale. */}
      {gameRef.aimTargetPos && gameRef.camera && (() => {
        const v = gameRef.aimTargetPos.clone().project(gameRef.camera)
        if (v.z <= 0 || v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) return null
        const x = (v.x * 0.5 + 0.5) * window.innerWidth
        const y = (-v.y * 0.5 + 0.5) * window.innerHeight
        const distance = Math.max(1, gameRef.aimTargetPos.distanceTo(gameRef.camera.position))
        const fov = THREE.MathUtils.degToRad(gameRef.camera.fov || 60)
        // Approximate on-screen radius from rendered dragon size. Kept tight so
        // the indicator marks the body without blanketing the target.
        const worldRadius = 3.6 * (gameRef.aimTargetScale || 1)
        const radius = THREE.MathUtils.clamp(
          (worldRadius * window.innerHeight) / (2 * distance * Math.tan(fov / 2)),
          14,
          56,
        )
        return (
          <div
            className={`fixed z-20 rounded-full border pointer-events-none ${locked ? 'border-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.8)]' : 'border-lime-300/70 border-dashed'}`}
            style={{
              left: x - radius,
              top: y - radius,
              width: radius * 2,
              height: radius * 2,
              boxShadow: '0 0 8px rgba(57,255,20,0.65), inset 0 0 5px rgba(57,255,20,0.18)',
            }}
          >
            <span className="absolute left-1/2 top-[-3px] h-1.5 w-px -translate-x-1/2 bg-lime-200" />
            <span className="absolute bottom-[-3px] left-1/2 h-1.5 w-px -translate-x-1/2 bg-lime-200" />
            <span className="absolute left-[-3px] top-1/2 h-px w-1.5 -translate-y-1/2 bg-lime-200" />
            <span className="absolute right-[-3px] top-1/2 h-px w-1.5 -translate-y-1/2 bg-lime-200" />
          </div>
        )
      })()}
      {/* Skyfang reticle */}
      <div ref={reticleRef} className="fixed z-30 pointer-events-none" style={{ left: -100, top: -100, transform: 'translate(-50%, -50%)' }}>
        <div className="relative w-12 h-12">
          <div className="absolute left-1/2 top-0 -translate-x-1/2 w-0.5 h-3.5 bg-lime-400 shadow-[0_0_8px_#39ff14]" />
          <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-0.5 h-3.5 bg-lime-400 shadow-[0_0_8px_#39ff14]" />
          <div className="absolute top-1/2 left-0 -translate-y-1/2 h-0.5 w-3.5 bg-lime-400 shadow-[0_0_8px_#39ff14]" />
          <div className="absolute top-1/2 right-0 -translate-y-1/2 h-0.5 w-3.5 bg-lime-400 shadow-[0_0_8px_#39ff14]" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border-2 border-lime-400 bg-lime-400/40" />
        </div>
      </div>

      {/* Click-to-take-control prompt */}
      {!gameRef.mouseControl && !paused && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-slate-950/85 border border-cyan-400/50 rounded-2xl px-6 py-4 text-center">
          <p className="text-white font-black text-lg">🖱️ Free aim — move mouse to aim</p>
          <p className="text-slate-300 text-xs mt-1">Mouse = free reticle only (plane won't chase it) • W/S pitch • A/D roll • LMB fire</p>
        </div>
      )}

      {/* Tutorial (Skyfang T = skip) */}
      {showTutorial && !locked && (
        <div className="absolute left-1/2 top-24 -translate-x-1/2 bg-slate-950/90 border border-amber-400/50 rounded-2xl px-5 py-4 w-105 max-w-[90vw] pointer-events-auto">
          <div className="flex justify-between items-center"><h3 className="text-amber-300 font-black">📘 Flight Tutorial</h3><button onClick={dismissTutorial} className="text-slate-400 hover:text-white text-xs font-bold">SKIP [T] ✕</button></div>
          <ul className="text-slate-200 text-xs mt-2 space-y-1 list-disc list-inside">
            <li>Mouse: free aim reticle (plane does NOT chase it — shoot sideways)</li>
            <li>LMB (hold): fire machine guns — watch the heat bar, bursts cool it</li>
            <li>RMB (hold): precision aim — slower, zoomed</li>
            <li>F: sky rockets {mission.id >= 4 ? '(unlocked!)' : '(from mission 4)'}</li>
            <li>W/S: pitch up/down (plane up/down) • ↑/↓ or wheel: throttle • A/D: roll • Q/E: evasive roll • Shift: boost</li>
            <li>C: camera ({CAM_NAMES[cameraMode]}) • R: recenter to city • Esc/P: pause</li>
          </ul>
        </div>
      )}

      <div className={`absolute top-0 left-0 right-0 flex flex-wrap gap-3 items-start justify-between p-4 ${dimTier2 ? 'opacity-60' : ''}`}>
        <div className="bg-slate-950/70 backdrop-blur rounded-2xl px-4 py-3 border border-white/10 min-w-55">
          <p className="text-[10px] tracking-widest text-cyan-300 font-bold uppercase">{isEndless ? '♾️ Endless' : `Mission ${mission.id} / 15`} • {weatherForMission(mission.id).label}</p>
          <h2 className="text-white font-extrabold">{mission.name}{bossForMission(mission.id) ? ` — 🐉 ${bossForMission(mission.id).name}` : ''}</h2>
          <p className="text-lime-300 text-xs mt-1">Kills: {kills} • 🪙 +{runCoins}</p>
          <div className="mt-2">
            <div className="flex justify-between text-[10px] text-slate-400"><span>✈️ Airframe</span><span>{planeHealth}/{planeMaxHealth}</span></div>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden"><div className={`h-full ${planePct > 50 ? 'bg-cyan-400' : 'bg-red-500'}`} style={{ width: `${planePct}%` }} /></div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1"><span>Throttle {Math.round(throttle * 100)}%</span><span>Boost {Math.round(boost)}%</span></div>
            <div className="flex justify-between text-[10px] text-cyan-300 font-mono mt-1">
              <span>ALT {Math.round((gameRef.altitude || 0))} m</span>
              <span>SPD {Math.round((gameRef.airspeed || 0))} km/h</span>
              <span>{gameRef.boosting ? '⚡BOOST' : ''}{gameRef.precision ? ' 🎯PREC' : ''}</span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-amber-400" style={{ width: `${boost}%` }} /></div>
            <p className={`text-[10px] mt-1 ${!rocketUnlocked ? 'text-slate-500' : rocketCd <= 0 ? 'text-emerald-300' : 'text-slate-400'}`}>
              🚀 Rockets [F] {rocketCd <= 0 ? 'READY' : `${rocketCd.toFixed(1)}s`}
            </p>
            <div className="flex justify-between text-[10px] mt-1.5">
              <span className={heatText}>🔥 Gun heat</span>
              <span className={heatText}>{heat.overheated ? 'OVERHEATED — VENTING' : `${heat.percent}%`}</span>
            </div>
            <div
              className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden"
              role="progressbar"
              aria-label="Gun heat"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={heat.percent}
            >
              <div className={`h-full ${heatColor} transition-all duration-150`} style={{ width: `${heat.percent}%` }} />
            </div>
            <p className="text-[10px] text-slate-400">📷 {CAM_NAMES[cameraMode]} [C] • {gameRef.precision ? '🎯 PRECISION' : ''} {gameRef.evasiveCd > 0 ? `🌀 Evade ${gameRef.evasiveCd.toFixed(1)}s` : '🌀 Evade ready [Q/E]'}</p>
          </div>
        </div>

        <div className="bg-slate-950/70 backdrop-blur rounded-2xl px-5 py-3 border border-white/10 text-center">
          <p className="text-[10px] tracking-widest text-slate-400 font-bold uppercase">{isEndless ? 'Hostiles' : 'Dragons Left'}</p>
          <p className="text-3xl font-black text-red-400">{dragonsLeft}</p>
        </div>

        <div className="bg-slate-950/70 backdrop-blur rounded-2xl px-4 py-3 border border-white/10 w-65">
          <div className="flex justify-between text-xs"><span className="text-slate-300 font-bold">🏙️ City Life</span><span className="text-white font-bold">{cityHealth} / {cityMaxHealth}</span></div>
          <div className="w-full h-4 bg-slate-800 rounded-full overflow-hidden mt-2 border border-white/10"><div className={`h-full ${barColor} transition-all duration-300`} style={{ width: `${pct}%` }} /></div>
          <div className="flex justify-between items-center mt-2">
            <span className="text-slate-400 text-xs">{isEndless ? '⏱ Survival' : '🎯 Mission Progress'}</span>
            <span className="font-black text-lg text-white">{isEndless ? fmt(timeLeft) : `${kills}/${mission.dragonCount} down`}</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">No timer — lose only if city life hits 0. Kill all dragons to win.</p>
        </div>
      </div>

      {/* Radar — bottom left */}
      <div className="absolute left-4 bottom-16">
        <Radar />
      </div>

      {gameRef.crashFlash > 0 && (
        <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 120px rgba(255,0,0,0.7)', opacity: gameRef.crashFlash }} />
      )}
      {bossFlash > 0 && (
        <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 130px rgba(239,68,68,0.6)', opacity: bossFlash, transition: 'opacity 700ms' }} />
      )}
      {gameRef.rocketMsgT > 0 && gameRef.rocketMsg && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 bg-slate-950/85 border border-red-500/50 text-red-300 font-bold px-4 py-2 rounded-full">{gameRef.rocketMsg}</div>
      )}
      {gameRef.overheatMsgT > 0 && (
        <div className="absolute top-36 left-1/2 -translate-x-1/2 bg-slate-950/85 border border-amber-400/60 text-amber-200 font-bold px-4 py-2 rounded-full">🔥 GUNS OVERHEATED — venting</div>
      )}
      {gameRef.outOfBounds && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 bg-red-600/80 text-white font-black px-4 py-2 rounded-full animate-pulse">⚠️ RETURN TO COMBAT ZONE — arena limit 650m</div>
      )}
      {/* Speed lines while boosting (disabled with Reduce Motion) */}
      {gameRef.boosting && !useGameStore.getState().reduceMotion && (
        <div className="absolute inset-0 pointer-events-none opacity-40" style={{ background: 'repeating-conic-gradient(from 0deg at 50% 50%, transparent 0deg 8deg, rgba(255,255,255,0.15) 8deg 9deg)' }} />
      )}
      {/* Missile lock-on indicator (reticle near a dragon) */}
      {gameRef.dragons.some((d) => d.pos.distanceTo(gameRef.planePos) < 180) && rocketCd <= 0 && (isEndless || mission.id >= 4) && (
        <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 border-2 border-red-500 rounded-lg px-2 py-0.5 text-red-400 text-[10px] font-bold tracking-widest animate-pulse pointer-events-none">LOCK [F]</div>
      )}

      <Analyst collapsed={collapseTier3} />

      {showDebug && (
        <div className="absolute left-4 bottom-16 bg-black/80 text-lime-300 text-[11px] font-mono rounded-xl p-3 border border-lime-400/30">
          <div>frame: {gameRef.frameMs.toFixed(1)}ms • lasers: {gameRef.lasers.length} • dragons: {gameRef.dragons.length} • fireballs: {gameRef.fireballs.length}</div>
          <div>pos: {gameRef.planePos.x.toFixed(0)}, {gameRef.planePos.y.toFixed(0)}, {gameRef.planePos.z.toFixed(0)} • throttle: {(gameRef.throttle * 100).toFixed(0)}% • cam: {CAM_NAMES[cameraMode]}</div>
          <div>burning: {gameRef.buildings.filter((b) => b.burning).length} • rubble: {gameRef.buildings.filter((b) => b.rubble).length}</div>
          <div>draw calls: {gameRef.rendererInfo?.calls ?? '—'} • tris: {((gameRef.rendererInfo?.tris || 0) / 1000).toFixed(0)}k • geoms: {gameRef.rendererInfo?.geoms ?? '—'} • tex: {gameRef.rendererInfo?.tex ?? '—'}</div>
        </div>
      )}

      {paused && (
        <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center pointer-events-auto">
          <div className="text-center bg-slate-900/90 border border-white/15 rounded-3xl p-8">
            <h2 className="text-4xl font-black text-white">⏸ PAUSED</h2>
            <p className="text-slate-300 mt-2 text-sm">Esc / P to resume</p>
            <div className="flex flex-col gap-2 mt-5 w-56">
              <button onClick={togglePause} className="bg-cyan-500 hover:bg-cyan-400 text-white font-bold py-2.5 rounded-xl">▶ Resume</button>
              <button onClick={goHangar} className="bg-white/10 hover:bg-white/20 text-white font-bold py-2.5 rounded-xl">Hangar</button>
            </div>
          </div>
        </div>
      )}

      {!collapseTier3 && (
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-950/60 backdrop-blur rounded-full px-4 py-1.5 text-slate-300 text-xs whitespace-nowrap">
        Mouse free-aim • LMB fire (watch heat) • RMB precision • F rockets • W/S pitch up/down • ↑/↓ throttle • A/D roll • Q/E evade • Shift boost • C camera • R recenter
      </div>
      )}
    </div>
  )
}
