import { useEffect } from 'react'
import { useGameStore, REPEAT_REWARD } from '../store.js'
import { firstClearBonus } from '../config/missions.js'
import { Trophy, Zap, Star, RotateCcw, ArrowRight, Settings, Shield, Target, Flame, ChevronRight, Radio, Clock, Crosshair } from 'lucide-react'

export default function EndOverlay() {
  const phase = useGameStore((s) => s.phase)
  const mission = useGameStore((s) => s.currentMission)
  const cityHealth = useGameStore((s) => s.cityHealth)
  const kills = useGameStore((s) => s.kills)
  const runCoins = useGameStore((s) => s.runCoins)
  const retry = useGameStore((s) => s.retry)
  const nextMission = useGameStore((s) => s.nextMission)
  const goHangar = useGameStore((s) => s.goHangar)
  const startEndless = useGameStore((s) => s.startEndless)
  const isEndless = useGameStore((s) => s.isEndless)
  const runRepeat = useGameStore((s) => s.runRepeat)
  const runStats = useGameStore((s) => s.runStats)
  const endlessUnlocked = useGameStore((s) => s.endlessUnlocked)
  const showEndlessCta = phase === 'victory' && !isEndless && endlessUnlocked && mission?.id === 15

  useEffect(() => {
    if (phase !== 'victory' && phase !== 'defeat') return
    const onKey = (e) => {
      if (e.code === 'KeyR') retry()
      if (e.code === 'Enter') goHangar()
      if (e.code === 'KeyT' && showEndlessCta) startEndless()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, retry, goHangar, startEndless, showEndlessCta])

  if (phase !== 'victory' && phase !== 'defeat') return null
  const isWin = phase === 'victory'
  // The store computes stars from city%, airframe% and par time; the overlay
  // used to run its own (different) formula.
  const stars = isWin && !isEndless ? (runStats?.stars || 0) : 0
  const elapsed = Number.isFinite(runStats?.elapsed) ? Math.round(runStats.elapsed) : null
  const accuracy = Number.isFinite(runStats?.accuracy) ? Math.round(runStats.accuracy * 100) : null
  const clean = Number.isFinite(runStats?.clean) ? Math.round(runStats.clean) : null

  return (
    <div className={`absolute inset-0 z-20 flex items-center justify-center p-6 ${isWin ? 'bg-[var(--color-success)]/15' : 'bg-[var(--color-destructive)]/15'} backdrop-blur`}>
      <div className="panel-elevated max-w-md w-full text-center" role="dialog" aria-modal="true" aria-label={isWin ? 'Mission Victory' : 'Mission Failed'}>
        <div className="mb-4" aria-hidden="true">
          {isWin ? (
            <Trophy className="w-16 h-16 mx-auto text-[var(--color-warning)]" strokeWidth={1.5} />
          ) : (
            <div className="w-16 h-16 mx-auto rounded-full bg-[var(--color-destructive)]/20 flex items-center justify-center">
              <Zap className="w-8 h-8 text-[var(--color-destructive)]" />
            </div>
          )}
        </div>

        <h2 className="text-heading font-black text-3xl mb-1" style={{ color: isWin ? 'var(--color-success)' : 'var(--color-destructive)' }}>
          {isWin ? (isEndless ? 'SURVIVED!' : 'VICTORY!') : 'CITY DESTROYED'}
        </h2>
        <p className="text-sm mb-4" style={{ color: 'var(--fg-muted)' }}>{mission?.name}</p>

        <div className="grid grid-cols-2 gap-3 mb-5">
          <div className="panel p-3">
            <div className="text-heading text-xs mb-1" style={{ color: 'var(--fg-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Target className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Dragons Down
            </div>
            <div className="text-heading font-black text-2xl" style={{ color: 'var(--fg)' }}>{kills}</div>
          </div>
          <div className="panel p-3">
            <div className="text-heading text-xs mb-1" style={{ color: 'var(--fg-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Shield className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> City Health
            </div>
            <div className="text-heading font-black text-2xl" style={{ color: 'var(--fg)' }}>{cityHealth}</div>
          </div>
          <div className="panel p-3">
            <div className="text-heading text-xs mb-1" style={{ color: 'var(--fg-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Flame className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Coins Earned
            </div>
            <div className="text-heading font-black text-2xl" style={{ color: 'var(--color-warning)' }}>
              {runCoins}
            </div>
          </div>
          <div className="panel p-3">
            <div className="text-heading text-xs mb-1" style={{ color: 'var(--fg-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Star className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Rating
            </div>
            <div className="text-heading font-black text-2xl" style={{ color: 'var(--color-warning)' }}>
              {isWin && !isEndless ? '★'.repeat(stars) : '—'}
            </div>
          </div>
          <div className="panel p-3">
            <div className="text-heading text-xs mb-1" style={{ color: 'var(--fg-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Clock className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Sortie Time
            </div>
            <div className="text-heading font-black text-2xl" style={{ color: 'var(--fg)' }}>
              {elapsed != null ? `${elapsed}s` : '—'}
            </div>
            {mission?.timeLimit > 0 && (
              <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>par {mission.timeLimit}s</div>
            )}
          </div>
          <div className="panel p-3">
            <div className="text-heading text-xs mb-1" style={{ color: 'var(--fg-muted)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
              <Crosshair className="w-3 h-3 inline-block mr-1" aria-hidden="true" /> Accuracy
            </div>
            <div className="text-heading font-black text-2xl" style={{ color: 'var(--fg)' }}>
              {accuracy != null ? `${accuracy}%` : '—'}
            </div>
          </div>
        </div>

        {clean != null && (
          <p className="text-xs mb-4" style={{ color: 'var(--fg-muted)' }}>
            Longest clean run: <b style={{ color: 'var(--fg)' }}>{clean}s</b> without taking a hit
          </p>
        )}

        {isWin && !isEndless && (
          <p className="text-heading font-bold mb-4" style={{ color: 'var(--color-warning)' }}>
            <ArrowRight className="w-4 h-4 inline-block mr-1" aria-hidden="true" /> Reward: +{runRepeat ? REPEAT_REWARD.victory : firstClearBonus(mission?.id)} credits
          </p>
        )}

        {!isWin && (
          <p className="text-sm mb-4" style={{ color: 'var(--fg-muted)' }}>
            The dragons breached the city. Upgrade in the hangar and try again.
          </p>
        )}

        <div className="flex flex-col gap-2">
          {showEndlessCta && (
            <button
              onClick={startEndless}
              className="btn btn-primary w-full"
              aria-label="Start endless survival mode [T]"
            >
              <Radio className="w-4 h-4" aria-hidden="true" />
              Start Endless <kbd className="opacity-70 ml-1">[T]</kbd>
            </button>
          )}
          {isWin && !isEndless && mission?.id < 15 && (
            <button
              onClick={nextMission}
              className="btn btn-primary w-full"
              aria-label="Proceed to next mission"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
              Next Mission
            </button>
          )}
          <button
            onClick={retry}
            className="btn btn-secondary w-full"
            aria-label="Replay current mission [R]"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Replay <kbd className="opacity-70 ml-1">[R]</kbd>
          </button>
          <button
            onClick={goHangar}
            className="btn btn-ghost w-full"
            aria-label="Return to hangar [Enter]"
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            Hangar <kbd className="opacity-70 ml-1">[Enter]</kbd>
          </button>
        </div>
      </div>
    </div>
  )
}