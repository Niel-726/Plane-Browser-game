import { create } from 'zustand'
import { MISSIONS, mapIdForMission, firstClearBonus } from './config/missions.js'
import { AIRCRAFT, UPGRADES, DIFFICULTIES } from './config/aircraft.js'
import { ENDLESS_XP_CAP, rankPerks } from './config/pilotRanks.js'
import { rocketCooldown } from './game/upgradeStats.js'
import { gameRef } from './game/gameRef.js'
import { missionStars } from './game/balance.js'

const SAVE_KEY = 'protectCitySave_v1'
const LEGACY_KEY = 'dragonDefenseUnlocked'
const BACKUP_KEY = 'protectCitySave_backup'
export const SAVE_VERSION = 2

// Replaying a cleared mission still pays, but at a reduced rate. Without this,
// a few M1/M2 runs (or two M5 runs under the old boss payout) bought a maxed
// aircraft before the campaign reached that power tier.
export const REPEAT_REWARD = Object.freeze({
  credits: 0.5, // half kill credits on a replay
  xp: 0.25,     // quarter kill XP — ranks must come from new content
  victory: 20,  // flat consolation instead of 100 + 20 × mission id
})

// HUD sizing: `auto` derives a scale from the viewport so the same corner
// telemetry stays legible on a 720p laptop, a 1440p desktop and an ultrawide.
// Explicit steps are offered for players who prefer a denser or larger HUD.
export const HUD_SCALE_STEPS = ['auto', 0.8, 0.9, 1, 1.1, 1.25, 1.4]
export function resolveHudScale(setting, width = 1920, height = 1080) {
  if (setting !== 'auto' && Number.isFinite(Number(setting))) return Number(setting)
  const byHeight = Math.min(1.35, Math.max(0.75, height / 1080))
  const byWidth = Math.min(1.3, Math.max(0.8, width / 1600))
  return Math.round(Math.min(byHeight, byWidth) * 100) / 100
}
export function hudScaleLabel(setting, width = 1920, height = 1080) {
  if (setting === 'auto') return `AUTO ${Math.round(resolveHudScale('auto', width, height) * 100)}%`
  return `${Math.round(Number(setting) * 100)}%`
}

// Core v2 fields. Anything else in a save is preserved in `extra` so a future
// version can still read it after this build rewrites the record.
const V2_KEYS = new Set([
  'schemaVersion', 'version', 'coins', 'xp', 'unlocked', 'ratings',
  'aircraftUnlocked', 'purchasedAircraft', 'selectedAircraft', 'upgrades',
  'upgradesByAircraft', 'difficulty', 'endlessUnlocked', 'career', 'extra',
])

// Stable zero-level set. Selector fallbacks return this frozen object so
// zustand v5 sees a stable reference (a fresh object each call would loop).
export const ZERO_UPGRADES = Object.freeze({ gun: 0, armor: 0, engine: 0, rocket: 0 })

// Shared by the hangar and the in-game reticle lab: a preset must persist all
// four keys, otherwise the next launch restores a stale ddCrosshairColor while
// the sliders load their own saved values and the crosshair jumps to white.
export function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return { h: 120, s: 100, l: 50 }
  const n = parseInt(m[1], 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) }
}

const defaultSave = {
  coins: 0, xp: 0, unlocked: 1, ratings: {},
  aircraftUnlocked: 1, purchasedAircraft: [0], selectedAircraft: 0,
  upgrades: { ...ZERO_UPGRADES },
  upgradesByAircraft: {}, // per-aircraft levels; `upgrades` mirrors the selected plane
  difficulty: 'Veteran', endlessUnlocked: false,
  career: { kills: 0, sorties: 0, deaths: 0 },
  extra: {},
}

function sanitizeUpgrades(levels) {
  const out = { ...ZERO_UPGRADES }
  if (!levels || typeof levels !== 'object') return out
  for (const key of Object.keys(ZERO_UPGRADES)) {
    const lvl = Math.floor(Number(levels[key]))
    if (Number.isFinite(lvl)) out[key] = Math.max(0, Math.min(UPGRADES[key].max, lvl))
  }
  return out
}

function sanitizeUpgradesByAircraft(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const id of Object.keys(raw)) {
    const idx = Number(id)
    if (Number.isInteger(idx) && idx >= 0 && idx < AIRCRAFT.length) out[idx] = sanitizeUpgrades(raw[id])
  }
  return out
}

function backupSave(raw) {
  try { if (raw != null) localStorage.setItem(BACKUP_KEY, raw) } catch {}
}

// Versioned, pure migration step. Unknown fields are carried into `extra` so a
// future build can still recover them after this build rewrites the record.
export function migrateV1toV2(parsed) {
  const extra = { ...(parsed.extra || {}) }
  for (const key of Object.keys(parsed)) {
    if (!V2_KEYS.has(key)) extra[key] = parsed[key]
  }
  const purchasedAircraft = Array.isArray(parsed.purchasedAircraft)
    ? parsed.purchasedAircraft.filter((id) => Number.isInteger(id) && id >= 0 && id < AIRCRAFT.length)
    : defaultSave.purchasedAircraft
  const selectedAircraft = Number.isInteger(parsed.selectedAircraft) && parsed.selectedAircraft >= 0 && parsed.selectedAircraft < AIRCRAFT.length
    ? parsed.selectedAircraft
    : defaultSave.selectedAircraft
  const upgradesByAircraft = sanitizeUpgradesByAircraft(parsed.upgradesByAircraft)
  // One-time migration: shared upgrades move onto the plane that flew with them.
  const legacy = sanitizeUpgrades(parsed.upgrades)
  const legacyTotal = Object.values(legacy).reduce((sum, lvl) => sum + lvl, 0)
  if (legacyTotal > 0 && !upgradesByAircraft[selectedAircraft]) upgradesByAircraft[selectedAircraft] = legacy
  const finite = (v, fallback) => Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : fallback
  const ratings = {}
  if (parsed.ratings && typeof parsed.ratings === 'object') {
    for (const [id, stars] of Object.entries(parsed.ratings)) {
      const missionId = Number(id)
      const n = Math.floor(Number(stars))
      if (Number.isInteger(missionId) && Number.isFinite(n)) ratings[missionId] = Math.max(0, Math.min(3, n))
    }
  }
  return {
    ...defaultSave,
    coins: finite(parsed.coins, 0),
    xp: finite(parsed.xp, 0),
    unlocked: Math.max(1, Math.min(15, Math.floor(finite(parsed.unlocked, 1)))),
    ratings,
    aircraftUnlocked: Math.max(1, Math.min(AIRCRAFT.length, Math.floor(finite(parsed.aircraftUnlocked, 1)))),
    purchasedAircraft, selectedAircraft, upgradesByAircraft,
    upgrades: upgradesByAircraft[selectedAircraft] || { ...ZERO_UPGRADES },
    difficulty: DIFFICULTIES.includes(parsed.difficulty) ? parsed.difficulty : 'Veteran',
    endlessUnlocked: !!parsed.endlessUnlocked,
    career: { ...defaultSave.career, ...(parsed.career || {}) },
    extra,
  }
}

export function loadSave() {
  let raw = null
  try {
    raw = localStorage.getItem(SAVE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      // schemaVersion wins; legacy `version` next; a versionless payload under
      // SAVE_KEY is inferred as v1 (never reset to defaults).
      const version = parsed.schemaVersion ?? parsed.version ?? 1
      if (!Number.isFinite(Number(version)) || Number(version) < 1) {
        backupSave(raw)
        return { ...defaultSave, saveError: 'corrupt' }
      }
      if (Number(version) > SAVE_VERSION) {
        backupSave(raw)
        return { ...defaultSave, saveError: 'future' }
      }
      const migrated = migrateV1toV2(parsed)
      // Players who finished the campaign before Endless shipped have a valid
      // save with the flag still false. Unlock it retroactively and persist.
      if (!migrated.endlessUnlocked && isCampaignComplete(migrated)) migrated.endlessUnlocked = true
      // Write the canonical v2 shape back immediately so the on-disk record
      // stops being a v1 payload after a successful migration.
      persist(migrated)
      return { ...migrated, saveError: null }
    }
    const legacy = Number(localStorage.getItem(LEGACY_KEY))
    if (Number.isFinite(legacy) && legacy > 1) return { ...defaultSave, unlocked: legacy, saveError: null }
  } catch {
    backupSave(raw)
    return { ...defaultSave, saveError: 'corrupt' }
  }
  return { ...defaultSave, saveError: null }
}

function persist(save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ schemaVersion: SAVE_VERSION, ...save }))
  } catch {}
}

function aircraftForUnlock(unlocked) {
  let n = 1
  for (const a of AIRCRAFT) if (unlocked > a.unlockAfter && a.unlockAfter > 0) n = Math.max(n, a.id + 1)
  if (unlocked >= 15) n = 5
  return n
}

// Every mission has been flown and cleared. Ratings are the source of truth
// rather than `unlocked`: legacy saves could carry a high unlock counter
// without having actually completed every sortie.
export function isCampaignComplete(save) {
  const ratings = save?.ratings
  if (!ratings || typeof ratings !== 'object') return false
  return MISSIONS.every((m) => (ratings[m.id] || 0) > 0)
}

export const ENDLESS_MISSION = {
  id: 99, name: 'Endless Survival', desc: 'Hold the city as long as you can. Waves scale forever.',
  dragonCount: Infinity, dragonSpeed: 1.8, dragonHealth: 2, cityHealth: 100, timeLimit: 99999, reward: 'Survival Glory', endless: true,
}

// The endless sortie borrows a campaign map's layout/weather/theme but keeps
// its own difficulty curve, so `id` stays 99 for all endless game logic.
export function buildEndlessMission(mapId = MISSIONS.length) {
  const chosen = MISSIONS.find((m) => m.id === mapId) || MISSIONS[MISSIONS.length - 1]
  return {
    ...ENDLESS_MISSION,
    mapId: chosen.id,
    desc: `Hold the city as long as you can — ${chosen.name} layout.`,
    mapLayout: chosen.mapLayout,
    mapHint: chosen.mapHint,
  }
}

export const useGameStore = create((set, get) => {
  const save = loadSave()
  const ownsAircraft = (idx, state = get()) => idx < state.aircraftUnlocked || state.purchasedAircraft.includes(idx)
  const apply = (patch) => {
    const next = { ...get(), ...patch }
    persist({
      coins: next.coins, xp: next.xp, unlocked: next.unlocked, ratings: next.ratings,
      aircraftUnlocked: next.aircraftUnlocked, purchasedAircraft: next.purchasedAircraft, selectedAircraft: next.selectedAircraft,
      upgrades: next.upgrades, upgradesByAircraft: next.upgradesByAircraft, difficulty: next.difficulty, endlessUnlocked: next.endlessUnlocked, career: next.career,
      extra: next.extra || {},
    })
    set(patch)
  }
  const saveCrosshair = (hex, h, s, l) => {
    try {
      localStorage.setItem('ddCrosshairColor', hex)
      localStorage.setItem('ddCrosshairColorH', String(h))
      localStorage.setItem('ddCrosshairColorS', String(s))
      localStorage.setItem('ddCrosshairColorL', String(l))
    } catch {}
    set({ crosshairColor: hex, crosshairColorH: h, crosshairColorS: s, crosshairColorL: l })
  }

  return {
    // Save data
    ...save,
    // Session/UI
    phase: 'hangar', // hangar | playing | victory | defeat
    currentMission: null,
    isEndless: false,
    cityHealth: 100, cityMaxHealth: 100,
    dragonsLeft: 0, timeLeft: 0, kills: 0, runCoins: 0,
    // Results-screen stats for the current sortie (stars, elapsed, accuracy,
    // clean streak). Session-only, reset on every mission start.
    runStats: null,
    // XP earned in the current endless sortie. Session-only: never persisted,
    // so adding it requires no save migration (existing xp values stay valid).
    runXp: 0,
    // True when the selected campaign mission was already cleared. Session-only;
    // derived from the persisted `ratings` at launch, so no save migration.
    runRepeat: false,
    planeHealth: 100, planeMaxHealth: 100,
    throttle: 0.65, boost: 100, rocketCd: 0, rocketCdMax: 12,
    paused: false, showAnalyst: true, showDebug: false,
    cameraMode: 0, // 0 Chase, 1 Cockpit, 2 Wide
    showTutorial: false,
    // Endless map preference: session setting in localStorage, not save data.
    endlessMapId: (() => {
      try {
        const id = Number(localStorage.getItem('ddEndlessMap'))
        return Number.isFinite(id) && id >= 1 && id <= MISSIONS.length ? Math.floor(id) : MISSIONS.length
      } catch { return MISSIONS.length }
    })(),
    quality: (() => { try { return localStorage.getItem('ddQuality') || 'auto' } catch { return 'auto' } })(),
    hangarView: (() => { try { return localStorage.getItem('ddHangarView') === 'fixed' ? 'fixed' : 'auto' } catch { return 'auto' } })(),
    highContrast: (() => { try { return localStorage.getItem('ddHighContrast') === '1' } catch { return false } })(),
    reduceMotion: (() => { try { return localStorage.getItem('ddReduceMotion') === '1' } catch { return false } })(),
    muted: (() => { try { return localStorage.getItem('ddMuted') === '1' } catch { return false } })(),
    // Pixel-art is the game's art direction, not a toggle — always on.
    // pixelSize is a CSS-pixel grid step (1 fine, 2 balanced, 3 chunky) and
    // remains the player-adjustable part of the presentation.
    pixelArt: true,
    pixelSize: (() => { try { const n = Number(localStorage.getItem('ddPixelSize')); return [1, 2, 3].includes(n) ? n : 2 } catch { return 2 } })(),
    // HUD scale is presentation-only (never part of the save). `auto` fits the
    // HUD to the viewport; explicit values let players override it per monitor.
    hudScale: (() => {
      try {
        const raw = localStorage.getItem('ddHudScale')
        if (raw === 'auto') return 'auto'
        const n = Number(raw)
        return Number.isFinite(n) && n >= 0.75 && n <= 1.5 ? n : 'auto'
      } catch { return 'auto' }
    })(),
    // Cruise field of view; boost widens it by 10, precision aim narrows by 14.
    fov: (() => { try { const n = Number(localStorage.getItem('ddFov')); return Number.isFinite(n) && n >= 50 && n <= 90 ? n : 62 } catch { return 62 } })(),
    // Aim Assist & Crosshair Customization
    aimAssist: (() => { try { return localStorage.getItem('ddAimAssist') !== '0' } catch { return true } })(),
    aimAssistStyle: (() => { try { return localStorage.getItem('ddAimAssistStyle') || 'circle' } catch { return 'circle' } })(),
    aimSensitivity: (() => { try { const n = Number(localStorage.getItem('ddAimSensitivity')); return Number.isFinite(n) && n >= 0 && n <= 2 ? Math.round(n * 100) / 100 : 1 } catch { return 1 } })(),
    aimSmoothing: (() => { try { const n = Number(localStorage.getItem('ddAimSmoothing')); return Number.isFinite(n) && n >= 0 && n <= 0.9 ? Math.round(n * 100) / 100 : 0 } catch { return 0 } })(),
    aimDeadzone: (() => { try { const n = Number(localStorage.getItem('ddAimDeadzone')); return Number.isFinite(n) && n >= 0 && n <= 0.1 ? Math.round(n * 100) / 100 : 0 } catch { return 0 } })(),
    crosshairStyle: (() => { try { return localStorage.getItem('ddCrosshairStyle') || 'default' } catch { return 'default' } })(),
    crosshairColor: (() => {
      try {
        const stored = localStorage.getItem('ddCrosshairColor')
        if (stored && /^#[0-9a-f]{6}$/i.test(stored)) return stored.toLowerCase()
      } catch {}
      return '#22C55E'
    })(),
    crosshairColorH: (() => { try { const n = Number(localStorage.getItem('ddCrosshairColorH')); return Number.isFinite(n) && n >= 0 && n <= 360 ? n : 120 } catch { return 120 } })(),
    crosshairColorS: (() => { try { const n = Number(localStorage.getItem('ddCrosshairColorS')); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 100 } catch { return 100 } })(),
    crosshairColorL: (() => { try { const n = Number(localStorage.getItem('ddCrosshairColorL')); return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 50 } catch { return 50 } })(),
    crosshairSize: (() => { try { const n = Number(localStorage.getItem('ddCrosshairSize')); return [1, 2, 3, 4].includes(n) ? n : 2 } catch { return 2 } })(),
    crosshairGap: (() => { try { const n = Number(localStorage.getItem('ddCrosshairGap')); return [0, 1, 2, 3, 4].includes(n) ? n : 2 } catch { return 2 } })(),
    crosshairOpacity: (() => { try { const n = Number(localStorage.getItem('ddCrosshairOpacity')); return [0.3, 0.5, 0.7, 1.0].includes(n) ? n : 0.7 } catch { return 0.7 } })(),
    selectedMissionId: save.unlocked,
    runId: 0,
    // Dragon GLB asset readiness. The dragons are the imported GLB models (the
    // procedural dragon was removed), so a mission cannot start until the
    // models are downloaded and parsed - otherwise a dragon would spawn with
    // no body.
    dragonAssetsReady: false,
    dragonAssetsProgress: 0,
    dragonAssetsError: null,

    setDragonAssets: (ready, progress = 0, error = null) => set({ dragonAssetsReady: ready, dragonAssetsProgress: progress, dragonAssetsError: error }),
    dismissSaveError: () => set({ saveError: null }),

    setSelectedMissionId: (id) => set({ selectedMissionId: id }),
    setEndlessMapId: (id) => {
      const value = mapIdForMission({ id })
      try { localStorage.setItem('ddEndlessMap', String(value)) } catch {}
      set({ endlessMapId: value })
    },
    setShowTutorial: (v) => set({ showTutorial: v }),
    setQuality: (q) => { try { localStorage.setItem('ddQuality', q) } catch {}; set({ quality: q }) },
    setHangarView: (v) => { const mode = v === 'fixed' ? 'fixed' : 'auto'; try { localStorage.setItem('ddHangarView', mode) } catch {}; set({ hangarView: mode }) },
    setHighContrast: (v) => { try { localStorage.setItem('ddHighContrast', v ? '1' : '0') } catch {}; set({ highContrast: v }) },
    setReduceMotion: (v) => { try { localStorage.setItem('ddReduceMotion', v ? '1' : '0') } catch {}; set({ reduceMotion: v }) },
    setMuted: (v) => { try { localStorage.setItem('ddMuted', v ? '1' : '0') } catch {}; set({ muted: v }) },
    setPixelSize: (v) => { const size = [1, 2, 3].includes(v) ? v : 2; try { localStorage.setItem('ddPixelSize', String(size)) } catch {}; set({ pixelSize: size }) },
    setHudScale: (v) => {
      const value = v === 'auto' || (Number.isFinite(Number(v)) && Number(v) >= 0.75 && Number(v) <= 1.5) ? v : 'auto'
      try { localStorage.setItem('ddHudScale', String(value)) } catch {}
      set({ hudScale: value })
    },
    setFov: (v) => {
      const n = Number(v)
      const value = Number.isFinite(n) ? Math.min(90, Math.max(50, n)) : 62
      try { localStorage.setItem('ddFov', String(value)) } catch {}
      set({ fov: value })
    },
    // HSL to Hex conversion
    hslToHex: (h, s, l) => {
      const hue = h / 360
      const sat = s / 100
      const light = l / 100
      const a = sat * Math.min(light, 1 - light)
      const f = (n) => {
        const k = (n + hue * 12) % 12
        const color = light - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
        return Math.round(255 * color).toString(16).padStart(2, '0')
      }
      return `#${f(0)}${f(8)}${f(4)}`
    },

    // Aim Assist & Crosshair Customization
    setAimAssist: (v) => { try { localStorage.setItem('ddAimAssist', v ? '1' : '0') } catch {}; set({ aimAssist: v }) },
    setAimAssistStyle: (v) => { try { localStorage.setItem('ddAimAssistStyle', v) } catch {}; set({ aimAssistStyle: v }) },
    setAimSensitivity: (v) => {
      const n = Math.max(0, Math.min(2, Math.round((Number(v) || 0) * 100) / 100))
      try { localStorage.setItem('ddAimSensitivity', String(n)) } catch {}
      set({ aimSensitivity: n })
    },
    setAimSmoothing: (v) => {
      const n = Math.max(0, Math.min(0.9, Math.round((Number(v) || 0) * 100) / 100))
      try { localStorage.setItem('ddAimSmoothing', String(n)) } catch {}
      set({ aimSmoothing: n })
    },
    setAimDeadzone: (v) => {
      const n = Math.max(0, Math.min(0.1, Math.round((Number(v) || 0) * 100) / 100))
      try { localStorage.setItem('ddAimDeadzone', String(n)) } catch {}
      set({ aimDeadzone: n })
    },
    setCrosshairStyle: (v) => { try { localStorage.setItem('ddCrosshairStyle', v) } catch {}; set({ crosshairStyle: v }) },
    // A preset keeps its exact hex (so swatches stay an exact match) and syncs
    // the HSL keys; slider changes derive the hex from HSL and persist it too.
    setCrosshairColor: (v) => {
      const hex = String(v || '').trim().toLowerCase()
      if (!/^#[0-9a-f]{6}$/.test(hex)) return
      const { h, s, l } = hexToHsl(hex)
      saveCrosshair(hex, h, s, l)
    },
    setCrosshairHsl: (h, s, l) => {
      const H = Math.max(0, Math.min(360, Math.round(Number(h) || 0)))
      const S = Math.max(0, Math.min(100, Math.round(Number(s) || 0)))
      const L = Math.max(10, Math.min(100, Math.round(Number(l) || 50)))
      saveCrosshair(get().hslToHex(H, S, L), H, S, L)
    },
    setCrosshairColorH: (v) => get().setCrosshairHsl(v, get().crosshairColorS, get().crosshairColorL),
    setCrosshairColorS: (v) => get().setCrosshairHsl(get().crosshairColorH, v, get().crosshairColorL),
    setCrosshairColorL: (v) => get().setCrosshairHsl(get().crosshairColorH, get().crosshairColorS, v),
    setCrosshairSize: (v) => { const size = [1, 2, 3, 4].includes(v) ? v : 2; try { localStorage.setItem('ddCrosshairSize', String(size)) } catch {}; set({ crosshairSize: size }) },
    setCrosshairGap: (v) => { const gap = [0, 1, 2, 3, 4].includes(v) ? v : 2; try { localStorage.setItem('ddCrosshairGap', String(gap)) } catch {}; set({ crosshairGap: gap }) },
    setCrosshairOpacity: (v) => { const opacity = [0.3, 0.5, 0.7, 1.0].includes(v) ? v : 0.7; try { localStorage.setItem('ddCrosshairOpacity', String(opacity)) } catch {}; set({ crosshairOpacity: opacity }) },
    cycleCamera: () => set({ cameraMode: (get().cameraMode + 1) % 3 }),
    startMission: (mission, endless = false) => {
      const ac = AIRCRAFT[get().selectedAircraft] || AIRCRAFT[0]
      const perks = rankPerks(get().xp)
      const planeMax = ac.health + get().upgrades.armor * 25 + (perks.armorBonus || 0)
      // Rank-derived city durability is applied to both current and max health so
      // star ratings (cityHealth / cityMaxHealth) stay comparable across ranks.
      const cityMax = mission.cityHealth + (perks.cityBonus || 0)
      let tutorial = false
      try {
        if ((mission.id === 1 || mission.id === 4) && !localStorage.getItem('skyfangTutorialSeen_' + mission.id)) tutorial = true
      } catch {}
      // HUD mounts on phase === 'playing' before Scene's passive reset effect;
      // clear the mutable flags here so a stale warning cannot paint first.
      gameRef.outOfBounds = false
      gameRef.approachGrace = true
      apply({
        phase: 'playing', currentMission: mission, isEndless: endless,
        cityHealth: cityMax, cityMaxHealth: cityMax,
        dragonsLeft: mission.endless ? 0 : mission.dragonCount,
        timeLeft: mission.endless ? 0 : mission.timeLimit,
        kills: 0, runCoins: 0, runXp: 0, runStats: null,
        runRepeat: !endless && !!get().ratings[mission.id],
        planeHealth: planeMax, planeMaxHealth: planeMax,
        throttle: 0.65, boost: 100, rocketCd: 0, rocketCdMax: rocketCooldown(get().upgrades.rocket, get().xp),
        paused: false, showDebug: false, cameraMode: 0, showTutorial: tutorial,
        runId: get().runId + 1,
        career: { ...get().career, sorties: get().career.sorties + 1 },
      })
    },
    dismissTutorial: () => {
      const m = get().currentMission
      try { if (m) localStorage.setItem('skyfangTutorialSeen_' + m.id, '1') } catch {}
      set({ showTutorial: false })
    },
    retry: () => {
      const m = get().currentMission
      if (!m) return set({ phase: 'hangar' })
      get().startMission(m, get().isEndless)
    },
    goHangar: () => set({ phase: 'hangar', paused: false, selectedMissionId: get().currentMission?.id && !get().isEndless ? get().currentMission.id : get().selectedMissionId }),
    selectMission: () => get().goHangar(), // backwards compat
    setCityHealth: (v) => set({ cityHealth: Math.max(0, Math.round(v)) }),
    setTimeLeft: (v) => set({ timeLeft: Math.max(0, Math.ceil(v)) }),
    setDragonsLeft: (v) => set({ dragonsLeft: Math.max(0, v) }),
    setKills: (v) => set({ kills: v }),
    setPlaneHealth: (v) => set({ planeHealth: Math.max(0, Math.round(v)) }),
    setThrottle: (v) => set({ throttle: v }),
    setBoost: (v) => set({ boost: Math.max(0, Math.min(100, v)) }),
    setRocketCd: (v) => set({ rocketCd: Math.max(0, v) }),
    setRocketCdMax: (v) => set({ rocketCdMax: Math.max(0, v) }),
    togglePause: () => set({ paused: !get().paused }),
    toggleAnalyst: () => set({ showAnalyst: !get().showAnalyst }),
    toggleDebug: () => set({ showDebug: !get().showDebug }),

    // XP is earned 1:1 with combat credits. The PILOT rank adds a credit bonus
    // to both; endless runs cap only the XP side so ranks cannot be farmed in
    // one sitting (credits stay uncapped, as before).
    earnCoins: (n) => {
      const amount = Math.max(0, Math.round(Number(n) || 0))
      if (!amount) return
      const perks = rankPerks(get().xp)
      const base = Math.round(amount * (1 + (perks.creditBonus || 0)))
      const repeat = !!get().runRepeat
      const earned = repeat ? Math.round(base * REPEAT_REWARD.credits) : base
      const runXp = get().runXp || 0
      const xpRaw = repeat ? Math.round(base * REPEAT_REWARD.xp) : base
      const xpGain = get().isEndless ? Math.min(xpRaw, Math.max(0, ENDLESS_XP_CAP - runXp)) : xpRaw
      apply({
        coins: get().coins + earned,
        runCoins: get().runCoins + earned,
        xp: get().xp + xpGain,
        runXp: runXp + xpGain,
      })
    },
    buyUpgrade: (key, aircraftId) => {
      const idx = aircraftId ?? get().selectedAircraft
      const cfg = UPGRADES[key]
      if (!cfg || !Number.isInteger(idx) || !ownsAircraft(idx)) return false
      const byAircraft = get().upgradesByAircraft || {}
      const levels = byAircraft[idx] || { ...ZERO_UPGRADES }
      const lvl = levels[key] || 0
      if (lvl >= cfg.max) return false
      const cost = cfg.baseCost * (lvl + 1)
      if (get().coins < cost) return false
      const upgradesByAircraft = { ...byAircraft, [idx]: { ...levels, [key]: lvl + 1 } }
      const patch = { coins: get().coins - cost, upgradesByAircraft }
      if (idx === get().selectedAircraft) patch.upgrades = upgradesByAircraft[idx]
      apply(patch)
      return true
    },
    buyAircraft: (idx) => {
      const aircraft = AIRCRAFT[idx]
      if (!aircraft || ownsAircraft(idx)) return false
      if (get().coins < aircraft.price) return false
      apply({
        coins: get().coins - aircraft.price,
        purchasedAircraft: [...get().purchasedAircraft, idx],
      })
      return true
    },
    selectAircraft: (idx) => {
      if (!AIRCRAFT[idx] || !ownsAircraft(idx)) return
      const byAircraft = get().upgradesByAircraft || {}
      const upgradesByAircraft = byAircraft[idx] ? byAircraft : { ...byAircraft, [idx]: { ...ZERO_UPGRADES } }
      apply({ selectedAircraft: idx, upgrades: upgradesByAircraft[idx], upgradesByAircraft })
    },
    cycleAircraft: (dir) => {
      const owned = AIRCRAFT.filter((aircraft) => ownsAircraft(aircraft.id)).map((aircraft) => aircraft.id)
      if (owned.length <= 1) return
      const current = owned.indexOf(get().selectedAircraft)
      get().selectAircraft(owned[(current + dir + owned.length) % owned.length])
    },
    cycleDifficulty: () => {
      const i = DIFFICULTIES.indexOf(get().difficulty)
      apply({ difficulty: DIFFICULTIES[(i + 1) % DIFFICULTIES.length] })
    },

    victory: (stats = {}) => {
      const m = get().currentMission
      if (!m || get().isEndless) return set({ phase: 'victory' })
      const cityPct = get().cityMaxHealth ? get().cityHealth / get().cityMaxHealth : 0
      const planePct = get().planeMaxHealth ? get().planeHealth / get().planeMaxHealth : 0
      // 3★ also demands beating the mission's par time; timeLimit used to be
      // dead config that nothing read.
      const elapsed = Number.isFinite(stats.elapsed) ? stats.elapsed : null
      const stars = missionStars({ cityPct, planePct, elapsed, parTime: m.timeLimit })
      const runStats = {
        stars,
        elapsed,
        accuracy: Number.isFinite(stats.accuracy) ? stats.accuracy : null,
        clean: Number.isFinite(stats.clean) ? stats.clean : null,
      }
      const firstClear = !get().runRepeat
      const bonus = firstClear ? firstClearBonus(m.id) : REPEAT_REWARD.victory
      const xpBonus = firstClear ? 100 : 0
      const ratings = { ...get().ratings, [m.id]: Math.max(get().ratings[m.id] || 0, stars) }
      const unlocked = Math.max(get().unlocked, Math.min(15, m.id + 1))
      apply({
        phase: 'victory', ratings, unlocked, coins: get().coins + bonus, runCoins: get().runCoins + bonus,
        xp: get().xp + xpBonus, aircraftUnlocked: aircraftForUnlock(unlocked),
        // Clearing the last mission completes the campaign; derive the unlock
        // from the post-victory ratings so it cannot be earned by jumping to M15.
        endlessUnlocked: get().endlessUnlocked || isCampaignComplete({ ratings }),
        selectedMissionId: Math.min(15, m.id + 1),
        runStats,
      })
    },
    defeat: () => apply({ phase: 'defeat', career: { ...get().career, deaths: get().career.deaths + 1 } }),
    nextMission: () => {
      const m = get().currentMission
      if (!m) return set({ phase: 'hangar' })
      const next = MISSIONS.find((x) => x.id === m.id + 1)
      if (next) get().startMission(next)
      else set({ phase: 'hangar' })
    },
    startEndless: (mapId) => {
      if (!get().endlessUnlocked) return
      get().startMission(buildEndlessMission(mapId ?? get().endlessMapId), true)
    },
  }
})

// QA/debug handle: lets puppeteer diagnostics drive missions programmatically.
if (typeof window !== 'undefined') window.__store = useGameStore
