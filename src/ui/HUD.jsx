import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useGameStore } from '../store.js'
import { gameRef } from '../game/gameRef.js'
import { gunHeatState } from '../game/weapons.js'
import { hudPriorityState } from '../game/hudPriority.js'
import { weatherForMission, bossForMission } from '../config/aircraft.js'
import {
  Zap, Shield, Target, AlertTriangle, Radio, Crosshair,
  Flame, MapPin, TriangleAlert, Loader2, RotateCcw,
  MousePointer, Keyboard, SkipForward, Pause, Play,
  Settings, X, ArrowUpRight, ChevronRight, ChevronLeft,
  Move, Eye, Minimize2, Circle, Maximize2,
} from 'lucide-react'

function fmt(s) {
  const v = Math.max(0, Math.ceil(s || 0))
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}
const CAM_NAMES = ['Chase', 'Close', 'Wide']

// Crosshair size presets (base size in pixels)
const CROSSHAIR_SIZES = { 1: 16, 2: 20, 3: 26, 4: 32 }
const CROSSHAIR_GAPS = { 0: 0, 1: 2, 2: 4, 3: 6, 4: 8 }
const CROSSHAIR_STYLES = ['default', 'dot', 'cross', 'gap', 'dynamic', 'circle', 'circle-dot', 'tshape']
const AIM_STYLES = ['circle', 'brackets', 'dot', 'cross']
const OPACITIES = [0.3, 0.5, 0.7, 1.0]

function CrosshairRenderer({ style, color, size, gap, opacity }) {
  const baseSize = CROSSHAIR_SIZES[size] || 20
  const gapSize = CROSSHAIR_GAPS[gap] || 4
  const strokeWidth = Math.max(1, baseSize * 0.06)
  const centerSize = baseSize * 0.18

  const styles = {
    default: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'dot', size: centerSize },
    },
    dot: { lines: [], center: { type: 'dot', size: baseSize * 0.25 } },
    cross: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: '100%' },
        { x1: '0%', y1: '50%', x2: '100%', y2: '50%' },
      ],
      center: { type: 'none' },
    },
    gap: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'none' },
    },
    dynamic: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'dot', size: centerSize * 0.8 },
    },
    circle: { lines: [], center: { type: 'circle', size: baseSize * 0.6, stroke: strokeWidth } },
    'circle-dot': {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'circle', size: baseSize * 0.4, stroke: strokeWidth },
    },
    tshape: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: '100%' },
        { x1: '0%', y1: '30%', x2: '100%', y2: '30%' },
      ],
      center: { type: 'none' },
    },
  }

  const config = styles[style] || styles.default
  const lineStyle = { stroke: color, strokeWidth, strokeLinecap: 'round', opacity }

  return (
    <svg width={baseSize} height={baseSize} viewBox={`0 0 ${baseSize} ${baseSize}`} style={{ filter: `drop-shadow(0 0 ${strokeWidth * 2}px ${color})` }}>
      {config.lines.map((line, i) => <line key={i} {...line} {...lineStyle} />)}
      {config.center.type === 'dot' && <circle cx="50%" cy="50%" r={config.center.size / 2} fill={color} opacity={opacity} />}
      {config.center.type === 'circle' && <circle cx="50%" cy="50%" r={config.center.size / 2} fill="none" stroke={color} strokeWidth={config.center.stroke} opacity={opacity} />}
    </svg>
  )
}

// Segmented tactical gauge. The segment slits are drawn with an overlay so the
// value itself stays a single smoothly-interpolated fill.
function SegMeter({ value, max = 100, tone = 'cyan', label }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100))
  return (
    <div className={`hud-meter hud-meter-${tone}`} role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max}>
      <i style={{ width: `${pct}%` }} />
    </div>
  )
}

// Radar Component — logic unchanged, restyled as an aviation scope.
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

  const radarItems = []
  if (cityP) radarItems.push({ label: 'City Core', distance: Math.round(cityP.distance) })
  gameRef.dragons.forEach((d) => {
    const p = toRadar(d.pos)
    radarItems.push({ label: d.isBoss ? 'Boss Dragon' : 'Dragon', distance: Math.round(p.distance), hostile: true })
  })
  gameRef.buildings.filter((b) => b.burning).forEach((b) => {
    const p = toRadar({ x: b.x, z: b.z })
    radarItems.push({ label: 'Burning Building', distance: Math.round(p.distance) })
  })

  const nearestHostile = radarItems.filter((i) => i.hostile).sort((a, b) => a.distance - b.distance)[0]

  return (
    <div className="hud-radar" role="img" aria-label={`Radar showing ${radarItems.length} contacts within ${RANGE}m`}>
      <div className="hud-radar-head hud-bevel">
        <span><Radio className="w-3 h-3" aria-hidden="true" /> RADAR</span>
        <span className="hud-mono">N-UP · {RANGE}m</span>
      </div>
      <div className="hud-radar-scope" style={{ width: SIZE, height: SIZE }}>
        <div className="hud-radar-ring" style={{ inset: CENTER - RADIUS * 0.66 }} />
        <div className="hud-radar-ring" style={{ inset: CENTER - RADIUS * 0.33 }} />
        <div className="hud-radar-axis" style={{ left: CENTER }} />
        <div className="hud-radar-axis" style={{ top: CENTER, width: '100%', height: 1 }} />
        <span className="hud-cardinal hud-cardinal-n">N</span>
        <span className="hud-cardinal hud-cardinal-e">E</span>
        <span className="hud-cardinal hud-cardinal-s">S</span>
        <span className="hud-cardinal hud-cardinal-w">W</span>

        {cityP && (
          <div className="hud-contact-city" style={{ left: cityP.x - 6, top: cityP.y - 6 }} aria-label={`City core · ${Math.round(cityP.distance)} m`} />
        )}

        {gameRef.dragons.map((d) => {
          const p = toRadar(d.pos)
          const size = d.isBoss ? 12 : d.variant === 'drake' ? 10 : 9
          return (
            <div
              key={d.id}
              className={`hud-contact-hostile ${d.isBoss ? 'boss' : ''}`}
              style={{
                left: p.x - size / 2, top: p.y - size / 2, width: size, height: size,
                clipPath: p.outside ? 'polygon(50% 0, 100% 100%, 0 100%)' : 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
                transform: p.outside ? `rotate(${p.angle}deg)` : undefined,
              }}
              aria-label={`${d.isBoss ? 'Boss dragon' : 'Dragon'} · ${Math.round(p.distance)} m${p.outside ? ' · beyond radar range' : ''}`}
            />
          )
        })}

        {gameRef.buildings.filter((b) => b.burning).map((b) => {
          const p = toRadar({ x: b.x, z: b.z })
          return <div key={b.id} className="hud-contact-fire" style={{ left: p.x - 5, top: p.y - 5 }} aria-label={`Burning building · ${Math.round(p.distance)} m`} />
        })}

        <div className="hud-contact-self" style={{ transform: `translate(-50%, -50%) rotate(${heading}deg)` }} aria-label="Your aircraft · nose points in your heading" />
      </div>

      <div className="hud-radar-legend" role="list" aria-label="Radar contacts">
        <span role="listitem"><Crosshair className="w-3 h-3" aria-hidden="true" /> YOU</span>
        <span role="listitem" className="hostile"><Target className="w-3 h-3" aria-hidden="true" /> HOSTILE</span>
        <span role="listitem" className="city"><MapPin className="w-3 h-3" aria-hidden="true" /> CITY</span>
        <span role="listitem" className="fire"><Flame className="w-3 h-3" aria-hidden="true" /> FIRE</span>
      </div>

      {(nearestHostile || cityP) && (
        <div className="hud-proximity hud-bevel" aria-hidden="true">
          {nearestHostile && <span><Target className="w-3 h-3" aria-hidden="true" /> {nearestHostile.label.toUpperCase()} <b className="hud-mono">{nearestHostile.distance}m</b></span>}
          {cityP && <span><MapPin className="w-3 h-3" aria-hidden="true" /> CITY CORE <b className="hud-mono">{Math.round(cityP.distance)}m</b></span>}
        </div>
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {radarItems.map((item, i) => <span key={i}>{item.label} at {item.distance} meters. </span>)}
      </div>
    </div>
  )
}

// Tactical Analyst Panel
function Analyst({ collapsed = false }) {
  const showAnalyst = useGameStore((s) => s.showAnalyst)
  const [msgs, setMsgs] = useState([])
  useEffect(() => {
    const id = setInterval(() => {
      const store = useGameStore.getState()
      const out = []
      const burning = gameRef.buildings.filter((b) => b.burning).length
      if (burning) out.push(`${burning} rooftop${burning > 1 ? 's' : ''} on fire — kill the raider that lit ${burning > 1 ? 'them' : 'it'} to douse!`)
      const close = gameRef.dragons.filter((d) => d.pos.distanceTo(gameRef.planePos) < 110).length
      if (close) out.push(`${close} hostile${close > 1 ? 's' : ''} closing on your wing`)
      const onSix = gameRef.dragons.filter((d) => d.pos.clone().sub(gameRef.planePos).normalize().dot(gameRef.forward) < -0.5 && d.pos.distanceTo(gameRef.planePos) < 180).length
      if (onSix) out.push('Threat on your six! Break and climb!')
      if (store.planeHealth < 30) out.push(`Airframe critical (${store.planeHealth}%)`)
      if (store.cityHealth < 30) out.push(`City integrity low (${store.cityHealth}%)`)
      if (gameRef.bossPhase !== gameRef.lastBossPhase) { gameRef.lastBossPhase = gameRef.bossPhase; out.push(`Boss phase ${gameRef.bossPhase}!`) }
      if (gameRef.rocketCd <= 0) out.push('Sky rockets ready — press F near a target')
      else out.push(`Rockets reloading (${Math.ceil(gameRef.rocketCd)}s)`)
      if (gameRef.gunOverheated) out.push('Guns overheated — let them vent')
      else if ((gameRef.gunHeat || 0) >= 70) out.push('Gun heat high — ease off the trigger')
      if (gameRef.boost < 25) out.push('Boost low — ease off Shift')
      if (!out.length) out.push('All clear. City holding.')
      setMsgs(out.slice(0, 4))
    }, 600)
    return () => clearInterval(id)
  }, [])
  if (!showAnalyst || collapsed) return null
  return (
    <div className="hud-analyst hud-bevel" role="region" aria-label="Tactical Analyst" aria-live="polite">
      <p className="hud-eyebrow"><Radio className="w-3 h-3" aria-hidden="true" /> TACTICAL ANALYST <span className="hud-kbd">H</span></p>
      <ul role="list">{msgs.map((m, i) => <li key={i}>{m}</li>)}</ul>
    </div>
  )
}

// Reticle lab primitives
function LabRow({ label, children }) {
  return (
    <div className="hud-lab-row">
      <span className="hud-lab-label">{label}</span>
      <div className="hud-lab-options">{children}</div>
    </div>
  )
}
function Opt({ active, onClick, children, label }) {
  return <button type="button" className={`hud-opt ${active ? 'active' : ''}`} onClick={onClick} aria-pressed={active} aria-label={label}>{children}</button>
}
function Toggle({ label, checked, onChange, icon: Icon, value }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-pressed={checked} className={`hud-toggle ${checked ? 'on' : ''}`} onClick={onChange}>
      <span className="hud-toggle-label"><Icon className="w-3.5 h-3.5" aria-hidden="true" /> {label}</span>
      <span className="hud-toggle-value hud-mono">{value ?? (checked ? 'ON' : 'OFF')}</span>
      <span className="hud-switch"><i /></span>
    </button>
  )
}
function HslSlider({ label, min, max, value, onChange, gradient, unit }) {
  return (
    <div className="hud-slider">
      <label><span>{label}</span><span className="hud-mono">{value}{unit}</span></label>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={`Crosshair ${label.toLowerCase()}`} />
      <div className="hud-slider-gradient" style={{ background: gradient }} />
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
  // Aim Assist & Crosshair settings
  const aimAssist = useGameStore((s) => s.aimAssist)
  const aimAssistStyle = useGameStore((s) => s.aimAssistStyle)
  const crosshairStyle = useGameStore((s) => s.crosshairStyle)
  const crosshairColor = useGameStore((s) => s.crosshairColor)
  const crosshairColorH = useGameStore((s) => s.crosshairColorH)
  const crosshairColorS = useGameStore((s) => s.crosshairColorS)
  const crosshairColorL = useGameStore((s) => s.crosshairColorL)
  const crosshairSize = useGameStore((s) => s.crosshairSize)
  const crosshairGap = useGameStore((s) => s.crosshairGap)
  const crosshairOpacity = useGameStore((s) => s.crosshairOpacity)
  // Setters for crosshair & aim assist customization
  const setAimAssist = useGameStore((s) => s.setAimAssist)
  const setAimAssistStyle = useGameStore((s) => s.setAimAssistStyle)
  const setCrosshairStyle = useGameStore((s) => s.setCrosshairStyle)
  const setCrosshairColor = useGameStore((s) => s.setCrosshairColor)
  const setCrosshairColorH = useGameStore((s) => s.setCrosshairColorH)
  const setCrosshairColorS = useGameStore((s) => s.setCrosshairColorS)
  const setCrosshairColorL = useGameStore((s) => s.setCrosshairColorL)
  const setCrosshairSize = useGameStore((s) => s.setCrosshairSize)
  const setCrosshairGap = useGameStore((s) => s.setCrosshairGap)
  const setCrosshairOpacity = useGameStore((s) => s.setCrosshairOpacity)
  const reticleRef = useRef()
  const resumeRef = useRef(null)
  const [, setTick] = useState(0)
  const [bossFlash, setBossFlash] = useState(0)

  useEffect(() => {
    const onMove = (e) => {
      const el = reticleRef.current
      if (el) { el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px` }
    }
    window.addEventListener('mousemove', onMove)
    const id = setInterval(() => {
      setTick((t) => t + 1)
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

  useEffect(() => { if (paused) resumeRef.current?.focus() }, [paused])

  if (!mission) return null
  const pct = cityMaxHealth ? Math.round((cityHealth / cityMaxHealth) * 100) : 0
  const planePct = planeMaxHealth ? Math.round((planeHealth / planeMaxHealth) * 100) : 0
  const rocketUnlocked = isEndless || mission.id >= 4
  const heat = gunHeatState(gameRef.gunHeat || 0, !!gameRef.gunOverheated)
  const heatTone = heat.overheated ? 'crit' : heat.warning ? 'amber' : 'cyan'

  const threatCount = gameRef.dragons?.length || 0
  const burningCount = gameRef.buildings?.filter((b) => b.burning).length || 0
  const { collapseTier3, dimTier2 } = hudPriorityState({ threatCount, burningCount, planeHealth, planeMaxHealth })
  const locked = !!gameRef.aimTargetId
  const highContrast = useGameStore((s) => s.highContrast)
  const boss = bossForMission(mission.id)

  const onDialogKey = (e) => {
    if (e.key !== 'Tab') return
    const items = e.currentTarget.querySelectorAll('button:not([disabled]), input, [href]')
    if (!items.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  return (
    <div className={`hud-tactical ${highContrast ? 'hud-high-contrast' : ''}`}>
      {/* Aim Assist Circle */}
      {aimAssist && gameRef.aimTargetPos && gameRef.camera && (() => {
        const v = gameRef.aimTargetPos.clone().project(gameRef.camera)
        if (v.z <= 0 || v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) return null
        const x = (v.x * 0.5 + 0.5) * window.innerWidth
        const y = (-v.y * 0.5 + 0.5) * window.innerHeight
        const distance = Math.max(1, gameRef.aimTargetPos.distanceTo(gameRef.camera.position))
        const fov = THREE.MathUtils.degToRad(gameRef.camera.fov || 60)
        const worldRadius = 3.6 * (gameRef.aimTargetScale || 1)
        const radius = THREE.MathUtils.clamp((worldRadius * window.innerHeight) / (2 * distance * Math.tan(fov / 2)), 14, 56)
        const aimColor = locked ? '#F5B942' : crosshairColor

        const styles = {
          circle: {
            borderRadius: '50%', borderStyle: locked ? 'solid' : 'dashed', borderWidth: '2px',
            borderColor: aimColor, opacity: crosshairOpacity, backgroundColor: 'transparent',
          },
          brackets: {
            borderRadius: '0', borderStyle: 'solid', borderWidth: '3px', borderColor: aimColor,
            opacity: crosshairOpacity, backgroundColor: 'transparent',
            clipPath: 'polygon(0 0, 18% 0, 18% 100%, 0 100%, 0 0, 0 18%, 100% 18%, 100% 0, 0 0, 100% 0, 100% 82%, 82% 82%, 82% 100%, 100% 100%, 18% 100%, 18% 82%, 0 82%)',
          },
          dot: {
            borderRadius: '50%', borderStyle: 'none', borderWidth: '0', backgroundColor: aimColor,
            opacity: crosshairOpacity, width: Math.max(8, radius * 0.25) + 'px', height: Math.max(8, radius * 0.25) + 'px',
            margin: Math.max(0, radius - Math.max(8, radius * 0.25) / 2) + 'px',
          },
          cross: {
            borderRadius: '0', borderStyle: 'solid', borderWidth: '2px', borderColor: aimColor,
            opacity: crosshairOpacity, backgroundColor: 'transparent',
            clipPath: 'polygon(50% 0, 50% 30%, 65% 30%, 65% 65%, 50% 65%, 50% 100%, 35% 100%, 35% 65%, 0 65%, 0 30%, 35% 30%, 35% 0)',
          },
        }
        const style = styles[aimAssistStyle] || styles.circle
        const isDot = aimAssistStyle === 'dot'
        const containerSize = isDot ? Math.max(8, radius * 0.25) : radius * 2

        return (
          <div
            className={`hud-aim-ring ${locked ? 'locked' : ''}`}
            style={{ left: x - containerSize / 2, top: y - containerSize / 2, width: containerSize, height: containerSize, ...style }}
            aria-hidden="true"
          >
            {aimAssistStyle === 'circle' && !locked && (
              <>
                <span className="hud-aim-tick top" style={{ background: aimColor }} />
                <span className="hud-aim-tick bottom" style={{ background: aimColor }} />
                <span className="hud-aim-tick left" style={{ background: aimColor }} />
                <span className="hud-aim-tick right" style={{ background: aimColor }} />
              </>
            )}
          </div>
        )
      })()}

      {/* Reticle / Crosshair */}
      <div ref={reticleRef} className="hud-reticle" style={{ left: -100, top: -100 }}>
        <CrosshairRenderer style={crosshairStyle} color={crosshairColor} size={crosshairSize} gap={crosshairGap} opacity={crosshairOpacity} />
      </div>

      {/* Mouse Control Prompt */}
      {!gameRef.mouseControl && !paused && (
        <div className="hud-prompt hud-bevel" role="alert">
          <p><MousePointer className="w-5 h-5" aria-hidden="true" /> FREE AIM — MOVE MOUSE TO AIM</p>
          <span>Mouse = free reticle only · W climb / S descend · A/D roll · LMB fire</span>
        </div>
      )}

      {/* Tutorial */}
      {showTutorial && !locked && (
        <div className="hud-tutorial hud-bevel" role="dialog" aria-label="Flight Tutorial">
          <div className="hud-tutorial-head">
            <h3><Settings className="w-4 h-4" aria-hidden="true" /> FLIGHT TUTORIAL</h3>
            <button type="button" onClick={dismissTutorial}><SkipForward className="w-3 h-3" aria-hidden="true" /> SKIP <span className="hud-kbd">T</span> <X className="w-3 h-3" aria-hidden="true" /></button>
          </div>
          <ul>
            <li><Keyboard className="w-3 h-3" aria-hidden="true" /> Mouse: free aim reticle (plane does NOT chase it — shoot sideways)</li>
            <li><MousePointer className="w-3 h-3" aria-hidden="true" /> LMB (hold): fire machine guns — watch the heat bar, bursts cool it</li>
            <li><Target className="w-3 h-3" aria-hidden="true" /> RMB (hold): precision aim — slower, zoomed</li>
            <li><Zap className="w-3 h-3" aria-hidden="true" /> F: sky rockets {mission.id >= 4 ? '(unlocked!)' : '(from mission 4)'}</li>
            <li><Move className="w-3 h-3" aria-hidden="true" /> W: climb · S: descend (holds altitude) · ↑/↓ or wheel: throttle · A/D: roll · Q/E: evade · Shift: boost</li>
            <li><Eye className="w-3 h-3" aria-hidden="true" /> C: camera ({CAM_NAMES[cameraMode]}) · R: recenter · Esc/P: pause</li>
          </ul>
        </div>
      )}

      {/* ── TOP LEFT — MISSION + AIRCRAFT SYSTEMS ── */}
      <div className={`hud-corner hud-top-left ${dimTier2 ? 'hud-dim' : ''}`}>
        <div className="hud-module hud-bevel">
          <div className="hud-mission-badge">
            {isEndless ? <><Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> ENDLESS</> : <>MISSION {mission.id}/15</>}
            <span className="hud-badge-sep">·</span>
            <span className="hud-weather">{weatherForMission(mission.id).label}</span>
          </div>
          <h2 className="hud-mission-title">
            {mission.name}{boss && <> <span className="hud-dash">—</span> <Target className="w-3.5 h-3.5" aria-hidden="true" /> {boss.name}</>}
          </h2>
          <div className="hud-score" aria-label={`${kills} kills, ${runCoins} credits earned`}>
            <span><Target className="w-3 h-3" aria-hidden="true" /> KILLS <b className="hud-mono">{kills}</b></span>
            <i />
            <span><Zap className="w-3 h-3" aria-hidden="true" /> <b className="hud-mono">+{runCoins}</b> CR</span>
          </div>

          <div className="hud-systems">
            <div className="hud-gauge">
              <div className="hud-gauge-label"><span><Shield className="w-3 h-3" aria-hidden="true" /> AIRFRAME</span><b className="hud-mono">{planeHealth}/{planeMaxHealth}</b></div>
              <SegMeter value={planePct} tone={planePct <= 25 ? 'crit' : planePct <= 50 ? 'amber' : 'cyan'} label="Airframe health" />
            </div>
            <div className="hud-gauge">
              <div className="hud-gauge-label"><span>THROTTLE</span><b className="hud-mono">{Math.round(throttle * 100)}%</b></div>
              <SegMeter value={throttle * 100} tone="cyan" label="Throttle" />
            </div>
            <div className="hud-gauge">
              <div className="hud-gauge-label"><span>BOOST</span><b className="hud-mono">{Math.round(boost)}%</b></div>
              <SegMeter value={boost} tone="amber" label="Boost reserve" />
            </div>
          </div>

          <div className="hud-flight-data hud-mono">
            <span>ALT <b>{Math.round(gameRef.altitude || 0)}m</b></span>
            <span>SPD <b>{Math.round(gameRef.airspeed || 0)}km/h</b></span>
            <span className="hud-flight-flags">
              {gameRef.boosting && <Zap className="w-3 h-3" aria-label="Boost active" />}
              {gameRef.precision && <Crosshair className="w-3 h-3" aria-label="Precision aim" />}
            </span>
          </div>

          <div className="hud-weapons">
            <div className={`hud-rocket ${rocketUnlocked && rocketCd <= 0 ? 'ready' : ''}`} aria-live="polite">
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ROCKETS <span className="hud-kbd">F</span></span>
              <b className="hud-mono">{!rocketUnlocked ? 'LOCKED' : rocketCd <= 0 ? 'READY' : `${rocketCd.toFixed(1)}s`}</b>
              {rocketUnlocked && rocketCd > 0 && (
                <i className="hud-rocket-cd" style={{ width: `${Math.max(0, Math.min(100, (1 - rocketCd / 12) * 100))}%` }} />
              )}
            </div>
            <div className="hud-heat">
              <div className="hud-gauge-label">
                <span><Flame className="w-3 h-3" aria-hidden="true" /> GUN HEAT</span>
                <b className={`hud-mono ${heat.overheated ? 'hot' : ''}`} aria-live="polite">{heat.overheated ? 'VENTING' : `${heat.percent}%`}</b>
              </div>
              <SegMeter value={heat.percent} tone={heatTone} label="Gun heat" />
            </div>
          </div>
          {heat.overheated && <div className="hud-overheat-badge" role="status">OVERHEATED — VENTING</div>}

          <div className="hud-keycaps">
            <span className="hud-keycap"><span className="hud-kbd">C</span> CAM <b>{CAM_NAMES[cameraMode].toUpperCase()}</b></span>
            <span className="hud-keycap"><span className="hud-kbd">Q</span><span className="hud-kbd">E</span> EVADE <b>{gameRef.evasiveCd > 0 ? `${gameRef.evasiveCd.toFixed(1)}s` : 'READY'}</b></span>
          </div>
        </div>
      </div>

      {/* ── TOP RIGHT — OBJECTIVES ── */}
      <div className={`hud-corner hud-top-right ${dimTier2 ? 'hud-dim' : ''}`}>
        <div className="hud-module hud-bevel hud-objective">
          <div className="hud-objective-head"><span>OBJECTIVE</span><span className="hud-mono">{isEndless ? 'SURVIVAL' : `OP ${String(mission.id).padStart(2, '0')}`}</span></div>
          <div className="hud-city-row">
            <span><MapPin className="w-3 h-3" aria-hidden="true" /> CITY LIFE</span>
            <b className={`hud-mono ${pct <= 25 ? 'hot' : ''}`}>{cityHealth}<i>/{cityMaxHealth}</i></b>
          </div>
          <SegMeter value={pct} tone={pct <= 25 ? 'crit' : pct <= 50 ? 'amber' : 'cyan'} label="City integrity" />
          <div className="hud-hostile-row">
            <div className="hud-hostile-count">
              <Target className="w-4 h-4" aria-hidden="true" />
              <b className="hud-mono">{dragonsLeft}</b>
              <span>{isEndless ? 'HOSTILES' : 'DRAGONS LEFT'}</span>
            </div>
            <div className="hud-progress">
              <span className="hud-mono">{isEndless ? fmt(timeLeft) : `${kills}/${mission.dragonCount} DOWN`}</span>
              <SegMeter value={isEndless ? 100 : (kills / mission.dragonCount) * 100} tone="amber" label="Mission progress" />
            </div>
          </div>
        </div>
      </div>

      {/* ── BOTTOM LEFT — RADAR ── */}
      <div className="hud-corner hud-bottom-left"><Radar /></div>

      {/* Screen Flashes */}
      {gameRef.crashFlash > 0 && <div className="hud-flash" style={{ boxShadow: 'inset 0 0 120px rgba(255,0,0,0.7)', opacity: gameRef.crashFlash }} />}
      {bossFlash > 0 && <div className="hud-flash" style={{ boxShadow: 'inset 0 0 130px rgba(239,68,68,0.6)', opacity: bossFlash, transition: 'opacity 700ms' }} />}

      {/* Center Alerts */}
      {gameRef.rocketMsgT > 0 && gameRef.rocketMsg && (
        <div className="hud-alert hud-bevel danger" role="alert">{gameRef.rocketMsg}</div>
      )}
      {gameRef.overheatMsgT > 0 && (
        <div className="hud-alert hud-bevel warning" role="alert">
          <Flame className="w-4 h-4" aria-hidden="true" /> GUNS OVERHEATED — RELEASE TRIGGER
        </div>
      )}
      {gameRef.outOfBounds && (
        <div className="hud-alert hud-bevel danger" role="alert">
          <TriangleAlert className="w-4 h-4" aria-hidden="true" /> RETURN TO COMBAT ZONE <span className="hud-mono">650m LIMIT</span>
        </div>
      )}

      {/* Speed Lines */}
      {gameRef.boosting && !useGameStore.getState().reduceMotion && (
        <div className="hud-speedlines" style={{ background: 'repeating-conic-gradient(from 0deg at 50% 50%, transparent 0deg 8deg, rgba(255,255,255,0.15) 8deg 9deg)' }} />
      )}

      {/* Missile Lock Indicator */}
      {gameRef.dragons.some((d) => d.pos.distanceTo(gameRef.planePos) < 180) && rocketCd <= 0 && (isEndless || mission.id >= 4) && (
        <div className="hud-lock" aria-label="Rockets locked, press F">
          <Target className="w-3 h-3" aria-hidden="true" /> LOCK <span className="hud-kbd">F</span>
        </div>
      )}

      <Analyst collapsed={collapseTier3} />

      {/* Debug Panel */}
      {showDebug && (
        <div className="hud-debug hud-bevel">
          <div>frame: {gameRef.frameMs.toFixed(1)}ms · lasers: {gameRef.lasers.length} · dragons: {gameRef.dragons.length} · fireballs: {gameRef.fireballs.length}</div>
          <div>pos: {gameRef.planePos.x.toFixed(0)}, {gameRef.planePos.y.toFixed(0)}, {gameRef.planePos.z.toFixed(0)} · throttle: {(gameRef.throttle * 100).toFixed(0)}% · cam: {CAM_NAMES[cameraMode]}</div>
          <div>burning: {gameRef.buildings.filter((b) => b.burning).length} · rubble: {gameRef.buildings.filter((b) => b.rubble).length}</div>
          <div>draw calls: {gameRef.rendererInfo?.calls ?? '—'} · tris: {((gameRef.rendererInfo?.tris || 0) / 1000).toFixed(0)}k · geoms: {gameRef.rendererInfo?.geoms ?? '—'} · tex: {gameRef.rendererInfo?.tex ?? '—'}</div>
        </div>
      )}

      {/* Compact keycap hints */}
      {!collapseTier3 && (
        <div className="hud-hints" aria-hidden="true">
          <span className="hud-keycap"><span className="hud-kbd">LMB</span> FIRE</span>
          <span className="hud-keycap"><span className="hud-kbd">RMB</span> PREC</span>
          <span className="hud-keycap"><span className="hud-kbd">W</span><span className="hud-kbd">S</span> ALTITUDE</span>
          <span className="hud-keycap"><span className="hud-kbd">SHIFT</span> BOOST</span>
          <span className="hud-keycap"><span className="hud-kbd">R</span> RECENTER</span>
        </div>
      )}

      {/* ── PAUSE / RETICLE LAB ── */}
      {paused && (
        <div className="hud-pause" role="dialog" aria-modal="true" aria-label="Game Paused" onKeyDown={onDialogKey}>
          <div className="hud-pause-grid" aria-hidden="true" />
          <div className="hud-pause-panel hud-bevel">
            <header className="hud-pause-head">
              <div>
                <p className="hud-eyebrow">AERIAL DEFENSE COMMAND // FLIGHTLINE HOLD</p>
                <h2><Pause className="w-6 h-6" aria-hidden="true" /> PAUSED</h2>
              </div>
              <button type="button" onClick={togglePause} className="hud-icon-btn" aria-label="Resume game"><X className="w-4 h-4" aria-hidden="true" /></button>
            </header>

            <div className="hud-lab">
              <div className="hud-lab-preview">
                <p className="hud-eyebrow"><Crosshair className="w-3.5 h-3.5" aria-hidden="true" /> RETICLE LAB</p>
                <div className="hud-preview-grid">
                  <div className="hud-preview-cross" aria-hidden="true" />
                  <CrosshairRenderer style={crosshairStyle} color={crosshairColor} size={crosshairSize} gap={crosshairGap} opacity={crosshairOpacity} />
                  {aimAssist && <div className="hud-preview-assist" style={{ borderColor: crosshairColor, opacity: crosshairOpacity * 0.7 }} aria-hidden="true" />}
                  <span className="hud-preview-tag hud-mono">LIVE</span>
                </div>
                <p className="hud-preview-note hud-mono">Crosshair <b>{crosshairStyle.toUpperCase()}</b> · {crosshairSize}×{crosshairGap} · {Math.round(crosshairOpacity * 100)}%</p>

                <div className="hud-preview-swatches">
                  {['#FF0000', '#FF4400', '#FFAA00', '#44FF00', '#00FFAA', '#0088FF', '#8844FF', '#FF00AA', '#FFFFFF', '#000000'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={crosshairColor === preset ? 'active' : ''}
                      style={{ background: preset }}
                      onClick={() => {
                        const hex = preset.replace('#', '')
                        const r = parseInt(hex.slice(0, 2), 16) / 255
                        const g = parseInt(hex.slice(2, 4), 16) / 255
                        const b = parseInt(hex.slice(4, 6), 16) / 255
                        const max = Math.max(r, g, b), min = Math.min(r, g, b)
                        let h = 0, s = 0
                        const l = (max + min) / 2
                        if (max !== min) {
                          const d = max - min
                          s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
                          if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
                          else if (max === g) h = (b - r) / d + 2
                          else h = (r - g) / d + 4
                          h *= 60
                        }
                        setCrosshairColorH(Math.round(h))
                        setCrosshairColorS(Math.round(s * 100))
                        setCrosshairColorL(Math.round(l * 100))
                      }}
                      aria-label={`Preset: ${preset}`}
                      aria-pressed={crosshairColor === preset}
                    />
                  ))}
                </div>
              </div>

              <div className="hud-lab-controls">
                <p className="hud-eyebrow">REticle CONFIGURATION</p>
                <LabRow label="STYLE">
                  {CROSSHAIR_STYLES.map((s) => <Opt key={s} active={crosshairStyle === s} onClick={() => setCrosshairStyle(s)} label={`Crosshair style ${s}`}>{s.toUpperCase()}</Opt>)}
                </LabRow>
                <LabRow label="SIZE">
                  {[1, 2, 3, 4].map((n) => <Opt key={n} active={crosshairSize === n} onClick={() => setCrosshairSize(n)} label={`Crosshair size ${n}`}>{n}</Opt>)}
                </LabRow>
                <LabRow label="GAP">
                  {[0, 1, 2, 3, 4].map((n) => <Opt key={n} active={crosshairGap === n} onClick={() => setCrosshairGap(n)} label={`Crosshair gap ${n}`}>{n}</Opt>)}
                </LabRow>
                <LabRow label="OPACITY">
                  {OPACITIES.map((o) => <Opt key={o} active={crosshairOpacity === o} onClick={() => setCrosshairOpacity(o)} label={`Crosshair opacity ${Math.round(o * 100)} percent`}>{Math.round(o * 100)}%</Opt>)}
                </LabRow>

                <div className="hud-lab-sliders">
                  <HslSlider label="HUE" min={0} max={360} value={crosshairColorH} unit="°" onChange={setCrosshairColorH} gradient="linear-gradient(90deg, hsl(0,100%,50%), hsl(60,100%,50%), hsl(120,100%,50%), hsl(180,100%,50%), hsl(240,100%,50%), hsl(300,100%,50%), hsl(360,100%,50%))" />
                  <HslSlider label="SATURATION" min={0} max={100} value={crosshairColorS} unit="%" onChange={setCrosshairColorS} gradient={`linear-gradient(90deg, hsl(${crosshairColorH}, 0%, 50%), hsl(${crosshairColorH}, 100%, 50%))`} />
                  <HslSlider label="BRIGHTNESS" min={0} max={100} value={crosshairColorL} unit="%" onChange={setCrosshairColorL} gradient={`linear-gradient(90deg, hsl(${crosshairColorH}, ${crosshairColorS}%, 0%), hsl(${crosshairColorH}, ${crosshairColorS}%, 100%))`} />
                </div>

                <div className="hud-lab-toggles">
                  <Toggle label="AIM ASSIST" checked={aimAssist} onChange={() => setAimAssist(!aimAssist)} icon={Target} />
                  <Toggle
                    label="AIM STYLE"
                    checked={aimAssist}
                    value={aimAssistStyle.toUpperCase()}
                    icon={Crosshair}
                    onChange={() => setAimAssistStyle(AIM_STYLES[(AIM_STYLES.indexOf(aimAssistStyle) + 1) % AIM_STYLES.length])}
                  />
                </div>
              </div>
            </div>

            <footer className="hud-pause-actions">
              <button type="button" ref={resumeRef} onClick={togglePause} className="hud-cta"><Play className="w-4 h-4" aria-hidden="true" /> RESUME <span className="hud-kbd">ESC</span></button>
              <button type="button" onClick={goHangar} className="hud-secondary"><Settings className="w-4 h-4" aria-hidden="true" /> RETURN TO HANGAR</button>
            </footer>
          </div>
        </div>
      )}
    </div>
  )
}
