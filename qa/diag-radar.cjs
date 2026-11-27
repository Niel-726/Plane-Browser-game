// QA: verify the radar's city marker points at the real city core.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 15)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 560 })
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  // The dragons are the imported GLB models - wait for them so the probe
  // always measures the real dragon.
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })
  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
  }, missionId)
  await sleep(8000)

  const info = await page.evaluate(() => {
    const g = window.__game
    const marker = document.querySelector('.bg-amber-400')
    const radar = document.querySelector('.bg-slate-950\\/90')
    const title = marker ? marker.getAttribute('title') : null
    // Rebuild the radar maths to compare with the marker position.
    const SIZE = 128, CENTER = SIZE / 2, RADIUS = CENTER - 12, RANGE = 650
    const dx = g.cityCenter.x - g.planePos.x, dz = g.cityCenter.z - g.planePos.z
    const distance = Math.hypot(dx, dz)
    const scale = Math.min(distance, RANGE) / RANGE
    const expected = {
      left: CENTER + (dx / (distance || 1)) * RADIUS * scale,
      top: CENTER + (dz / (distance || 1)) * RADIUS * scale,
    }
    const actual = marker ? { left: parseFloat(marker.style.left) + 6, top: parseFloat(marker.style.top) + 6 } : null
    return {
      cityCenter: { x: Math.round(g.cityCenter.x), z: Math.round(g.cityCenter.z) },
      planePos: { x: Math.round(g.planePos.x), z: Math.round(g.planePos.z) },
      trueDistance: Math.round(distance),
      markerTitle: title,
      expected,
      actual,
      radarLabel: radar ? radar.textContent : null,
    }
  })
  console.log(JSON.stringify(info, null, 1))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
