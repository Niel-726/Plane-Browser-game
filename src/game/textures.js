import * as THREE from 'three'

// Procedural PBR-style textures generated at runtime on canvas — no external files.
// Anisotropy is pushed to the renderer maximum (16) so ground planes and long
// facades stay crisp at grazing angles instead of smearing into mip blur.
const ANISOTROPY = 16

// Pixel-art presentation uses nearest-neighbour magnification so individual
// texels stay crisp up close, while keeping mipmapped minification + anisotropy
// so distant facades do not shimmer. The filter is kept toggleable at runtime:
// all colour textures produced here register in a small set so the settings
// switch can flip them without rebuilding the whole scene.
let _pixelArtTextures = true
const _colorTextures = new Set()

function applyPixelFilter(tex) {
  tex.magFilter = _pixelArtTextures ? THREE.NearestFilter : THREE.LinearFilter
  tex.needsUpdate = true
}

export function setPixelArtTextures(enabled) {
  if (_pixelArtTextures === enabled) return
  _pixelArtTextures = enabled
  for (const tex of _colorTextures) applyPixelFilter(tex)
}

function textureFromCanvas(c, { colorSpace = THREE.SRGBColorSpace } = {}) {
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = colorSpace
  tex.anisotropy = ANISOTROPY
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  applyPixelFilter(tex)
  _colorTextures.add(tex)
  return tex
}

function makeCanvas(w, h, draw, options = {}) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d')
  draw(ctx, w, h)
  return textureFromCanvas(c, options)
}

let _facade, _concrete, _scales, _aircraftSurface, _glow
export function facadeTexture() {
  if (_facade) return _facade
  _facade = makeCanvas(1024, 2048, (ctx, w, h) => {
    let seed = 0x9e3779b9
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#84919b'; ctx.fillRect(0, 0, w, h)
    const cols = 8, rows = 20
    const cellW = w / cols, cellH = h / rows
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const left = x * cellW, top = y * cellH
      // Structural frame
      ctx.fillStyle = (x + y) % 2 ? '#9aa5ac' : '#89959e'
      ctx.fillRect(left + 2, top + 2, cellW - 4, cellH - 4)
      // Recessed reveal around the window opening
      ctx.fillStyle = '#586772'
      ctx.fillRect(left + 7, top + 7, cellW - 14, cellH - 13)
      // Window glass: sky reflection at the top fading to interior shadow.
      const lit = random() > 0.52
      const glass = ctx.createLinearGradient(0, top + 10, 0, top + cellH - 9)
      if (lit) {
        glass.addColorStop(0, random() > 0.5 ? '#f0d9a6' : '#a9d2de')
        glass.addColorStop(0.55, random() > 0.5 ? '#d9bb84' : '#7fb3c4')
        glass.addColorStop(1, '#8e7448')
      } else {
        glass.addColorStop(0, '#5b7787')
        glass.addColorStop(0.62, '#354650')
        glass.addColorStop(1, '#2a3841')
      }
      ctx.fillStyle = glass
      ctx.fillRect(left + 10, top + 10, cellW - 20, cellH - 19)
      // Mullion: vertical divider plus transom bar.
      ctx.fillStyle = 'rgba(40,50,58,0.75)'
      ctx.fillRect(left + cellW / 2 - 1, top + 10, 2, cellH - 19)
      ctx.fillRect(left + 10, top + cellH * 0.44, cellW - 20, 2)
      // Glazing highlight along the top edge
      ctx.fillStyle = 'rgba(255,255,255,0.20)'
      ctx.fillRect(left + 10, top + 10, cellW - 20, 2)
      // Sill shadow under each window
      ctx.fillStyle = 'rgba(30,38,44,0.35)'
      ctx.fillRect(left + 8, top + cellH - 10, cellW - 16, 3)
      // Slab band between floors
      ctx.fillStyle = '#64717b'
      ctx.fillRect(left + 2, top + cellH - 3, cellW - 4, 3)
      // Blinds / interior clutter in some lit rooms
      if (lit && random() > 0.6) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)'
        for (let b = 0; b < 5; b++) ctx.fillRect(left + 12, top + 14 + b * 6, cellW - 24, 2)
      }
    }
    for (let x = 0; x <= cols; x++) {
      ctx.fillStyle = 'rgba(42,53,62,0.36)'
      ctx.fillRect(x * cellW, 0, 2, h)
    }
    // Vertical weather staining on the facade
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = `rgba(40,50,58,${0.02 + random() * 0.06})`
      ctx.fillRect(random() * w, 0, 2 + random() * 6, h)
    }
  })
  return _facade
}

export function concreteTexture() {
  if (_concrete) return _concrete
  _concrete = makeCanvas(1024, 1024, (ctx, w, h) => {
    let seed = 0x51ed270b
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#9aa0a6'; ctx.fillRect(0, 0, w, h)

    // Large-scale tonal blotches — concrete is never one flat value.
    for (let i = 0; i < 90; i++) {
      const x = random() * w, y = random() * h
      const r = 40 + random() * 180
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r)
      const dark = random() > 0.5
      g.addColorStop(0, dark ? 'rgba(70,74,78,0.10)' : 'rgba(230,232,234,0.10)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }

    // Formwork / pour joints — horizontal seams every storey.
    ctx.strokeStyle = 'rgba(58,62,66,0.22)'; ctx.lineWidth = 3
    for (let y = 0; y <= h; y += 128) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke()
      ctx.strokeStyle = 'rgba(235,238,240,0.10)'; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.moveTo(0, y + 3); ctx.lineTo(w, y + 3); ctx.stroke()
      ctx.strokeStyle = 'rgba(58,62,66,0.22)'; ctx.lineWidth = 3
    }

    // Aggregates, pitting and hairline cracks.
    for (let i = 0; i < 6000; i++) {
      const lum = random() > 0.5 ? 255 : 30
      ctx.fillStyle = `rgba(${lum},${lum},${lum},${random() * 0.10})`
      const s = 1 + random() * 2.5
      ctx.fillRect(random() * w, random() * h, s, s)
    }
    ctx.strokeStyle = 'rgba(45,48,52,0.28)'
    for (let i = 0; i < 14; i++) {
      ctx.lineWidth = 0.6 + random() * 1.4
      ctx.beginPath()
      let x = random() * w, y = random() * h
      ctx.moveTo(x, y)
      for (let seg = 0; seg < 5; seg++) {
        x += (random() - 0.5) * 90
        y += (random() - 0.5) * 90
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }

    // Rain streaks and grime running down the facade.
    for (let i = 0; i < 70; i++) {
      const x = random() * w
      const width = 4 + random() * 26
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, `rgba(48,52,56,${0.02 + random() * 0.05})`)
      g.addColorStop(0.75, `rgba(48,52,56,${0.01 + random() * 0.03})`)
      g.addColorStop(1, 'rgba(48,52,56,0)')
      ctx.fillStyle = g
      ctx.fillRect(x, 0, width, h)
    }
  })
  return _concrete
}

export function scaleTexture() {
  if (_scales) return _scales
  _scales = makeCanvas(1024, 1024, (ctx, w, h) => {
    let seed = 0x4d595df4
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#858585'; ctx.fillRect(0, 0, w, h)
    const cols = 24, rows = 24, cellW = w / cols, cellH = h / rows
    for (let row = -1; row < rows; row++) for (let col = -1; col < cols; col++) {
      const x = col * cellW + (row % 2) * cellW * 0.5
      const y = row * cellH
      const rx = cellW * (0.43 + random() * 0.035)
      const ry = cellH * (0.38 + random() * 0.05)
      const shade = Math.round(112 + random() * 38)
      const gradient = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry)
      gradient.addColorStop(0, `rgb(${Math.min(190, shade + 28)},${Math.min(190, shade + 28)},${Math.min(190, shade + 28)})`)
      gradient.addColorStop(0.55, `rgb(${shade},${shade},${shade})`)
      gradient.addColorStop(1, `rgb(${Math.max(65, shade - 35)},${Math.max(65, shade - 35)},${Math.max(65, shade - 35)})`)
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(30,34,38,0.55)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, 0, Math.PI * 0.08, Math.PI * 0.92)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(245,242,228,0.28)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(x, y - 1, rx * 0.82, ry * 0.78, 0, Math.PI * 1.08, Math.PI * 1.92)
      ctx.stroke()
    }
    for (let i = 0; i < 1800; i++) {
      const shade = random() > 0.5 ? 255 : 25
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${random() * 0.1})`
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2)
    }
  })
  return _scales
}

// Per-airframe warbird paint sheets, generated procedurally at runtime.
// AI image generation was unavailable (no credits), so each livery is drawn on
// canvas: distinct colour scheme, camouflage/stripe motif, panel seams, rivets,
// access hatches and service wear. City.jsx's panelTexture() is untouched.
const _liveries = new Map()
const LIVERY = [
  // Sparrow: bare silver with a fabric tint and olive anti-glare nose panel.
  { base: '#c3c9cc', alt: '#d6d0bc', accent: '#4b5238', antiGlare: true },
  // Falcon: slate-blue over gunmetal, four-band invasion stripes.
  { base: '#333b46', alt: '#22262e', accent: '#c7ccd2', stripes: true, invasion: true },
  // Hurricane: RAF brown/green matte over sky-grey belly, gun ports + soot.
  { base: '#6b5438', alt: '#b8c7c7', accent: '#3f4b34', camo: true, belly: true, gunPorts: true },
  // Corsair: naval midnight blue with salt-wear along leading edges.
  { base: '#10223a', alt: '#1d3552', accent: '#a9b7be', belly: true, saltWear: true },
  // Tempest: grey-green camouflage with a Centaurus cowl band.
  { base: '#4c574a', alt: '#b4bdb7', accent: '#344235', camo: true, belly: true, centaurCowl: true },
]

export function aircraftLiveryTexture(id) {
  const key = Number.isInteger(id) && id >= 0 && id < LIVERY.length ? id : 0
  if (_liveries.has(key)) return _liveries.get(key)
  const paint = LIVERY[key]
  const tex = makeCanvas(1024, 512, (ctx, w, h) => {
    let seed = 0x13579bdf + key * 7919
    const random = () => {
      seed = (seed * 1103515245 + 12345) >>> 0
      return seed / 4294967296
    }

    ctx.fillStyle = paint.base
    ctx.fillRect(0, 0, w, h)
    if (paint.belly) {
      ctx.fillStyle = paint.alt
      ctx.fillRect(0, h * 0.62, w, h * 0.38)
    }
    // Disrupted camouflage or broad pale panels, depending on the airframe.
    if (paint.camo) {
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = i % 3 === 0 ? paint.alt : paint.accent
        ctx.globalAlpha = 0.16 + random() * 0.16
        ctx.beginPath()
        const x = random() * w, y = random() * h
        ctx.moveTo(x, y)
        for (let k = 0; k < 6; k++) ctx.lineTo(x + (random() - 0.5) * 220, y + (random() - 0.5) * 130)
        ctx.closePath(); ctx.fill()
      }
      ctx.globalAlpha = 1
    } else {
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = paint.alt
        ctx.globalAlpha = 0.12 + random() * 0.12
        ctx.fillRect(random() * w, 0, 90 + random() * 180, h)
      }
      ctx.globalAlpha = 1
    }
    if (paint.stripes || paint.belly) {
      ctx.fillStyle = paint.accent
      ctx.globalAlpha = paint.belly ? 0.8 : 0.65
      for (const x of [w * 0.18, w * 0.72]) ctx.fillRect(x, 0, paint.belly ? 14 : 22, h)
      ctx.globalAlpha = 1
    }
    if (paint.chevrons) {
      ctx.strokeStyle = paint.accent
      ctx.globalAlpha = 0.6
      ctx.lineWidth = 10
      for (let x = 60; x < w; x += 180) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 70, h / 2); ctx.lineTo(x, h); ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
    if (paint.antiGlare) {
      ctx.fillStyle = paint.accent
      ctx.globalAlpha = 0.72
      ctx.fillRect(0, 0, w * 0.22, h)
      ctx.globalAlpha = 1
    }
    if (paint.invasion) {
      ctx.fillStyle = '#e8ecef'
      for (const x of [w * 0.34, w * 0.46, w * 0.58, w * 0.7]) ctx.fillRect(x, 0, w * 0.035, h)
      ctx.fillStyle = '#1b222a'
      for (const x of [w * 0.375, w * 0.495, w * 0.615]) ctx.fillRect(x, 0, w * 0.035, h)
    }
    if (paint.gunPorts) {
      ctx.fillStyle = '#1b1d1e'
      ctx.globalAlpha = 0.85
      for (const y of [h * 0.2, h * 0.29]) {
        for (let x = w * 0.26; x < w * 0.62; x += 34) {
          ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill()
        }
      }
      ctx.globalAlpha = 1
    }
    if (paint.saltWear) {
      ctx.fillStyle = paint.accent
      ctx.globalAlpha = 0.28
      for (let i = 0; i < 40; i++) {
        ctx.fillRect(random() * w, random() * h * 0.16, 8 + random() * 26, 1 + random() * 2)
      }
      ctx.globalAlpha = 1
    }
    if (paint.centaurCowl) {
      ctx.fillStyle = '#2a2d34'
      ctx.globalAlpha = 0.55
      ctx.fillRect(w * 0.14, 0, w * 0.08, h)
      ctx.globalAlpha = 1
    }

    // Brushed metal / fabric grain, faint enough to keep the livery readable.
    for (let i = 0; i < 900; i++) {
      const shade = random() > 0.5 ? 255 : 60
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${random() * 0.05})`
      ctx.fillRect(random() * w, random() * h, 1 + random() * 4, 1)
    }

    const cellX = 128, cellY = 96
    for (let y = 0; y < h; y += cellY) {
      for (let x = 0; x < w; x += cellX) {
        // Panel tone overlay instead of opaque grey so the livery shows through.
        ctx.fillStyle = random() > 0.5
          ? `rgba(255,255,255,${0.02 + random() * 0.05})`
          : `rgba(0,0,0,${0.02 + random() * 0.05})`
        ctx.fillRect(x + 2, y + 2, cellX - 4, cellY - 4)
        ctx.fillStyle = 'rgba(255,255,255,0.32)'
        ctx.fillRect(x + 2, y + 2, cellX - 4, 1)
        ctx.fillRect(x + 2, y + 2, 1, cellY - 4)
        ctx.fillStyle = 'rgba(20,26,32,0.34)'
        ctx.fillRect(x + 2, y + cellY - 3, cellX - 4, 1)
        ctx.fillRect(x + cellX - 3, y + 2, 1, cellY - 4)
        // Rivet rows baked into the map — no per-rivet draw calls.
        ctx.fillStyle = 'rgba(30,38,44,0.5)'
        for (let rx = x + 10; rx < x + cellX - 8; rx += 22) {
          ctx.beginPath(); ctx.arc(rx, y + 7, 1.1, 0, Math.PI * 2); ctx.fill()
          ctx.beginPath(); ctx.arc(rx, y + cellY - 7, 1.1, 0, Math.PI * 2); ctx.fill()
        }
        ctx.fillStyle = 'rgba(255,255,255,0.38)'
        for (let ry = y + 10; ry < y + cellY - 8; ry += 22) {
          ctx.beginPath(); ctx.arc(x + 7, ry, 0.9, 0, Math.PI * 2); ctx.fill()
          ctx.beginPath(); ctx.arc(x + cellX - 7, ry, 0.9, 0, Math.PI * 2); ctx.fill()
        }
      }
    }
    // Access hatches and vertical grime streaks.
    for (let i = 0; i < 8; i++) {
      const x = 40 + random() * (w - 160), y = 30 + random() * (h - 110)
      ctx.fillStyle = 'rgba(20,28,34,0.2)'; ctx.fillRect(x, y, 90, 48)
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1
      ctx.strokeRect(x + 1.5, y + 1.5, 87, 45)
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(28,24,20,${0.04 + random() * 0.08})`
      ctx.fillRect(random() * w, random() * h * 0.4, 2 + random() * 4, h * (0.25 + random() * 0.45))
    }
  })
  _liveries.set(key, tex)
  return tex
}

// Neutral radial disc for the high-throttle propeller blur; separate from the
// warm glow sprite so the airframe never picks up an orange cast.
let _propBlur
export function propBlurTexture() {
  if (_propBlur) return _propBlur
  _propBlur = makeCanvas(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64)
    g.addColorStop(0, 'rgba(228,238,244,0.55)')
    g.addColorStop(0.55, 'rgba(190,208,220,0.28)')
    g.addColorStop(1, 'rgba(170,190,205,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  })
  return _propBlur
}

let _street
export function streetTexture() {
  if (_street) return _street
  _street = makeCanvas(1024, 1024, (ctx, w, h) => {
    let seed = 0x1b873593
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#53675a'; ctx.fillRect(0, 0, w, h)
    const blocks = 12
    const step = w / blocks
    for (let y = 0; y < blocks; y++) for (let x = 0; x < blocks; x++) {
      const px = x * step, py = y * step
      // City block: sidewalk apron, then a sunken courtyard/roof tone.
      ctx.fillStyle = (x + y) % 2 ? '#596d60' : '#53675a'
      ctx.fillRect(px, py, step, step)
      ctx.fillStyle = 'rgba(196,200,184,0.46)'
      ctx.fillRect(px + 5, py + 5, step - 10, step - 10)
      ctx.fillStyle = (x + y) % 3 ? '#667a69' : '#737f68'
      ctx.fillRect(px + 10, py + 10, step - 20, step - 20)
      // Curb highlight + drop shadow where the block meets the street.
      ctx.fillStyle = 'rgba(238,240,228,0.28)'
      ctx.fillRect(px + 5, py + 5, step - 10, 2)
      ctx.fillStyle = 'rgba(24,30,26,0.32)'
      ctx.fillRect(px + 5, py + step - 8, step - 10, 3)
      // Rooftop details: vents, planters, paving joints.
      if ((x * 7 + y * 3) % 5 === 0) {
        ctx.fillStyle = 'rgba(212,202,166,0.5)'
        ctx.fillRect(px + step * 0.43, py + step * 0.43, step * 0.14, step * 0.14)
      }
      if (random() > 0.55) {
        ctx.fillStyle = 'rgba(46,54,48,0.35)'
        ctx.fillRect(px + step * 0.2, py + step * 0.62, step * 0.26, step * 0.18)
      }
      // Paving joint grid inside the block.
      ctx.strokeStyle = 'rgba(58,66,60,0.18)'; ctx.lineWidth = 1
      for (let j = 1; j < 4; j++) {
        ctx.beginPath(); ctx.moveTo(px + 10, py + 10 + j * (step - 20) / 4); ctx.lineTo(px + step - 10, py + 10 + j * (step - 20) / 4); ctx.stroke()
      }
    }
    // Asphalt grain and oil stains across the whole sheet.
    for (let n = 0; n < 6000; n++) {
      const g = random() * 255
      ctx.fillStyle = `rgba(${g},${g},${g},${random() * 0.06})`
      ctx.fillRect(random() * w, random() * h, 2 + random() * 2, 2)
    }
    for (let i = 0; i < 14; i++) {
      const x = random() * w, y = random() * h, r = 12 + random() * 40
      const grad = ctx.createRadialGradient(x, y, 1, x, y, r)
      grad.addColorStop(0, 'rgba(20,24,22,0.16)')
      grad.addColorStop(1, 'rgba(20,24,22,0)')
      ctx.fillStyle = grad
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
  })
  _street.repeat.set(1, 1)
  return _street
}

let _snowGround
export function snowGroundTexture() {
  if (_snowGround) return _snowGround
  _snowGround = makeCanvas(1024, 1024, (ctx, w, h) => {
    let seed = 0x4f128be1
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    // Arctic snow & pack-ice base
    ctx.fillStyle = '#e8f4fc'; ctx.fillRect(0, 0, w, h)
    const blocks = 10
    const step = w / blocks
    for (let y = 0; y < blocks; y++) for (let x = 0; x < blocks; x++) {
      const px = x * step, py = y * step
      // Pack-ice slab
      ctx.fillStyle = (x + y) % 2 ? '#edf6fc' : '#e2f0fb'
      ctx.fillRect(px, py, step, step)
      ctx.fillStyle = 'rgba(190,220,245,0.35)'
      ctx.fillRect(px + 4, py + 4, step - 8, step - 8)
      ctx.fillStyle = (x + y) % 3 ? '#d5eaf9' : '#e6f3fd'
      ctx.fillRect(px + 8, py + 8, step - 16, step - 16)
      // Icy rime edges
      ctx.fillStyle = 'rgba(255,255,255,0.6)'
      ctx.fillRect(px + 4, py + 4, step - 8, 2)
      ctx.fillStyle = 'rgba(140,185,218,0.3)'
      ctx.fillRect(px + 4, py + step - 6, step - 8, 2)
    }
    // Crystalline frost cracks
    ctx.strokeStyle = 'rgba(160,205,235,0.45)'; ctx.lineWidth = 1.5
    for (let i = 0; i < 28; i++) {
      ctx.beginPath()
      let cx = random() * w, cy = random() * h
      ctx.moveTo(cx, cy)
      for (let s = 0; s < 4; s++) {
        cx += (random() - 0.5) * 60; cy += (random() - 0.5) * 60
        ctx.lineTo(cx, cy)
      }
      ctx.stroke()
    }
  })
  _snowGround.repeat.set(1, 1)
  return _snowGround
}

let _volcanicGround
export function volcanicGroundTexture() {
  if (_volcanicGround) return _volcanicGround
  _volcanicGround = makeCanvas(1024, 1024, (ctx, w, h) => {
    let seed = 0x8a92f051
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    // Dark cracked basalt base
    ctx.fillStyle = '#1c1817'; ctx.fillRect(0, 0, w, h)
    const blocks = 10
    const step = w / blocks
    for (let y = 0; y < blocks; y++) for (let x = 0; x < blocks; x++) {
      const px = x * step, py = y * step
      ctx.fillStyle = (x + y) % 2 ? '#241f1e' : '#1c1817'
      ctx.fillRect(px, py, step, step)
      ctx.fillStyle = 'rgba(40,32,30,0.5)'
      ctx.fillRect(px + 4, py + 4, step - 8, step - 8)
      ctx.fillStyle = (x + y) % 3 ? '#292220' : '#1f1a19'
      ctx.fillRect(px + 8, py + 8, step - 16, step - 16)
    }
    // Glowing lava fissures
    ctx.strokeStyle = 'rgba(255,68,0,0.6)'; ctx.lineWidth = 2
    for (let i = 0; i < 22; i++) {
      ctx.beginPath()
      let cx = random() * w, cy = random() * h
      ctx.moveTo(cx, cy)
      for (let s = 0; s < 4; s++) {
        cx += (random() - 0.5) * 70; cy += (random() - 0.5) * 70
        ctx.lineTo(cx, cy)
      }
      ctx.stroke()
    }
  })
  _volcanicGround.repeat.set(1, 1)
  return _volcanicGround
}

let _panel
export function panelTexture() {
  if (_panel) return _panel
  _panel = makeCanvas(1024, 1024, (ctx, w, h) => {
    let seed = 0x6b21f39d
    const random = () => {
      seed = (seed * 1103515245 + 12345) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#c8ccd0'; ctx.fillRect(0, 0, w, h)

    // Each panel gets a slightly different tone so glass/metal cladding reads as
    // assembled panels rather than one extruded box.
    const cell = 64
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const v = 196 + Math.floor(random() * 34)
        ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4)
        // Bevel: lit top-left edge, shaded bottom-right edge.
        ctx.fillStyle = 'rgba(255,255,255,0.42)'
        ctx.fillRect(x + 2, y + 2, cell - 4, 2)
        ctx.fillRect(x + 2, y + 2, 2, cell - 4)
        ctx.fillStyle = 'rgba(52,60,68,0.34)'
        ctx.fillRect(x + 2, y + cell - 4, cell - 4, 2)
        ctx.fillRect(x + cell - 4, y + 2, 2, cell - 4)
        // Fasteners at panel corners.
        ctx.fillStyle = 'rgba(70,78,86,0.5)'
        for (const [rx, ry] of [[10, 10], [cell - 12, 10], [10, cell - 12], [cell - 12, cell - 12]]) {
          ctx.beginPath(); ctx.arc(x + rx, y + ry, 1.6, 0, Math.PI * 2); ctx.fill()
        }
      }
    }

    // Seam shadow lines across the full sheet.
    ctx.strokeStyle = 'rgba(70,80,90,0.32)'; ctx.lineWidth = 2
    for (let x = 0; x <= w; x += cell) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
    for (let y = 0; y <= h; y += cell) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }

    // Dirt, oxidation and weathering streaks.
    for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(60,60,60,${random() * 0.06})`; ctx.fillRect(random() * w, random() * h, 3, 3) }
    for (let i = 0; i < 24; i++) { ctx.fillStyle = `rgba(50,55,60,${random() * 0.1})`; ctx.fillRect(random() * w, 0, 3, h) }
  })
  _panel.repeat.set(1, 1)
  return _panel
}

let _blob
export function blobShadowTexture() {
  if (_blob) return _blob
  _blob = makeCanvas(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62)
    g.addColorStop(0, 'rgba(0,0,0,0.55)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  })
  return _blob
}

let _pixelPanels
// Neutral, chunky panel map for the pixel-art aircraft presentation. The
// per-airframe colour comes from the material tint, so the palette stays exact
// (no tinted camo blob or blue environment wash) while the map supplies crisp
// low-res panel breaks and seams.
export function pixelPanelTexture() {
  if (_pixelPanels) return _pixelPanels
  _pixelPanels = makeCanvas(256, 128, (ctx, w, h) => {
    let seed = 0x5eed1234
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#f2f2f2'
    ctx.fillRect(0, 0, w, h)
    // Broad tonal panels (kept to a small set so the result reads as pixel art).
    const tones = ['#ffffff', '#e2e2e2', '#cfcfcf', '#f7f7f7']
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = tones[Math.floor(random() * tones.length)]
      ctx.fillRect(
        Math.floor(random() * w / 8) * 8,
        Math.floor(random() * h / 8) * 8,
        (2 + Math.floor(random() * 6)) * 8,
        (1 + Math.floor(random() * 3)) * 8,
      )
    }
    // Panel seams along the fuselage/wing span.
    ctx.fillStyle = '#b9b9b9'
    for (let x = 0; x < w; x += 32) ctx.fillRect(x, 0, 1, h)
    for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 1)
    // Sparse rivet dots.
    ctx.fillStyle = '#a8a8a8'
    for (let i = 0; i < 180; i++) ctx.fillRect(Math.floor(random() * w), Math.floor(random() * h), 1, 1)
  })
  return _pixelPanels
}

let _camo, _vintageCamo, _membrane, _ocean
export function camoTexture() {
  if (_camo) return _camo
  _camo = makeCanvas(1024, 512, (ctx, w, h) => {
    let seed = 0x2468ace1
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#d2d3cb'; ctx.fillRect(0, 0, w, h)
    const cols = ['#89918e', '#a8aaa1', '#717a78', '#e3ded0']
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = cols[i % cols.length]
      ctx.beginPath()
      const x = random() * w, y = random() * h
      ctx.moveTo(x, y)
      for (let k = 0; k < 5; k++) ctx.lineTo(x + (random() - 0.5) * 220, y + (random() - 0.5) * 120)
      ctx.closePath(); ctx.fill()
    }
    for (let i = 0; i < 2000; i++) { ctx.fillStyle = `rgba(0,0,0,${random() * 0.06})`; ctx.fillRect(random() * w, random() * h, 2, 2) }
  })
  return _camo
}

export function vintageCamoTexture() {
  if (_vintageCamo) return _vintageCamo
  _vintageCamo = makeCanvas(1024, 512, (ctx, w, h) => {
    let seed = 0x7a31c9e5
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#77765f'
    ctx.fillRect(0, 0, w, h)
    const patches = ['#344b38', '#536044', '#706048', '#8a7554', '#48533c']
    for (let i = 0; i < 54; i++) {
      const x = random() * w
      const y = random() * h
      const rx = 24 + random() * 95
      const ry = 10 + random() * 48
      ctx.fillStyle = patches[Math.floor(random() * patches.length)]
      ctx.beginPath()
      ctx.moveTo(x - rx, y)
      ctx.bezierCurveTo(x - rx * 0.6, y - ry * 1.4, x + rx * 0.7, y - ry, x + rx, y - ry * 0.15)
      ctx.bezierCurveTo(x + rx * 0.7, y + ry, x - rx * 0.4, y + ry * 1.3, x - rx, y)
      ctx.fill()
    }
    for (let i = 0; i < 2400; i++) {
      const light = random() > 0.5
      ctx.fillStyle = `rgba(${light ? '218,204,167' : '20,25,18'},${random() * 0.08})`
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1)
    }
  })
  return _vintageCamo
}

export function membraneTexture() {
  if (_membrane) return _membrane
  _membrane = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#888888'; ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(28,32,28,0.42)'; ctx.lineWidth = 3
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(0, h * 0.2 + i * 30)
      ctx.quadraticCurveTo(w * 0.5, h * 0.2 + i * 30 + Math.sin(i) * 40, w, h * 0.3 + i * 25)
      ctx.stroke()
    }
    ctx.lineWidth = 2
    for (let i = 0; i < 9; i++) {
      const tipY = 22 + i * 58
      ctx.strokeStyle = `rgba(20,25,20,${0.28 + (i % 3) * 0.05})`
      ctx.beginPath()
      ctx.moveTo(14, h * 0.5)
      ctx.quadraticCurveTo(w * 0.52, h * (0.5 + (tipY / h - 0.5) * 0.34), w - 10, tipY)
      ctx.stroke()
      for (let branch = 1; branch <= 3; branch++) {
        const x = w * branch * 0.22
        const y = h * 0.5 + (tipY - h * 0.5) * branch * 0.18
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + 24, y + (tipY - y) * 0.45, x + 70, y + (tipY - y) * 0.78)
        ctx.stroke()
      }
    }
    for (let i = 0; i < 20; i++) {
      ctx.strokeStyle = `rgba(32,36,32,${0.15 + Math.random() * 0.2})`; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(Math.random() * w, 0); ctx.lineTo(Math.random() * w, h); ctx.stroke()
    }
  })
  return _membrane
}

export function oceanTexture() {
  if (_ocean) return _ocean
  _ocean = makeCanvas(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1d6fb8'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 120; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.06 + Math.random() * 0.12})`; ctx.lineWidth = 2 + Math.random() * 3
      const y = Math.random() * h
      ctx.beginPath(); ctx.moveTo(Math.random() * w, y)
      ctx.quadraticCurveTo(Math.random() * w, y + 8, Math.random() * w, y)
      ctx.stroke()
    }
    for (let i = 0; i < 1500; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2) }
  })
  _ocean.repeat.set(8, 8)
  return _ocean
}

// ---- Normal-map baking (Sobel filter over a height/color canvas) ----
// Produces real tangent-space normal maps, same pipeline as a Blender bake.
const _normalCache = new WeakMap()
const _roughnessCache = new WeakMap()
const _bumpCache = new WeakMap()

function cacheFor(map, tex) {
  if (!map.has(tex)) map.set(tex, new Map())
  return map.get(tex)
}

function normalFromTexture(heightTex, strength = 2) {
  const cache = cacheFor(_normalCache, heightTex)
  const key = strength.toFixed(2)
  if (cache.has(key)) return cache.get(key)
  const img = heightTex.image
  const w = img.width, h = img.height
  const src = img.getContext('2d').getImageData(0, 0, w, h).data
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const octx = out.getContext('2d')
  const dst = octx.createImageData(w, h)
  const lum = (i) => src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const row = y * w
      const xl = (row + ((x - 1 + w) % w)) * 4
      const xr = (row + ((x + 1) % w)) * 4
      const yu = ((((y - 1 + h) % h) * w) + x) * 4
      const yd = ((((y + 1) % h) * w) + x) * 4
      const dx = (lum(xr) - lum(xl)) * strength
      const dy = (lum(yd) - lum(yu)) * strength
      const len = Math.hypot(dx, dy, 1)
      const o = (row + x) * 4
      dst.data[o] = ((-dx / len) * 0.5 + 0.5) * 255
      dst.data[o + 1] = ((-dy / len) * 0.5 + 0.5) * 255
      dst.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255
      dst.data[o + 3] = 255
    }
  }
  octx.putImageData(dst, 0, 0)
  const n = new THREE.CanvasTexture(out)
  n.wrapS = n.wrapT = THREE.RepeatWrapping
  n.anisotropy = ANISOTROPY
  n.colorSpace = THREE.NoColorSpace
  n.repeat.copy(heightTex.repeat)
  cache.set(key, n)
  return n
}

export function normalFrom(tex, strength = 2) {
  return normalFromTexture(tex, strength)
}

// Derive a roughness map from the same source art. Weathering, seams and grime
// then break up specular highlights the way they do on real surfaces, instead
// of every wall sharing one uniform sheen.
export function roughnessFrom(tex, { invert = false, contrast = 1, floor = 0, ceil = 1 } = {}) {
  const cache = cacheFor(_roughnessCache, tex)
  const key = `${invert ? 1 : 0}|${contrast}|${floor}|${ceil}`
  if (cache.has(key)) return cache.get(key)
  const img = tex.image
  const w = img.width, h = img.height
  const src = img.getContext('2d').getImageData(0, 0, w, h).data
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const octx = out.getContext('2d')
  const dst = octx.createImageData(w, h)
  for (let i = 0; i < src.length; i += 4) {
    const lum = (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255
    let v = invert ? 1 - lum : lum
    v = (v - 0.5) * contrast + 0.5
    v = Math.min(ceil, Math.max(floor, v))
    const c = v * 255
    dst.data[i] = c; dst.data[i + 1] = c; dst.data[i + 2] = c; dst.data[i + 3] = 255
  }
  octx.putImageData(dst, 0, 0)
  const r = new THREE.CanvasTexture(out)
  r.wrapS = r.wrapT = THREE.RepeatWrapping
  r.anisotropy = ANISOTROPY
  r.colorSpace = THREE.NoColorSpace
  r.repeat.copy(tex.repeat)
  cache.set(key, r)
  return r
}

// Height/bump map from the same livery art. Used on the low/pixel tiers where a
// full tangent-space normal map is not worth the extra fetch. Linear space,
// cached, never registered as a colour texture.
export function bumpFrom(tex, strength = 0.6) {
  const cache = cacheFor(_bumpCache, tex)
  const key = strength.toFixed(2)
  if (cache.has(key)) return cache.get(key)
  const img = tex.image
  const w = img.width, h = img.height
  const src = img.getContext('2d').getImageData(0, 0, w, h).data
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const octx = out.getContext('2d')
  const dst = octx.createImageData(w, h)
  for (let i = 0; i < src.length; i += 4) {
    const lum = (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255
    const v = Math.min(1, Math.max(0, 0.5 + (lum - 0.5) * strength))
    const c = v * 255
    dst.data[i] = c; dst.data[i + 1] = c; dst.data[i + 2] = c; dst.data[i + 3] = 255
  }
  octx.putImageData(dst, 0, 0)
  const b = new THREE.CanvasTexture(out)
  b.wrapS = b.wrapT = THREE.RepeatWrapping
  b.anisotropy = ANISOTROPY
  b.colorSpace = THREE.NoColorSpace
  b.repeat.copy(tex.repeat)
  cache.set(key, b)
  return b
}

// ---- City surfaces -------------------------------------------------------
// Facade module: one storey tall and two window bays wide, seamless in both
// directions. Buildings map it with world-space projected UVs (cityGeometry.js)
// so every tower and house keeps the same texel density regardless of size.
export const FACADE_MODULE = { width: 7.2, height: 3.6 }

let _facadeMaps
export function facadeMaps() {
  if (_facadeMaps) return _facadeMaps
  const S = 512
  const wall = document.createElement('canvas')
  const glow = document.createElement('canvas')
  // Dedicated height/relief map. Deriving normals from wall *colour* makes
  // windows and frames read as flat paint; a structural height canvas gives
  // real recessed glass, raised mullions and slab edges under raking light.
  const relief = document.createElement('canvas')
  wall.width = wall.height = S
  glow.width = glow.height = S
  relief.width = relief.height = S
  const a = wall.getContext('2d')
  const g = glow.getContext('2d')
  const r = relief.getContext('2d')
  let seed = 0x2c1b3d5f
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  a.fillStyle = '#c9d0d5'; a.fillRect(0, 0, S, S)
  g.fillStyle = '#000000'; g.fillRect(0, 0, S, S)
  r.fillStyle = '#808080'; r.fillRect(0, 0, S, S)
  // Slab edge and cornice are the strongest horizontal relief cues.
  r.fillStyle = '#c4c4c4'; r.fillRect(0, 0, S, S * 0.045)
  r.fillStyle = '#d2d2d2'; r.fillRect(0, S - S * 0.085, S, S * 0.085)
  r.fillStyle = '#6e6e6e'; r.fillRect(0, S - S * 0.085, S, 3)

  // Poured-panel tonal variation so the wall is never one flat value.
  for (let i = 0; i < 26; i++) {
    const x = random() * S, y = random() * S, r = 40 + random() * 130
    const grad = a.createRadialGradient(x, y, r * 0.1, x, y, r)
    grad.addColorStop(0, random() > 0.5 ? 'rgba(96,104,110,0.10)' : 'rgba(248,250,252,0.12)')
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    a.fillStyle = grad
    a.beginPath(); a.arc(x, y, r, 0, Math.PI * 2); a.fill()
  }

  const BAYS = 3
  const bayW = S / BAYS
  const sillBand = S * 0.085
  const lintel = S * 0.045

  // Floor slab (bottom) and cornice (top) bands frame each storey.
  a.fillStyle = '#b7bfc5'; a.fillRect(0, S - sillBand - S * 0.02, S, S * 0.02)
  a.fillStyle = '#d5dbdf'; a.fillRect(0, S - sillBand, S, sillBand)
  a.fillStyle = 'rgba(70,78,84,0.35)'; a.fillRect(0, S - sillBand, S, 3)
  a.fillStyle = '#dde3e7'; a.fillRect(0, 0, S, lintel)
  a.fillStyle = 'rgba(60,68,74,0.30)'; a.fillRect(0, lintel, S, 2)

  for (let b = 0; b < BAYS; b++) {
    const x0 = b * bayW
    const wing = bayW * 0.075
    const wx = x0 + wing
    const ww = bayW - wing * 2
    const wy = lintel + S * 0.045
    const wh = S - sillBand - S * 0.028 - wy
    const lit = random() > 0.42

    // Reveal and frame around the opening. The frame sits a shade darker than
    // the wall so the window grid reads as glass, not as bright trim.
    a.fillStyle = '#b4bec4'
    a.fillRect(wx - 7, wy - 7, ww + 14, wh + 14)
    a.fillStyle = 'rgba(60,68,74,0.45)'
    a.fillRect(wx - 7, wy - 7, ww + 14, 3)
    // Recess shadow on the top and left of the opening.
    a.fillStyle = 'rgba(32,40,46,0.35)'
    a.fillRect(wx, wy, ww, 6)
    a.fillRect(wx, wy, 6, wh)

    // Glass: sky reflection at the top fading to interior shadow.
    const glass = a.createLinearGradient(0, wy, 0, wy + wh)
    if (lit) {
      glass.addColorStop(0, '#e9e5da')
      glass.addColorStop(0.45, '#cfc6b6')
      glass.addColorStop(1, '#a3968a')
    } else {
      glass.addColorStop(0, '#8fb3c6')
      glass.addColorStop(0.42, '#4d6d7e')
      glass.addColorStop(1, '#293c47')
    }
    a.fillStyle = glass
    a.fillRect(wx, wy, ww, wh)

    // Structural relief: raised reveal, deeply recessed glass.
    r.fillStyle = '#b6b6b6'
    r.fillRect(wx - 7, wy - 7, ww + 14, wh + 14)
    r.fillStyle = '#2c2c2c'
    r.fillRect(wx, wy, ww, wh)

    if (lit && random() > 0.45) {
      a.fillStyle = 'rgba(255,250,235,0.22)'
      for (let s = 0; s < 6; s++) a.fillRect(wx + 4, wy + 8 + s * (wh - 16) / 6, ww - 8, 3)
    } else if (random() > 0.55) {
      a.fillStyle = 'rgba(226,232,236,0.55)'
      a.fillRect(wx, wy, ww, wh * (0.18 + random() * 0.3))
    }

    // Mullion and transom stay dark so the window grid reads at distance.
    a.fillStyle = '#3c474f'
    a.fillRect(wx + ww / 2 - 2, wy, 4, wh)
    a.fillRect(wx, wy + wh * 0.58, ww, 4)
    // Mullion/transom sit proud of the glass, so they catch a specular edge.
    r.fillStyle = '#c6c6c6'
    r.fillRect(wx + ww / 2 - 2, wy, 4, wh)
    r.fillRect(wx, wy + wh * 0.58, ww, 4)
    a.fillStyle = 'rgba(255,255,255,0.16)'
    a.fillRect(wx + 3, wy + 3, ww * 0.34, 5)
    a.fillStyle = 'rgba(48,56,62,0.30)'
    a.fillRect(wx - 4, wy + wh + 8, ww + 8, 3)

    // Emissive layer: lit interiors glow, unlit glass keeps a faint cool sheen
    // so the window grid still reads on dark maps.
    g.fillStyle = lit ? '#ffcf8f' : 'rgba(96,132,158,0.55)'
    g.fillRect(wx, wy, ww, wh)
    g.fillStyle = 'rgba(0,0,0,0.85)'
    g.fillRect(wx + ww / 2 - 2, wy, 4, wh)
    g.fillRect(wx, wy + wh * 0.58, ww, 4)
    if (lit && random() > 0.5) {
      g.fillStyle = 'rgba(255,255,255,0.5)'
      g.fillRect(wx + 5, wy + 5, ww * 0.4, wh * 0.4)
    }
  }

  // Piers between bays. Two pixels at each edge tile into one 4px pier.
  for (const x of [0, bayW]) {
    a.fillStyle = 'rgba(86,94,100,0.55)'; a.fillRect(x, 0, 2, S)
    a.fillStyle = 'rgba(245,248,250,0.40)'; a.fillRect(x + 2, 0, 1, S)
    r.fillStyle = '#9c9c9c'; r.fillRect(x, 0, 4, S)
  }

  // Weathering: rain streaks running down the wall.
  for (let i = 0; i < 26; i++) {
    const x = random() * S
    const width = 6 + random() * 34
    const grad = a.createLinearGradient(0, 0, 0, S)
    grad.addColorStop(0, `rgba(58,64,70,${0.03 + random() * 0.05})`)
    grad.addColorStop(0.7, `rgba(58,64,70,${0.02 + random() * 0.03})`)
    grad.addColorStop(1, 'rgba(58,64,70,0)')
    a.fillStyle = grad
    a.fillRect(x, 0, width, S)
  }
  for (let i = 0; i < 900; i++) {
    const v = random() > 0.5 ? 255 : 30
    a.fillStyle = `rgba(${v},${v},${v},${random() * 0.05})`
    a.fillRect(random() * S, random() * S, 1 + random() * 2, 1 + random() * 2)
  }

  const map = textureFromCanvas(wall)
  const reliefTex = textureFromCanvas(relief, { colorSpace: THREE.NoColorSpace })
  _facadeMaps = {
    map,
    glow: textureFromCanvas(glow),
    // Normals and roughness now follow the architecture, not the paint scheme:
    // recessed glass reads glossy/dark, raised masonry reads rough/light.
    normal: normalFromTexture(reliefTex, 2.4),
    rough: roughnessFrom(reliefTex, { contrast: 1.3, floor: 0.1, ceil: 0.96 }),
    // Height map for materials that use bump instead of a tangent-space normal
    // map (the low tier and the far skyline): recessed glass and proud mullions
    // still catch raking light without paying for a normal-map fetch.
    bump: bumpFrom(reliefTex, 0.55),
  }
  return _facadeMaps
}

// ---- Procedural sky / horizon environment --------------------------------
// An equirectangular canvas is fed to PMREMGenerator so glass towers reflect a
// real gradient (zenith -> horizon -> ground) plus a soft sun and cloud bands.
// No external HDR ships with the game; the texture is regenerated per mission
// weather so Crystal Haze, storm and ash skies all light the city differently.
let _skyEnv = null
let _skyEnvKey = ''
export function skyEnvironmentTexture(weather = {}, size = 1024) {
  const key = `${weather.type || 'clear'}|${weather.bg || ''}|${weather.fog || ''}|${size}`
  if (_skyEnv && _skyEnvKey === key) return _skyEnv
  if (_skyEnv) {
    _skyEnv.dispose()
    _skyEnv = null
  }
  const w = size
  const h = size / 2
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const type = weather.type || 'clear'
  const bg = new THREE.Color(weather.bg || '#8fb7d8')
  const fog = new THREE.Color(weather.fog || '#c9d6e2')
  const zenith = bg.clone().multiplyScalar(type === 'ash' ? 0.62 : type === 'storm' ? 0.74 : 0.86)
  const horizon = fog.clone().lerp(new THREE.Color('#ffffff'), type === 'blizzard' ? 0.28 : 0.14)
  const ground = type === 'ash' ? new THREE.Color('#2a2422') : type === 'storm' ? new THREE.Color('#3f4a55') : new THREE.Color('#465862')

  // Vertical sky dome. The horizon band is deliberately wider than the ground
  // so towers pick up the bright skyline reflection at their mid-height.
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, `#${zenith.getHexString()}`)
  sky.addColorStop(0.42, `#${bg.getHexString()}`)
  sky.addColorStop(0.52, `#${horizon.getHexString()}`)
  sky.addColorStop(0.58, `#${fog.getHexString()}`)
  sky.addColorStop(0.72, `#${ground.getHexString()}`)
  sky.addColorStop(1, `#${ground.clone().multiplyScalar(0.72).getHexString()}`)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  let seed = 0x7f4a7c15
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Cloud bands: soft horizontal ellipses just above the horizon. They give the
  // PMREM something with structure to blur, so glass shows moving cloud shapes
  // instead of a flat studio reflection.
  const cloudTint = type === 'ash' ? '#5b504a' : type === 'storm' ? '#9aa6b4' : '#ffffff'
  for (let i = 0; i < 34; i++) {
    const cx = random() * w
    const cy = h * (0.2 + random() * 0.28)
    const rx = 40 + random() * 170
    const ry = 8 + random() * 26
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rx)
    g.addColorStop(0, `rgba(255,255,255,${0.05 + random() * 0.10})`)
    g.addColorStop(0.55, `${cloudTint}${Math.floor(20 + random() * 26).toString(16).padStart(2, '0')}`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, ry / rx)
    ctx.translate(-cx, -cy)
    ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(cx, cy, rx, 0, Math.PI * 2); ctx.fill()
    ctx.restore()
  }

  // Sun / key-light lobe. Storm and ash weather keep it dim and diffused.
  const sunU = type === 'storm' ? 0.62 : 0.72
  const sunV = 0.3
  const sunX = sunU * w
  const sunY = sunV * h
  const sunColor = type === 'ash' ? 'rgba(255,150,80,' : type === 'storm' ? 'rgba(220,230,240,' : 'rgba(255,244,214,'
  const sun = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, w * 0.17)
  sun.addColorStop(0, `${sunColor}${type === 'storm' ? 0.55 : 0.95})`)
  sun.addColorStop(0.12, `${sunColor}${type === 'storm' ? 0.28 : 0.55})`)
  sun.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, w, h)

  // A faint cool counter-light opposite the sun keeps shadowed metal from
  // going pure black in the environment pass.
  const bounce = ctx.createRadialGradient(w * 0.24, h * 0.46, 4, w * 0.24, h * 0.46, w * 0.24)
  bounce.addColorStop(0, type === 'ash' ? 'rgba(90,120,150,0.18)' : 'rgba(160,200,240,0.22)')
  bounce.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = bounce
  ctx.fillRect(0, 0, w, h)

  const tex = new THREE.CanvasTexture(canvas)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  _skyEnv = tex
  _skyEnvKey = key
  return tex
}

// Helipad marking for flat rooftops. Drawn once and shared by every instanced
// pad; the H and ring read clearly from flight altitude.
let _helipad = null
export function helipadTexture() {
  if (_helipad) return _helipad
  _helipad = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#3c4248'; ctx.fillRect(0, 0, w, h)
    // Asphalt speckle.
    for (let i = 0; i < 1800; i++) {
      const v = 40 + Math.random() * 70
      ctx.fillStyle = `rgba(${v},${v},${v},${0.12 + Math.random() * 0.2})`
      ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2)
    }
    ctx.strokeStyle = '#f4f1e8'
    ctx.lineWidth = 9
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.34, 0, Math.PI * 2); ctx.stroke()
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.25, 0, Math.PI * 2); ctx.stroke()
    // Bold H.
    ctx.fillStyle = '#f4f1e8'
    const bw = w * 0.09, bh = h * 0.32, gap = w * 0.12
    ctx.fillRect(w / 2 - gap - bw / 2, h / 2 - bh / 2, bw, bh)
    ctx.fillRect(w / 2 + gap - bw / 2, h / 2 - bh / 2, bw, bh)
    ctx.fillRect(w / 2 - gap, h / 2 - bw / 2, gap * 2, bw)
  })
  return _helipad
}

function asphaltBase(ctx, w, h, random, tint = '#3a3f45') {
  ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h)
  // Aggregate speckle.
  for (let i = 0; i < 9000; i++) {
    const v = 30 + random() * 120
    ctx.fillStyle = `rgba(${v},${v},${v},${0.10 + random() * 0.22})`
    ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2)
  }
  // Tar patches and repair seams.
  for (let i = 0; i < 12; i++) {
    const x = random() * w, y = random() * h
    ctx.fillStyle = `rgba(20,24,28,${0.10 + random() * 0.16})`
    ctx.beginPath()
    ctx.ellipse(x, y, 20 + random() * 70, 12 + random() * 40, random() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  // Hairline cracks.
  for (let i = 0; i < 16; i++) {
    ctx.strokeStyle = `rgba(18,21,24,${0.25 + random() * 0.3})`
    ctx.lineWidth = 0.8 + random() * 1.2
    ctx.beginPath()
    let x = random() * w, y = random() * h
    ctx.moveTo(x, y)
    for (let seg = 0; seg < 5; seg++) {
      x += (random() - 0.5) * 70
      y += (random() - 0.5) * 70
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

let _asphalt
export function asphaltTexture() {
  if (_asphalt) return _asphalt
  _asphalt = makeCanvas(512, 512, (ctx, w, h) => {
    let seed = 0x51a3c7e9
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    asphaltBase(ctx, w, h, random)
  })
  return _asphalt
}

// Avenue surface: one 18 m square tile of asphalt carrying the lane markings.
// u runs along the road, v across it, so a single shared material paints every
// avenue with dashed centre lines and worn edge lines.
let _road
export function roadTexture() {
  if (_road) return _road
  _road = makeCanvas(512, 512, (ctx, w, h) => {
    let seed = 0x7d21ab35
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    asphaltBase(ctx, w, h, random, '#33383e')

    // Polished tyre bands.
    for (const v of [0.27, 0.73]) {
      const grad = ctx.createLinearGradient(0, h * (v - 0.1), 0, h * (v + 0.1))
      grad.addColorStop(0, 'rgba(12,14,17,0)')
      grad.addColorStop(0.5, 'rgba(12,14,17,0.20)')
      grad.addColorStop(1, 'rgba(12,14,17,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, h * (v - 0.1), w, h * 0.2)
    }

    // Worn edge lines (solid, broken up by wear).
    for (const v of [0.075, 0.925]) {
      ctx.fillStyle = 'rgba(226,228,224,0.62)'
      ctx.fillRect(0, h * v - 2, w, 4)
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = `rgba(45,49,54,${random() * 0.5})`
        ctx.fillRect(random() * w, h * v - 2, 2 + random() * 7, 4)
      }
    }

    // Double yellow centre line with dashes (two dashes per 18 m tile).
    for (const v of [0.487, 0.513]) {
      ctx.fillStyle = 'rgba(236,190,60,0.85)'
      ctx.fillRect(0, h * v - 2, w, 4)
    }
    ctx.fillStyle = 'rgba(30,33,37,0.55)'
    for (let d = 0; d < 2; d++) ctx.fillRect(w * (d * 0.5 + 0.34), h * 0.487 - 2, w * 0.16, h * 0.026 + 4)

    // Lane guide dashes between the centre line and the kerb.
    ctx.fillStyle = 'rgba(232,234,230,0.45)'
    for (const v of [0.30, 0.70]) {
      for (let d = 0; d < 2; d++) ctx.fillRect(w * (d * 0.5 + 0.05), h * v - 1.5, w * 0.26, 3)
    }

    // Cracked seam down the middle of the surface.
    ctx.strokeStyle = 'rgba(16,18,21,0.4)'; ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(0, h * 0.5)
    for (let x = 0; x <= w; x += 32) ctx.lineTo(x, h * 0.5 + Math.sin(x * 0.08) * 3)
    ctx.stroke()
  })
  return _road
}

let _iceRoad
export function iceRoadTexture() {
  if (_iceRoad) return _iceRoad
  _iceRoad = makeCanvas(512, 512, (ctx, w, h) => {
    let seed = 0x5a18c3d9
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    // Packed ice base
    ctx.fillStyle = '#8ba8c4'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 4000; i++) {
      const rx = random() * w, ry = random() * h
      ctx.fillStyle = random() > 0.5 ? 'rgba(235,245,255,0.22)' : 'rgba(110,145,178,0.18)'
      ctx.fillRect(rx, ry, 1 + random() * 4, 1 + random() * 4)
    }

    // Packed snow tire tracks
    for (const v of [0.27, 0.73]) {
      const grad = ctx.createLinearGradient(0, h * (v - 0.12), 0, h * (v + 0.12))
      grad.addColorStop(0, 'rgba(240,248,255,0)')
      grad.addColorStop(0.5, 'rgba(245,250,255,0.48)')
      grad.addColorStop(1, 'rgba(240,248,255,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, h * (v - 0.12), w, h * 0.24)
    }

    // Frosted cyan edge boundaries (no yellow!)
    for (const v of [0.075, 0.925]) {
      ctx.fillStyle = 'rgba(186,230,253,0.75)'
      ctx.fillRect(0, h * v - 2, w, 4)
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = `rgba(255,255,255,${random() * 0.6})`
        ctx.fillRect(random() * w, h * v - 3, 2 + random() * 8, 6)
      }
    }

    // Dashed white packed-ice center guide
    ctx.fillStyle = 'rgba(255,255,255,0.72)'
    for (let d = 0; d < 3; d++) {
      ctx.fillRect(w * (d * 0.33 + 0.05), h * 0.5 - 2, w * 0.18, 4)
    }
  })
  return _iceRoad
}

let _magmaRoad
export function magmaRoadTexture() {
  if (_magmaRoad) return _magmaRoad
  _magmaRoad = makeCanvas(512, 512, (ctx, w, h) => {
    let seed = 0x93c8a147
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    // Dark volcanic basalt base
    ctx.fillStyle = '#1c1615'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 4000; i++) {
      const rx = random() * w, ry = random() * h
      ctx.fillStyle = random() > 0.6 ? 'rgba(50,40,38,0.35)' : 'rgba(15,10,10,0.3)'
      ctx.fillRect(rx, ry, 1 + random() * 4, 1 + random() * 4)
    }

    // Glowing magma fissures down the center
    ctx.strokeStyle = '#ff4400'; ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(0, h * 0.5)
    for (let x = 0; x <= w; x += 24) ctx.lineTo(x, h * 0.5 + (random() - 0.5) * 8)
    ctx.stroke()

    ctx.strokeStyle = '#ffaa00'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(0, h * 0.5)
    for (let x = 0; x <= w; x += 24) ctx.lineTo(x, h * 0.5 + (random() - 0.5) * 4)
    ctx.stroke()

    // Glowing ember edges
    for (const v of [0.08, 0.92]) {
      ctx.fillStyle = 'rgba(255,80,0,0.45)'
      ctx.fillRect(0, h * v - 2, w, 4)
    }
  })
  return _magmaRoad
}

let _sidewalk
export function sidewalkTexture() {
  if (_sidewalk) return _sidewalk
  _sidewalk = makeCanvas(256, 256, (ctx, w, h) => {
    let seed = 0x3fa7c1d3
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#9fa5a3'; ctx.fillRect(0, 0, w, h)
    const cells = 4, step = w / cells
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
      const shade = 158 + Math.floor(random() * 22)
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade - 1})`
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4)
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, 2)
      ctx.fillStyle = 'rgba(50,54,52,0.20)'
      ctx.fillRect(x * step + 2, y * step + step - 4, step - 4, 2)
    }
    // Damp patches and chewing gum.
    for (let i = 0; i < 26; i++) {
      const x = random() * w, y = random() * h, r = 6 + random() * 24
      const grad = ctx.createRadialGradient(x, y, 1, x, y, r)
      grad.addColorStop(0, 'rgba(58,62,60,0.13)')
      grad.addColorStop(1, 'rgba(58,62,60,0)')
      ctx.fillStyle = grad
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
  })
  return _sidewalk
}

export function glowSpriteTexture() {
  if (_glow) return _glow
  _glow = makeCanvas(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, 'rgba(255,220,120,0.8)')
    g.addColorStop(1, 'rgba(255,120,0,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  })
  return _glow
}

// Ground cloud sea: one small seamless tile shared by every haze layer.
// Each blob is repeated across the 3x3 neighbourhood so edges wrap with no
// visible seam; 256px is plenty at this scale and costs 1/4 the old 512px tile.
let _cloudSea
function cloudRng() {
  let s = 7319
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
}
export function cloudSeaTexture() {
  if (_cloudSea) return _cloudSea
  const rng = cloudRng()
  _cloudSea = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    for (let i = 0; i < 18; i++) {
      const x = rng() * w, y = rng() * h, r = 26 + rng() * 38
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const cx = x + ox * w, cy = y + oy * h
          const g = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r)
          g.addColorStop(0, 'rgba(255,255,255,0.55)')
          g.addColorStop(0.55, 'rgba(255,255,255,0.22)')
          g.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.fillStyle = g
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
        }
      }
    }
  })
  // Grazing-angle haze needs less than the facade default of 16 to avoid shimmer.
  _cloudSea.anisotropy = 4
  return _cloudSea
}

// Soft atmospheric halo for the sky dome's sun / blood moon. Wider and cooler
// than the gameplay glow sprite, so the horizon gets a directional bloom.
let _skyGlow
export function skyGlowTexture() {
  if (_skyGlow) return _skyGlow
  _skyGlow = makeCanvas(256, 256, (ctx, w, h) => {
    const c = w / 2
    const g = ctx.createRadialGradient(c, c, 0, c, c, c)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.11, 'rgba(255,246,214,0.92)')
    g.addColorStop(0.3, 'rgba(255,206,140,0.4)')
    g.addColorStop(0.62, 'rgba(255,170,110,0.12)')
    g.addColorStop(1, 'rgba(255,150,90,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  })
  return _skyGlow
}

// Dedicated wave height field for the ocean. Colour alone gives a muddy normal;
// this stores overlapping directional swells so the water catches the sun in
// long, coherent bands instead of noise.
let _oceanWaves
export function oceanWaveTexture() {
  if (_oceanWaves) return _oceanWaves
  _oceanWaves = makeCanvas(512, 512, (ctx, w, h) => {
    let seed = 0x2f6b8c13
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 72; i++) {
      const baseY = random() * h
      const amp = 3 + random() * 15
      const bright = random() > 0.42
      ctx.strokeStyle = bright
        ? `rgba(232,232,232,${0.16 + random() * 0.3})`
        : `rgba(38,38,38,${0.12 + random() * 0.24})`
      ctx.lineWidth = 1.5 + random() * 5
      ctx.beginPath()
      for (let x = 0; x <= w; x += 8) {
        const y = baseY + Math.sin(x * 0.018 + i * 1.7) * amp + Math.sin(x * 0.005 + i) * amp * 0.6
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    // Fine chop layered over the swells.
    for (let i = 0; i < 2400; i++) {
      const v = random() > 0.5 ? 255 : 0
      ctx.fillStyle = `rgba(${v},${v},${v},${random() * 0.1})`
      ctx.fillRect(random() * w, random() * h, 1 + random() * 3, 1)
    }
  })
  // The colour map tiles 8×8; the height map used for the baked normals must
  // share that repeat or the waves read 8× coarser than their own highlights.
  _oceanWaves.repeat.copy(oceanTexture().repeat)
  return _oceanWaves
}

// Staggered clay shingles for low-rise houses. Replaces the flat coloured
// gable plane with something that reads as a built roof from the air.
let _roofTiles
export function roofTileTexture() {
  if (_roofTiles) return _roofTiles
  _roofTiles = makeCanvas(512, 512, (ctx, w, h) => {
    let seed = 0x5a17c0de
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    ctx.fillStyle = '#4e352d'; ctx.fillRect(0, 0, w, h)
    const rows = 18, cols = 12
    const rh = h / rows, cw = w / cols
    for (let row = 0; row < rows; row++) {
      const offset = row % 2 ? cw * 0.5 : 0
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + offset
        const y = row * rh
        const v = 78 + Math.floor(random() * 34)
        const g = ctx.createLinearGradient(x, y, x, y + rh)
        g.addColorStop(0, `rgb(${v + 26},${Math.round(v * 0.68) + 16},${Math.round(v * 0.54) + 12})`)
        g.addColorStop(0.72, `rgb(${v},${Math.round(v * 0.58)},${Math.round(v * 0.46)})`)
        g.addColorStop(1, `rgb(${Math.round(v * 0.6)},${Math.round(v * 0.36)},${Math.round(v * 0.3)})`)
        ctx.fillStyle = g
        ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2)
        ctx.fillStyle = 'rgba(255,228,196,0.12)'
        ctx.fillRect(x + 2, y + 2, cw - 4, 2)
      }
    }
    // Moss and weather mottling break up the uniform tile grid.
    for (let i = 0; i < 60; i++) {
      const x = random() * w, y = random() * h, r = 8 + random() * 34
      const g = ctx.createRadialGradient(x, y, 1, x, y, r)
      g.addColorStop(0, `rgba(74,92,58,${0.05 + random() * 0.12})`)
      g.addColorStop(1, 'rgba(74,92,58,0)')
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
  })
  return _roofTiles
}

let _signMaps
export function signMaps() {
  if (_signMaps) return _signMaps
  const S = 256
  const face = document.createElement('canvas')
  const glow = document.createElement('canvas')
  face.width = face.height = S
  glow.width = glow.height = S
  const a = face.getContext('2d')
  const g = glow.getContext('2d')
  let seed = 0x37c2a91f
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  a.fillStyle = '#1d2329'; a.fillRect(0, 0, S, S)
  g.fillStyle = '#000000'; g.fillRect(0, 0, S, S)
  // Illuminated band with a narrow accent stripe.
  const band = a.createLinearGradient(0, 0, 0, S)
  band.addColorStop(0, '#3b4752'); band.addColorStop(0.5, '#25303a'); band.addColorStop(1, '#161d23')
  a.fillStyle = band; a.fillRect(8, 8, S - 16, S - 16)
  a.fillStyle = '#d8a44a'; a.fillRect(8, 8, S - 16, 6)
  a.fillStyle = '#c9d2d8'; a.fillRect(8, S - 18, S - 16, 4)
  // Blocky pseudo-glyphs read as signage from the air without real text.
  const glyphColors = ['#f3d998', '#a8d8ef', '#f0b1a0', '#bfe3c0']
  const ink = glyphColors[Math.floor(random() * glyphColors.length)]
  a.fillStyle = ink; g.fillStyle = ink
  let x = 22
  while (x < S - 34) {
    const gw = 6 + Math.floor(random() * 12)
    if (random() > 0.22) {
      const gh = 26 + Math.floor(random() * 40)
      a.fillRect(x, (S - gh) / 2, gw, gh)
      g.fillRect(x, (S - gh) / 2, gw, gh)
    }
    x += gw + 7 + Math.floor(random() * 8)
  }
  _signMaps = {
    map: textureFromCanvas(face),
    glow: textureFromCanvas(glow),
  }
  return _signMaps
}
