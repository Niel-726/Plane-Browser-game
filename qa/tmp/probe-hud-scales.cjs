// Temporary QA: HUD fits a range of monitor resolutions and the scale setting works.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const outDir = path.resolve('qa/tmp')
const VIEWPORTS = [
  { w: 800, h: 600 }, { w: 1024, h: 768 }, { w: 1280, h: 720 },
  { w: 1920, h: 1080 }, { w: 2560, h: 1440 }, { w: 2560, h: 1080 },
]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await page.evaluate(() => {
    localStorage.setItem('ddHudScale', 'auto')
    window.__store.setState({ hudScale: 'auto' })
    // Skip the landing splash; launch gating is unaffected.
    document.querySelector('.landing-skip')?.click()
  })
  await sleep(900)
  await page.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[0]))
  await sleep(1800)

  const results = []
  for (const v of VIEWPORTS) {
    await page.setViewport({ width: v.w, height: v.h })
    // Headless software rendering is slow; wait for React's resize render to
    // actually land before sampling the scaled HUD boxes.
    await page.waitForFunction(({ w, h }) => {
      const el = document.querySelector('.hud-tactical')
      if (!el) return false
      const expected = Math.round(Math.min(
        Math.min(1.35, Math.max(0.75, h / 1080)),
        Math.min(1.3, Math.max(0.8, w / 1600)),
      ) * 100) / 100
      return el.style.getPropertyValue('--hud-scale') === String(expected)
    }, { timeout: 20000 }, v)
    await sleep(250)
    const r = await page.evaluate(() => {
      const box = (sel) => {
        const el = document.querySelector(sel)
        if (!el) return null
        const b = el.getBoundingClientRect()
        return { x: Math.round(b.x), y: Math.round(b.y), r: Math.round(b.right), b: Math.round(b.bottom) }
      }
      const root = document.querySelector('.hud-tactical')
      return {
        vw: window.innerWidth, vh: window.innerHeight,
        scale: root && getComputedStyle(root).getPropertyValue('--hud-scale').trim(),
        topLeft: box('.hud-top-left'), radar: box('.hud-radar'), analyst: box('.hud-analyst'),
      }
    })
    const overflow = [r.topLeft, r.radar, r.analyst].filter(Boolean).some((b) => b.x < 0 || b.y < 0 || b.r > r.vw + 1 || b.b > r.vh + 1)
    results.push({ ...r, overflow })
    if (v.w === 1280 || v.w === 2560) {
      await page.screenshot({ path: path.join(outDir, `hud-${v.w}x${v.h}.png`) })
    }
  }

  // Setting override: verify transform and reticle coordinate space update.
  const setting = await page.evaluate(() => {
    const root = document.querySelector('.hud-tactical')
    const before = getComputedStyle(root).transform
    window.__store.getState().setHudScale(1.25)
    return { before, saved: localStorage.getItem('ddHudScale') }
  })
  await page.waitForFunction(() => {
    const el = document.querySelector('.hud-tactical')
    return el && getComputedStyle(el).transform.startsWith('matrix(1.25')
  }, { timeout: 20000 })
  const after = await page.evaluate(() => ({
    scale: document.querySelector('.hud-tactical').style.getPropertyValue('--hud-scale'),
    transform: getComputedStyle(document.querySelector('.hud-tactical')).transform,
    value: window.__store.getState().hudScale,
  }))
  await page.evaluate(() => window.__store.getState().setHudScale('auto'))
  console.log(JSON.stringify({ results, setting, after, errors: errors.slice(0, 3) }, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
