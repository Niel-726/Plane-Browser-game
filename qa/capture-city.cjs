// QA: capture the inner city (destructible core) from a few angles.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 6)
// Optional tier override so the low-quality city can be captured too.
const quality = process.argv[3] || 'auto'
const outDir = path.resolve('qa/city')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 600 })
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 250)))

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await page.evaluate((id, q) => {
    const st = window.__store.getState()
    if (q !== 'auto') st.setQuality(q)
    st.startMission(window.__MISSIONS.find((x) => x.id === id))
  }, missionId, quality)
  await sleep(20000)

  const views = [
    { name: 'overview', pos: [260, 210, 330], look: [0, 30, 0] },
    { name: 'inner-low', pos: [70, 60, 150], look: [0, 25, 0] },
    { name: 'inner-close', pos: [30, 35, 70], look: [0, 20, 0] },
    { name: 'topdown', pos: [0.01, 320, 0.01], look: [0, 0, 0] },
  ]

  for (const v of views) {
    await page.evaluate((view) => {
      const g = window.__game
      const cam = g.camera
      if (!cam) return
      cam.position.set(...view.pos)
      cam.lookAt(...view.look)
      cam.updateMatrixWorld()
      // Freeze the plane so the chase cam does not fight the override.
      g.planePos.set(view.pos[0], view.pos[1], view.pos[2])
    }, v)
    await sleep(900)
    await page.screenshot({ path: path.join(outDir, `m${missionId}-${v.name}.png`) })
    console.log('captured', v.name)
  }
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
