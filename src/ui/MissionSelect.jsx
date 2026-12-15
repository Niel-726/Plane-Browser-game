import { MISSIONS, FRONTS, firstClearBonus } from '../config/missions.js'
import { useGameStore, REPEAT_REWARD } from '../store.js'
import MissionMap from './MissionMap.jsx'
import { Star, Sparkles, Target, Lock, Loader2, Play, ChevronRight, MapPin, Clock, Heart, ArrowRight, Shield, Zap } from 'lucide-react'

const FRONT_CONFIG = [
  {
    id: 1,
    gradient: 'from-[var(--color-warning)]/20 via-[var(--color-accent)]/15 to-[var(--color-warning)]/10',
    border: 'border-[var(--color-warning)]/40',
    badge: 'bg-[var(--color-warning)]/20 text-[var(--color-warning)]',
    theme: 'GOLDEN STORM',
  },
  {
    id: 2,
    gradient: 'from-[var(--color-primary)]/20 via-[var(--color-secondary)]/15 to-[var(--color-primary)]/10',
    border: 'border-[var(--color-primary)]/40',
    badge: 'bg-[var(--color-primary)]/20 text-[var(--color-primary)]',
    theme: 'FROZEN SKY',
  },
  {
    id: 3,
    gradient: 'from-[var(--color-destructive)]/20 via-[var(--color-accent)]/15 to-[var(--color-destructive)]/10',
    border: 'border-[var(--color-destructive)]/40',
    badge: 'bg-[var(--color-destructive)]/20 text-[var(--color-destructive)]',
    theme: 'ASHEN INFERNO',
  },
]

const FRONT_ICONS = [
  <Star className="w-7 h-7 text-[var(--color-warning)]" key="1" aria-hidden="true" />,
  <Sparkles className="w-7 h-7 text-[var(--color-primary)]" key="2" aria-hidden="true" />,
  <Zap className="w-7 h-7 text-[var(--color-destructive)]" key="3" aria-hidden="true" />,
]

export default function MissionSelect() {
  const unlocked = useGameStore((s) => s.unlocked)
  const ratings = useGameStore((s) => s.ratings)
  const startMission = useGameStore((s) => s.startMission)
  const dragonAssetsReady = useGameStore((s) => s.dragonAssetsReady)
  const dragonAssetsProgress = useGameStore((s) => s.dragonAssetsProgress)

  return (
    <div className="absolute inset-0 z-20 overflow-y-auto bg-[var(--bg)]/90 backdrop-blur p-6" style={{ background: 'linear-gradient(to bottom, var(--bg), var(--bg-card), var(--color-border)/20)' }}>
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <p className="text-heading tracking-widest text-xs font-bold uppercase mb-2" style={{ color: 'var(--color-primary)' }}>
            Blender-style PBR · Three.js + React Three Fiber
          </p>
          <h1 className="text-heading font-black text-5xl mb-2" style={{ color: 'var(--fg)' }}>
            <Star className="w-10 h-10 inline-block mr-2 text-[var(--color-warning)]" aria-hidden="true" /> DRAGON DEFENSE
          </h1>
          <p className="text-lg mb-3" style={{ color: 'var(--fg-muted)' }}>
            Pilot the interceptor jet. Protect the city. Stop the dragons before they reach downtown.
          </p>
          <p className="text-sm" style={{ color: 'var(--fg-muted)' }}>
            <MapPin className="w-4 h-4 inline-block mr-1" aria-hidden="true" /> Move mouse to steer & aim freely ·
            Hold <kbd className="px-2 py-0.5 rounded bg-[var(--bg-muted)] border border-[var(--border)] text-[var(--fg)]">CLICK</kbd> to fire ·
            <kbd className="px-2 py-0.5 rounded bg-[var(--bg-muted)] border border-[var(--border)] text-[var(--fg)] mx-1">W/S/A/D</kbd> also steers
          </p>
        </div>

        {FRONTS.map((front) => {
          const fc = FRONT_CONFIG[front.id - 1]
          const frontMissions = MISSIONS.filter((m) => m.front === front.id)
          const frontComplete = frontMissions.every((m) => m.id < unlocked)

          return (
            <div key={front.id} className={`mb-8 panel-elevated ${fc.border} ${fc.gradient} p-5`}>
              {/* Front Header */}
              <div className="flex items-center gap-4 mb-5">
                <div className="w-14 h-14 rounded-xl flex items-center justify-center" style={{ background: fc.gradient, border: '1px solid', borderColor: fc.border }}>
                  {FRONT_ICONS[front.id - 1]}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className={`text-heading text-[10px] tracking-widest px-2 py-1 rounded-full font-bold ${fc.badge}`}>
                      FRONT {front.id}
                    </span>
                    {frontComplete && (
                      <span className="text-heading text-[10px] tracking-widest bg-[var(--color-success)]/20 text-[var(--color-success)] px-2 py-1 rounded-full font-bold">
                        <Shield className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> CLEARED
                      </span>
                    )}
                  </div>
                  <h2 className="text-heading font-black text-xl" style={{ color: 'var(--fg)' }}>{front.name}</h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--fg-muted)' }}>{front.desc}</p>
                </div>
              </div>

              {/* Mission Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                {frontMissions.map((m) => {
                  const locked = m.id > unlocked
                  const missionNum = m.id - (front.id - 1) * 5 // 1-5 within front
                  const canStart = !locked && dragonAssetsReady

                  return (
                    <div
                      key={m.id}
                      className={`panel flex flex-col transition-all duration-200 ${
                        locked
                          ? 'opacity-50 grayscale pointer-events-none'
                          : 'hover:border-[var(--ring)] hover:shadow-[var(--shadow-lg)] hover:-translate-y-1 cursor-pointer'
                      }`}
                      role="article"
                      aria-label={locked ? `Mission ${m.id}: ${m.name} - Locked` : `Mission ${m.id}: ${m.name} - ${canStart ? 'Ready to play' : 'Loading assets'}`}
                    >
                      <div className="flex justify-between items-start mb-2">
                        <span className={`text-heading text-[9px] tracking-widest px-1.5 py-0.5 rounded-full font-bold ${fc.badge}`}>
                          M{missionNum}
                        </span>
                        <span className="text-heading font-black text-sm" style={{ color: 'var(--fg)' }}>#{m.id}</span>
                      </div>

                      {/* Tactical Map */}
                      {!locked && <MissionMap mission={m} height={72} />}
                      {locked && (
                        <div className="w-full rounded-lg panel flex items-center justify-center" style={{ height: 72 }}>
                          <Lock className="w-8 h-8 text-[var(--fg-muted)]" aria-hidden="true" />
                        </div>
                      )}

                      <h3 className="text-heading font-extrabold mt-2 leading-tight text-sm" style={{ color: 'var(--fg)' }}>{m.name}</h3>
                      <p className="text-xs mt-1 flex-1 leading-snug" style={{ color: 'var(--fg-muted)' }}>{m.desc}</p>

                      {!locked && m.mapHint && (
                        <p className="text-xs mt-1 italic opacity-70 leading-snug" style={{ color: 'var(--fg-muted)' }}>
                          <MapPin className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> {m.mapHint}
                        </p>
                      )}

                      <div className="grid grid-cols-3 gap-1 text-center mt-2">
                        <div className="panel p-1.5">
                          <div className="text-heading font-bold text-sm" style={{ color: 'var(--fg)' }}>{m.dragonCount}</div>
                          <div className="text-heading text-[9px]" style={{ color: 'var(--fg-muted)' }}>
                            <Target className="w-3 h-3 inline-block" aria-hidden="true" /> Dragons
                          </div>
                        </div>
                        <div className="panel p-1.5">
                          <div className="text-heading font-bold text-sm" style={{ color: 'var(--fg)' }}>{m.timeLimit}s</div>
                          <div className="text-heading text-[9px]" style={{ color: 'var(--fg-muted)' }}>
                            <Clock className="w-3 h-3 inline-block" aria-hidden="true" /> Time
                          </div>
                        </div>
                        <div className="panel p-1.5">
                          <div className="text-heading font-bold text-sm" style={{ color: 'var(--fg)' }}>{m.dragonHealth}HP</div>
                          <div className="text-heading text-[9px]" style={{ color: 'var(--fg-muted)' }}>
                            <Heart className="w-3 h-3 inline-block" aria-hidden="true" /> Health
                          </div>
                        </div>
                      </div>

                      <p className="text-heading text-xs mt-1.5 flex items-center justify-center gap-1" style={{ color: 'var(--color-warning)' }}>
                        <Star className="w-3 h-3" aria-hidden="true" /> +{(ratings[m.id] || 0) > 0 ? REPEAT_REWARD.victory : firstClearBonus(m.id)} credits
                      </p>

                      <button
                        disabled={locked || !dragonAssetsReady}
                        onClick={() => startMission(m)}
                        className={`btn w-full mt-2 ${canStart ? 'btn-primary' : 'btn-ghost opacity-50 cursor-not-allowed'}`}
                        aria-label={locked ? `Mission ${m.id} locked` : !dragonAssetsReady ? `Loading assets ${Math.round((dragonAssetsProgress || 0) * 100)}%` : `Start mission ${m.id}`}
                      >
                        {locked ? (
                          <>
                            <Lock className="w-4 h-4" aria-hidden="true" /> Locked
                          </>
                        ) : !dragonAssetsReady ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            Loading dragons {Math.round((dragonAssetsProgress || 0) * 100)}%
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" aria-hidden="true" /> Play
                          </>
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        <p className="text-center text-xs mt-6" style={{ color: 'var(--fg-muted)' }}>
          Clear a mission to unlock the next. Progress saved in your browser.
        </p>
      </div>
    </div>
  )
}