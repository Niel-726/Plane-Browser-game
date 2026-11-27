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
  Settings, X, ChevronUp, ChevronDown, Volume2, VolumeX,
  Contrast, Move, Eye, EyeOff, ArrowUpRight,
  Minimize2, Circle, Maximize2
} from 'lucide-react'

function fmt(s) {
  const v = Math.max(0, Math.ceil(s || 0))
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}
const CAM_NAMES = ['Chase', 'Close', 'Wide']

// Crosshair size presets (base size in pixels)
const CROSSHAIR_SIZES = { 1: 16, 2: 20, 3: 26, 4: 32 }
const CROSSHAIR_GAPS = { 0: 0, 1: 2, 2: 4, 3: 6, 4: 8 }

function CrosshairRenderer({ style, color, size, gap, opacity }) {
  const baseSize = CROSSHAIR_SIZES[size] || 20
  const gapSize = CROSSHAIR_GAPS[gap] || 4
  const strokeWidth = Math.max(1, baseSize * 0.06)
  const lineLength = baseSize * 0.45
  const centerSize = baseSize * 0.18

  const styles = {
    default: {
      // Classic crosshair with center dot
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'dot', size: centerSize },
    },
    dot: {
      lines: [],
      center: { type: 'dot', size: baseSize * 0.25 },
    },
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
      // Expands when firing, contracts when accurate - handled via CSS class on gameRef
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'dot', size: centerSize * 0.8 },
    },
    circle: {
      lines: [],
      center: { type: 'circle', size: baseSize * 0.6, stroke: strokeWidth },
    },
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
      {config.lines.map((line, i) => (
        <line key={i} {...line} {...lineStyle} />
      ))}
      {config.center.type === 'dot' && (
        <circle
          cx="50%" cy="50%" r={config.center.size / 2}
          fill={color} opacity={opacity}
        />
      )}
      {config.center.type === 'circle' && (
        <circle
          cx="50%" cy="50%" r={config.center.size / 2}
          fill="none" stroke={color} strokeWidth={config.center.stroke} opacity={opacity}
        />
      )}
    </svg>
  )
}

// Radar Component with accessibility improvements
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

  // Build radar legend for screen readers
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

  return (
    <div className="flex flex-col items-center gap-1" role="img" aria-label={`Radar showing ${radarItems.length} contacts within ${RANGE}m`}>
      <div className="flex w-32 items-center justify-between rounded-t-lg border border-b-0 border-[var(--ring)]/25 bg-[var(--bg)]/90 px-2 py-1 text-heading" style={{ fontSize: '9px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-primary)' }}>
        <span>RADAR</span>
        <span style={{ color: 'var(--fg-muted)' }}>NORTH-UP · {RANGE} m</span>
      </div>
      <div className="relative overflow-hidden rounded-full border-2 border-[var(--ring)]/55 bg-[var(--bg)]/90 shadow-[0_0_18px_rgba(124,58,237,0.16)]" style={{ width: SIZE, height: SIZE }}>
        <div className="absolute rounded-full border border-[var(--ring)]/20" style={{ inset: CENTER - RADIUS * 0.66 }} />
        <div className="absolute rounded-full border border-[var(--ring)]/30" style={{ inset: CENTER - RADIUS * 0.33 }} />
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--ring)]/15" />
        <div className="absolute top-1/2 left-0 right-0 h-px bg-[var(--ring)]/15" />
        <span className="absolute left-1/2 top-1 -translate-x-1/2 text-heading" style={{ fontSize: '9px', fontWeight: 900, color: 'var(--fg)' }}>N</span>
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-heading" style={{ fontSize: '8px', fontWeight: 700, color: 'var(--fg-muted)' }}>E</span>
        <span className="absolute left-1/2 bottom-1 -translate-x-1/2 text-heading" style={{ fontSize: '8px', fontWeight: 700, color: 'var(--fg-muted)' }}>S</span>
        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-heading" style={{ fontSize: '8px', fontWeight: 700, color: 'var(--fg-muted)' }}>W</span>

        {cityP && (
          <div
            className="absolute z-1 h-3 w-3 rotate-45 rounded border-2 border-[var(--color-warning)] bg-[var(--color-warning)]/80 shadow-[0_0_7px_rgba(245,158,11,0.8)]"
            style={{ left: cityP.x - 6, top: cityP.y - 6 }}
            aria-label={`City core · ${Math.round(cityP.distance)} m`}
          />
        )}

        {gameRef.dragons.map((d) => {
          const p = toRadar(d.pos)
          const size = d.isBoss ? 12 : d.variant === 'drake' ? 10 : 9
          return (
            <div
              key={d.id}
              className={`absolute z-2 border border-white/80 ${d.isBoss ? 'bg-[var(--color-destructive)] shadow-[0_0_7px_rgba(239,68,68,0.8)] animate-pulse' : 'bg-[var(--color-accent)] shadow-[0_0_7px_rgba(244,63,94,0.8)]'}`}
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
          return (
            <div
              key={b.id}
              className="absolute z-3 h-2.5 w-2.5 rotate-45 border border-[var(--color-warning)] bg-[var(--color-accent)] shadow-[0_0_6px_rgba(249,115,22,0.9)]"
              style={{ left: p.x - 5, top: p.y - 5 }}
              aria-label={`Burning building · ${Math.round(p.distance)} m`}
            />
          )
        })}

        <div
          className="absolute z-4 left-1/2 top-1/2 h-0 w-0 border-x-[6px] border-b-13 border-x-transparent border-b-[var(--color-primary)] drop-shadow-[0_0_4px_rgba(124,58,237,0.9)]"
          style={{ transform: `translate(-50%, -50%) rotate(${heading}deg)` }}
          aria-label="Your aircraft · nose points in your heading"
        />
      </div>

      {/* Radar Legend - accessible */}
      <div className="flex w-32 flex-col items-center rounded-b-lg border border-[var(--ring)]/20 bg-[var(--bg)]/85 px-1 py-1 text-heading" style={{ fontSize: '8px', fontWeight: 600, color: 'var(--fg-muted)' }}>
        <div className="flex justify-center gap-2" role="list" aria-label="Radar contacts">
          <span role="listitem" style={{ color: 'var(--color-primary)' }}><Crosshair className="w-3 h-3 inline-block mr-1" aria-hidden="true" />YOU</span>
          <span role="listitem" style={{ color: 'var(--color-accent)' }}><Target className="w-3 h-3 inline-block mr-1" aria-hidden="true" />HOSTILE</span>
        </div>
        <div className="flex justify-center gap-2" role="list" aria-label="Radar landmarks">
          <span role="listitem" style={{ color: 'var(--color-warning)' }}><MapPin className="w-3 h-3 inline-block mr-1" aria-hidden="true" />CITY</span>
          <span role="listitem" style={{ color: 'var(--color-destructive)' }}><Flame className="w-3 h-3 inline-block mr-1" aria-hidden="true" />FIRE</span>
        </div>
      </div>

      {/* Screen reader only list */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {radarItems.map((item, i) => (
          <span key={i}>{item.label} at {item.distance} meters. </span>
        ))}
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
    <div className="absolute right-4 top-44 w-64 bg-[var(--bg)]/80 backdrop-blur rounded-2xl border border-[var(--ring)]/30 p-3 pointer-events-none" role="region" aria-label="Tactical Analyst" aria-live="polite">
      <p className="text-heading" style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-primary)', textTransform: 'uppercase' }}>
        <Radio className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Tactical Analyst <span style={{ color: 'var(--fg-muted)' }}>[H]</span>
      </p>
      <ul className="mt-2 space-y-1" role="list">
        {msgs.map((m, i) => <li key={i} className="text-xs" style={{ color: 'var(--fg)' }}>{m}</li>)}
      </ul>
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

  if (!mission) return null
  const pct = cityMaxHealth ? Math.round((cityHealth / cityMaxHealth) * 100) : 0
  const planePct = planeMaxHealth ? Math.round((planeHealth / planeMaxHealth) * 100) : 0
  const rocketUnlocked = isEndless || mission.id >= 4
  const heat = gunHeatState(gameRef.gunHeat || 0, !!gameRef.gunOverheated)
  const heatColor = heat.overheated ? 'var(--color-destructive)' : heat.warning ? 'var(--color-warning)' : 'var(--color-success)'
  const heatTextClass = heat.overheated ? 'text-[var(--color-destructive)] font-bold' : heat.warning ? 'text-[var(--color-warning)]' : 'text-[var(--fg-muted)]'

  const threatCount = gameRef.dragons?.length || 0
  const burningCount = gameRef.buildings?.filter((b) => b.burning).length || 0
  const { collapseTier3, dimTier2 } = hudPriorityState({
    threatCount, burningCount, planeHealth, planeMaxHealth,
  })
  const locked = !!gameRef.aimTargetId
  const highContrast = useGameStore((s) => s.highContrast)

  return (
    <div className={`absolute inset-0 pointer-events-none ${highContrast ? '[&_h2]:text-2xl [&_p]:text-sm' : ''}`}>
      {/* Aim Assist Circle */}
      {aimAssist && gameRef.aimTargetPos && gameRef.camera && (() => {
        const v = gameRef.aimTargetPos.clone().project(gameRef.camera)
        if (v.z <= 0 || v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) return null
        const x = (v.x * 0.5 + 0.5) * window.innerWidth
        const y = (-v.y * 0.5 + 0.5) * window.innerHeight
        const distance = Math.max(1, gameRef.aimTargetPos.distanceTo(gameRef.camera.position))
        const fov = THREE.MathUtils.degToRad(gameRef.camera.fov || 60)
        const worldRadius = 3.6 * (gameRef.aimTargetScale || 1)
        const radius = THREE.MathUtils.clamp(
          (worldRadius * window.innerHeight) / (2 * distance * Math.tan(fov / 2)),
          14, 56
        )
        const aimColor = locked ? 'var(--color-primary)' : crosshairColor
        const aimOpacity = crosshairOpacity

        // Style variations - each returns complete style object (no spreading opacity)
        const styles = {
          circle: {
            borderRadius: '50%',
            borderStyle: locked ? 'solid' : 'dashed',
            borderWidth: '2px',
            borderColor: aimColor,
            opacity: aimOpacity,
            backgroundColor: 'transparent',
          },
          brackets: {
            borderRadius: '0',
            borderStyle: 'solid',
            borderWidth: '3px',
            borderColor: aimColor,
            opacity: aimOpacity,
            backgroundColor: 'transparent',
            clipPath: 'polygon(0 0, 18% 0, 18% 100%, 0 100%, 0 0, 0 18%, 100% 18%, 100% 0, 0 0, 100% 0, 100% 82%, 82% 82%, 82% 100%, 100% 100%, 18% 100%, 18% 82%, 0 82%)',
          },
          dot: {
            borderRadius: '50%',
            borderStyle: 'none',
            borderWidth: '0',
            backgroundColor: aimColor,
            opacity: aimOpacity,
            width: Math.max(8, radius * 0.25) + 'px',
            height: Math.max(8, radius * 0.25) + 'px',
            // Center the dot within the container
            margin: Math.max(0, radius - Math.max(8, radius * 0.25) / 2) + 'px',
          },
          cross: {
            borderRadius: '0',
            borderStyle: 'solid',
            borderWidth: '2px',
            borderColor: aimColor,
            opacity: aimOpacity,
            backgroundColor: 'transparent',
            clipPath: 'polygon(50% 0, 50% 30%, 65% 30%, 65% 65%, 50% 65%, 50% 100%, 35% 100%, 35% 65%, 0 65%, 0 30%, 35% 30%, 35% 0)',
          },
        }
        const style = styles[aimAssistStyle] || styles.circle

        // For dot style, we need different container dimensions
        const isDot = aimAssistStyle === 'dot'
        const containerSize = isDot ? Math.max(8, radius * 0.25) : radius * 2

        return (
          <div
            className={`fixed z-20 pointer-events-none ${locked ? 'shadow-[0_0_12px_rgba(124,58,237,0.9)]' : ''}`}
            style={{
              left: x - containerSize / 2,
              top: y - containerSize / 2,
              width: containerSize,
              height: containerSize,
              ...style,
            }}
            aria-hidden="true"
          >
            {aimAssistStyle === 'circle' && !locked && (
              <>
                <span className="absolute left-1/2 top-[-4px] h-2 w-px -translate-x-1/2" style={{ background: aimColor }} />
                <span className="absolute bottom-[-4px] left-1/2 h-2 w-px -translate-x-1/2" style={{ background: aimColor }} />
                <span className="absolute left-[-4px] top-1/2 h-px w-2 -translate-y-1/2" style={{ background: aimColor }} />
                <span className="absolute right-[-4px] top-1/2 h-px w-2 -translate-y-1/2" style={{ background: aimColor }} />
              </>
            )}
          </div>
        )
      })()}

      {/* Reticle / Crosshair */}
      <div ref={reticleRef} className="fixed z-30 pointer-events-none" style={{ left: -100, top: -100, transform: 'translate(-50%, -50%)' }}>
        <CrosshairRenderer
          style={crosshairStyle}
          color={crosshairColor}
          size={crosshairSize}
          gap={crosshairGap}
          opacity={crosshairOpacity}
        />
      </div>

      {/* Mouse Control Prompt */}
      {!gameRef.mouseControl && !paused && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-[var(--bg)]/85 border border-[var(--ring)]/50 rounded-2xl px-6 py-4 text-center" role="alert">
          <p className="text-heading font-black text-lg" style={{ color: 'var(--fg)' }}>
            <MousePointer className="w-5 h-5 inline-block mr-2" aria-hidden="true" /> Free aim — move mouse to aim
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>Mouse = free reticle only (plane won't chase it) · W/S pitch · A/D roll · LMB fire</p>
        </div>
      )}

      {/* Tutorial */}
      {showTutorial && !locked && (
        <div className="absolute left-1/2 top-24 -translate-x-1/2 bg-[var(--bg)]/90 border border-[var(--color-warning)]/50 rounded-2xl px-5 py-4 w-105 max-w-[90vw] pointer-events-auto" role="dialog" aria-label="Flight Tutorial">
          <div className="flex justify-between items-center">
            <h3 className="text-heading font-black" style={{ fontSize: '14px', color: 'var(--color-warning)' }}>
              <Settings className="w-5 h-5 inline-block mr-1" aria-hidden="true" /> Flight Tutorial
            </h3>
            <button onClick={dismissTutorial} className="text-[var(--fg-muted)] hover:text-[var(--fg)] text-xs font-bold">
              <SkipForward className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> SKIP [T] <X className="w-3 h-3 inline-block ml-1" aria-hidden="true" />
            </button>
          </div>
          <ul className="mt-2 space-y-1" style={{ fontSize: '12px', color: 'var(--fg)', lineHeight: 1.6 }}>
            <li><Keyboard className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Mouse: free aim reticle (plane does NOT chase it — shoot sideways)</li>
            <li><MousePointer className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> LMB (hold): fire machine guns — watch the heat bar, bursts cool it</li>
            <li><Target className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> RMB (hold): precision aim — slower, zoomed</li>
            <li><Zap className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> F: sky rockets {mission.id >= 4 ? '(unlocked!)' : '(from mission 4)'}</li>
            <li><Move className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> W/S: pitch up/down · ↑/↓ or wheel: throttle · A/D: roll · Q/E: evasive roll · Shift: boost</li>
            <li><Eye className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> C: camera ({CAM_NAMES[cameraMode]}) · R: recenter to city · Esc/P: pause</li>
          </ul>
        </div>
      )}

      {/* Top HUD Bar */}
      <div className={`absolute top-0 left-0 right-0 flex flex-wrap gap-3 items-start justify-between p-4 ${dimTier2 ? 'opacity-60' : ''}`}>
        {/* Left Panel - Mission Info + Plane Status */}
        <div className="bg-[var(--bg)]/70 backdrop-blur rounded-2xl px-4 py-3 border border-[var(--border)] min-w-[220px]">
          <p className="text-heading" style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--color-primary)', textTransform: 'uppercase' }}>
            {isEndless ? (
              <> <Loader2 className="w-3 h-3 inline-block mr-1 animate-spin" aria-hidden="true" /> Endless
            </>) : (
              <> Mission {mission.id} / 15
            </>)}
            · {weatherForMission(mission.id).label}
          </p>
          <h2 className="text-heading font-extrabold" style={{ color: 'var(--fg)' }}>
            {mission.name}{bossForMission(mission.id) ? ` — ` : ''}
            {bossForMission(mission.id) && (
              <> <Target className="w-4 h-4 inline-block mr-1" aria-hidden="true" /> {bossForMission(mission.id).name} </>
            )}
          </h2>
          <p className="text-heading text-xs mt-1" style={{ color: 'var(--color-success)' }}>
            <Target className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Kills: {kills} · <Zap className="w-3 h-3 inline-block mr-1 ml-2" aria-hidden="true" /> +{runCoins}
          </p>

          <div className="mt-3 space-y-3">
            {/* Airframe */}
            <div>
              <div className="flex justify-between text-heading" style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>
                <span><Shield className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> AIRFRAME</span>
                <span className="text-mono font-bold" style={{ color: planePct <= 25 ? 'var(--color-destructive)' : planePct <= 50 ? 'var(--color-warning)' : 'var(--fg)' }}>{planeHealth}/{planeMaxHealth}</span>
              </div>
              <div className="w-full h-3 bg-[var(--bg-muted)] rounded-full overflow-hidden relative" role="progressbar" aria-valuenow={planePct} aria-valuemin={0} aria-valuemax={100} aria-label="Airframe health">
                <div className={`h-full transition-all duration-300 ${planePct <= 25 ? 'animate-pulse' : ''}`} style={{ width: `${planePct}%`, background: planePct > 50 ? 'var(--color-primary)' : planePct > 25 ? 'var(--color-warning)' : 'var(--color-destructive)' }} />
                {planePct <= 25 && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(239,68,68,0.3)] to-transparent animate-pulse" aria-hidden="true" />
                )}
              </div>
            </div>

            {/* Throttle & Boost */}
            <div className="flex justify-between text-heading" style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>
              <span>Throttle {Math.round(throttle * 100)}%</span>
              <span>Boost {Math.round(boost)}%</span>
            </div>

            {/* Altitude / Speed / Mode */}
            <div className="flex justify-between text-heading font-mono" style={{ fontSize: '10px', color: 'var(--color-primary)' }}>
              <span>ALT {Math.round((gameRef.altitude || 0))} m</span>
              <span>SPD {Math.round((gameRef.airspeed || 0))} km/h</span>
              <span>
                {gameRef.boosting && <Zap className="w-3 h-3 inline-block mr-1" aria-label="Boost active" />}
                {gameRef.precision && <Crosshair className="w-3 h-3 inline-block ml-2 mr-1" aria-label="Precision aim" />}
              </span>
            </div>

            {/* Boost Bar */}
            <div className="w-full h-2 bg-[var(--bg-muted)] rounded-full overflow-hidden">
              <div className="h-full bg-[var(--color-warning)] transition-all duration-150" style={{ width: `${boost}%` }} />
            </div>

            {/* Rockets */}
            <p className={`text-heading mt-1 ${!rocketUnlocked ? 'text-[var(--fg-muted)]' : rocketCd <= 0 ? 'text-[var(--color-success)]' : 'text-[var(--fg-muted)]'}`} style={{ fontSize: '10px' }}>
              <ArrowUpRight className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Rockets [F] {rocketCd <= 0 ? 'READY' : `${rocketCd.toFixed(1)}s`}
            </p>

            {/* Gun Heat */}
            <div className="flex justify-between text-heading" style={{ fontSize: '10px' }}>
              <span className={heatTextClass}><Flame className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> GUN HEAT</span>
              <span className={heatTextClass} aria-live="polite">{heat.overheated ? 'OVERHEATED — VENTING' : `${heat.percent}%`}</span>
            </div>
            <div className="w-full h-3 bg-[var(--bg-muted)] rounded-full overflow-hidden relative" role="progressbar" aria-valuenow={heat.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Gun heat">
              <div className={`h-full transition-all duration-150 ${heat.overheated ? 'animate-pulse' : ''}`} style={{ width: `${heat.percent}%`, background: heatColor }} />
              {heat.overheated && (
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(239,68,68,0.3)] to-transparent animate-pulse" aria-hidden="true" />
              )}
              {heat.warning && !heat.overheated && (
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(245,158,11,0.2)] to-transparent" aria-hidden="true" />
              )}
            </div>

            {/* Camera / Precision / Evade */}
            <p className="text-heading" style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>
              <Eye className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> {CAM_NAMES[cameraMode]} [C] · {gameRef.precision ? <> <Crosshair className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> PRECISION </> : ''} {gameRef.evasiveCd > 0 ? <> <RotateCcw className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Evade {gameRef.evasiveCd.toFixed(1)}s </> : <> <RotateCcw className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Evade ready [Q/E] </>}
            </p>
          </div>
        </div>

        {/* Center - Dragons Left */}
        <div className="bg-[var(--bg)]/70 backdrop-blur rounded-2xl px-5 py-3 border border-[var(--border)] text-center">
          <p className="text-heading" style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--fg-muted)', textTransform: 'uppercase' }}>
            {isEndless ? 'Hostiles' : 'Dragons Left'}
          </p>
          <p className="text-heading font-black text-3xl" style={{ color: 'var(--color-destructive)' }}>{dragonsLeft}</p>
        </div>

        {/* Right Panel - City Health */}
        <div className="bg-[var(--bg)]/70 backdrop-blur rounded-2xl px-4 py-3 border border-[var(--border)] w-65">
          <div className="flex justify-between text-xs">
            <span className="text-heading font-bold" style={{ color: 'var(--fg-muted)' }}><MapPin className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> CITY LIFE</span>
            <span className="text-heading font-bold" style={{ color: pct <= 25 ? 'var(--color-destructive)' : pct <= 50 ? 'var(--color-warning)' : 'var(--fg)' }}>{cityHealth} / {cityMaxHealth}</span>
          </div>
          <div className="w-full h-4 bg-[var(--bg-muted)] rounded-full overflow-hidden mt-2 border border-[var(--border)] relative" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="City health">
            <div className={`h-full transition-all duration-300 ${pct <= 25 ? 'animate-pulse' : ''}`} style={{ width: `${pct}%`, background: pct > 50 ? 'var(--color-success)' : pct > 25 ? 'var(--color-warning)' : 'var(--color-destructive)' }} />
            {pct <= 25 && (
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(239,68,68,0.3)] to-transparent animate-pulse" aria-hidden="true" />
            )}
          </div>
          <div className="flex justify-between items-center mt-2">
            <span className="text-heading" style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>{isEndless ? '⏱ Survival' : '🎯 Mission Progress'}</span>
            <span className="text-heading font-black text-lg" style={{ color: 'var(--fg)' }}>{isEndless ? fmt(timeLeft) : `${kills}/${mission.dragonCount} down`}</span>
          </div>
          <p className="text-heading mt-1" style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>No timer — lose only if city life hits 0. Kill all dragons to win.</p>
        </div>
      </div>

      {/* Radar — bottom left */}
      <div className="absolute left-4 bottom-16">
        <Radar />
      </div>

      {/* Screen Flashes */}
      {gameRef.crashFlash > 0 && (
        <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 120px rgba(255,0,0,0.7)', opacity: gameRef.crashFlash }} />
      )}
      {bossFlash > 0 && (
        <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 130px rgba(239,68,68,0.6)', opacity: bossFlash, transition: 'opacity 700ms' }} />
      )}

      {/* Messages */}
      {gameRef.rocketMsgT > 0 && gameRef.rocketMsg && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 bg-[var(--bg)]/95 border-2 border-[var(--color-destructive)]/60 text-[var(--color-destructive)] font-bold px-5 py-3 rounded-2xl shadow-xl" role="alert">{gameRef.rocketMsg}</div>
      )}
      {gameRef.overheatMsgT > 0 && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 bg-[var(--bg)]/95 border-2 border-[var(--color-warning)]/70 text-[var(--color-warning)] font-black px-5 py-3 rounded-2xl shadow-xl animate-pulse" role="alert">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5" aria-hidden="true" />
            <span>GUNS OVERHEATED — VENTING</span>
          </div>
          <div className="text-xs mt-1 opacity-80">Release trigger to cool</div>
        </div>
      )}
      {gameRef.outOfBounds && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-40 bg-[var(--color-destructive)]/90 text-white font-black px-5 py-3 rounded-2xl shadow-xl animate-pulse" role="alert">
          <div className="flex items-center gap-2">
            <TriangleAlert className="w-5 h-5" aria-hidden="true" />
            <span>RETURN TO COMBAT ZONE</span>
          </div>
          <div className="text-xs mt-1 opacity-80">Arena limit 650m</div>
        </div>
      )}

      {/* Speed Lines */}
      {gameRef.boosting && !useGameStore.getState().reduceMotion && (
        <div className="absolute inset-0 pointer-events-none opacity-40" style={{ background: 'repeating-conic-gradient(from 0deg at 50% 50%, transparent 0deg 8deg, rgba(255,255,255,0.15) 8deg 9deg)' }} />
      )}

      {/* Missile Lock Indicator */}
      {gameRef.dragons.some((d) => d.pos.distanceTo(gameRef.planePos) < 180) && rocketCd <= 0 && (isEndless || mission.id >= 4) && (
        <div className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 border-2 border-[var(--color-destructive)] rounded-lg px-2 py-0.5 text-[var(--color-destructive)] text-heading animate-pulse pointer-events-none" style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.1em' }}>
          <Target className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> LOCK [F]
        </div>
      )}

      <Analyst collapsed={collapseTier3} />

      {/* Debug Panel */}
      {showDebug && (
        <div className="absolute left-4 bottom-16 bg-black/80 text-[var(--color-success)] text-[11px] font-mono rounded-xl p-3 border border-[var(--color-success)]/30">
          <div>frame: {gameRef.frameMs.toFixed(1)}ms · lasers: {gameRef.lasers.length} · dragons: {gameRef.dragons.length} · fireballs: {gameRef.fireballs.length}</div>
          <div>pos: {gameRef.planePos.x.toFixed(0)}, {gameRef.planePos.y.toFixed(0)}, {gameRef.planePos.z.toFixed(0)} · throttle: {(gameRef.throttle * 100).toFixed(0)}% · cam: {CAM_NAMES[cameraMode]}</div>
          <div>burning: {gameRef.buildings.filter((b) => b.burning).length} · rubble: {gameRef.buildings.filter((b) => b.rubble).length}</div>
          <div>draw calls: {gameRef.rendererInfo?.calls ?? '—'} · tris: {((gameRef.rendererInfo?.tris || 0) / 1000).toFixed(0)}k · geoms: {gameRef.rendererInfo?.geoms ?? '—'} · tex: {gameRef.rendererInfo?.tex ?? '—'}</div>
        </div>
      )}

      {/* Pause Overlay */}
      {paused && (
        <div className="absolute inset-0 bg-[var(--bg)]/80 flex items-center justify-center pointer-events-auto" role="dialog" aria-modal="true" aria-label="Game Paused">
          <div className="bg-[var(--bg)]/90 border border-[var(--border)] rounded-3xl p-8" style={{ maxWidth: '420px', width: '90vw' }}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-heading font-black" style={{ fontSize: '28px', color: 'var(--fg)' }}>
                <Pause className="w-7 h-7 inline-block mr-2" aria-hidden="true" /> PAUSED
              </h2>
              <button onClick={togglePause} className="btn btn-ghost p-2" aria-label="Resume game">
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Crosshair & Aim Assist Preview */}
            <div className="panel mb-6">
              <h3 className="text-heading font-bold mb-4" style={{ fontSize: '12px', letterSpacing: '0.1em', color: 'var(--fg-muted)', textTransform: 'uppercase' }}>
                <Crosshair className="w-4 h-4 inline-block mr-1" aria-hidden="true" /> RETICLE PREVIEW
              </h3>

              {/* Crosshair Preview */}
              <div className="flex flex-col items-center gap-4 mb-4">
                <div className="relative w-48 h-48 rounded-xl bg-[var(--bg-muted)] border border-[var(--border)] flex items-center justify-center overflow-hidden" style={{ boxShadow: 'inset 0 0 30px rgba(0,0,0,0.3)' }}>
                  {/* Grid background for reference */}
                  <div className="absolute inset-0" style={{
                    backgroundImage: `linear-gradient(rgba(147,197,253,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(147,197,253,0.08) 1px, transparent 1px)`,
                    backgroundSize: '24px 24px',
                  }} />
                  {/* Center cross reference */}
                  <div className="absolute left-1/2 top-1/2 w-px h-full -translate-x-1/2 bg-[var(--fg-muted)]/20" />
                  <div className="absolute left-1/2 top-1/2 w-full h-px -translate-y-1/2 bg-[var(--fg-muted)]/20" />

                  {/* Current Crosshair Preview */}
                  <CrosshairRenderer
                    style={crosshairStyle}
                    color={crosshairColor}
                    size={crosshairSize}
                    gap={crosshairGap}
                    opacity={crosshairOpacity}
                  />

                  {/* Aim Assist Preview (if enabled) */}
                  {aimAssist && (
                    <div className="absolute" style={{
                      left: '50%', top: '50%',
                      transform: 'translate(-50%, -50%)',
                      width: '120px', height: '120px',
                      pointerEvents: 'none',
                    }}>
                      {(() => {
                        const previewStyles = {
                          circle: {
                            borderRadius: '50%',
                            borderStyle: 'dashed',
                            borderWidth: '2px',
                            borderColor: crosshairColor,
                            opacity: crosshairOpacity * 0.6,
                            backgroundColor: 'transparent',
                            width: '100%', height: '100%',
                          },
                          brackets: {
                            borderRadius: '0',
                            borderStyle: 'solid',
                            borderWidth: '3px',
                            borderColor: crosshairColor,
                            opacity: crosshairOpacity * 0.6,
                            backgroundColor: 'transparent',
                            width: '100%', height: '100%',
                            clipPath: 'polygon(0 0, 18% 0, 18% 100%, 0 100%, 0 0, 0 18%, 100% 18%, 100% 0, 0 0, 100% 0, 100% 82%, 82% 82%, 82% 100%, 100% 100%, 18% 100%, 18% 82%, 0 82%)',
                          },
                          dot: {
                            borderRadius: '50%',
                            borderStyle: 'none',
                            borderWidth: '0',
                            backgroundColor: crosshairColor,
                            opacity: crosshairOpacity * 0.6,
                            width: '30px', height: '30px',
                            margin: '45px auto',
                          },
                          cross: {
                            borderRadius: '0',
                            borderStyle: 'solid',
                            borderWidth: '2px',
                            borderColor: crosshairColor,
                            opacity: crosshairOpacity * 0.6,
                            backgroundColor: 'transparent',
                            width: '100%', height: '100%',
                            clipPath: 'polygon(50% 0, 50% 30%, 65% 30%, 65% 65%, 50% 65%, 50% 100%, 35% 100%, 35% 65%, 0 65%, 0 30%, 35% 30%, 35% 0)',
                          },
                        }
                        const style = previewStyles[aimAssistStyle] || previewStyles.circle
                        return <div style={style} aria-hidden="true" />
                      })()}
                    </div>
                  )}
                </div>

                {/* Current Settings Display */}
                <div className="flex flex-wrap justify-center gap-2 text-xs" style={{ color: 'var(--fg-muted)' }}>
                  <span className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)]">Style: <strong style={{ color: 'var(--fg)' }}>{crosshairStyle}</strong></span>
                  <span className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)]">Size: <strong style={{ color: 'var(--fg)' }}>{crosshairSize}</strong></span>
                  <span className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)]">Gap: <strong style={{ color: 'var(--fg)' }}>{crosshairGap}</strong></span>
                  <span className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)]">Opacity: <strong style={{ color: 'var(--fg)' }}>{Math.round(crosshairOpacity * 100)}%</strong></span>
                </div>
              </div>

              {/* Crosshair Customization Controls */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      const styles = ['default', 'dot', 'cross', 'gap', 'dynamic', 'circle', 'circle-dot', 'tshape']
                      const current = styles.indexOf(crosshairStyle)
                      setCrosshairStyle(styles[(current + 1) % styles.length])
                    }}
                    className="btn btn-secondary text-xs py-2"
                    aria-label={`Crosshair style: ${crosshairStyle}. Click to cycle.`}
                  >
                    <Crosshair className="w-3 h-3 mr-1" aria-hidden="true" /> Style: {crosshairStyle}
                  </button>
                  <button
                    onClick={() => setCrosshairSize(crosshairSize === 4 ? 1 : crosshairSize + 1)}
                    className="btn btn-secondary text-xs py-2"
                    aria-label={`Crosshair size: ${crosshairSize}. Click to cycle.`}
                  >
                    <Maximize2 className="w-3 h-3 mr-1" aria-hidden="true" /> Size: {crosshairSize}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setCrosshairGap(crosshairGap === 4 ? 0 : crosshairGap + 1)}
                    className="btn btn-secondary text-xs py-2"
                    aria-label={`Crosshair gap: ${crosshairGap}. Click to cycle.`}
                  >
                    <Minimize2 className="w-3 h-3 mr-1" aria-hidden="true" /> Gap: {crosshairGap}
                  </button>
                  <button
                    onClick={() => {
                      const values = [0.3, 0.5, 0.7, 1.0]
                      const current = values.indexOf(crosshairOpacity)
                      setCrosshairOpacity(values[(current + 1) % values.length])
                    }}
                    className="btn btn-secondary text-xs py-2"
                    aria-label={`Crosshair opacity: ${Math.round(crosshairOpacity * 100)}%. Click to cycle.`}
                  >
                    <Circle className="w-3 h-3 mr-1" aria-hidden="true" /> Opacity: {Math.round(crosshairOpacity * 100)}%
                  </button>
                </div>
                <div className="space-y-2">
                  {/* Hue Slider */}
                  <div className="space-y-1">
                    <label className="flex justify-between text-xs" style={{ color: 'var(--fg-muted)' }}>
                      <span>Hue</span>
                      <span className="font-mono">{crosshairColorH}°</span>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="360"
                      value={crosshairColorH}
                      onChange={(e) => setCrosshairColorH(Number(e.target.value))}
                      className="w-full h-2 accent-[var(--color-primary)]"
                      aria-label="Crosshair hue"
                    />
                    <div className="h-1.5 rounded-full" style={{
                      background: `linear-gradient(90deg, hsl(0, 100%, 50%), hsl(60, 100%, 50%), hsl(120, 100%, 50%), hsl(180, 100%, 50%), hsl(240, 100%, 50%), hsl(300, 100%, 50%), hsl(360, 100%, 50%))`
                    }} />
                  </div>
                  {/* Saturation Slider */}
                  <div className="space-y-1">
                    <label className="flex justify-between text-xs" style={{ color: 'var(--fg-muted)' }}>
                      <span>Saturation</span>
                      <span className="font-mono">{crosshairColorS}%</span>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={crosshairColorS}
                      onChange={(e) => setCrosshairColorS(Number(e.target.value))}
                      className="w-full h-2 accent-[var(--color-primary)]"
                      aria-label="Crosshair saturation"
                    />
                    <div className="h-1.5 rounded-full" style={{
                      background: `linear-gradient(90deg, hsl(${crosshairColorH}, 0%, 50%), hsl(${crosshairColorH}, 100%, 50%))`
                    }} />
                  </div>
                  {/* Lightness Slider */}
                  <div className="space-y-1">
                    <label className="flex justify-between text-xs" style={{ color: 'var(--fg-muted)' }}>
                      <span>Brightness</span>
                      <span className="font-mono">{crosshairColorL}%</span>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={crosshairColorL}
                      onChange={(e) => setCrosshairColorL(Number(e.target.value))}
                      className="w-full h-2 accent-[var(--color-primary)]"
                      aria-label="Crosshair brightness"
                    />
                    <div className="h-1.5 rounded-full" style={{
                      background: `linear-gradient(90deg, hsl(${crosshairColorH}, ${crosshairColorS}%, 0%), hsl(${crosshairColorH}, ${crosshairColorS}%, 100%))`
                    }} />
                  </div>
                  {/* Preset Colors Row */}
                  <div className="flex flex-wrap gap-1">
                    {['#FF0000', '#FF4400', '#FFAA00', '#44FF00', '#00FFAA', '#0088FF', '#8844FF', '#FF00AA', '#FFFFFF', '#000000'].map((preset) => (
                      <button
                        key={preset}
                        onClick={() => {
                          const hex = preset.replace('#', '')
                          const r = parseInt(hex.slice(0, 2), 16) / 255
                          const g = parseInt(hex.slice(2, 4), 16) / 255
                          const b = parseInt(hex.slice(4, 6), 16) / 255
                          const max = Math.max(r, g, b), min = Math.min(r, g, b)
                          let h = 0, s = 0, l = (max + min) / 2
                          if (max !== min) {
                            const d = max - min
                            s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
                            switch (max) {
                              case r: h = (g - b) / d + (g < b ? 6 : 0); break
                              case g: h = (b - r) / d + 2; break
                              case b: h = (r - g) / d + 4; break
                            }
                            h *= 60
                          }
                          setCrosshairColorH(Math.round(h))
                          setCrosshairColorS(Math.round(s * 100))
                          setCrosshairColorL(Math.round(l * 100))
                        }}
                        className="w-6 h-6 rounded border-2 transition hover:scale-110"
                        style={{
                          backgroundColor: preset,
                          borderColor: preset === crosshairColor ? 'var(--color-primary)' : 'var(--border)',
                          boxShadow: preset === crosshairColor ? '0 0 0 2px var(--color-primary)' : 'none',
                        }}
                        aria-label={`Preset: ${preset}`}
                        aria-pressed={preset === crosshairColor}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setAimAssist(!aimAssist)}
                      className={`btn text-xs py-2 ${aimAssist ? 'btn-primary' : 'btn-ghost'}`}
                      aria-label={`Aim assist: ${aimAssist ? 'ON' : 'OFF'}. Click to toggle.`}
                      aria-pressed={aimAssist}
                    >
                      <Target className="w-3 h-3 mr-1" aria-hidden="true" /> Aim Assist: {aimAssist ? 'ON' : 'OFF'}
                    </button>
                  </div>
                {aimAssist && (
                  <button
                    onClick={() => {
                      const styles = ['circle', 'brackets', 'dot', 'cross']
                      const current = styles.indexOf(aimAssistStyle)
                      setAimAssistStyle(styles[(current + 1) % styles.length])
                    }}
                    className="btn btn-secondary text-xs py-2 w-full"
                    aria-label={`Aim assist style: ${aimAssistStyle}. Click to cycle.`}
                  >
                    <Target className="w-3 h-3 mr-1" aria-hidden="true" /> Aim Style: {aimAssistStyle}
                  </button>
                )}
                </div>
              </div>
            </div>

            <p className="text-sm mb-4" style={{ color: 'var(--fg-muted)' }}>Esc / P to resume</p>
            <div className="flex flex-col gap-2">
              <button onClick={togglePause} className="btn btn-primary w-full py-3">
                <Play className="w-5 h-5 inline-block mr-2" aria-hidden="true" /> Resume
              </button>
              <button onClick={goHangar} className="btn btn-secondary w-full py-3">
                <Settings className="w-5 h-5 inline-block mr-2" aria-hidden="true" /> Hangar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Control Hints */}
      {!collapseTier3 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-[var(--bg)]/60 backdrop-blur rounded-full px-4 py-1.5 text-xs whitespace-nowrap border border-[var(--border)]/50" style={{ color: 'var(--fg-muted)' }}>
          <MousePointer className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> free-aim · LMB fire (watch heat) · RMB precision · F rockets · W/S pitch · ↑/↓ throttle · A/D roll · Q/E evade · Shift boost · C camera · R recenter
        </div>
      )}
    </div>
  )
}