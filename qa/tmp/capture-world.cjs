// QA: high-altitude capture of the full world (island, sea, offshore islands, weather).
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 1)
const outDir = path.resolve('qa/shots/world-atmosphere')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const views = [
  { name: 'full', pos: [0, 1200, 0.01], look: [0, 0, 0], fov: 85 },
  { name: 'oblique', pos: [1500, 900, 1500], look: [0, 0, 0], fov: 75 },
]

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1000, height: 700 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 250)))
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await page.evaluate((id) => {
    const st = window.__store.getState()
    st.setQuality('high')
    st.startMission(window.__MISSIONS.find((x) => x.id === id))
  }, missionId)
  await sleep(12000)
  for (const v of views) {
    await page.evaluate((view) => {
      const g = window.__game
      const cam = g.camera
      if (!cam) return
      // Drop fog for this diagnostic so the offshore islands are inspectable.
      if (g.scene && view.name === 'full') g.scene.fog = null
      cam.position.set(...view.pos)
      cam.lookAt(...view.look)
      if (view.fov) { cam.fov = view.fov; cam.updateProjectionMatrix() }
      cam.updateMatrixWorld()
      g.planePos.set(view.pos[0], view.pos[1], view.pos[2])
    }, v)
    await sleep(1200)
    await page.screenshot({ path: path.join(outDir, `world-m${missionId}-${v.name}.png`) })
    console.log('captured', v.name)
  }
  console.log('errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
