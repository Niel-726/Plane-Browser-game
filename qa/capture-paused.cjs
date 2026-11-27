// QA: capture the inner city with the game PAUSED (so the chase camera stops
// driving it) from a fixed camera, for objective build-vs-build comparison.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const outDir = path.resolve(process.argv[3] || 'qa/cmp')
const missionId = Number(process.argv[4] || 1)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 600 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.evaluate((id) => {
    try {
      localStorage.setItem('protectCitySave_v1', JSON.stringify({
        version: 1, coins: 99999, xp: 99999, unlocked: id,
        aircraftUnlocked: 5, purchasedAircraft: [0, 1, 2, 3, 4], selectedAircraft: 0,
        upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 }, upgradesByAircraft: {},
        difficulty: 'Veteran', endlessUnlocked: true, career: { kills: 0, sorties: 0, deaths: 0 },
      }))
      localStorage.setItem('dragonDefenseUnlocked', String(id))
    } catch {}
  }, missionId)
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 }).catch(() => {})
  await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
    }
  }, missionId)
  await sleep(22000)

  const views = [
    { name: 'street', pos: [70, 26, 120], look: [0, 18, 0] },
    { name: 'inner', pos: [110, 70, 170], look: [0, 20, 0] },
    { name: 'wide', pos: [250, 200, 320], look: [0, 20, 0] },
  ]
  for (const v of views) {
    // Pause FIRST (Plane.jsx returns early when paused, so the chase camera
    // stops driving the camera), then place the camera in a second tick so
    // React's re-render cannot undo it.
    await page.evaluate(() => { if (window.__store) window.__store.getState().togglePause() })
    await sleep(400)
    await page.evaluate((view) => {
      // Hide the HUD/pause overlay panels (siblings of the canvas wrapper).
      const canvas = document.querySelector('canvas')
      if (canvas) {
        const wrapper = canvas.parentElement
        const appRoot = wrapper.parentElement
        for (const el of Array.from(appRoot.children)) {
          if (el !== wrapper) el.style.display = 'none'
        }
      }
      const cam = window.__game && window.__game.camera
      if (cam) {
        cam.position.set(view.pos[0], view.pos[1], view.pos[2])
        cam.lookAt(view.look[0], view.look[1], view.look[2])
        cam.updateMatrixWorld()
      }
    }, v)
    await sleep(1200)
    await page.screenshot({ path: path.join(outDir, `${path.basename(outDir)}-m${missionId}-${v.name}.png`) })
  }
  console.log(baseUrl, '->', outDir, 'errors:', errors.slice(0, 3))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
