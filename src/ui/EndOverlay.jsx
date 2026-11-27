import { useEffect } from 'react'
import { useGameStore } from '../store.js'

export default function EndOverlay() {
  const phase = useGameStore((s) => s.phase)
  const mission = useGameStore((s) => s.currentMission)
  const cityHealth = useGameStore((s) => s.cityHealth)
  const kills = useGameStore((s) => s.kills)
  const runCoins = useGameStore((s) => s.runCoins)
  const retry = useGameStore((s) => s.retry)
  const nextMission = useGameStore((s) => s.nextMission)
  const goHangar = useGameStore((s) => s.goHangar)
  const isEndless = useGameStore((s) => s.isEndless)

  useEffect(() => {
    if (phase !== 'victory' && phase !== 'defeat') return
    const onKey = (e) => {
      if (e.code === 'KeyR') retry()
      if (e.code === 'Enter') goHangar()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, retry, goHangar])

  if (phase !== 'victory' && phase !== 'defeat') return null
  const isWin = phase === 'victory'

  return (
    <div className={`absolute inset-0 z-20 flex items-center justify-center p-6 ${isWin ? 'bg-emerald-950/70' : 'bg-red-950/70'} backdrop-blur-sm`}>
      <div className="bg-slate-950/90 border border-white/15 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl">
        <div className="text-6xl">{isWin ? '🏆' : '💥'}</div>
        <h2 className={`text-3xl font-black mt-3 ${isWin ? 'text-emerald-300' : 'text-red-400'}`}>{isWin ? (isEndless ? 'SURVIVED!' : 'VICTORY!') : 'CITY DESTROYED'}</h2>
        <p className="text-slate-300 mt-1">{mission?.name}</p>
        <div className="grid grid-cols-2 gap-3 mt-5 text-sm">
          <div className="bg-white/5 rounded-xl p-3"><div className="text-slate-400 text-xs">Dragons Down</div><div className="text-white font-black text-xl">{kills}</div></div>
          <div className="bg-white/5 rounded-xl p-3"><div className="text-slate-400 text-xs">City Health</div><div className="text-white font-black text-xl">{cityHealth}</div></div>
          <div className="bg-white/5 rounded-xl p-3"><div className="text-slate-400 text-xs">Coins Earned</div><div className="text-amber-300 font-black text-xl">🪙 {runCoins}</div></div>
          <div className="bg-white/5 rounded-xl p-3"><div className="text-slate-400 text-xs">Rating</div><div className="text-amber-300 font-black text-xl">{isWin && !isEndless ? '★'.repeat(Math.max(1, Math.min(3, Math.round(cityHealth / 34)))) : '—'}</div></div>
        </div>
        {isWin && <p className="mt-4 text-amber-300 font-bold">Reward: {mission?.reward}</p>}
        {!isWin && <p className="mt-4 text-slate-400 text-sm">The dragons breached the city. Upgrade in the hangar and try again.</p>}
        <div className="flex flex-col gap-2 mt-6">
          {isWin && !isEndless && mission?.id < 15 && (
            <button onClick={nextMission} className="w-full bg-emerald-500 hover:bg-emerald-400 text-white font-bold py-3 rounded-xl">Next Mission →</button>
          )}
          <button onClick={retry} className="w-full bg-cyan-500 hover:bg-cyan-400 text-white font-bold py-3 rounded-xl">↻ Replay <kbd className="opacity-70">[R]</kbd></button>
          <button onClick={goHangar} className="w-full bg-white/10 hover:bg-white/20 text-white font-bold py-3 rounded-xl">Hangar <kbd className="opacity-70">[Enter]</kbd></button>
        </div>
      </div>
    </div>
  )
}
