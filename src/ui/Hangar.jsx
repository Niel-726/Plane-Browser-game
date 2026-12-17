import { useEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { MISSIONS } from '../config/missions.js'
import { HUD_SCALE_STEPS, resolveHudScale, useGameStore, ZERO_UPGRADES } from '../store.js'
import { AIRCRAFT, UPGRADES, REGIONS, DIFFICULTIES, regionOf } from '../config/aircraft.js'
import { RANKS, pilotRank as rankFor, rankPerks, formatPerks } from '../config/pilotRanks.js'
import PlanePreview from '../game/PlanePreview.jsx'
import ReticlePreview from './ReticlePreview.jsx'
import { showroomDpr, isSoftwareRenderer } from '../game/quality.js'
import { gunCoolRate } from '../game/weapons.js'
import { airframeHp, boostRegen, cruiseKmh, engineSpeedMul, gunFireRate, gunPower, rocketCooldown, rocketDamage } from '../game/upgradeStats.js'
import MissionMap from './MissionMap.jsx'
import {
  Zap, Shield, ArrowUpRight, Settings, X, ChevronRight,
  Play, Star, Lock, CreditCard, Target, Crosshair, Check,
  Loader2, AlertTriangle, ArrowLeft, ArrowRight, SlidersHorizontal,
  Plane, Trophy, Radio, MapPin, Gauge, Volume2, VolumeX, RotateCcw,
  Minimize2, Maximize2, Circle, Menu,
} from 'lucide-react'

const REGION_STYLE = {
  1: { label: 'GOLDEN STORM', short: 'GOLDEN STORM', badge: '01 / TEMPERATE FRONT', color: '#F5B942' },
  2: { label: 'FROZEN SKY', short: 'FROZEN SKY', badge: '02 / NORTHERN FRONT', color: '#67C7F2' },
  3: { label: 'ASHEN INFERNO', short: 'ASHEN INFERNO', badge: '03 / VOLCANIC FRONT', color: '#F0754A' },
}

const UPGRADE_ICONS = { gun: Target, armor: Shield, engine: Zap, rocket: ArrowUpRight }
// Shared with the pause reticle lab and the live HUD so every surface offers
// the same choices in the same order.
const AIM_STYLES = ['circle', 'brackets', 'dot', 'cross']
const CROSSHAIR_STYLES = ['default', 'dot', 'cross', 'gap', 'dynamic', 'circle', 'circle-dot', 'tshape']

// Frames the preview plane at any canvas size. The canvas now fills the
// viewport, so the aircraft becomes the centrepiece of the whole hangar.
function PreviewCameraRig() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    const vHalf = THREE.MathUtils.degToRad(camera.fov) / 2
    const hHalf = Math.atan(Math.tan(vHalf) * aspect)
    const dist = Math.max(5.2 / Math.tan(hHalf), 1.8 / Math.tan(vHalf))
    camera.position.set(dist * 0.72, dist * 0.3, dist * 0.63)
    camera.lookAt(0, -0.1, 0)
    camera.updateProjectionMatrix()
  }, [camera, size])
  return null
}

function Stars({ count }) {
  return (
    <span className="ht-stars" aria-label={`${count} of 3 stars`}>
      <span aria-hidden="true">{'★'.repeat(count)}</span>
      <span className="ht-stars-off" aria-hidden="true">{'☆'.repeat(3 - count)}</span>
    </span>
  )
}

function SegBar({ label, value, max, unit, ghost }) {
  const filled = Math.max(0, Math.min(12, Math.round((value / max) * 12)))
  const ghostFilled = ghost == null ? filled : Math.max(0, Math.min(12, Math.round((ghost / max) * 12)))
  const delta = ghost != null && ghost > value ? ghost - value : 0
  return (
    <div className="ht-stat">
      <div className="ht-stat-top">
        <span>{label}</span>
        <span className="ht-mono">
          {typeof value === 'number' ? Number(value.toFixed(2)) : value}<small>{unit}</small>
          {delta > 0 && <em className="ht-stat-delta">+{Number(delta.toFixed(2))}</em>}
        </span>
      </div>
      <div className="ht-segments" role="meter" aria-label={label} aria-valuenow={Number(value.toFixed(2))} aria-valuemin={0} aria-valuemax={max}>
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i} className={`${i < filled ? 'on' : ''} ${i >= filled && i < ghostFilled ? 'preview' : ''}`} style={{ '--i': i }} />
        ))}
      </div>
    </div>
  )
}

// Settings now expose every choice at once instead of hiding them behind a
// click-to-cycle button. `options` is [{ value, label }]; the active segment is
// both visually marked and announced via aria-pressed.
function SettingChoice({ label, options, value, onSelect }) {
  return (
    <div className="ht-setting">
      <span className="ht-setting-label">{label}</span>
      <div className="ht-setting-options" role="group" aria-label={label}>
        {options.map((option) => {
          const active = String(option.value) === String(value)
          return (
            <button
              key={String(option.value)}
              type="button"
              className={`ht-setting-option ${active ? 'active' : ''}`}
              aria-pressed={active}
              onClick={() => onSelect(option.value)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Continuous values (hue / saturation / brightness) use a real range input so
// the whole scale is visible and directly selectable.
function SettingRange({ label, value, min, max, step = 1, unit = '', digits = 0, onChange }) {
  return (
    <div className="ht-setting ht-setting-range">
      <label className="ht-setting-label"><span>{label}</span><span className="ht-mono">{digits > 0 ? Number(value).toFixed(digits) : value}{unit}</span></label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}

export default function Hangar() {
  const store = useGameStore()
  const {
    unlocked, coins, xp, ratings, aircraftUnlocked, purchasedAircraft, selectedAircraft,
    upgrades, difficulty, endlessUnlocked, endlessMapId, career, selectedMissionId,
    dragonAssetsReady, dragonAssetsProgress, dragonAssetsError, saveError, dismissSaveError,
  } = store

  const [activeRegion, setActiveRegion] = useState(regionOf(selectedMissionId))
  const [previewAircraftId, setPreviewAircraftId] = useState(selectedAircraft)
  const [hoverUpgrade, setHoverUpgrade] = useState(null)
  const [drawer, setDrawer] = useState(null)
  const [drawerTab, setDrawerTab] = useState('record')
  const [activePanel, setActivePanel] = useState(null)
  const drawerRef = useRef(null)
  const closeRef = useRef(null)
  const openerRef = useRef(null)

  useEffect(() => { setActiveRegion(regionOf(selectedMissionId)) }, [selectedMissionId])
  useEffect(() => { setPreviewAircraftId(selectedAircraft) }, [selectedAircraft])
  // Focus the close control when the drawer opens, but leave tab focus alone
  // when the player switches sections inside it.
  useEffect(() => { if (drawer) closeRef.current?.focus() }, [drawer])

  useEffect(() => {
    const onKey = (e) => {
      if (store.phase !== 'hangar') return
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); store.setSelectedMissionId(Math.max(1, selectedMissionId - 1)) }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); store.setSelectedMissionId(Math.min(unlocked, selectedMissionId + 1)) }
      if (e.code === 'Enter') { const m = MISSIONS.find((x) => x.id === selectedMissionId); if (m) store.startMission(m) }
      if (e.code === 'Digit1') store.buyUpgrade('gun', previewAircraftId)
      if (e.code === 'Digit2') store.buyUpgrade('armor', previewAircraftId)
      if (e.code === 'Digit3') store.buyUpgrade('engine', previewAircraftId)
      if (e.code === 'Digit4') store.buyUpgrade('rocket', previewAircraftId)
      // The header advertises arrow keys, so honor them as well as Q/E.
      if (e.code === 'KeyQ' || e.code === 'ArrowLeft') { e.preventDefault(); store.cycleAircraft(-1) }
      if (e.code === 'KeyE' || e.code === 'ArrowRight') { e.preventDefault(); store.cycleAircraft(1) }
      if (e.code === 'KeyF') store.cycleDifficulty()
      if (e.code === 'KeyT' && endlessUnlocked) store.startEndless()
      if (e.code === 'Escape') {
        if (drawer) closeDrawer()
        else if (activePanel) setActivePanel(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store, selectedMissionId, unlocked, endlessUnlocked, previewAircraftId, drawer, activePanel])

  const ac = AIRCRAFT[selectedAircraft] || AIRCRAFT[0]
  const previewAc = AIRCRAFT[previewAircraftId] || ac
  const previewOwned = previewAc.id < aircraftUnlocked || purchasedAircraft.includes(previewAc.id)
  const previewUpgrades = previewAc.id === selectedAircraft ? upgrades : store.upgradesByAircraft?.[previewAc.id] || ZERO_UPGRADES
  const mission = MISSIONS.find((item) => item.id === selectedMissionId) || MISSIONS[0]
  const missionRegion = REGIONS.find((item) => item.range[0] <= mission.id && mission.id <= item.range[1]) || REGIONS[0]
  const regionStyle = REGION_STYLE[missionRegion.id]
  const boardRegion = REGIONS.find((item) => item.name === activeRegion) || REGIONS[0]
  const regionMissions = MISSIONS.filter((item) => boardRegion.range[0] <= item.id && item.id <= boardRegion.range[1])
  const progress = Math.round((unlocked / MISSIONS.length) * 100)
  const rank = rankFor(xp)
  const unlockedRanks = RANKS.filter((r) => r.min <= xp).length

  const previewLevels = { ...previewUpgrades }
  if (hoverUpgrade && previewOwned) previewLevels[hoverUpgrade] = Math.min(previewUpgrades[hoverUpgrade] + 1, UPGRADES[hoverUpgrade].max)

  const setDifficulty = (target) => {
    let guard = 0
    while (useGameStore.getState().difficulty !== target && guard++ < DIFFICULTIES.length) store.cycleDifficulty()
  }
  const openDrawer = (tab) => { openerRef.current = document.activeElement; setDrawerTab(tab); setDrawer(tab) }
  const closeDrawer = () => { setDrawer(null); requestAnimationFrame(() => openerRef.current?.focus?.()) }
  const onDrawerKey = (e) => {
    if (e.key !== 'Tab') return
    const items = drawerRef.current?.querySelectorAll('button:not([disabled]), input, [href], [tabindex]:not([tabindex="-1"])')
    if (!items?.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const upgradeDelta = (key, level) => {
    const next = Math.min(level + 1, UPGRADES[key].max)
    if (key === 'gun') {
      return `${gunPower(previewAc, level, xp).toFixed(2)}× → ${gunPower(previewAc, next, xp).toFixed(2)}× damage`
        + ` · ${gunFireRate(previewAc, level).toFixed(2)}s → ${gunFireRate(previewAc, next).toFixed(2)}s fire`
        + ` · ${gunCoolRate(level)}→${gunCoolRate(next)}/s cool`
    }
    if (key === 'armor') return `${airframeHp(previewAc, level, xp)} → ${airframeHp(previewAc, next, xp)} airframe HP`
    if (key === 'rocket') {
      return `${rocketCooldown(level, xp).toFixed(1)}s → ${rocketCooldown(next, xp).toFixed(1)}s reload`
        + ` · ${rocketDamage(level, xp).toFixed(1)}→${rocketDamage(next, xp).toFixed(1)} dmg`
    }
    return `${engineSpeedMul(level).toFixed(2)}× → ${engineSpeedMul(next).toFixed(2)}× speed`
      + ` · ${boostRegen(level, xp).toFixed(0)}→${boostRegen(next, xp).toFixed(0)}/s boost`
  }

  const telemetry = [
    {
      label: 'SPEED', unit: '×', max: 1.8,
      value: previewAc.speed * engineSpeedMul(previewUpgrades.engine),
      ghost: previewOwned && hoverUpgrade === 'engine' ? previewAc.speed * engineSpeedMul(previewLevels.engine) : null,
    },
    {
      label: 'ARMOR', unit: '', max: 325,
      value: airframeHp(previewAc, previewUpgrades.armor, xp),
      ghost: previewOwned && hoverUpgrade === 'armor' ? airframeHp(previewAc, previewLevels.armor, xp) : null,
    },
    {
      label: 'GUN POWER', unit: '×', max: 7,
      value: gunPower(previewAc, previewUpgrades.gun, xp),
      ghost: previewOwned && hoverUpgrade === 'gun' ? gunPower(previewAc, previewLevels.gun, xp) : null,
    },
  ]

  return (
    <div className="hangar-tactical">
      {/* atmospheric backdrop */}
      <div className="ht-bg" aria-hidden="true" />
      <div className="ht-grid-lines" aria-hidden="true" />
      <div className="ht-scanlines" aria-hidden="true" />

      {/* save warning */}
      {saveError && (
        <div role="alert" className="ht-save-alert">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{saveError === 'future'
            ? 'SAVE FROM NEWER BUILD — progress backed up, fresh profile loaded.'
            : 'SAVE UNREADABLE — progress backed up, fresh profile loaded.'}</span>
          <button type="button" onClick={dismissSaveError} aria-label="Dismiss save warning"><X className="w-3.5 h-3.5" aria-hidden="true" /></button>
        </div>
      )}

      {/* ── TOP COMMAND BAR ─────────────────────────────────────── */}
      <header className="ht-header ht-bevel">
        <div className="ht-brand">
          <img className="ht-emblem ht-emblem-art" src="/app-icon.webp" alt="Dragon Defense" />
          <div className="ht-brand-copy">
            <p className="ht-eyebrow">AERIAL DEFENSE COMMAND <span className="ht-sep">//</span> FLIGHTLINE 01</p>
            <p className="ht-wordmark">DRAGON <span>DEFENSE</span><small>FLIGHT SIMULATOR</small></p>
          </div>
        </div>

        <div className="ht-header-stats">
          <div className="ht-credits">
            <CreditCard className="w-4 h-4" aria-hidden="true" />
            <span className="ht-mono">{coins.toLocaleString()}</span>
            <small>CR</small>
          </div>
          <div className="ht-xp" aria-label={`Pilot rank ${rank.name}, ${rank.pct}% toward ${rank.next}, ${unlockedRanks} of ${RANKS.length} ranks unlocked`}>
            <div className="ht-xp-top"><span>RANK / <b>{rank.name}</b></span><span className="ht-mono">{xp.toLocaleString()} XP</span></div>
            <div className="ht-xp-bar"><i style={{ width: `${rank.pct}%` }} /></div>
            <div className="ht-rank-pips" aria-hidden="true">
              {RANKS.map((r) => <i key={r.name} className={r.min <= xp ? 'on' : ''} />)}
            </div>
            <div className="ht-xp-sub"><span>NEXT / {rank.next}</span><span className="ht-mono">{rank.toGo.toLocaleString()} TO GO</span></div>
          </div>
        </div>

        <div className="ht-header-actions">
          <div className="ht-difficulty" role="group" aria-label="Difficulty — press F to cycle">
            <span className="ht-kbd">F</span>
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                type="button"
                className={`ht-diff ht-diff-${d.toLowerCase()} ${difficulty === d ? 'active' : ''}`}
                onClick={() => setDifficulty(d)}
                aria-pressed={difficulty === d}
              >{d.toUpperCase()}</button>
            ))}
          </div>
          <button type="button" className="ht-icon-btn ht-mobile-toggle" onClick={() => setActivePanel(activePanel === 'briefing' ? null : 'briefing')} aria-label="Open mission dossier" aria-pressed={activePanel === 'briefing'}>
            <Menu className="w-4 h-4" aria-hidden="true" /><span>DOSSIER</span>
          </button>
          <button type="button" className="ht-icon-btn ht-mobile-toggle" onClick={() => setActivePanel(activePanel === 'loadout' ? null : 'loadout')} aria-label="Open squadron loadout" aria-pressed={activePanel === 'loadout'}>
            <Plane className="w-4 h-4" aria-hidden="true" /><span>LOADOUT</span>
          </button>
          <button type="button" className="ht-icon-btn ht-record" onClick={() => openDrawer('record')} aria-label={`Pilot record, ${career.sorties} sorties, ${progress} percent campaign`}>
            <Trophy className="w-4 h-4" aria-hidden="true" />
            <span className="ht-record-copy"><b className="ht-mono">{career.sorties}</b> SORTIES<small className="ht-mono">{progress}% CAMPAIGN</small></span>
          </button>
          <button type="button" className="ht-icon-btn" onClick={() => openDrawer('systems')} aria-label="Open settings"><Settings className="w-4 h-4" aria-hidden="true" /><span>SYSTEMS</span></button>
          {endlessUnlocked && (
            <button type="button" className="ht-icon-btn ht-endless" onClick={() => store.startEndless()} aria-label="Start endless mode, press T">
              <Radio className="w-4 h-4" aria-hidden="true" /><span>ENDLESS <span className="ht-kbd">T</span></span>
            </button>
          )}
          <div className="ht-asset-state" aria-hidden="true">
            <i className={dragonAssetsReady ? 'ready' : ''} />
            <span className="ht-mono">{dragonAssetsError ? 'ASSET ERR' : dragonAssetsReady ? 'RDR ONLINE' : `LOAD ${Math.round(dragonAssetsProgress || 0)}%`}</span>
          </div>
        </div>
      </header>

      {/* ── TACTICAL GRID ───────────────────────────────────────── */}
      <div className="ht-grid">
        {activePanel && <div className="ht-panel-scrim" onClick={() => setActivePanel(null)} aria-hidden="true" />}

        {/* LEFT — theater dossier + briefing */}
        <aside className={`ht-panel ht-dossier ${activePanel === 'briefing' ? 'open' : ''}`} aria-label="Theater dossier">
          <div className="ht-panel-head">
            <span className="ht-panel-index">01</span>
            <div><p className="ht-eyebrow">FLIGHT OPERATIONS</p><h2>THEATER DOSSIER</h2></div>
            <span className="ht-count ht-mono">{unlocked}/{MISSIONS.length}</span>
          </div>

          <div className="ht-theaters" role="tablist" aria-label="Theater">
            {REGIONS.map((item) => {
              const style = REGION_STYLE[item.id]
              const isActive = item.name === activeRegion
              const done = Math.max(0, Math.min(item.range[1], unlocked) - item.range[0] + (ratings[item.range[1]] ? 1 : 0))
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`ht-theater ${isActive ? 'active' : ''}`}
                  style={{ '--theater': style.color }}
                  onClick={() => {
                    setActiveRegion(item.name)
                    if (unlocked >= item.range[0]) store.setSelectedMissionId(Math.min(unlocked, item.range[1]))
                  }}
                >
                  <b className="ht-mono">0{item.id}</b>
                  <span>{style.short}</span>
                  <small className="ht-mono">{done}/5</small>
                </button>
              )
            })}
          </div>

          <div className="ht-mission-list" key={activeRegion}>
            {regionMissions.map((item) => {
              const locked = item.id > unlocked
              const selected = item.id === selectedMissionId
              const stars = ratings[item.id] || 0
              const status = locked ? 'LOCKED' : stars === 3 ? 'CLEARED' : stars > 0 ? 'PARTIAL' : selected ? 'BRIEFED' : 'READY'
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={locked}
                  onClick={() => store.setSelectedMissionId(item.id)}
                  className={`ht-mission ${selected ? 'selected' : ''} ${locked ? 'locked' : ''} ${stars === 3 ? 'cleared' : ''}`}
                  aria-pressed={selected}
                  aria-disabled={locked}
                >
                  <span className="ht-mission-id ht-mono">{String(item.id).padStart(2, '0')}</span>
                  <span className="ht-mission-copy">
                    <span className="ht-mission-name">{item.name}</span>
                    <span className="ht-mission-sub">{item.dragonCount} HOSTILES <i>·</i> {status}</span>
                  </span>
                  {locked ? <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <Stars count={stars} />}
                  {selected && <span className="ht-radar-dot" aria-hidden="true" />}
                </button>
              )
            })}
            {endlessUnlocked && boardRegion.range[1] === MISSIONS.length && (
              <button
                type="button"
                className="ht-mission ht-mission-endless"
                onClick={() => store.startEndless()}
                aria-label="Start endless survival mode, press T"
              >
                <span className="ht-mission-id ht-mono">∞</span>
                <span className="ht-mission-copy">
                  <span className="ht-mission-name">Endless Survival</span>
                  <span className="ht-mission-sub">UNBOUNDED WAVES <i>·</i> READY</span>
                </span>
                <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>

          {endlessUnlocked && (
            <div className="ht-endless-picker">
              <div className="ht-endless-picker-head">
                <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>ENDLESS MAP</span>
                <span className="ht-mono">∞ {String(endlessMapId).padStart(2, '0')}</span>
              </div>
              <div className="ht-endless-maps" role="group" aria-label="Endless survival map">
                {MISSIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`ht-endless-map ${endlessMapId === m.id ? 'active' : ''}`}
                    aria-pressed={endlessMapId === m.id}
                    title={`${m.name} — ${m.mapHint}`}
                    onClick={() => store.setEndlessMapId(m.id)}
                  >
                    <span className="ht-mono">{String(m.id).padStart(2, '0')}</span>
                  </button>
                ))}
              </div>
              <p className="ht-endless-map-name">
                {MISSIONS.find((m) => m.id === endlessMapId)?.name || MISSIONS[0].name}
              </p>
              <button
                type="button"
                className="ht-endless-deploy"
                onClick={() => store.startEndless()}
                aria-label="Deploy endless survival on the selected map, press T"
              >
                DEPLOY ENDLESS <span className="ht-kbd">T</span>
              </button>
            </div>
          )}

          <div className="ht-brief" key={mission.id} style={{ '--theater': regionStyle.color }}>
            <div className="ht-brief-map" aria-hidden="true"><MissionMap mission={mission} height={84} /></div>
            <div className="ht-brief-inner">
              <div className="ht-brief-top">
                <span>{regionStyle.badge}</span>
                <span className="ht-kbd">OP {String(mission.id).padStart(2, '0')}</span>
              </div>
              <h3>{mission.name}</h3>
              <p>{mission.desc}</p>
              <div className="ht-brief-stats">
                <div><span>HOSTILES</span><b className="ht-mono">{mission.dragonCount}</b></div>
                <div><span>THREAT</span><b className="ht-mono">{mission.dragonHealth * mission.dragonCount}</b></div>
                <div><span>CITY</span><b className="ht-mono">{mission.cityHealth}%</b></div>
                <div><span>RATING</span><Stars count={ratings[mission.id] || 0} /></div>
              </div>
            </div>
          </div>

          <button type="button" className="ht-launch" onClick={() => store.startMission(mission)}>
            <span className="ht-launch-thrust" aria-hidden="true" />
            <Play className="w-5 h-5" aria-hidden="true" />
            <span className="ht-launch-label">LAUNCH SORTIE</span>
            <span className="ht-kbd">ENTER</span>
          </button>
        </aside>

        {/* CENTER — full viewport aircraft stage */}
        <section className="ht-stage" aria-label="Aircraft preview">
          {/* Blueprint backdrop: low-contrast grid + ghosted plan view, sitting
              behind the transparent showroom canvas. */}
          <div className="ht-stage-blueprint" aria-hidden="true">
            <svg className="ht-stage-blueprint-plane" viewBox="0 0 400 400">
              <g fill="none" stroke="currentColor" strokeWidth="1.2">
                <path d="M200 46 C193 96 191 150 191 202 C191 262 195 318 200 354 C205 318 209 262 209 202 C209 150 207 96 200 46Z" />
                <path d="M191 166 L32 212 L32 232 L191 216 M209 166 L368 212 L368 232 L209 216" />
                <path d="M194 298 L146 324 L146 337 L194 327 M206 298 L254 324 L254 337 L206 327" />
                <path d="M200 46 L200 354" strokeDasharray="5 9" />
                <circle cx="200" cy="200" r="56" strokeDasharray="3 9" />
                <circle cx="200" cy="200" r="16" />
              </g>
            </svg>
            <span className="ht-stage-blueprint-rule ht-stage-blueprint-rule-h" />
            <span className="ht-stage-blueprint-rule ht-stage-blueprint-rule-v" />
          </div>
          <div className="ht-stage-canvas">
            <Canvas
              dpr={showroomDpr(store.quality, true, store.pixelSize)}
              camera={{ position: [11, 4.5, 9.5], fov: 24 }}
              gl={{ antialias: !isSoftwareRenderer(), alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
              onCreated={({ scene, camera, gl }) => { window.__hangar3d = { scene, camera, gl } }}
            >
              <PreviewCameraRig />
              <ambientLight intensity={0.55} />
              <hemisphereLight args={['#dbeafe', '#0b1220', 0.8]} />
              <directionalLight position={[7, 10, 8]} intensity={2.6} color="#ffe6b0" />
              <directionalLight position={[-6, 3, -5]} intensity={1.2} color="#66c8ff" />
              {/* Showroom IBL: keeps gunmetal and olive undersides from crushing
                  to black while the plane auto-rotates in the hangar. */}
              <Environment resolution={128} frames={1}>
                <group rotation={[-Math.PI / 3, 0, 0]}>
                  <Lightformer form="circle" intensity={4} color="#fff3dd" position={[0, 5, -8]} scale={2.5} />
                  <Lightformer form="rect" intensity={1.6} color="#9fd4ff" position={[0, -3, 6]} scale={[6, 1.2, 1]} />
                  <Lightformer intensity={1.2} color="#ffffff" position={[5, 0, -2]} scale={1.2} />
                  <Lightformer intensity={1.2} color="#ffffff" position={[-5, 0, -2]} scale={1.2} />
                </group>
              </Environment>
              <group position={[0, -0.15, 0]}>
                <PlanePreview aircraftId={previewAc.id} />
              </group>
            </Canvas>
          </div>

          <div className="ht-stage-ring" aria-hidden="true" />
          <div className="ht-stage-top ht-bevel">
            <i className="ht-beacon" aria-hidden="true" />
            <span className="ht-stage-top-prefix">FLIGHTLINE 01 <span className="ht-sep">//</span></span>
            <b>READY</b>
          </div>
          <button
            type="button"
            className="ht-view-toggle"
            onClick={() => store.setHangarView(store.hangarView === 'auto' ? 'fixed' : 'auto')}
            aria-label={`Hangar view: ${store.hangarView === 'auto' ? 'auto rotate' : 'fixed'}. Click to change`}
            aria-pressed={store.hangarView === 'auto'}
          >
            {store.hangarView === 'auto'
              ? <RotateCcw className="w-3 h-3" aria-hidden="true" />
              : <Lock className="w-3 h-3" aria-hidden="true" />}
            <span>{store.hangarView === 'auto' ? 'AUTO ROTATE' : 'FIXED'}</span>
          </button>
          <div className="ht-stage-bottom-left">
            <p className="ht-eyebrow">AIRFRAME 0{previewAc.id + 1} <span className="ht-sep">·</span> {previewOwned ? (previewAc.id === selectedAircraft ? 'EQUIPPED' : 'OWNED') : 'FOR SALE'}</p>
            <h2>{previewAc.name}</h2>
            <p className="ht-hint"><RotateCcw className="w-3 h-3" aria-hidden="true" /> DRAG TO INSPECT HULL <span className="ht-sep">·</span> {store.hangarView === 'auto' ? 'AUTO-ROTATE' : 'FIXED VIEW'}</p>
          </div>
          <div className="ht-stage-bottom-right">
            <SegBar label="AIRSPEED" value={cruiseKmh(previewAc, previewUpgrades.engine)} max={250} unit=" KM/H" />
            <SegBar label="AIRFRAME" value={telemetry[1].value} max={285} unit=" HP" />
          </div>
          <div className="ht-stage-corner ht-stage-corner-tl" aria-hidden="true" />
          <div className="ht-stage-corner ht-stage-corner-br" aria-hidden="true" />
        </section>

        {/* RIGHT — squadron hangar + loadout */}
        <aside className={`ht-panel ht-loadout ${activePanel === 'loadout' ? 'open' : ''}`} aria-label="Squadron loadout">
          <div className="ht-panel-head">
            <span className="ht-panel-index">02</span>
            <div><p className="ht-eyebrow">SQUADRON HANGAR</p><h2>LOADOUT</h2></div>
            {/* These used to be decorative "key hint" icons. They looked like
                the change-aircraft control but had no click handler, so make
                them the real previous/next buttons. Q/E and arrow keys work
                too (see the key handler above). */}
            <div className="ht-count ht-hull-nav">
              <button type="button" aria-label="Previous aircraft [Q]" title="Previous aircraft (Q / ←)" onClick={() => store.cycleAircraft(-1)}>
                <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              </button>
              <button type="button" aria-label="Next aircraft [E]" title="Next aircraft (E / →)" onClick={() => store.cycleAircraft(1)}>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="ht-hulls">
            {AIRCRAFT.map((item) => {
              const owned = item.id < aircraftUnlocked || purchasedAircraft.includes(item.id)
              const equipped = item.id === selectedAircraft
              const inspected = item.id === previewAc.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ht-hull ${inspected ? 'inspected' : ''}`}
                  onClick={() => {
                    setPreviewAircraftId(item.id)
                    if (owned) store.selectAircraft(item.id)
                  }}
                  aria-pressed={inspected}
                >
                  <span className="ht-hull-id ht-mono">0{item.id + 1}</span>
                  <span className="ht-hull-name">{item.name}</span>
                  <span className={`ht-hull-badge ${equipped ? 'equipped' : owned ? 'owned' : ''}`}>
                    {equipped ? 'EQUIPPED' : owned ? 'OWNED' : `${item.price.toLocaleString()} CR`}
                  </span>
                </button>
              )
            })}
          </div>

          <p className="ht-hull-desc">{previewAc.desc}</p>

          <div className="ht-telemetry">
            <div className="ht-section-label"><Gauge className="w-3.5 h-3.5" aria-hidden="true" /> TELEMETRY <span className="ht-sep">//</span> {hoverUpgrade ? `PREVIEW / ${UPGRADES[hoverUpgrade].name.toUpperCase()}` : 'LIVE'}</div>
            {telemetry.map((row) => <SegBar key={row.label} {...row} />)}
          </div>

          <div className="ht-acquire">
            <div>
              <p className="ht-eyebrow">{previewOwned ? 'AIRFRAME STATUS' : 'ACQUISITION COST'}</p>
              <p className={`ht-acquire-value ${previewOwned ? '' : 'price'}`}>
                {previewOwned ? (previewAc.id === selectedAircraft ? 'CURRENTLY EQUIPPED' : 'IN HANGAR · READY') : `${previewAc.price.toLocaleString()} CREDITS`}
              </p>
              {!previewOwned && coins < previewAc.price && <p className="ht-acquire-warn">NEED {(previewAc.price - coins).toLocaleString()} MORE CR</p>}
            </div>
            {previewOwned ? (
              <button type="button" disabled={previewAc.id === selectedAircraft} className="ht-small-btn" onClick={() => store.selectAircraft(previewAc.id)}>
                {previewAc.id === selectedAircraft ? 'EQUIPPED' : 'EQUIP'}
              </button>
            ) : (
              <button type="button" disabled={coins < previewAc.price} className="ht-small-btn primary" onClick={() => store.buyAircraft(previewAc.id)}>
                BUY <span className="ht-kbd">{previewAc.price.toLocaleString()} CR</span>
              </button>
            )}
          </div>

          <div className="ht-upgrades">
            <div className="ht-section-label"><SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" /> AIRFRAME UPGRADES <span className="ht-mono">CR {coins.toLocaleString()}</span></div>
            {Object.entries(UPGRADES).map(([upgradeKey, config], i) => {
              const Icon = UPGRADE_ICONS[upgradeKey]
              const level = previewUpgrades[upgradeKey]
              const cost = config.baseCost * (level + 1)
              const maxed = level >= config.max
              const canBuy = previewOwned && coins >= cost && !maxed
              const state = maxed ? 'MAXED' : !previewOwned ? 'LOCKED' : canBuy ? 'AFFORDABLE' : 'INSUFFICIENT CREDITS'
              return (
                <div
                  key={upgradeKey}
                  className={`ht-upgrade ${maxed ? 'maxed' : ''} ${canBuy ? 'affordable' : ''}`}
                  onMouseEnter={() => setHoverUpgrade(upgradeKey)}
                  onMouseLeave={() => setHoverUpgrade(null)}
                >
                  <span className="ht-upgrade-icon"><Icon className="w-4 h-4" aria-hidden="true" /></span>
                  <span className="ht-upgrade-copy">
                    <span className="ht-upgrade-title"><b className="ht-kbd">{i + 1}</b> {config.name} <em className="ht-mono">Lv.{level}/{config.max}</em></span>
                    <span className="ht-pips" aria-label={`Level ${level} of ${config.max}`}>
                      {Array.from({ length: config.max }, (_, p) => <i key={p} className={p < level ? 'on' : ''} />)}
                    </span>
                    <span className="ht-upgrade-delta">{upgradeDelta(upgradeKey, level)}</span>
                  </span>
                  <button
                    type="button"
                    className="ht-upgrade-buy"
                    disabled={!canBuy}
                    onClick={() => store.buyUpgrade(upgradeKey, previewAc.id)}
                    onFocus={() => setHoverUpgrade(upgradeKey)}
                    onBlur={() => setHoverUpgrade(null)}
                    aria-label={`${config.name}: ${state}${maxed ? '' : `, ${cost} credits`}`}
                  >
                    <span className={`ht-state ${maxed ? 'ok' : canBuy ? 'ready' : 'off'}`}>{state}</span>
                    <span className="ht-mono">{maxed ? '■'.repeat(config.max) : `${cost.toLocaleString()} CR`}</span>
                  </button>
                </div>
              )
            })}
          </div>
        </aside>
      </div>

      {/* ── DIEGETIC KEYCAP FOOTER ──────────────────────────────── */}
      <footer className="ht-footer ht-bevel">
        <span className="ht-keycap"><kbd>ENTER</kbd> LAUNCH</span>
        <span className="ht-keycap"><kbd>↑</kbd><kbd>↓</kbd> MISSION</span>
        <span className="ht-keycap"><kbd>←</kbd><kbd>→</kbd> AIRCRAFT</span>
        <span className="ht-keycap"><kbd>F</kbd> DIFFICULTY</span>
        <span className="ht-keycap"><kbd>1</kbd>–<kbd>4</kbd> UPGRADE</span>
        <span className="ht-keycap ht-keycap-drag"><kbd>DRAG</kbd> INSPECT HULL</span>
        <span className="ht-footer-status"><i /> SYSTEMS NOMINAL</span>
      </footer>

      {/* ── SLIDE-OVER CONFIGURATION DRAWER ─────────────────────── */}
      {drawer && (
        <div className="ht-drawer-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) closeDrawer() }}>
          <aside
            className="ht-drawer ht-bevel"
            role="dialog"
            aria-modal="true"
            aria-label={drawer === 'record' ? 'Pilot record' : 'Hangar configuration'}
            ref={drawerRef}
            onKeyDown={onDrawerKey}
          >
            <header className="ht-drawer-head">
              <div><p className="ht-eyebrow">AERIAL DEFENSE COMMAND</p><h2>{drawer === 'record' ? 'PILOT RECORD' : 'HANGAR CONFIG'}</h2></div>
              <button type="button" ref={closeRef} className="ht-icon-btn" onClick={closeDrawer} aria-label="Close panel"><X className="w-4 h-4" aria-hidden="true" /></button>
            </header>

            <nav className="ht-drawer-tabs" aria-label="Configuration section">
              <button type="button" className={drawerTab === 'record' ? 'active' : ''} onClick={() => setDrawerTab('record')}>
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" /> RECORD
              </button>
              <button type="button" className={drawerTab === 'systems' ? 'active' : ''} onClick={() => setDrawerTab('systems')}>
                <Settings className="w-3.5 h-3.5" aria-hidden="true" /> SYSTEMS
              </button>
              <button type="button" className={drawerTab === 'reticle' ? 'active' : ''} onClick={() => setDrawerTab('reticle')}>
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" /> RETICLE
              </button>
            </nav>

            <div className="ht-drawer-body" key={drawerTab}>
              {drawerTab === 'record' && (
                <>
                  <div className="ht-drawer-callout">
                    <p className="ht-eyebrow">CURRENT RANK</p>
                    <h3>{rank.name}</h3>
                    <div className="ht-xp-bar"><i style={{ width: `${rank.pct}%` }} /></div>
                    <p className="ht-mono">{xp.toLocaleString()} XP <span className="ht-sep">/</span> {rank.toGo.toLocaleString()} TO {rank.next}</p>
                    <ol className="ht-rank-ladder" aria-label="Pilot rank progression">
                      {RANKS.map((r, index) => {
                        const earned = r.min <= xp
                        const current = r.name === rank.name
                        const total = formatPerks(rankPerks(r.min))
                        return (
                          <li
                            key={r.name}
                            className={`ht-rank-row ${earned ? 'unlocked' : ''} ${current ? 'current' : ''}`}
                            aria-current={current ? 'step' : undefined}
                            aria-label={`${r.name}, ${r.min.toLocaleString()} XP, ${current ? 'current rank' : earned ? 'unlocked' : 'locked'}`}
                          >
                            <span className="ht-rank-row-id ht-mono">{String(index + 1).padStart(2, '0')}</span>
                            <span className="ht-rank-row-copy">
                              <span className="ht-rank-row-head"><b>{r.name}</b><span className="ht-mono">{r.min.toLocaleString()} XP</span></span>
                              <span className="ht-rank-row-perk">{r.summary}</span>
                              {earned && total && <span className="ht-rank-row-total">TOTAL: {total}</span>}
                            </span>
                            <span className="ht-rank-row-state" aria-hidden="true">
                              {current ? 'ACTIVE' : earned ? '✓' : <Lock className="w-3 h-3" />}
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                  <div className="ht-record-grid">
                    <div><span>SORTIES FLOWN</span><b className="ht-mono">{career.sorties}</b></div>
                    <div><span>DRAGONS DOWN</span><b className="ht-mono">{career.kills}</b></div>
                    <div><span>AIRCRAFT LOST</span><b className="ht-mono">{career.deaths}</b></div>
                    <div><span>CAMPAIGN</span><b className="ht-mono">{progress}%</b></div>
                  </div>
                  <div className="ht-section-label"><MapPin className="w-3.5 h-3.5" aria-hidden="true" /> THEATER COMMENDATIONS</div>
                  {REGIONS.map((r) => {
                    const inRegion = MISSIONS.filter((m) => m.id >= r.range[0] && m.id <= r.range[1])
                    const cleared = inRegion.filter((m) => (ratings[m.id] || 0) === 3).length
                    return <div key={r.id} className="ht-commendation"><span style={{ color: REGION_STYLE[r.id].color }}>{REGION_STYLE[r.id].short}</span><span className="ht-mono">{cleared}/{inRegion.length} ★★★</span></div>
                  })}
                </>
              )}

              {drawerTab === 'systems' && (
                <>
                  <div className="ht-section-label">GRAPHICS & PRESENTATION</div>
                  <SettingChoice
                    label="RENDER QUALITY"
                    value={store.quality}
                    options={['auto', 'high', 'low'].map((v) => ({ value: v, label: v.toUpperCase() }))}
                    onSelect={store.setQuality}
                  />
                  <SettingChoice
                    label="PIXEL SCALE"
                    value={store.pixelSize}
                    options={[1, 2, 3].map((v) => ({ value: v, label: `${v}×` }))}
                    onSelect={store.setPixelSize}
                  />
                  <SettingChoice
                    label="HUD SCALE"
                    value={store.hudScale}
                    options={HUD_SCALE_STEPS.map((v) => ({
                      value: v,
                      label: v === 'auto' ? `AUTO ${Math.round(resolveHudScale('auto', window.innerWidth, window.innerHeight) * 100)}%` : `${Math.round(v * 100)}%`,
                    }))}
                    onSelect={store.setHudScale}
                  />
                  <SettingChoice
                    label="HIGH CONTRAST"
                    value={store.highContrast}
                    options={[{ value: false, label: 'OFF' }, { value: true, label: 'ON' }]}
                    onSelect={store.setHighContrast}
                  />
                  <SettingChoice
                    label="MOTION"
                    value={store.reduceMotion}
                    options={[{ value: false, label: 'FULL' }, { value: true, label: 'REDUCED' }]}
                    onSelect={store.setReduceMotion}
                  />
                  <SettingRange
                    label="FIELD OF VIEW"
                    value={store.fov}
                    min={50}
                    max={90}
                    unit="°"
                    onChange={store.setFov}
                  />
                  <SettingChoice
                    label="AUDIO"
                    value={store.muted}
                    options={[{ value: false, label: 'ON' }, { value: true, label: 'MUTED' }]}
                    onSelect={store.setMuted}
                  />
                  <p className="ht-drawer-note">{store.muted ? <VolumeX className="w-3 h-3" aria-hidden="true" /> : <Volume2 className="w-3 h-3" aria-hidden="true" />} Settings persist to your local pilot record.</p>
                </>
              )}

              {drawerTab === 'reticle' && (
                <>
                  <div className="ht-section-label">LIVE PREVIEW</div>
                  <ReticlePreview />
                  <div className="ht-section-label">AIM ASSIST</div>
                  <SettingChoice
                    label="AIM ASSIST"
                    value={store.aimAssist}
                    options={[{ value: false, label: 'OFF' }, { value: true, label: 'ENGAGED' }]}
                    onSelect={store.setAimAssist}
                  />
                  <SettingChoice
                    label="ASSIST STYLE"
                    value={store.aimAssistStyle}
                    options={AIM_STYLES.map((v) => ({ value: v, label: v.toUpperCase() }))}
                    onSelect={store.setAimAssistStyle}
                  />
                  <SettingRange label="AIM SENSITIVITY" value={store.aimSensitivity} min={0} max={2} step={0.01} unit="×" digits={2} onChange={store.setAimSensitivity} />
                  <SettingRange label="AIM SMOOTHING" value={store.aimSmoothing} min={0} max={0.9} step={0.01} digits={2} onChange={store.setAimSmoothing} />
                  <SettingRange label="AIM DEADZONE" value={store.aimDeadzone} min={0} max={0.1} step={0.01} digits={2} onChange={store.setAimDeadzone} />
                  <div className="ht-section-label">CROSSHAIR</div>
                  <SettingChoice
                    label="STYLE"
                    value={store.crosshairStyle}
                    options={CROSSHAIR_STYLES.map((v) => ({ value: v, label: v.toUpperCase() }))}
                    onSelect={store.setCrosshairStyle}
                  />
                  <SettingChoice
                    label="SIZE"
                    value={store.crosshairSize}
                    options={[1, 2, 3, 4].map((v) => ({ value: v, label: String(v) }))}
                    onSelect={store.setCrosshairSize}
                  />
                  <SettingChoice
                    label="GAP"
                    value={store.crosshairGap}
                    options={[0, 1, 2, 3, 4].map((v) => ({ value: v, label: String(v) }))}
                    onSelect={store.setCrosshairGap}
                  />
                  <SettingChoice
                    label="OPACITY"
                    value={store.crosshairOpacity}
                    options={[0.3, 0.5, 0.7, 1].map((v) => ({ value: v, label: `${Math.round(v * 100)}%` }))}
                    onSelect={store.setCrosshairOpacity}
                  />
                  <SettingRange label="HUE" value={store.crosshairColorH} min={0} max={360} step={5} unit="°" onChange={store.setCrosshairColorH} />
                  <SettingRange label="SATURATION" value={store.crosshairColorS} min={0} max={100} step={5} unit="%" onChange={store.setCrosshairColorS} />
                  <SettingRange label="BRIGHTNESS" value={store.crosshairColorL} min={10} max={100} step={5} unit="%" onChange={store.setCrosshairColorL} />
                  <div className="ht-section-label">COLOR PRESETS</div>
                  <div className="ht-swatches">
                    {['#FF0000', '#FF4400', '#FFAA00', '#44FF00', '#00FFAA', '#0088FF', '#8844FF', '#FF00AA', '#FFFFFF', '#FFFF00', '#00FFFF', '#FF00FF'].map((color) => (
                      <button
                        key={color}
                        type="button"
                        className={store.crosshairColor?.toUpperCase() === color ? 'active' : ''}
                        style={{ background: color }}
                        onClick={() => store.setCrosshairColor(color)}
                        aria-label={`Crosshair color ${color}`}
                        aria-pressed={store.crosshairColor?.toUpperCase() === color}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
