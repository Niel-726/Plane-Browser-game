// QA: map-placement probe.
// Verifies that every mission puts the city on a different side of the island,
// that the outer skyline layout differs per mission, and that the player
// spawns on the approach side facing the city.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const missions = (process.argv[2] || '1,2,3,6,9,15').split(',').map(Number)

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 520 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  // The dragons are the imported GLB models - wait for them so the probe
  // always measures the real dragon.
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })

  for (const id of missions) {
    await page.evaluate((mid) => {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === mid))
    }, id)
    await sleep(9000)

    const info = await page.evaluate(() => {
      const g = window.__game
      const bs = g.buildings || []
      const far = g.farBuildings || []
      // Outer skyline fingerprint: quadrant histogram + mean bearing of the
      // tallest towers + average block spacing.
      const quads = [0, 0, 0, 0]
      let tallest = null
      for (const b of far) {
        const q = (b.x >= 0 ? 1 : 0) + (b.z >= 0 ? 2 : 0)
        quads[q]++
        if (!tallest || b.h > tallest.h) tallest = b
      }
      const bearings = far.map((b) => Math.atan2(b.x, b.z))
      const meanBearing = Math.atan2(
        bearings.reduce((s, a) => s + Math.sin(a), 0),
        bearings.reduce((s, a) => s + Math.cos(a), 0),
      )
      return {
        cityCentre: { x: Math.round(g.cityCenter.x), z: Math.round(g.cityCenter.z) },
        cityBearingDeg: Math.round(Math.atan2(g.cityCenter.x, g.cityCenter.z) * 180 / Math.PI),
        coreBuildings: bs.length,
        coreCentroid: bs.length ? {
          x: Math.round(bs.reduce((s, b) => s + b.x, 0) / bs.length),
          z: Math.round(bs.reduce((s, b) => s + b.z, 0) / bs.length),
        } : null,
        farBuildings: far.length,
        farQuadrants: quads,
        farMeanBearingDeg: Math.round(meanBearing * 180 / Math.PI),
        farTallest: tallest ? { x: Math.round(tallest.x), z: Math.round(tallest.z), h: Math.round(tallest.h) } : null,
        planePos: { x: Math.round(g.planePos.x), z: Math.round(g.planePos.z), y: Math.round(g.planePos.y) },
        planeHeadingDeg: Math.round(Math.atan2(g.forward.x, -g.forward.z) * 180 / Math.PI),
        distPlaneToCity: Math.round(Math.hypot(g.planePos.x - g.cityCenter.x, g.planePos.z - g.cityCenter.z)),
      }
    })
    console.log(`M${id}:`, JSON.stringify(info))
  }

  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
