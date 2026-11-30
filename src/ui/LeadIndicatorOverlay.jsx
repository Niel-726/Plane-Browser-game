import { useEffect, useRef } from 'react'
import { leadIndicator } from '../systems/LeadIndicatorSystem.js'

const TAU = Math.PI * 2
const CRIMSON = '#ef4444'

function withAlpha(hex, alpha) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return `rgba(245, 158, 11, ${alpha})`
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

function drawBrackets(ctx, x, y, size, color, locked) {
  const half = size / 2
  const arm = Math.max(4, size * 0.32)
  ctx.strokeStyle = color
  ctx.lineWidth = locked ? 2 : 1.25
  ctx.beginPath()
  ctx.moveTo(x - half, y - half + arm); ctx.lineTo(x - half, y - half); ctx.lineTo(x - half + arm, y - half)
  ctx.moveTo(x + half - arm, y - half); ctx.lineTo(x + half, y - half); ctx.lineTo(x + half, y - half + arm)
  ctx.moveTo(x + half, y + half - arm); ctx.lineTo(x + half, y + half); ctx.lineTo(x + half - arm, y + half)
  ctx.moveTo(x - half + arm, y + half); ctx.lineTo(x - half, y + half); ctx.lineTo(x - half, y + half - arm)
  ctx.stroke()
}

// The selected aim-assist style applies to the target mark as well as the lead
// mark. Previously only the small lead dot changed, so switching style looked
// like nothing happened.
function drawTargetMark(ctx, x, y, size, color, style, locked) {
  if (style === 'brackets') {
    drawBrackets(ctx, x, y, size, color, locked)
    return
  }
  const half = size / 2
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = locked ? 2 : 1.25
  ctx.beginPath()
  if (style === 'circle') ctx.arc(x, y, half, 0, TAU)
  else if (style === 'dot') ctx.arc(x, y, Math.max(3, size * 0.22), 0, TAU)
  else if (style === 'cross') {
    ctx.moveTo(x - half, y); ctx.lineTo(x - half * 0.35, y)
    ctx.moveTo(x + half * 0.35, y); ctx.lineTo(x + half, y)
    ctx.moveTo(x, y - half); ctx.lineTo(x, y - half * 0.35)
    ctx.moveTo(x, y + half * 0.35); ctx.lineTo(x, y + half)
  }
  ctx.stroke()
}

function drawLeadMarker(ctx, x, y, radius, style, locked, color) {
  ctx.strokeStyle = color
  ctx.fillStyle = withAlpha(color, 0.9)
  ctx.lineWidth = locked ? 2 : 1.5
  ctx.beginPath()
  if (style === 'brackets') {
    const arm = radius * 0.5
    ctx.moveTo(x - radius, y - radius + arm); ctx.lineTo(x - radius, y - radius); ctx.lineTo(x - radius + arm, y - radius)
    ctx.moveTo(x + radius - arm, y - radius); ctx.lineTo(x + radius, y - radius); ctx.lineTo(x + radius, y - radius + arm)
    ctx.moveTo(x + radius, y + radius - arm); ctx.lineTo(x + radius, y + radius); ctx.lineTo(x + radius - arm, y + radius)
    ctx.moveTo(x - radius + arm, y + radius); ctx.lineTo(x - radius, y + radius); ctx.lineTo(x - radius, y + radius - arm)
  } else if (style === 'dot') {
    ctx.arc(x, y, Math.max(3, radius * 0.35), 0, TAU)
  } else if (style === 'cross') {
    ctx.moveTo(x - radius, y); ctx.lineTo(x - radius * 0.35, y)
    ctx.moveTo(x + radius * 0.35, y); ctx.lineTo(x + radius, y)
    ctx.moveTo(x, y - radius); ctx.lineTo(x, y - radius * 0.35)
    ctx.moveTo(x, y + radius * 0.35); ctx.lineTo(x, y + radius)
  } else {
    ctx.arc(x, y, radius, 0, TAU)
  }
  ctx.stroke()
  // Every style keeps a tiny centre dot so the aim point is unambiguous.
  ctx.beginPath()
  ctx.arc(x, y, 2, 0, TAU)
  ctx.fill()
  if (locked) {
    // Crimson stays as the lock cue; the base colour still comes from settings.
    ctx.strokeStyle = withAlpha(CRIMSON, 0.65)
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(x, y, radius + 5, 0, TAU)
    ctx.stroke()
  }
}

function drawContact(ctx, c, style, color) {
  drawTargetMark(ctx, c.targetX, c.targetY, c.bracketSize, color, style, c.locked)

  const leadRadius = c.locked ? 16 : 13
  const dx = c.leadX - c.targetX
  const dy = c.leadY - c.targetY
  const len = Math.hypot(dx, dy) || 1
  ctx.save()
  ctx.setLineDash([4, 5])
  ctx.strokeStyle = withAlpha(color, c.locked ? 0.7 : 0.45)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(c.targetX, c.targetY)
  ctx.lineTo(c.leadX - (dx / len) * leadRadius, c.leadY - (dy / len) * leadRadius)
  ctx.stroke()
  ctx.restore()

  drawLeadMarker(ctx, c.leadX, c.leadY, leadRadius, style, c.locked, color)

  ctx.font = '600 10px "IBM Plex Mono", Consolas, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = color
  ctx.fillText(`${Math.round(c.distance)}M`, c.targetX, c.targetY + c.bracketSize / 2 + 3)
}

/**
 * Transparent full-viewport canvas. The system is updated by Scene's useFrame;
 * this component only rasterises the latest contact records on rAF, so HUD
 * React state is never touched per frame. Style/colour come from the same
 * settings that drive the crosshair and its preview.
 */
export default function LeadIndicatorOverlay({
  system = leadIndicator, style = 'circle', color = '#fbbf24', opacity = 1,
}) {
  const canvasRef = useRef(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    let raf = 0
    const resize = () => {
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1))
      const w = window.innerWidth
      const h = window.innerHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    // Fade bookkeeping lives here so a marker never pops in or vanishes on a
    // single frame (which reads as a stutter even when the motion is smooth).
    const entries = new Map()
    const EMPTY = []
    let lastTime = performance.now()
    const draw = (now) => {
      raf = requestAnimationFrame(draw)
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000))
      lastTime = now
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
      const contacts = system.enabled ? system.contacts : EMPTY
      const fadeIn = 1 - Math.exp(-16 * dt)
      const fadeOut = 1 - Math.exp(-10 * dt)
      const live = new Set()
      for (let i = 0; i < contacts.length; i++) {
        const c = contacts[i]
        live.add(c.id)
        let entry = entries.get(c.id)
        if (!entry) {
          // Copy scalar fields: the system pools contact objects, so keeping
          // the reference would make a fading marker jump to another target.
          entry = { record: { ...c, leadWorld: undefined }, alpha: 0 }
          entries.set(c.id, entry)
        } else {
          const r = entry.record
          r.distance = c.distance
          r.bracketSize = c.bracketSize
          r.targetX = c.targetX
          r.targetY = c.targetY
          r.leadX = c.leadX
          r.leadY = c.leadY
          r.locked = c.locked
        }
        entry.alpha += (1 - entry.alpha) * fadeIn
      }
      for (const [id, entry] of entries) {
        if (live.has(id)) continue
        entry.record.locked = false
        entry.alpha -= entry.alpha * fadeOut
        if (entry.alpha < 0.02) entries.delete(id)
      }
      if (entries.size === 0) return
      for (const entry of entries.values()) {
        if (entry.alpha <= 0.02) continue
        ctx.globalAlpha = Math.min(1, entry.alpha) * Math.max(0, Math.min(1, opacity))
        drawContact(ctx, entry.record, style, color)
      }
      ctx.globalAlpha = 1
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [system, style, color, opacity])
  return <canvas ref={canvasRef} className="lead-overlay" aria-hidden="true" />
}
