import { MISSIONS, FRONTS } from '../config/missions.js'
import { useGameStore } from '../store.js'
import MissionMap from './MissionMap.jsx'

const FRONT_GRADIENTS = [
  'from-amber-900/80 via-orange-900/60 to-yellow-900/40',
  'from-blue-900/80 via-cyan-900/60 to-sky-900/40',
  'from-red-950/80 via-orange-950/60 to-stone-900/40',
]
const FRONT_BORDER = ['border-amber-500/40', 'border-cyan-500/40', 'border-red-700/40']
const FRONT_BADGE = ['bg-amber-500/20 text-amber-300', 'bg-cyan-500/20 text-cyan-300', 'bg-red-600/20 text-red-300']
const FRONT_ICON = ['🌅', '❄️', '🌋']

export default function MissionSelect() {
  const unlocked = useGameStore((s) => s.unlocked)
  const startMission = useGameStore((s) => s.startMission)
  const dragonAssetsReady = useGameStore((s) => s.dragonAssetsReady)
  const dragonAssetsProgress = useGameStore((s) => s.dragonAssetsProgress)

  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-gradient-to-b from-slate-950/90 via-slate-900/80 to-blue-950/90 backdrop-blur-sm p-6">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <p className="text-cyan-300 tracking-[0.3em] text-xs font-bold uppercase">Blender-style PBR • Three.js + React Three Fiber</p>
          <h1 className="text-5xl font-black text-white mt-2">🐉 DRAGON DEFENSE</h1>
          <p className="text-slate-300 mt-2">Pilot the interceptor jet. Protect the city. Stop the dragons before they reach downtown.</p>
          <p className="text-slate-400 text-sm mt-3">🖱️ Move mouse to steer &amp; aim freely • Hold <kbd className="bg-white/10 px-2 py-0.5 rounded">CLICK</kbd> to fire • <kbd className="bg-white/10 px-2 py-0.5 rounded">W/S/A/D</kbd> also steers</p>
        </div>

        {FRONTS.map((front) => {
          const fi = front.id - 1
          const frontMissions = MISSIONS.filter((m) => m.front === front.id)
          const frontComplete = frontMissions.every((m) => m.id < unlocked)

          return (
            <div key={front.id} className={`mb-8 rounded-3xl border ${FRONT_BORDER[fi]} bg-gradient-to-r ${FRONT_GRADIENTS[fi]} p-5`}>
              {/* Front Header */}
              <div className="flex items-center gap-3 mb-4">
                <span className="text-3xl">{FRONT_ICON[fi]}</span>
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] tracking-widest px-2 py-1 rounded-full font-bold ${FRONT_BADGE[fi]}`}>
                      FRONT {front.id}
                    </span>
                    {frontComplete && <span className="text-[10px] tracking-widest bg-green-500/20 text-green-300 px-2 py-1 rounded-full font-bold">✓ CLEARED</span>}
                  </div>
                  <h2 className="text-white font-black text-xl mt-1">{front.name}</h2>
                  <p className="text-slate-300 text-xs mt-0.5">{front.desc}</p>
                </div>
              </div>

              {/* Mission Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                {frontMissions.map((m) => {
                  const locked = m.id > unlocked
                  const missionNum = m.id - (front.id - 1) * 5 // 1-5 within front
                  return (
                    <div
                      key={m.id}
                      className={`rounded-2xl border p-3 flex flex-col transition ${
                        locked
                          ? 'bg-slate-800/60 border-slate-700 grayscale opacity-50'
                          : `bg-white/10 ${FRONT_BORDER[fi]} hover:bg-white/20 hover:scale-[1.02] shadow-xl`
                      }`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <span className={`text-[9px] tracking-widest px-1.5 py-0.5 rounded-full font-bold ${FRONT_BADGE[fi]}`}>
                          M{missionNum}
                        </span>
                        <span className="font-black text-white text-sm">#{m.id}</span>
                      </div>
                      {/* Tactical Map */}
                      {!locked && <MissionMap mission={m} height={72} />}
                      {locked && <div className="w-full rounded-lg bg-slate-700/40 flex items-center justify-center" style={{ height: 72 }}><span className="text-slate-500 text-2xl">🔒</span></div>}
                      <h3 className="text-white font-extrabold mt-2 leading-tight text-sm">{m.name}</h3>
                      <p className="text-slate-300 text-xs mt-1 flex-1 leading-snug">{m.desc}</p>
                      {!locked && m.mapHint && (
                        <p className="text-xs mt-1 italic opacity-60 text-slate-300 leading-snug">{m.mapHint}</p>
                      )}
                      <div className="grid grid-cols-3 gap-1 text-center mt-2 text-[10px]">
                        <div className="bg-black/30 rounded p-1"><div className="text-white font-bold">{m.dragonCount}</div><div className="text-slate-400">Dragons</div></div>
                        <div className="bg-black/30 rounded p-1"><div className="text-white font-bold">{m.timeLimit}s</div><div className="text-slate-400">Time</div></div>
                        <div className="bg-black/30 rounded p-1"><div className="text-white font-bold">{m.dragonHealth}HP</div><div className="text-slate-400">Health</div></div>
                      </div>
                      <p className="text-amber-300 text-xs mt-1.5">🏆 {m.reward}</p>
                      <button
                        disabled={locked || !dragonAssetsReady}
                        onClick={() => startMission(m)}
                        className={`mt-2 w-full py-1.5 rounded-xl font-bold text-sm ${
                          locked ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                            : !dragonAssetsReady ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                              : 'bg-cyan-500 hover:bg-cyan-400 text-white'
                        }`}
                      >
                        {locked ? '🔒 Locked' : !dragonAssetsReady ? `⏳ Loading dragons ${Math.round((dragonAssetsProgress || 0) * 100)}%` : '▶ Play'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        <p className="text-center text-slate-500 text-xs mt-6">Clear a mission to unlock the next. Progress saved in your browser.</p>
      </div>
    </div>
  )
}
