import { AlertTriangle, RefreshCw, Cpu, Monitor, Wrench, ExternalLink, ChevronRight } from 'lucide-react'

// Shown when the browser cannot create a WebGL context. Without this, Three.js
// throws during Canvas mount and the page renders blank after the first paint.
export default function WebGLFallback({ message }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-6 bg-[var(--bg)]/95 backdrop-blur" role="alertdialog" aria-modal="true" aria-labelledby="webgl-error-title" aria-describedby="webgl-error-desc">
      <div className="panel-elevated max-w-2xl w-full border-[var(--color-warning)]/50" style={{ boxShadow: 'var(--shadow-xl), 0 0 40px rgba(245,158,11,0.15)' }}>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-xl bg-[var(--color-warning)]/20 flex items-center justify-center border border-[var(--color-warning)]/40" aria-hidden="true">
            <AlertTriangle className="w-6 h-6 text-[var(--color-warning)]" />
          </div>
          <h1 id="webgl-error-title" className="text-heading font-black text-xl" style={{ color: 'var(--color-warning)' }}>
            WebGL Unavailable
          </h1>
        </div>

        <p id="webgl-error-desc" className="text-sm leading-relaxed mb-4" style={{ color: 'var(--fg-muted)' }}>
          Your browser could not create the 3D graphics context this game needs.
          This is usually a graphics-driver or browser-settings issue, not a game bug.
        </p>

        {message && (
          <div className="panel p-3 mb-4 font-mono text-xs break-words" style={{ color: 'var(--fg-muted)' }}>
            <strong style={{ color: 'var(--fg)' }}>Error details:</strong> {message}
          </div>
        )}

        <div className="space-y-3 mb-5">
          <h3 className="text-heading text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--fg-muted)', letterSpacing: '0.05em' }}>
            Troubleshooting Steps
          </h3>
          <ul className="space-y-2 pl-4" role="list">
            <li className="flex items-start gap-2 text-sm" style={{ color: 'var(--fg)' }}>
              <Monitor className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <span>Close other tabs and browser windows, then restart the browser.</span>
            </li>
            <li className="flex items-start gap-2 text-sm" style={{ color: 'var(--fg)' }}>
              <Cpu className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <span>Enable <strong>hardware acceleration</strong> in your browser settings, then restart.</span>
            </li>
            <li className="flex items-start gap-2 text-sm" style={{ color: 'var(--fg)' }}>
              <Wrench className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <span>Update your graphics drivers, or try a different browser (Chrome, Edge, or Firefox).</span>
            </li>
            <li className="flex items-start gap-2 text-sm" style={{ color: 'var(--fg)' }}>
              <ExternalLink className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
              <span>
                If you are on a software renderer, launch with
                <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-muted)] border border-[var(--border)] mx-1" style={{ color: 'var(--color-accent)' }}>
                  --enable-unsafe-swiftshader --use-angle=swiftshader
                </code>
                to force software WebGL.
              </span>
            </li>
          </ul>
        </div>

        <button
          onClick={() => window.location.reload()}
          className="btn btn-primary w-full"
          aria-label="Retry loading the game"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Retry
        </button>

        <p className="text-center text-xs mt-4" style={{ color: 'var(--fg-muted)' }}>
          Still having issues? <a href="https://get.webgl.org/" target="_blank" rel="noopener noreferrer" className="underline hover:text-[var(--color-primary)]" style={{ color: 'var(--fg-muted)' }}>
            Check WebGL support
            <ExternalLink className="w-3 h-3 inline-block ml-1" aria-hidden="true" />
          </a>
        </p>
      </div>
    </div>
  )
}