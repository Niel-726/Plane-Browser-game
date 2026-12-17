import { useEffect, useRef, useState } from 'react'
import { HUD_SCALE_STEPS, hudScaleLabel, resolveHudScale, useGameStore } from '../store.js'
import { gameRef } from '../game/gameRef.js'
import { gunHeatState } from '../game/weapons.js'
import { hudPriorityState } from '../game/hudPriority.js'
import {
  RADAR_RANGE, sweepAngleAt, contactIsIlluminated,
  radarRangeBands, pingRingDelays,
} from '../game/radarSensor.js'
import { weatherForMission, bossForMission } from '../config/aircraft.js'
import { mapIdForMission } from '../config/missions.js'
import {
  Zap, Shield, Target, AlertTriangle, Radio, Crosshair,
  Flame, MapPin, TriangleAlert, Loader2, RotateCcw,
  MousePointer, Keyboard, SkipForward, Pause, Play,
  Settings, X, ArrowUpRight, ChevronRight, ChevronLeft,
  Move, Eye, Minimize2, Circle, Maximize2, Volume2,
} from 'lucide-react'
import ReticlePreview, { CrosshairRenderer } from './ReticlePreview.jsx'
import LeadIndicatorOverlay from './LeadIndicatorOverlay.jsx'

function fmt(s) {
  const v = Math.max(0, Math.ceil(s || 0))
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}
const CAM_NAMES = ['Chase', 'Close', 'Wide']
// Endless wave behaviour modifiers (see endlessWaveModifier in balance.js).
const ENDLESS_MOD_LABEL = {
  'raid-surge': 'RAIDER SURGE',
  'hunt-pack': 'HUNTER PACK',
  firestorm: 'FIRESTORM',
}

const CROSSHAIR_STYLES = ['default', 'dot', 'cross', 'gap', 'dynamic', 'circle', 'circle-dot', 'tshape']
const AIM_STYLES = ['circle', 'brackets', 'dot', 'cross']
const OPACITIES = [0.3, 0.5, 0.7, 1.0]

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

// Radar Component — aviation scope with a sensor sweep and range bands.
function Radar() {
  const [, setTick] = useState(0)
  const reduceMotion = useGameStore((s) => s.reduceMotion)
  const sweepRef = useRef(null)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 160)
    return () => clearInterval(id)
  }, [])
  const SIZE = 128, CENTER = SIZE / 2, RADIUS = CENTER - 12
  const bands = radarRangeBands(RADAR_RANGE)
  // Read the CSS animation's own local time so the visible beam and the JS
  // contact-illumination test can never drift apart. No animation (reduced
  // motion) simply means no illumination pulse.
  const sweepTime = sweepRef.current?.getAnimations?.()[0]?.effect?.getComputedTiming?.().localTime
  const sweepAngle = sweepTime == null ? null : sweepAngleAt(sweepTime)
  const lit = (p) => sweepAngle !== null && !reduceMotion && contactIsIlluminated(sweepAngle, p.angle)
  const heading = Math.atan2(gameRef.forward.x, -gameRef.forward.z) * 180 / Math.PI
  const toRadar = (pos) => {
    const dx = pos.x - gameRef.planePos.x, dz = pos.z - gameRef.planePos.z
    const distance = Math.hypot(dx, dz)
    const scale = Math.min(distance, RADAR_RANGE) / RADAR_RANGE
    return {
      x: CENTER + (dx / (distance || 1)) * RADIUS * scale,
      y: CENTER + (dz / (distance || 1)) * RADIUS * scale,
      distance,
      outside: distance > RADAR_RANGE,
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
    <div className={`hud-radar ${reduceMotion ? 'hud-radar-static' : ''}`} role="img" aria-label={`Radar showing ${radarItems.length} contacts within ${RADAR_RANGE}m`}>
      <div className="hud-radar-head hud-bevel">
        <span><Radio className="w-3 h-3" aria-hidden="true" /> RADAR</span>
        <span className="hud-mono">N-UP · {RADAR_RANGE}m</span>
      </div>
      <div className="hud-radar-scope" style={{ width: SIZE, height: SIZE }}>
        {/* Always mounted: hiding via CSS keeps the animation running. */}
        <div ref={sweepRef} className="radar-sweep" aria-hidden="true" />
        {pingRingDelays().map((delay, i) => (
          <div key={i} className="radar-ping" style={{ animationDelay: `${delay}ms` }} aria-hidden="true" />
        ))}
        {bands.slice(0, -1).map((band) => (
          <div key={band.meters} className="hud-radar-ring" style={{ inset: CENTER - RADIUS * band.fraction }} />
        ))}
        <div className="hud-radar-axis" style={{ left: CENTER }} />
        <div className="hud-radar-axis" style={{ top: CENTER, width: '100%', height: 1 }} />
        <span className="hud-cardinal hud-cardinal-n">N</span>
        <span className="hud-cardinal hud-cardinal-e">E</span>
        <span className="hud-cardinal hud-cardinal-s">S</span>
        <span className="hud-cardinal hud-cardinal-w">W</span>
        {bands.slice(0, -1).map((band) => (
          <span
            key={band.meters}
            className="hud-radar-band-label hud-mono"
            style={{ left: CENTER + 4, top: CENTER - RADIUS * band.fraction - 6 }}
          >{band.meters}m</span>
        ))}

        {cityP && (
          <div
            className={`hud-contact-city ${lit(cityP) ? 'hud-contact-illuminated' : ''}`}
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
              className={`hud-contact-hostile ${d.isBoss ? 'boss' : ''} ${lit(p) ? 'hud-contact-illuminated' : ''}`}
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
              className={`hud-contact-fire ${lit(p) ? 'hud-contact-illuminated' : ''}`}
              style={{ left: p.x - 5, top: p.y - 5 }}
              aria-label={`Burning building · ${Math.round(p.distance)} m`}
            />
          )
        })}

        <div className="hud-contact-self" style={{ transform: `translate(-50%, -50%) rotate(${heading}deg)` }} aria-label="Your aircraft · nose points in your heading" />
      </div>

      <div className="hud-radar-legend" role="list" aria-label="Radar contacts">
        <span role="listitem"><i className="hud-legend-swatch self" aria-hidden="true" /> YOU</span>
        <span role="listitem" className="hostile"><i className="hud-legend-swatch hostile" aria-hidden="true" /> HOSTILE</span>
        <span role="listitem" className="city"><i className="hud-legend-swatch city" aria-hidden="true" /> CITY</span>
        <span role="listitem" className="fire"><i className="hud-legend-swatch fire" aria-hidden="true" /> FIRE</span>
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

// Settings inside the pause menu: the controls a player wants mid-sortie
// without leaving the run (graphics, motion, audio).
function PauseSettings() {
  const fov = useGameStore((s) => s.fov)
  const setFov = useGameStore((s) => s.setFov)
  const pixelSize = useGameStore((s) => s.pixelSize)
  const setPixelSize = useGameStore((s) => s.setPixelSize)
  const aimSensitivity = useGameStore((s) => s.aimSensitivity)
  const setAimSensitivity = useGameStore((s) => s.setAimSensitivity)
  const aimSmoothing = useGameStore((s) => s.aimSmoothing)
  const setAimSmoothing = useGameStore((s) => s.setAimSmoothing)
  const aimDeadzone = useGameStore((s) => s.aimDeadzone)
  const setAimDeadzone = useGameStore((s) => s.setAimDeadzone)
  const reduceMotion = useGameStore((s) => s.reduceMotion)
  const setReduceMotion = useGameStore((s) => s.setReduceMotion)
  const quality = useGameStore((s) => s.quality)
  const setQuality = useGameStore((s) => s.setQuality)
  const muted = useGameStore((s) => s.muted)
  const setMuted = useGameStore((s) => s.setMuted)
  return (
    <div className="hud-lab" style={{ gridTemplateColumns: '1fr' }}>
      <div className="hud-lab-controls">
        <p className="hud-eyebrow">FLIGHT &amp; PRESENTATION</p>
        <div className="hud-slider">
          <label><span>FIELD OF VIEW</span><span className="hud-mono">{fov}</span></label>
          <input type="range" min={50} max={90} value={fov} onChange={(e) => setFov(Number(e.target.value))} aria-label="Field of view" />
          <div className="hud-slider-gradient" style={{ background: 'linear-gradient(90deg, #62c8f2, var(--hud-amber))' }} />
        </div>
        <div className="hud-slider">
          <label><span>AIM SENSITIVITY</span><span className="hud-mono">{aimSensitivity.toFixed(2)}×</span></label>
          <input type="range" min={0} max={2} step={0.01} value={aimSensitivity} onChange={(e) => setAimSensitivity(Number(e.target.value))} aria-label="Aim sensitivity" />
          <div className="hud-slider-gradient" style={{ background: 'linear-gradient(90deg, #62c8f2, var(--hud-amber))' }} />
        </div>
        <div className="hud-slider">
          <label><span>AIM SMOOTHING</span><span className="hud-mono">{aimSmoothing.toFixed(2)}</span></label>
          <input type="range" min={0} max={0.9} step={0.01} value={aimSmoothing} onChange={(e) => setAimSmoothing(Number(e.target.value))} aria-label="Aim smoothing" />
          <div className="hud-slider-gradient" style={{ background: 'linear-gradient(90deg, #62c8f2, var(--hud-amber))' }} />
        </div>
        <div className="hud-slider">
          <label><span>AIM DEADZONE</span><span className="hud-mono">{aimDeadzone.toFixed(2)}</span></label>
          <input type="range" min={0} max={0.1} step={0.01} value={aimDeadzone} onChange={(e) => setAimDeadzone(Number(e.target.value))} aria-label="Aim deadzone" />
          <div className="hud-slider-gradient" style={{ background: 'linear-gradient(90deg, #62c8f2, var(--hud-amber))' }} />
        </div>
        <LabRow label="PIXEL SCALE">
          {[1, 2, 3].map((n) => <Opt key={n} active={pixelSize === n} onClick={() => setPixelSize(n)} label={`Pixel scale ${n}x`}>{n}x</Opt>)}
        </LabRow>
        <LabRow label="MOTION">
          <Opt active={!reduceMotion} onClick={() => setReduceMotion(false)} label="Full motion">FULL</Opt>
          <Opt active={reduceMotion} onClick={() => setReduceMotion(true)} label="Reduced motion">REDUCED</Opt>
        </LabRow>
        <LabRow label="QUALITY">
          {['auto', 'high', 'low'].map((q) => <Opt key={q} active={quality === q} onClick={() => setQuality(q)} label={`Render quality ${q}`}>{q.toUpperCase()}</Opt>)}
        </LabRow>
        <div className="hud-lab-toggles">
          <Toggle label="AUDIO" checked={!muted} onChange={() => setMuted(!muted)} icon={Volume2} value={muted ? 'MUTED' : 'ON'} />
        </div>
        <p className="hud-eyebrow" style={{ marginTop: 4 }}>PIXEL SCALE IS CALIBRATED AT 62° AND COARSENS AS THE FIELD OF VIEW WIDENS</p>
      </div>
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
  const rocketCdMax = useGameStore((s) => s.rocketCdMax)
  const paused = useGameStore((s) => s.paused)
  const showDebug = useGameStore((s) => s.showDebug)
  const cameraMode = useGameStore((s) => s.cameraMode)
  const showTutorial = useGameStore((s) => s.showTutorial)
  const dismissTutorial = useGameStore((s) => s.dismissTutorial)
  const togglePause = useGameStore((s) => s.togglePause)
  const retry = useGameStore((s) => s.retry)
  const goHangar = useGameStore((s) => s.goHangar)
  const isEndless = useGameStore((s) => s.isEndless)
  const runCoins = useGameStore((s) => s.runCoins)
  // HUD scale: auto fits the viewport, explicit steps override it.
  const hudScale = useGameStore((s) => s.hudScale)
  const setHudScale = useGameStore((s) => s.setHudScale)
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  const hudUnit = resolveHudScale(hudScale, viewport.w, viewport.h)
  const hudUnitRef = useRef(hudUnit)
  hudUnitRef.current = hudUnit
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
  const [damagePopup, setDamagePopup] = useState(null)
  const [pauseTab, setPauseTab] = useState('reticle')

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    // The reticle reads the damped aim point that the guns also fire along,
    // on rAF, positioned with a composited transform. Writing left/top from
    // raw mousemove inside the scaled HUD layer caused layout rounding and
    // uneven sub-pixel steps — the visible "shaking".
    let raf = 0
    let lastX = NaN
    let lastY = NaN
    let lastUnit = NaN
    const applyReticle = () => {
      const el = reticleRef.current
      if (!el) return
      const unit = hudUnitRef.current || 1
      const x = ((gameRef.aimX || 0) * 0.5 + 0.5) * window.innerWidth
      const y = (-(gameRef.aimY || 0) * 0.5 + 0.5) * window.innerHeight
      const localX = x / unit
      const localY = y / unit
      // Ignore sub-pixel mouse quantisation; real movement updates instantly.
      const deadband = 0.5 / unit
      if (unit === lastUnit && Math.abs(localX - lastX) <= deadband && Math.abs(localY - lastY) <= deadband) return
      lastX = localX
      lastY = localY
      lastUnit = unit
      el.style.transform = `translate3d(${localX}px, ${localY}px, 0) translate(-50%, -50%)`
    }
    const loop = () => { raf = requestAnimationFrame(loop); applyReticle() }
    raf = requestAnimationFrame(loop)
    const id = setInterval(() => {
      setTick((t) => t + 1)
      if (gameRef.bossPhase !== gameRef.lastBossFlashPhase) {
        gameRef.lastBossFlashPhase = gameRef.bossPhase
        setBossFlash(1)
      }
    }, 250)
    return () => { cancelAnimationFrame(raf); clearInterval(id) }
  }, [])

  useEffect(() => {
    if (bossFlash <= 0) return
    const id = setTimeout(() => setBossFlash(0), 800)
    return () => clearTimeout(id)
  }, [bossFlash])

  useEffect(() => {
    if (!(gameRef.damageMsgT > 0)) return undefined
    setDamagePopup(gameRef.damageAmount)
    const id = setTimeout(() => setDamagePopup(null), 900)
    return () => clearTimeout(id)
  }, [planeHealth])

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
    <>
      {/* Predictive lead HUD lives outside the scaled HUD layer so its screen
          coordinates match the mouse reticle exactly. */}
      {aimAssist && <LeadIndicatorOverlay style={aimAssistStyle} color={crosshairColor} opacity={crosshairOpacity} />}
      <div
        className={`hud-tactical ${highContrast ? 'hud-high-contrast' : ''}`}
        style={{ '--hud-scale': hudUnit }}
      >
      {/* Reticle / Crosshair */}
      <div ref={reticleRef} className="hud-reticle">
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
            <span className="hud-weather">{weatherForMission(mapIdForMission(mission)).label}</span>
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
              <div className="hud-gauge-label"><span><Shield className="w-3 h-3" aria-hidden="true" /> AIRFRAME</span><b className="hud-mono">{planeHealth}/{planeMaxHealth}{damagePopup != null && <span style={{ color: 'var(--color-destructive)', marginLeft: 6 }}>−{damagePopup} HP</span>}</b></div>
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
                <i className="hud-rocket-cd" style={{ width: `${Math.max(0, Math.min(100, (1 - rocketCd / Math.max(1, rocketCdMax)) * 100))}%` }} />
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
          {isEndless && ENDLESS_MOD_LABEL[gameRef.endlessMod] && (
            <div className="hud-hostile-row">
              <span className="hud-mono" style={{ color: 'var(--hud-amber)' }}>
                WAVE MOD · {ENDLESS_MOD_LABEL[gameRef.endlessMod]}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── BOTTOM LEFT — RADAR (tier 2) ── */}
      <div className={`hud-corner hud-bottom-left ${dimTier2 ? 'hud-dim' : ''}`}><Radar /></div>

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
      {mission.coreBreach && gameRef.dragons.some((d) => {
        const dx = d.pos.x - gameRef.cityCenter.x
        const dz = d.pos.z - gameRef.cityCenter.z
        return dx * dx + dz * dz < 140 * 140
      }) && (
        <div className="hud-alert hud-bevel danger" role="alert">
          <TriangleAlert className="w-4 h-4" aria-hidden="true" /> CORE BREACH IMMINENT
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

            <div className="hud-pause-tabs" role="tablist" aria-label="Pause menu sections">
              <button type="button" role="tab" aria-selected={pauseTab === 'reticle'} className={`hud-opt ${pauseTab === 'reticle' ? 'active' : ''}`} onClick={() => setPauseTab('reticle')}>RETICLE</button>
              <button type="button" role="tab" aria-selected={pauseTab === 'settings'} className={`hud-opt ${pauseTab === 'settings' ? 'active' : ''}`} onClick={() => setPauseTab('settings')}>SETTINGS</button>
            </div>

            {pauseTab === 'settings' && <PauseSettings />}

            <div className="hud-lab" style={pauseTab === 'reticle' ? undefined : { display: 'none' }}>
              <div className="hud-lab-preview">
                <p className="hud-eyebrow"><Crosshair className="w-3.5 h-3.5" aria-hidden="true" /> RETICLE LAB</p>
                <ReticlePreview />

                <div className="hud-preview-swatches">
                  {['#FF0000', '#FF4400', '#FFAA00', '#44FF00', '#00FFAA', '#0088FF', '#8844FF', '#FF00AA', '#FFFFFF', '#000000'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={crosshairColor?.toUpperCase() === preset ? 'active' : ''}
                      style={{ background: preset }}
                      onClick={() => setCrosshairColor(preset)}
                      aria-label={`Preset: ${preset}`}
                      aria-pressed={crosshairColor?.toUpperCase() === preset}
                    />
                  ))}
                </div>
              </div>

              <div className="hud-lab-controls">
                <p className="hud-eyebrow">REticle CONFIGURATION</p>
                <LabRow label="HUD SCALE">
                  {HUD_SCALE_STEPS.map((step) => (
                    <Opt
                      key={String(step)}
                      active={hudScale === step}
                      onClick={() => setHudScale(step)}
                      label={`HUD scale ${step === 'auto' ? 'automatic' : `${Math.round(step * 100)} percent`}`}
                    >
                      {step === 'auto' ? 'AUTO' : `${Math.round(step * 100)}%`}
                    </Opt>
                  ))}
                </LabRow>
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
                  <LabRow label="AIM STYLE">
                    {AIM_STYLES.map((style) => (
                      <Opt
                        key={style}
                        active={aimAssistStyle === style}
                        onClick={() => setAimAssistStyle(style)}
                        label={`Aim assist style ${style}`}
                      >
                        {style.toUpperCase()}
                      </Opt>
                    ))}
                  </LabRow>
                </div>
              </div>
            </div>

            <footer className="hud-pause-actions">
              <button type="button" ref={resumeRef} onClick={togglePause} className="hud-cta"><Play className="w-4 h-4" aria-hidden="true" /> RESUME <span className="hud-kbd">ESC</span></button>
              <button type="button" onClick={retry} className="hud-secondary hud-restart"><RotateCcw className="w-4 h-4" aria-hidden="true" /> RESTART <span className="hud-kbd">R</span></button>
              <button type="button" onClick={goHangar} className="hud-secondary"><Settings className="w-4 h-4" aria-hidden="true" /> RETURN TO HANGAR</button>
            </footer>
          </div>
        </div>
      )}
      </div>
    </>
  )
}
