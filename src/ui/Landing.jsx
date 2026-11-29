import { useEffect, useRef, useState } from 'react'
import { useGameStore } from '../store.js'
import { ArrowUpRight, Crosshair, Loader2, Play, Radio, Shield, SkipForward, Zap } from 'lucide-react'

// Launch splash. It covers the hangar until the player explicitly enters, so
// the first thing seen on a fresh load is the game identity + asset progress,
// not a half-loaded command deck. The hangar/Canvas still mount behind it,
// which lets the preview render and dragon models finish parsing meanwhile.
export default function Landing({ onEnter }) {
  const ready = useGameStore((s) => s.dragonAssetsReady)
  const progress = useGameStore((s) => s.dragonAssetsProgress || 0)
  const error = useGameStore((s) => s.dragonAssetsError)
  const [held, setHeld] = useState(false)
  const enterRef = useRef(null)

  useEffect(() => {
    // Keep the splash on screen briefly even on a warm cache, so it reads as a
    // deliberate landing page rather than a one-frame flash.
    const timer = setTimeout(() => setHeld(true), 650)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (ready && held && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault()
        onEnter()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, held, onEnter])

  const percent = Math.min(100, Math.round(progress * 100))
  const canEnter = ready && held && !error

  // Keyboard users land straight on the primary action once it is available.
  useEffect(() => {
    if (canEnter) enterRef.current?.focus?.()
  }, [canEnter])

  const status = error
    ? 'ASSET LINK FAILED — RELOAD TO RETRY'
    : ready ? 'SYSTEMS NOMINAL — READY FOR HANGAR'
      : `LOADING DRAGON ASSETS // ${percent}%`

  return (
    <div
      className="landing"
      role="dialog"
      aria-modal="true"
      aria-label="Dragon Defense loading"
      aria-busy={!ready && !error}
    >
      <div className="landing-grid" aria-hidden="true" />
      <div className="landing-scan" aria-hidden="true" />

      {/* Returning players can go straight to the hangar. Launch stays gated
          on the dragon assets, so skipping the splash never skips the check. */}
      <button type="button" className="landing-skip" onClick={onEnter} aria-label="Skip intro and open hangar">
        <SkipForward className="w-4 h-4" aria-hidden="true" />
        <span>SKIP INTRO</span>
      </button>

      <div className="landing-inner">
        <div className="landing-brand">
          <p className="landing-eyebrow"><Radio className="w-3.5 h-3.5" aria-hidden="true" /> AERIAL DEFENSE COMMAND // FLIGHTLINE 07</p>
          <h1 className="landing-title">DRAGON<span>DEFENSE</span></h1>
          <p className="landing-subtitle">HOLD THE CITY. OWN THE SKY.</p>
          <div className="landing-rule" aria-hidden="true" />
        </div>

        <div className="landing-panel">
          <div className="landing-panel-head">
            <span>01</span>
            <div>
              <p className="landing-eyebrow">SYSTEM CHECK</p>
              <h2>PRE-FLIGHT BRIEF</h2>
            </div>
            <span className="landing-corner" aria-hidden="true" />
          </div>

          <div className="landing-load" aria-live="polite">
            <div className="landing-load-row">
              <span>{error ? <Radio className="w-3.5 h-3.5" aria-hidden="true" /> : ready ? <Shield className="w-3.5 h-3.5" aria-hidden="true" /> : <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}</span>
              <span className="landing-status" role={error ? 'alert' : undefined}>{status}</span>
              <span className="landing-mono">{ready && !error ? 'OK' : `${percent}%`}</span>
            </div>
            <div
              className="landing-track"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuetext={error ? 'Asset load failed' : `${percent} percent loaded`}
              aria-label="Asset loading"
            >
              <i style={{ width: `${error ? 100 : percent}%` }} className={error ? 'failed' : ''} />
            </div>
            <p className="landing-note">
              {error
                ? 'The dragon models could not be retrieved. Check your connection and reload the page.'
                : 'Two large dragon models are downloaded and parsed once per visit. Your first sortie waits for them so no enemy ever pops in as a placeholder.'}
            </p>
          </div>

          <ul className="landing-brief">
            <li><Crosshair className="w-3.5 h-3.5" aria-hidden="true" /><span><b>FLY</b> — Q/E barrel-roll evade, W/S climb and dive</span></li>
            <li><Zap className="w-3.5 h-3.5" aria-hidden="true" /><span><b>FIGHT</b> — guns, rockets and boost against dragon raids</span></li>
            <li><Shield className="w-3.5 h-3.5" aria-hidden="true" /><span><b>DEFEND</b> — city health drains when attackers reach the core</span></li>
          </ul>

          <button type="button" ref={enterRef} className="landing-enter" disabled={!canEnter} onClick={onEnter}>
            <Play className="w-4 h-4" aria-hidden="true" />
            {error ? 'LOAD FAILED' : ready ? 'ENTER HANGAR' : 'PREPARING…'}
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            <span className="landing-kbd">{ready && !error ? 'ENTER' : '···'}</span>
          </button>
        </div>

        <p className="landing-footer">DRAGON DEFENSE // BROWSER FLIGHT SIMULATOR <span>·</span> 15 MISSIONS <span>·</span> 5 AIRFRAMES</p>
      </div>
    </div>
  )
}
