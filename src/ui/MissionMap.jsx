import { useRef, useEffect, useMemo } from 'react'

// Layout-specific map drawing configurations
const LAYOUT_CONFIGS = {
  'harbor-grid': { districtShape: 'grid', waterFeature: 'harbor', landmark: 'pier' },
  'diagonal-avenue': { districtShape: 'diagonal', waterFeature: 'river', landmark: 'boulevard' },
  'tower-district': { districtShape: 'cluster', waterFeature: 'canal', landmark: 'tower' },
  'twin-centers': { districtShape: 'twin', waterFeature: 'river', landmark: 'dual' },
  'canyon-corridor': { districtShape: 'corridor', waterFeature: 'canyon', landmark: 'bridge' },
  'impact-crater': { districtShape: 'crater', waterFeature: 'moat', landmark: 'crater-core' },
  'frozen-river': { districtShape: 'diagonal', waterFeature: 'frozen-river', landmark: 'ice-bridge' },
  'dense-financial': { districtShape: 'dense', waterFeature: 'canal', landmark: 'exchange' },
  'industrial-yard': { districtShape: 'industrial', waterFeature: 'dock', landmark: 'smokestack' },
  'ice-fortress': { districtShape: 'fortress', waterFeature: 'moat', landmark: 'keep' },
  'radial-night': { districtShape: 'radial', waterFeature: 'river', landmark: 'plaza' },
  'refinery': { districtShape: 'industrial', waterFeature: 'pipeline', landmark: 'tank' },
  'megacity': { districtShape: 'dense', waterFeature: 'canal', landmark: 'hub' },
  'breach-ruins': { districtShape: 'ruins', waterFeature: 'river', landmark: 'ruin-core' },
  'dragon-citadel': { districtShape: 'citadel', waterFeature: 'moat', landmark: 'citadel-keep' },
}

const REGION_THEMES = [
  // Front 1: Golden Storm (Missions 1-5)
  { sky: '#f59e0b', dark: '#92400e', label: 'GOLDEN STORM', water: '#1a6b9a', ground: '#a8845e', accent: '#e8c87a' },
  { sky: '#f97316', dark: '#7c2d12', label: 'GOLDEN STORM', water: '#1a6b9a', ground: '#a07a56', accent: '#e8b870' },
  { sky: '#eab308', dark: '#854d0e', label: 'GOLDEN STORM', water: '#1a6b9a', ground: '#a8845e', accent: '#e8c87a' },
  { sky: '#fb7185', dark: '#9f1239', label: 'GOLDEN STORM', water: '#1a6b9a', ground: '#9e7850', accent: '#e8b870' },
  { sky: '#fbbf24', dark: '#78350f', label: 'GOLDEN STORM', water: '#1a6b9a', ground: '#b08862', accent: '#e8c87a' },
  // Front 2: Frozen Sky (Missions 6-10)
  { sky: '#7dd3fc', dark: '#075985', label: 'FROZEN SKY', water: '#93c5fd', ground: '#8ca3b8', accent: '#dbeafe' },
  { sky: '#bae6fd', dark: '#0c4a6e', label: 'FROZEN SKY', water: '#93c5fd', ground: '#8ca3b8', accent: '#e0f2fe' },
  { sky: '#67e8f9', dark: '#155e75', label: 'FROZEN SKY', water: '#93c5fd', ground: '#8ca3b8', accent: '#cffafe' },
  { sky: '#a5f3fc', dark: '#164e63', label: 'FROZEN SKY', water: '#93c5fd', ground: '#8ca3b8', accent: '#e0f9ff' },
  { sky: '#93c5fd', dark: '#1e3a8a', label: 'FROZEN SKY', water: '#93c5fd', ground: '#8ca3b8', accent: '#dbeafe' },
  // Front 3: Ashen Inferno (Missions 11-15)
  { sky: '#ef4444', dark: '#7f1d1d', label: 'ASHEN INFERNO', water: '#7c1d1d', ground: '#5c3528', accent: '#c2410c' },
  { sky: '#f97316', dark: '#9a3412', label: 'ASHEN INFERNO', water: '#7c1d1d', ground: '#5c3528', accent: '#ea580c' },
  { sky: '#fb7185', dark: '#881337', label: 'ASHEN INFERNO', water: '#7c1d1d', ground: '#5c3528', accent: '#dc2626' },
  { sky: '#dc2626', dark: '#450a0a', label: 'ASHEN INFERNO', water: '#7c1d1d', ground: '#5c3528', accent: '#b91c1c' },
  { sky: '#f59e0b', dark: '#78350f', label: 'ASHEN INFERNO', water: '#7c1d1d', ground: '#5c3528', accent: '#ea580c' },
]

const OCEAN_PALETTES = {
  arctic: ['#1a3a6e,#2a5a9e,#1a3a6e', '#1a3060,#2a4a8e,#1a3060', '#123a6e,#2a5a9e,#123a6e', '#1a2a6e,#223a8e,#1a2a6e', '#123060,#2a4a9e,#123060'],
  ashen: ['#4a1010,#6a1818,#3a0808', '#4a1010,#6a1818,#3a0808', '#4a1010,#6a1818,#3a0808', '#4a1010,#6a1818,#3a0808', '#4a1010,#6a1818,#3a0808'],
  default: ['#0c4a6e,#0369a1,#082f49', '#155e75,#0284c7,#083344', '#164e63,#0e7490,#082f49', '#1e3a8a,#0369a1,#0f172a', '#0f766e,#0891b2,#134e4a'],
}

// Deterministic PRNG for consistent map generation
function createRng(seed) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
}

function drawMap(ctx, mission, w, h, rnd) {
  const region = REGION_THEMES[mission.id - 1]
  const layout = mission.mapLayout || 'harbor-grid'
  const lcfg = LAYOUT_CONFIGS[layout] || LAYOUT_CONFIGS['harbor-grid']
  const isArctic = mission.id >= 6 && mission.id <= 10
  const isAshen = mission.id >= 11

  const cx = w / 2
  const cy = h / 2

  // === BACKGROUND / OCEAN ===
  const oceanPaletteKey = isArctic ? 'arctic' : isAshen ? 'ashen' : 'default'
  const [o1, o2, o3] = OCEAN_PALETTES[oceanPaletteKey][(mission.id - 1) % OCEAN_PALETTES[oceanPaletteKey].length].split(',')
  const ocean = ctx.createLinearGradient(0, 0, w, h)
  ocean.addColorStop(0, o1)
  ocean.addColorStop(0.5, o2)
  ocean.addColorStop(1, o3)
  ctx.fillStyle = ocean
  ctx.fillRect(0, 0, w, h)

  // Ocean sparkle
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.04})`
    ctx.fillRect(rnd() * w, rnd() * h, 2, 1)
  }

  // === ISLAND SHAPE (varies by layout) ===
  const landColor = isArctic ? '#7a8fa8' : isAshen ? '#5c3528' : '#6b8f5a'
  const landColor2 = isArctic ? '#6a7f98' : isAshen ? '#4a2820' : '#557a48'
  const landColor3 = isArctic ? '#5a6f88' : isAshen ? '#3a2018' : '#46663c'
  const sandColor = isArctic ? '#b8c8d8' : isAshen ? '#8c5040' : '#e7d8a8'

  ctx.fillStyle = sandColor
  drawDistrictShape(ctx, lcfg.districtShape, cx, cy, w, h, 0.44, true)

  // Land gradient
  const land = ctx.createRadialGradient(cx, cy, 5, cx, cy, w * 0.4)
  land.addColorStop(0, landColor)
  land.addColorStop(0.7, landColor2)
  land.addColorStop(1, landColor3)
  ctx.fillStyle = land
  drawDistrictShape(ctx, lcfg.districtShape, cx, cy, w, h, 0.41, false)

  // Terrain speckle
  for (let i = 0; i < 500; i++) {
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(rnd())
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)'
    ctx.fillRect(cx + Math.cos(a) * r * w * 0.38, cy + Math.sin(a) * r * h * 0.36, 2, 2)
  }

  // === DISTRICT BLOCKS (layout-specific) ===
  const blockColor = isArctic ? '#7a8fa8' : isAshen ? '#7a4a3a' : '#9aa5b1'
  const blockColor2 = isArctic ? '#6a7f98' : isAshen ? '#6a3a2a' : '#7d8a99'

  drawDistricts(ctx, lcfg.districtShape, cx, cy, w, h, blockColor, blockColor2, rnd, isArctic, isAshen)

  // === PARKS ===
  if (!isAshen) {
    ctx.fillStyle = isArctic ? '#3a6a7a' : '#2f7d32'
    ;[[0.28, 0.3], [0.7, 0.65], [0.35, 0.72]].forEach(([px, py]) => {
      ctx.beginPath()
      ctx.ellipse(w * px, h * py, 10, 7, 0, 0, Math.PI * 2)
      ctx.fill()
    })
  }

  // === ROAD NETWORK ===
  ctx.strokeStyle = '#e5e7eb'
  ctx.lineWidth = 2
  drawRoads(ctx, lcfg.districtShape, cx, cy, w, h, rnd)

  // Center cross streets
  ctx.strokeStyle = '#facc15'
  ctx.lineWidth = 1
  ctx.setLineDash([5, 4])
  ctx.beginPath()
  ctx.moveTo(cx, 8)
  ctx.lineTo(cx, h - 8)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(8, cy)
  ctx.lineTo(w - 8, cy)
  ctx.stroke()
  ctx.setLineDash([])

  // === WATER FEATURE ===
  const waterColor = region.water
  drawWaterFeature(ctx, lcfg, cx, cy, w, h, waterColor, isArctic, isAshen)

  // === CRATER / FORTRESS SPECIAL FEATURES ===
  if (lcfg.districtShape === 'crater') {
    ctx.strokeStyle = '#6a8aaa'
    ctx.lineWidth = 2
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.arc(cx, cy, w * 0.3, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy, w * 0.38, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  // === CENTER LANDMARK ===
  ctx.fillStyle = '#ffe600'
  ctx.beginPath()
  ctx.arc(cx, cy, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // === DRAGON APPROACH VECTORS ===
  ctx.strokeStyle = 'rgba(239,68,68,0.9)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([4, 3])
  const dragonCount = Math.min(mission.dragonCount, 4)
  for (let i = 0; i < dragonCount; i++) {
    const side = Math.floor(rnd() * 4)
    const sx = side === 0 ? 10 : side === 1 ? w - 10 : rnd() * w
    const sy = side === 2 ? 10 : side === 3 ? h - 10 : rnd() * h
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.quadraticCurveTo((sx + cx) / 2 + (rnd() - 0.5) * 25, (sy + cy) / 2 + (rnd() - 0.5) * 18, cx, cy)
    ctx.stroke()
    ctx.fillStyle = '#ef4444'
    ctx.beginPath()
    ctx.arc(sx, sy, 3.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(sx, sy, 1.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.setLineDash([])

  // === PLAYER SPAWN ===
  ctx.fillStyle = '#22d3ee'
  ctx.beginPath()
  ctx.moveTo(w / 2, h - 14)
  ctx.lineTo(w / 2 - 5, h - 7)
  ctx.lineTo(w / 2 + 5, h - 7)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1
  ctx.stroke()

  // === GRID + COMPASS ===
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.lineWidth = 1
  for (let i = 1; i < 6; i++) {
    ctx.beginPath()
    ctx.moveTo(w * i / 6, 0)
    ctx.lineTo(w * i / 6, h)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, h * i / 6)
    ctx.lineTo(w, h * i / 6)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = '6px monospace'
  ctx.textAlign = 'left'
  ctx.fillText('N ↑', w - 26, 11)
  ctx.fillText('0m', 6, h - 7)
  ctx.fillText('650m', w - 32, h - 7)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(6, h - 11)
  ctx.lineTo(48, h - 11)
  ctx.stroke()

  // === TOP LABEL ===
  ctx.fillStyle = 'rgba(2,6,23,0.78)'
  ctx.fillRect(0, 0, w, 15)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 7px sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(`M${mission.id} · ${region.label}`, 5, 10)
  ctx.textAlign = 'right'
  ctx.fillStyle = region.sky
  ctx.fillText(`${mission.dragonCount} DRAGONS`, w - 5, 10)

  // Vignette
  const v = ctx.createRadialGradient(cx, cy, h * 0.35, cx, cy, w * 0.52)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(0,0,0,0.38)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
}

function drawDistrictShape(ctx, shape, cx, cy, w, h, scale, isSand) {
  const hw = w * scale
  const hh = h * scale * 0.95

  switch (shape) {
    case 'citadel':
      ctx.beginPath()
      ctx.arc(cx, cy, hw, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'corridor':
      ctx.fillRect(cx - hw, cy - hh, hw * 2, hh * 2)
      break
    case 'twin':
      ctx.beginPath()
      ctx.ellipse(cx - hw * 0.32, cy, hw * 0.64, hh, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(cx + hw * 0.32, cy, hw * 0.64, hh, 0, 0, Math.PI * 2)
      ctx.fill()
      break
    default:
      ctx.beginPath()
      ctx.ellipse(cx, cy, hw, hh, 0, 0, Math.PI * 2)
      ctx.fill()
  }
}

function drawDistricts(ctx, shape, cx, cy, w, h, color1, color2, rnd, isArctic, isAshen) {
  switch (shape) {
    case 'grid':
      ctx.fillStyle = color1
      ctx.fillRect(cx - w * 0.16, cy - h * 0.18, w * 0.32, h * 0.36)
      ctx.fillStyle = color2
      for (let i = 0; i < 36; i++) {
        ctx.fillRect(cx - w * 0.15 + rnd() * w * 0.3, cy - h * 0.16 + rnd() * h * 0.32, 3 + rnd() * 5, 3 + rnd() * 5)
      }
      break
    case 'diagonal':
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = color1
      ctx.fillRect(-w * 0.18, -h * 0.14, w * 0.36, h * 0.28)
      ctx.fillStyle = color2
      for (let i = 0; i < 28; i++) {
        ctx.fillRect(-w * 0.16 + rnd() * w * 0.32, -h * 0.12 + rnd() * h * 0.24, 3 + rnd() * 5, 3 + rnd() * 5)
      }
      ctx.restore()
      break
    case 'cluster':
      ctx.fillStyle = color2
      for (let i = 0; i < 12; i++) {
        const bx = cx + (rnd() - 0.5) * w * 0.26
        const by = cy + (rnd() - 0.5) * h * 0.26
        const bw = 4 + rnd() * 7
        const bh = 4 + rnd() * 7
        ctx.fillRect(bx - bw / 2, by - bh / 2, bw, bh)
      }
      break
    case 'twin':
      ctx.fillStyle = color1
      ctx.fillRect(cx - w * 0.3, cy - h * 0.15, w * 0.14, h * 0.3)
      ctx.fillRect(cx + w * 0.08, cy - h * 0.15, w * 0.14, h * 0.3)
      ctx.fillStyle = color2
      for (let i = 0; i < 20; i++) {
        const side = rnd() > 0.5 ? -1 : 1
        ctx.fillRect(cx + side * w * 0.18 + rnd() * w * 0.1, cy - h * 0.13 + rnd() * h * 0.26, 3 + rnd() * 5, 3 + rnd() * 5)
      }
      break
    case 'corridor':
      ctx.fillStyle = color1
      ctx.fillRect(cx - w * 0.38, cy - h * 0.1, w * 0.14, h * 0.2)
      ctx.fillRect(cx + w * 0.14, cy - h * 0.1, w * 0.14, h * 0.2)
      ctx.fillStyle = color2
      for (let i = 0; i < 20; i++) {
        const side = rnd() > 0.5 ? -1 : 1
        ctx.fillRect(cx + side * (w * 0.2 + rnd() * w * 0.14), cy - h * 0.08 + rnd() * h * 0.16, 3 + rnd() * 5, 3 + rnd() * 5)
      }
      break
    case 'crater':
      ctx.fillStyle = isArctic ? '#6a8aaa' : '#7a9aa8'
      ctx.beginPath()
      ctx.arc(cx, cy, w * 0.26, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = color2
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        const r = w * 0.16
        const bx = cx + Math.cos(a) * r
        const by = cy + Math.sin(a) * r
        ctx.fillRect(bx - 3, by - 3, 6, 6)
      }
      break
    case 'fortress':
      for (let ring = 0; ring < 3; ring++) {
        const r = w * (0.14 + ring * 0.1)
        ctx.strokeStyle = color1
        ctx.lineWidth = 4 - ring
        ctx.beginPath()
        ctx.arc(cx, cy, r, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = color1
      ctx.fillRect(cx - 4, cy - 4, 8, 8)
      break
    case 'radial':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        ctx.strokeStyle = color1
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(a) * w * 0.38, cy + Math.sin(a) * h * 0.38)
        ctx.stroke()
      }
      ctx.fillStyle = color2
      for (let i = 0; i < 24; i++) {
        const a = rnd() * Math.PI * 2
        const r = w * 0.1 + rnd() * w * 0.26
        const bx = cx + Math.cos(a) * r
        const by = cy + Math.sin(a) * r * h / w
        ctx.fillRect(bx - 2, by - 2, 4 + rnd() * 5, 4 + rnd() * 5)
      }
      break
    case 'industrial':
      for (let gx = -3; gx <= 3; gx++) {
        for (let gz = -2; gz <= 2; gz++) {
          if (rnd() < 0.3) continue
          ctx.fillStyle = rnd() > 0.5 ? color1 : color2
          ctx.fillRect(cx + gx * w * 0.1 - 4, cy + gz * h * 0.1 - 3, 8, 6)
        }
      }
      break
    case 'dense':
      for (let gx = -4; gx <= 4; gx++) {
        for (let gz = -3; gz <= 3; gz++) {
          if (rnd() < 0.15) continue
          ctx.fillStyle = rnd() > 0.5 ? color1 : color2
          ctx.fillRect(cx + gx * w * 0.07 - 3, cy + gz * h * 0.07 - 3, 5 + rnd() * 4, 5 + rnd() * 4)
        }
      }
      break
    case 'ruins':
      for (let i = 0; i < 30; i++) {
        const bx = cx + (rnd() - 0.5) * w * 0.68
        const by = cy + (rnd() - 0.5) * h * 0.6
        ctx.fillStyle = rnd() > 0.4 ? '#5c3c2c' : '#7a4a3a'
        ctx.globalAlpha = 0.5 + rnd() * 0.5
        ctx.fillRect(bx, by, 3 + rnd() * 10, 2 + rnd() * 7)
      }
      ctx.globalAlpha = 1
      break
    case 'citadel':
      ctx.strokeStyle = isAshen ? '#8a3a2a' : color1
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.arc(cx, cy, w * 0.28, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(cx, cy, w * 0.18, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = color2
      ctx.fillRect(cx - 5, cy - 5, 10, 10)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2
        const tx = cx + Math.cos(a) * w * 0.28
        const ty = cy + Math.sin(a) * w * 0.28
        ctx.fillStyle = color1
        ctx.fillRect(tx - 4, ty - 4, 8, 8)
      }
      break
    default:
      ctx.fillStyle = color1
      ctx.fillRect(cx - w * 0.16, cy - h * 0.18, w * 0.32, h * 0.36)
      ctx.fillStyle = color2
      for (let i = 0; i < 36; i++) {
        ctx.fillRect(cx - w * 0.15 + rnd() * w * 0.3, cy - h * 0.16 + rnd() * h * 0.32, 3 + rnd() * 5, 3 + rnd() * 5)
      }
  }
}

function drawRoads(ctx, shape, cx, cy, w, h, rnd) {
  switch (shape) {
    case 'radial':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(a) * w * 0.46, cy + Math.sin(a) * h * 0.46)
        ctx.stroke()
      }
      break
    case 'diagonal':
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(Math.PI / 4)
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath()
        ctx.moveTo(i * w * 0.14, -h * 0.46)
        ctx.lineTo(i * w * 0.14, h * 0.46)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(-w * 0.46, i * h * 0.14)
        ctx.lineTo(w * 0.46, i * h * 0.14)
        ctx.stroke()
      }
      ctx.restore()
      break
    default:
      for (let i = 1; i < 4; i++) {
        ctx.beginPath()
        ctx.moveTo(w * i / 4, 8)
        ctx.lineTo(w * i / 4, h - 8)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(8, h * i / 4)
        ctx.lineTo(w - 8, h * i / 4)
        ctx.stroke()
      }
  }
}

function drawWaterFeature(ctx, lcfg, cx, cy, w, h, waterColor, isArctic, isAshen) {
  switch (lcfg.waterFeature) {
    case 'harbor':
      ctx.fillStyle = waterColor + '99'
      ctx.fillRect(0, h * 0.72, w * 0.3, h * 0.28)
      break
    case 'frozen-river':
    case 'river':
      ctx.strokeStyle = isArctic ? '#a0c8e8' : waterColor
      ctx.lineWidth = isArctic ? 6 : 4
      ctx.beginPath()
      ctx.moveTo(w * 0.12, h * 0.8)
      ctx.quadraticCurveTo(w * 0.4, h * 0.55, w * 0.88, h * 0.3)
      ctx.stroke()
      if (isArctic) {
        ctx.strokeStyle = '#d8ecf8'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(w * 0.14, h * 0.78)
        ctx.quadraticCurveTo(w * 0.42, h * 0.53, w * 0.86, h * 0.28)
        ctx.stroke()
      }
      break
    case 'moat':
      ctx.strokeStyle = waterColor
      ctx.lineWidth = 5
      const moatR = lcfg.districtShape === 'citadel' ? w * 0.33 : w * 0.3
      ctx.beginPath()
      ctx.arc(cx, cy, moatR, 0, Math.PI * 2)
      ctx.stroke()
      break
    case 'canal':
      ctx.strokeStyle = waterColor
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(w * 0.1, cy)
      ctx.lineTo(w * 0.9, cy)
      ctx.stroke()
      break
    case 'pipeline':
      ctx.strokeStyle = '#6b7280'
      ctx.lineWidth = 2
      ctx.setLineDash([8, 3])
      ctx.beginPath()
      ctx.moveTo(0, h * 0.4)
      ctx.lineTo(w, h * 0.4)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, h * 0.6)
      ctx.lineTo(w, h * 0.6)
      ctx.stroke()
      ctx.setLineDash([])
      break
    case 'dock':
      ctx.fillStyle = waterColor + '88'
      ctx.fillRect(w * 0.7, h * 0.6, w * 0.3, h * 0.4)
      break
  }
}

// Generate accessible description for the map
function generateMapDescription(mission) {
  const region = REGION_THEMES[mission.id - 1]
  const layout = mission.mapLayout || 'harbor-grid'
  const lcfg = LAYOUT_CONFIGS[layout] || LAYOUT_CONFIGS['harbor-grid']
  const isArctic = mission.id >= 6 && mission.id <= 10
  const isAshen = mission.id >= 11

  let description = `Tactical map for Mission ${mission.id}: ${mission.name}. `
  description += `Region: ${region.label}. `
  description += `Layout: ${lcfg.districtShape.replace(/-/g, ' ')} with ${lcfg.waterFeature.replace(/-/g, ' ')}. `
  description += `${mission.dragonCount} dragons approaching from multiple vectors. `
  description += `City center marked at map center. Player spawns at bottom. `
  if (isArctic) description += 'Arctic environment with frozen waterways. '
  if (isAshen) description += 'Ashen wasteland with lava flows. '

  return description
}

// Memoized map drawing to avoid re-renders when mission hasn't changed
const drawMapMemoized = (() => {
  let lastMissionId = null
  let lastWidth = null
  let lastHeight = null
  let cachedImageData = null

  return (ctx, mission, w, h) => {
    if (lastMissionId === mission.id && lastWidth === w && lastHeight === h && cachedImageData) {
      ctx.putImageData(cachedImageData, 0, 0)
      return true // Used cache
    }
    return false // Needs redraw
  }
})()

export default function MissionMap({ mission, height = 88 }) {
  const ref = useRef()

  // Generate accessibility description
  const mapDescription = useMemo(() => generateMapDescription(mission), [mission])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const w = canvas.width
    const h = canvas.height
    const rnd = createRng(mission.id * 9973 + 7)

    // Try to use memoized version
    const usedCache = drawMapMemoized(ctx, mission, w, h)
    if (!usedCache) {
      drawMap(ctx, mission, w, h, rnd)
      // Cache the result
      cachedImageData = ctx.getImageData(0, 0, w, h)
    }

    lastMissionId = mission.id
    lastWidth = w
    lastHeight = h
  }, [mission, height])

  return (
    <canvas
      ref={ref}
      width={300}
      height={height}
      className="w-full rounded-lg border border-[var(--border)] shadow-lg"
      style={{ height }}
      role="img"
      aria-label={mapDescription}
      aria-describedby={`map-desc-${mission.id}`}
    />
  )
}

// Module-level cache for memoization
let lastMissionId = null
let lastWidth = null
let lastHeight = null
let cachedImageData = null