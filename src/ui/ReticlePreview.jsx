import { useGameStore } from '../store.js'

// Crosshair size presets (base size in pixels). Shared by the live HUD reticle
// and the pause / hangar reticle labs so all three render identically.
const CROSSHAIR_SIZES = { 1: 16, 2: 20, 3: 26, 4: 32 }
const CROSSHAIR_GAPS = { 0: 0, 1: 2, 2: 4, 3: 6, 4: 8 }

// One SVG shape set shared by the live HUD ring and the settings preview.
// Drawn from paths instead of clipping a bordered box, so brackets and the
// cross stay complete at every size (the old clip-path cut their corners off).
export function AimAssistRenderer({ style = 'circle', color = '#22C55E', opacity = 1, size = 48, locked = false, className = '' }) {
  const s = Math.max(10, size)
  const stroke = 4 // viewBox units: scales with the rendered size
  const common = { fill: 'none', stroke: color, strokeWidth: stroke, strokeLinecap: 'square', opacity }
  const svg = (children) => (
    <svg className={className} width={s} height={s} viewBox="0 0 100 100" style={{ filter: `drop-shadow(0 0 3px ${color})` }} aria-hidden="true">
      {children}
    </svg>
  )
  if (style === 'brackets') {
    const a = 26 // corner arm length, percent of the box
    return svg(['4 ' + a + ' L 4 4 L ' + a + ' 4',
      (100 - a) + ' 4 L 96 4 L 96 ' + a,
      '96 ' + (100 - a) + ' L 96 96 L ' + (100 - a) + ' 96',
      a + ' 96 L 4 96 L 4 ' + (100 - a)].map((d, i) => <path key={i} d={'M ' + d} {...common} />))
  }
  if (style === 'cross') {
    return svg(<path d="M 50 4 V 33 M 50 67 V 96 M 4 50 H 33 M 67 50 H 96" {...common} />)
  }
  if (style === 'dot') {
    return svg(<circle cx="50" cy="50" r="20" fill={color} opacity={opacity} />)
  }
  return svg(<circle cx="50" cy="50" r="45" {...common} strokeDasharray={locked ? undefined : '10 8'} />)
}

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
          <AimAssistRenderer
            className="hud-preview-assist-svg"
            style={s.aimAssistStyle}
            color={s.crosshairColor}
            opacity={s.crosshairOpacity * 0.7}
            size={s.aimAssistStyle === 'dot' ? 48 : 104}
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
