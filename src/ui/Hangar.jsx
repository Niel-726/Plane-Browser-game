import { useEffect, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { MISSIONS } from '../config/missions.js'
import { useGameStore, ZERO_UPGRADES } from '../store.js'
import { AIRCRAFT, UPGRADES, REGIONS, regionOf } from '../config/aircraft.js'
import PlanePreview from '../game/PlanePreview.jsx'
import MissionMap from './MissionMap.jsx'

const REGION_STYLE = {
  1: { label: 'Golden Storm', accent: 'amber', badge: '01 / TEMPERATE FRONT' },
  2: { label: 'Frozen Sky', accent: 'sky', badge: '02 / NORTHERN FRONT' },
  3: { label: 'Ashen Inferno', accent: 'orange', badge: '03 / VOLCANIC FRONT' },
}

// Frames the preview plane (roughly 8.4 wingspan x 1.75 half-height) at any
// panel size: distance fits both horizontal and vertical frustum halves.
function PreviewCameraRig() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height)
    const vHalf = (THREE.MathUtils.degToRad(camera.fov) / 2)
    const hHalf = Math.atan(Math.tan(vHalf) * aspect)
    const dist = Math.max(6.0 / Math.tan(hHalf), 1.75 / Math.tan(vHalf))
    camera.position.set(dist * 0.72, dist * 0.3, dist * 0.63)
    camera.lookAt(0, -0.1, 0)
    camera.updateProjectionMatrix()
  }, [camera, size])
  return null
}

export default function Hangar() {
  const store = useGameStore()
  const { unlocked, coins, xp, ratings, aircraftUnlocked, purchasedAircraft, selectedAircraft, upgrades, difficulty, endlessUnlocked, career, selectedMissionId, dragonAssetsReady, dragonAssetsProgress, dragonAssetsError, saveError, dismissSaveError } = store
  const [activeRegion, setActiveRegion] = useState(regionOf(selectedMissionId))
  const [previewAircraftId, setPreviewAircraftId] = useState(selectedAircraft)

  useEffect(() => {
    setActiveRegion(regionOf(selectedMissionId))
  }, [selectedMissionId])

  useEffect(() => {
    setPreviewAircraftId(selectedAircraft)
  }, [selectedAircraft])

  useEffect(() => {
    const onKey = (e) => {
      if (store.phase !== 'hangar') return
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); store.setSelectedMissionId(Math.max(1, selectedMissionId - 1)) }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); store.setSelectedMissionId(Math.min(unlocked, selectedMissionId + 1)) }
      // Launch sortie
      if (e.code === 'Enter') { const m = MISSIONS.find((x) => x.id === selectedMissionId); if (m) store.startMission(m) }
      if (e.code === 'Digit1') store.buyUpgrade('gun', previewAircraftId)
      if (e.code === 'Digit2') store.buyUpgrade('armor', previewAircraftId)
      if (e.code === 'Digit3') store.buyUpgrade('engine', previewAircraftId)
      if (e.code === 'Digit4') store.buyUpgrade('rocket', previewAircraftId)
      if (e.code === 'KeyQ') store.cycleAircraft(-1)
      if (e.code === 'KeyE') store.cycleAircraft(1)
      if (e.code === 'KeyF') store.cycleDifficulty()
      if (e.code === 'KeyT' && endlessUnlocked) store.startEndless()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store, selectedMissionId, unlocked, endlessUnlocked, previewAircraftId])

  const ac = AIRCRAFT[selectedAircraft] || AIRCRAFT[0]
  const previewAc = AIRCRAFT[previewAircraftId] || ac
  const previewOwned = previewAc.id < aircraftUnlocked || purchasedAircraft.includes(previewAc.id)
  // Stats panel shows the previewed plane's own upgrades, not the equipped plane's.
  const previewUpgrades = previewAc.id === selectedAircraft ? upgrades : store.upgradesByAircraft?.[previewAc.id] || ZERO_UPGRADES
  // Before/after comparison so every purchase is legible (Hangar Comparison GDD).
  const upgradeDelta = (key, level) => {
    const next = Math.min(level + 1, UPGRADES[key].max)
    if (key === 'gun') return `${(1 + level * 0.3).toFixed(2)}× → ${(1 + next * 0.3).toFixed(2)}× damage`
    if (key === 'armor') return `${previewAc.health + level * 25} → ${previewAc.health + next * 25} airframe HP`
    if (key === 'rocket') return `${Math.max(6, 12 - level * 1.2).toFixed(1)}s → ${Math.max(6, 12 - next * 1.2).toFixed(1)}s reload`
    return `Lv.${level} → Lv.${next} speed & boost`
  }
  const mission = MISSIONS.find((item) => item.id === selectedMissionId) || MISSIONS[0]
  const missionRegion = REGIONS.find((item) => item.range[0] <= mission.id && mission.id <= item.range[1]) || REGIONS[0]
  const regionStyle = REGION_STYLE[missionRegion.id]
  const boardRegion = REGIONS.find((item) => item.name === activeRegion) || REGIONS[0]
  const regionMissions = MISSIONS.filter((item) => boardRegion.range[0] <= item.id && item.id <= boardRegion.range[1])
  const progress = Math.round((unlocked / MISSIONS.length) * 100)

  return (
    <div
      className="absolute inset-0 z-20 overflow-y-auto bg-[#070b12] text-white selection:bg-cyan-300/30"
      style={{ backgroundImage: 'radial-gradient(ellipse at 74% 8%, rgba(32,105,139,0.2), transparent 42%), radial-gradient(ellipse at 9% 36%, rgba(176,100,47,0.12), transparent 35%), linear-gradient(180deg, #0b1420 0%, #080d15 48%, #080b11 100%)' }}
    >
      <div className="pointer-events-none fixed inset-0 opacity-[0.12]" style={{ backgroundImage: 'linear-gradient(rgba(147,197,253,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(147,197,253,0.14) 1px, transparent 1px)', backgroundSize: '56px 56px', maskImage: 'linear-gradient(to bottom, black, transparent 80%)' }} />
      <div className="relative mx-auto w-full max-w-360 px-4 pb-10 pt-4 sm:px-7 lg:px-10">
        {saveError && (
          <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-xs text-amber-100">
            <span>
              {saveError === 'future'
                ? 'This save was made by a newer version. Your progress was backed up and a fresh profile is in use.'
                : 'Your save could not be read. It was backed up and a fresh profile is in use.'}
            </span>
            <button onClick={dismissSaveError} className="shrink-0 rounded border border-amber-200/30 px-2 py-1 font-bold hover:bg-amber-200/10">Dismiss</button>
          </div>
        )}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-cyan-200/30 bg-cyan-300/10 text-lg text-cyan-100">✦</div>
            <div>
              <p className="text-[9px] font-bold tracking-[0.28em] text-cyan-200/70">AERIAL DEFENSE COMMAND</p>
              <p className="text-sm font-black tracking-[0.14em] text-white">DRAGON <span className="text-cyan-200">DEFENSE</span></p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-lg border border-amber-200/15 bg-amber-200/6 px-3 py-2 text-xs font-bold text-amber-100">◈ {coins} <span className="ml-1 font-medium text-amber-100/55">CREDITS</span></div>
            <div className="rounded-lg border border-cyan-200/15 bg-cyan-200/5 px-3 py-2 text-xs font-bold text-cyan-100">✧ {xp} <span className="ml-1 font-medium text-cyan-100/55">XP</span></div>
            <button onClick={() => store.cycleDifficulty()} className="rounded-lg border border-white/10 bg-white/4 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-white/25 hover:bg-white/8">
              {difficulty.toUpperCase()} <span className="ml-1 text-[9px] text-slate-500">[F]</span>
            </button>
            {endlessUnlocked && (
              <button onClick={() => store.startEndless()} className="rounded-lg border border-violet-300/20 bg-violet-300/10 px-3 py-2 text-xs font-bold text-violet-100 transition hover:bg-violet-300/20 cursor-pointer">
                ENDLESS <span className="ml-1 text-[9px] text-violet-200/60">[T]</span>
              </button>
            )}
          </div>
        </header>

        <main>
          <section className="relative mt-5 overflow-hidden rounded-[26px] border border-white/10 bg-[#0b1621]/75 shadow-[0_24px_100px_rgba(0,0,0,0.35)]">
            <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'radial-gradient(ellipse at 77% 52%, rgba(39,155,190,0.19), transparent 46%), linear-gradient(112deg, rgba(10,19,29,0.98) 0%, rgba(10,19,29,0.85) 40%, rgba(10,19,29,0.12) 100%)' }} />
            <div className="relative grid min-h-105 grid-cols-1 xl:grid-cols-[minmax(400px,0.9fr)_minmax(0,1.1fr)]">
              <div className="z-10 flex min-w-0 flex-col justify-center px-6 py-8 sm:px-9 lg:py-12">
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.2em] text-cyan-200/75">
                  <span className="h-px w-7 bg-cyan-200/60" /> FLIGHT OPERATIONS / CAMPAIGN
                </div>
                <h1 className="mt-5 max-w-xl text-4xl font-black leading-[0.98] tracking-[-0.045em] sm:text-5xl xl:text-6xl">
                  The city is<br />counting on <span className="text-cyan-200">you.</span>
                </h1>
                <p className="mt-4 max-w-md text-sm leading-6 text-slate-300/80">
                  Scramble your fighter. Hunt the dragons. Keep the lights on.
                </p>
                <div className="mt-7 flex flex-wrap items-end gap-x-5 gap-y-3">
                  <div>
                    <p className="text-[9px] font-bold tracking-[0.2em] text-amber-200/70">{regionStyle.badge}</p>
                    <h2 className="mt-1 text-lg font-extrabold text-white">{mission.name}</h2>
                  </div>
                  <span className="rounded-md border border-white/10 bg-white/4 px-2 py-1 text-[10px] font-bold text-slate-300">MISSION {String(mission.id).padStart(2, '0')}</span>
                </div>
                <p className="mt-2 max-w-md text-xs leading-5 text-slate-400">{mission.desc}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-[10px] font-semibold text-slate-300/80">
                  <span className="rounded-md bg-white/5 px-2.5 py-1.5">{mission.dragonCount} HOSTILES</span>
                  <span className="rounded-md bg-white/5 px-2.5 py-1.5">THREAT {mission.dragonHealth} HP</span>
                  <span className="rounded-md bg-white/5 px-2.5 py-1.5">CITY {mission.cityHealth}%</span>
                  <span className="rounded-md bg-white/5 px-2.5 py-1.5">{'★'.repeat(ratings[mission.id] || 0)}{'☆'.repeat(3 - (ratings[mission.id] || 0))}</span>
                </div>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => store.startMission(mission)}
                    className="group inline-flex min-h-12 items-center gap-3 rounded-xl px-5 text-sm font-black tracking-wide shadow-[0_8px_32px_rgba(34,211,238,0.22)] transition bg-cyan-300 text-slate-950 hover:-translate-y-0.5 hover:bg-cyan-200 hover:shadow-[0_10px_38px_rgba(34,211,238,0.35)] cursor-pointer"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-950/10 transition group-hover:translate-x-0.5">▶</span>
                    <>LAUNCH SORTIE <span className="text-[10px] font-bold text-slate-900/45">ENTER</span></>
                  </button>
                  <span className="text-[10px] text-slate-500">
                    SELECT MISSION BELOW TO CHANGE BRIEFING
                  </span>
                </div>
              </div>

              <div className="relative h-80 min-w-0 px-2 pb-5 sm:px-5 xl:h-105 xl:px-0 xl:pb-0">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_55%_50%,rgba(72,201,220,0.13),transparent_58%)]" />
                <div className="pointer-events-none absolute left-[8%] right-[4%] top-1/2 h-px bg-linear-to-r from-transparent via-cyan-100/25 to-transparent" />
                <div className="pointer-events-none absolute left-[24%] right-[20%] top-[72%] h-10 -skew-x-12 border-y border-cyan-100/10 bg-cyan-100/2.5" />
                <div className="pointer-events-none absolute right-5 top-5 z-10 rounded-md border border-white/10 bg-slate-950/45 px-2.5 py-1.5 text-[9px] font-bold tracking-[0.16em] text-cyan-100/70 backdrop-blur">
                  FLIGHTLINE 01 <span className="ml-2 text-emerald-300">● READY</span>
                </div>
                <div className="pointer-events-none absolute bottom-4 left-6 z-10 rounded-lg border border-white/10 bg-slate-950/50 px-3 py-2 backdrop-blur">
                  <p className="text-[8px] font-bold tracking-[0.18em] text-slate-400">AIRCRAFT PREVIEW <span className={previewOwned ? 'text-emerald-300' : 'text-amber-200'}>· {previewOwned ? (previewAc.id === selectedAircraft ? 'EQUIPPED' : 'OWNED') : 'FOR SALE'}</span></p>
                  <p className="mt-0.5 text-xs font-extrabold text-white">{previewAc.name}</p>
                  <p className="mt-1 text-[8px] font-semibold tracking-wider text-slate-500">DRAG TO INSPECT · AUTO-ROTATES</p>
                </div>
                <div className="pointer-events-none absolute bottom-4 right-6 z-10 flex gap-4 text-right">
                  <div><p className="text-[8px] font-bold tracking-widest text-slate-500">SPD</p><p className="font-mono text-xs font-bold text-cyan-100">{Math.round(113 * previewAc.speed)} <span className="text-[9px] text-slate-500">KM/H</span></p></div>
                  <div><p className="text-[8px] font-bold tracking-widest text-slate-500">ARMOR</p><p className="font-mono text-xs font-bold text-cyan-100">{previewAc.health + previewUpgrades.armor * 25}<span className="text-[9px] text-slate-500">%</span></p></div>
                </div>
                <Canvas
                  dpr={[1, 1.5]}
                  camera={{ position: [11, 4.5, 9.5], fov: 24 }}
                  gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
                  onCreated={({ scene, camera, gl }) => { window.__hangar3d = { scene, camera, gl } }}
                >
                  <PreviewCameraRig />
                  <ambientLight intensity={0.55} />
                  <hemisphereLight args={['#cfe8ff', '#1e293b', 0.7]} />
                  <directionalLight position={[7, 10, 8]} intensity={2.4} />
                  <directionalLight position={[-6, 3, -5]} intensity={1} color="#70dff2" />
                  <group position={[0, -0.15, 0]}>
                    <PlanePreview aircraftId={previewAc.id} />
                  </group>
                </Canvas>
              </div>
            </div>
          </section>

          <section className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_0.75fr]">
            <div className="min-w-0 rounded-2xl border border-white/10 bg-white/2.5 p-4 sm:p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[9px] font-bold tracking-[0.2em] text-slate-500">CHOOSE YOUR THEATER</p>
                  <h2 className="mt-1 text-lg font-extrabold text-white">Mission board</h2>
                </div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-500">↑ / ↓ TO SELECT <span className="mx-1 text-slate-700">·</span> {unlocked}/{MISSIONS.length} AVAILABLE</p>
              </div>
              <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                {REGIONS.map((item) => {
                  const style = REGION_STYLE[item.id]
                  const isActive = item.name === activeRegion
                  const regionProgress = Math.max(0, Math.min(item.range[1], unlocked) - item.range[0] + 1)
                  const activeClass = item.id === 1 ? 'border-amber-200/50 bg-amber-200/10 text-amber-100' : item.id === 2 ? 'border-sky-200/50 bg-sky-200/10 text-sky-100' : 'border-orange-200/50 bg-orange-200/10 text-orange-100'
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveRegion(item.name)
                        if (unlocked >= item.range[0]) store.setSelectedMissionId(Math.min(unlocked, item.range[1]))
                      }}
                      className={`min-w-38.75 flex-1 rounded-xl border px-3 py-2.5 text-left transition ${isActive ? activeClass : 'border-white/8 bg-white/2.5 text-slate-400 hover:border-white/20 hover:bg-white/5'}`}
                    >
                      <span className="block text-[8px] font-bold tracking-[0.15em] opacity-60">FRONT 0{item.id}</span>
                      <span className="mt-1 block text-xs font-extrabold">{style.label}</span>
                      <span className="mt-1 block text-[9px] opacity-55">{regionProgress}/5 OPERATIONS</span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
                {regionMissions.map((item) => {
                  const locked = item.id > unlocked
                  const selected = item.id === selectedMissionId
                  const stars = ratings[item.id] || 0
                  return (
                    <button
                      key={item.id}
                      disabled={locked}
                      onClick={() => store.setSelectedMissionId(item.id)}
                      className={`group overflow-hidden rounded-xl border p-2.5 text-left transition ${locked ? 'cursor-not-allowed border-white/5 bg-white/1.5 opacity-40' : selected ? 'border-cyan-200/65 bg-cyan-200/7.5 shadow-[0_0_22px_rgba(34,211,238,0.08)]' : 'border-white/8 bg-white/2.5 hover:border-white/25 hover:bg-white/5.5'}`}
                    >
                      <div className="relative">
                        <MissionMap mission={item} height={72} />
                        {locked && <div className="absolute inset-0 grid place-items-center rounded-lg bg-slate-950/50 text-sm">🔒</div>}
                        {selected && <span className="absolute right-1.5 top-1.5 rounded bg-cyan-200 px-1.5 py-0.5 text-[8px] font-black tracking-wider text-slate-950">BRIEFED</span>}
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] font-extrabold text-white">{item.name}</span>
                        <span className="shrink-0 text-[9px] text-amber-200">{'★'.repeat(stars)}<span className="text-slate-600">{'☆'.repeat(3 - stars)}</span></span>
                      </div>
                      <p className="mt-1 text-[9px] font-semibold tracking-wide text-slate-500">OP {String(item.id).padStart(2, '0')} <span className="mx-1 text-slate-700">·</span> {item.dragonCount} HOSTILES</p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/10 bg-white/2.5 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-bold tracking-[0.2em] text-slate-500">SQUADRON / LOADOUT</p>
                  <h2 className="mt-1 text-lg font-extrabold text-white">Aircraft & upgrades</h2>
                </div>
                <span className="rounded-md border border-white/10 px-2 py-1 text-[9px] font-bold text-slate-500">Q / E</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {AIRCRAFT.map((item) => {
                  const owned = item.id < aircraftUnlocked || purchasedAircraft.includes(item.id)
                  const inspected = item.id === previewAc.id
                  const equipped = item.id === selectedAircraft
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setPreviewAircraftId(item.id)
                        if (owned) store.selectAircraft(item.id)
                      }}
                      className={`rounded-lg border px-2.5 py-2 text-left transition ${inspected ? 'border-cyan-200/45 bg-cyan-200/10 text-cyan-100' : owned ? 'border-white/8 bg-white/2.5 text-slate-300 hover:border-white/20 hover:text-white' : 'border-white/5 bg-white/1.5 text-slate-500 hover:border-amber-200/25 hover:text-amber-100'}`}
                    >
                      <span className="block text-[9px] font-bold">{owned ? (equipped ? '✓ ' : '') : '◈ '}{item.name}</span>
                      <span className={`mt-1 block text-[8px] ${owned ? 'text-emerald-200/60' : 'text-amber-200/65'}`}>{owned ? 'OWNED' : `${item.price.toLocaleString()} CREDITS`}</span>
                    </button>
                  )
                })}
              </div>
              <p className="mt-3 text-[11px] leading-5 text-slate-400">{previewAc.desc}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  ['SPEED', `${previewAc.speed.toFixed(2)}×`],
                  ['AIRFRAME', `${previewAc.health + previewUpgrades.armor * 25}`],
                  ['GUN POWER', `${(previewAc.gunDamage * (1 + previewUpgrades.gun * 0.3)).toFixed(1)}×`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-white/[0.07] bg-black/15 px-2.5 py-2">
                    <p className="text-[8px] font-bold tracking-widest text-slate-600">{label}</p>
                    <p className="mt-1 font-mono text-xs font-bold text-slate-200">{value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200/15 bg-amber-200/[0.035] p-3">
                <div>
                  <p className="text-[8px] font-bold tracking-[0.16em] text-amber-100/60">{previewOwned ? 'AIRCRAFT STATUS' : 'AIRCRAFT PRICE'}</p>
                  <p className="mt-1 text-xs font-extrabold text-amber-100">
                    {previewOwned ? (previewAc.id === selectedAircraft ? 'EQUIPPED' : 'OWNED') : `◈ ${previewAc.price.toLocaleString()} CREDITS`}
                  </p>
                  {!previewOwned && <p className="mt-1 text-[9px] text-slate-400">Or unlock free by completing mission {previewAc.unlockAfter}.</p>}
                  {!previewOwned && coins < previewAc.price && <p className="mt-1 text-[9px] text-rose-300">Need ◈ {(previewAc.price - coins).toLocaleString()} more credits.</p>}
                </div>
                {previewOwned ? (
                  <button disabled={previewAc.id === selectedAircraft} onClick={() => store.selectAircraft(previewAc.id)} className="rounded-lg border border-emerald-200/20 bg-emerald-200/10 px-3 py-2 text-[9px] font-black tracking-wide text-emerald-100 disabled:cursor-default disabled:opacity-60">
                    {previewAc.id === selectedAircraft ? 'CURRENT AIRCRAFT' : 'EQUIP AIRCRAFT'}
                  </button>
                ) : (
                  <button disabled={coins < previewAc.price} onClick={() => store.buyAircraft(previewAc.id)} className="rounded-lg bg-amber-200 px-3 py-2 text-[9px] font-black tracking-wide text-slate-950 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-500">
                    BUY FOR ◈ {previewAc.price.toLocaleString()}
                  </button>
                )}
              </div>
              <div className="mt-4 flex items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold tracking-wide text-slate-300">AIRCRAFT UPGRADES</p>
                  <p className="mt-0.5 text-[9px] text-slate-500">Fitted per airframe · {previewAc.name} only · price shown per next level</p>
                </div>
                <span className="text-[8px] font-bold text-slate-600">CREDITS ◈ {coins.toLocaleString()}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {Object.entries(UPGRADES).map(([key, config], i) => {
                  const level = previewUpgrades[key]
                  const cost = config.baseCost * (level + 1)
                  const maxed = level >= config.max
                  const canBuy = previewOwned && coins >= cost && !maxed
                  return (
                    <button
                      key={key}
                      disabled={!canBuy}
                      onClick={() => store.buyUpgrade(key, previewAc.id)}
                      className={`rounded-lg border p-2.5 text-left transition ${maxed ? 'border-emerald-300/20 bg-emerald-300/6 text-emerald-100' : canBuy ? 'border-white/10 bg-white/[0.035] text-white hover:border-cyan-200/35 hover:bg-cyan-200/6' : 'border-white/5 bg-white/1.5 text-slate-500'}`}
                    >
                      <span className="block text-[10px] font-bold">[{i + 1}] {config.name} <span className="text-cyan-100/65">Lv.{level}/{config.max}</span></span>
                      <span className="mt-1 block text-[9px] text-current/55">{config.desc}</span>
                      <span className="mt-1 block text-[9px] font-bold text-cyan-100/85">{maxed ? 'Fully upgraded' : upgradeDelta(key, level)}</span>
                      <span className="mt-1 block text-[9px] font-bold text-current/75">{maxed ? 'MAXIMUM LEVEL' : `NEXT LEVEL · ◈ ${cost.toLocaleString()}`}</span>
                      {!maxed && !canBuy && !previewOwned && <span className="mt-0.5 block text-[8px] text-amber-200/75">Own this aircraft to fit upgrades</span>}
                      {!maxed && !canBuy && previewOwned && <span className="mt-0.5 block text-[8px] text-rose-300/75">Need ◈ {(cost - coins).toLocaleString()} more</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-black/15 px-4 py-3">
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[10px] text-slate-500">
              <span><strong className="text-slate-300">{career.kills}</strong> DRAGONS DOWN</span>
              <span><strong className="text-slate-300">{career.sorties}</strong> SORTIES</span>
              <span><strong className="text-slate-300">{career.deaths}</strong> LOSSES</span>
              <span><strong className="text-slate-300">{progress}%</strong> CAMPAIGN</span>
            </div>
            <details className="group">
              <summary className="cursor-pointer list-none text-[10px] font-bold tracking-wider text-slate-400 transition hover:text-white">⚙ SETTINGS <span className="text-slate-600 group-open:hidden">+</span><span className="hidden text-slate-600 group-open:inline">−</span></summary>
              <div className="mt-3 flex max-w-190 flex-wrap justify-end gap-2">
                {['auto', 'high', 'low'].map((quality) => (
                  <button key={quality} onClick={() => store.setQuality(quality)} className={`rounded-lg border px-2.5 py-1.5 text-[9px] font-bold ${store.quality === quality ? 'border-cyan-200/35 bg-cyan-200/10 text-cyan-100' : 'border-white/10 bg-white/3 text-slate-400'}`}>QUALITY / {quality.toUpperCase()}</button>
                ))}
                <button onClick={() => store.setPixelArt(!store.pixelArt)} className={`rounded-lg border px-2.5 py-1.5 text-[9px] font-bold ${store.pixelArt ? 'border-cyan-200/35 bg-cyan-200/10 text-cyan-100' : 'border-white/10 bg-white/3 text-slate-400'}`}>PIXEL / {store.pixelArt ? 'ON' : 'OFF'}</button>
                <button onClick={() => store.setPixelSize(store.pixelSize === 3 ? 1 : store.pixelSize + 1)} className="rounded-lg border border-white/10 bg-white/3 px-2.5 py-1.5 text-[9px] font-bold text-slate-400">PIXEL SIZE / {store.pixelSize}</button>
                <button onClick={() => store.setHighContrast(!store.highContrast)} className="rounded-lg border border-white/10 bg-white/3 px-2.5 py-1.5 text-[9px] font-bold text-slate-400">CONTRAST / {store.highContrast ? 'ON' : 'OFF'}</button>
                <button onClick={() => store.setReduceMotion(!store.reduceMotion)} className="rounded-lg border border-white/10 bg-white/3 px-2.5 py-1.5 text-[9px] font-bold text-slate-400">MOTION / {store.reduceMotion ? 'REDUCED' : 'FULL'}</button>
                <button onClick={() => store.setMuted(!store.muted)} className="rounded-lg border border-white/10 bg-white/3 px-2.5 py-1.5 text-[9px] font-bold text-slate-400">AUDIO / {store.muted ? 'MUTED' : 'ON'}</button>
              </div>
            </details>
          </section>
          <footer className="mt-4 flex flex-wrap justify-between gap-2 px-1 text-[9px] font-medium tracking-wide text-slate-600">
            <span>FLIGHT CONTROLS: MOUSE STEER · LMB FIRE · W/S PITCH · Q/E EVADE · SHIFT BOOST</span>
            <span>ENTER LAUNCH · ↑/↓ SELECT MISSION · F CHANGE DIFFICULTY</span>
          </footer>
        </main>
      </div>
    </div>
  )
}
