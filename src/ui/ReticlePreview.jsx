import { useGameStore } from '../store.js'

// Crosshair size presets (base size in pixels). Shared by the live HUD reticle
// and the pause / hangar reticle labs so all three render identically.
const CROSSHAIR_SIZES = { 1: 16, 2: 20, 3: 26, 4: 32 }
const CROSSHAIR_GAPS = { 0: 0, 1: 2, 2: 4, 3: 6, 4: 8 }

export function CrosshairRenderer({ style, color, size, gap, opacity }) {
  const baseSize = CROSSHAIR_SIZES[size] || 20
  const gapSize = CROSSHAIR_GAPS[gap] || 4
  const strokeWidth = Math.max(1, baseSize * 0.06)
  const centerSize = baseSize * 0.18

  const styles = {
    default: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'dot', size: centerSize },
    },
    dot: { lines: [], center: { type: 'dot', size: baseSize * 0.25 } },
    cross: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: '100%' },
        { x1: '0%', y1: '50%', x2: '100%', y2: '50%' },
      ],
      center: { type: 'none' },
    },
    gap: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'none' },
    },
    dynamic: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'dot', size: centerSize * 0.8 },
    },
    circle: { lines: [], center: { type: 'circle', size: baseSize * 0.6, stroke: strokeWidth } },
    'circle-dot': {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: `${50 - gapSize / baseSize * 50}%` },
        { x1: '50%', y1: '100%', x2: '50%', y2: `${50 + gapSize / baseSize * 50}%` },
        { x1: '0%', y1: '50%', x2: `${50 - gapSize / baseSize * 50}%`, y2: '50%' },
        { x1: '100%', y1: '50%', x2: `${50 + gapSize / baseSize * 50}%`, y2: '50%' },
      ],
      center: { type: 'circle', size: baseSize * 0.4, stroke: strokeWidth },
    },
    tshape: {
      lines: [
        { x1: '50%', y1: '0%', x2: '50%', y2: '100%' },
        { x1: '0%', y1: '30%', x2: '100%', y2: '30%' },
      ],
      center: { type: 'none' },
    },
  }

  const config = styles[style] || styles.default
  const lineStyle = { stroke: color, strokeWidth, strokeLinecap: 'round', opacity }

  return (
    <svg width={baseSize} height={baseSize} viewBox={`0 0 ${baseSize} ${baseSize}`} style={{ filter: `drop-shadow(0 0 ${strokeWidth * 2}px ${color})` }}>
      {config.lines.map((line, i) => <line key={i} {...line} {...lineStyle} />)}
      {config.center.type === 'dot' && <circle cx="50%" cy="50%" r={config.center.size / 2} fill={color} opacity={opacity} />}
      {config.center.type === 'circle' && <circle cx="50%" cy="50%" r={config.center.size / 2} fill="none" stroke={color} strokeWidth={config.center.stroke} opacity={opacity} />}
    </svg>
  )
}

// The same live preview used by the pause reticle lab and the hangar settings.
export default function ReticlePreview({ className = '' }) {
  const s = useGameStore()
  return (
    <div className={`reticle-preview ${className}`}>
      <div className="hud-preview-grid">
        <div className="hud-preview-cross" aria-hidden="true" />
        <CrosshairRenderer
          style={s.crosshairStyle}
          color={s.crosshairColor}
          size={s.crosshairSize}
          gap={s.crosshairGap}
          opacity={s.crosshairOpacity}
        />
        {s.aimAssist && (
          <div
            className="hud-preview-assist"
            style={{ borderColor: s.crosshairColor, opacity: s.crosshairOpacity * 0.7 }}
            aria-hidden="true"
          />
        )}
        <span className="hud-preview-tag hud-mono">LIVE</span>
      </div>
      <p className="hud-preview-note hud-mono">
        Crosshair <b>{s.crosshairStyle.toUpperCase()}</b> · {s.crosshairSize}×{s.crosshairGap} · {Math.round(s.crosshairOpacity * 100)}%
        <span className="ht-sep"> / </span> Assist <b>{s.aimAssist ? s.aimAssistStyle.toUpperCase() : 'OFF'}</b>
      </p>
    </div>
  )
}
