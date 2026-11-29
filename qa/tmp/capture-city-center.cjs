// Temporary QA: frame the mission's actual city centre while paused.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const missionId = Number(process.argv[3] || 6)
const outDir = path.resolve('qa/tmp')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1100, height: 720 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 }).catch(() => {})
  await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
    }
  }, missionId)
  await sleep(20000)
  await page.evaluate(() => { if (window.__store) window.__store.getState().togglePause() })
  await sleep(500)

  const views = [
    { name: 'wide', offset: [190, 150, 250], look: [0, 30, 0] },
    { name: 'mid', offset: [95, 70, 135], look: [0, 22, 0] },
    { name: 'street', offset: [45, 24, 70], look: [0, 16, 0] },
  ]
  for (const v of views) {
    await page.evaluate((view) => {
      const canvas = document.querySelector('canvas')
      if (canvas) {
        // HUD is rendered as a <main> sibling of the R3F container, which itself
        // wraps the canvas. Hide every HUD/overlay surface but keep the canvas.
        document.querySelectorAll('main, [role="dialog"]').forEach((el) => { el.style.display = 'none' })
        let node = canvas
        while (node.parentElement && node.parentElement !== document.body) {
          for (const el of Array.from(node.parentElement.children)) {
            if (el !== node && !el.contains(canvas)) el.style.display = 'none'
          }
          node = node.parentElement
        }
      }
      const g = window.__game
      const c = g && g.cityCenter
      const cam = g && g.camera
      if (!c || !cam) return
      cam.position.set(c.x + view.offset[0], view.offset[1], c.z + view.offset[2])
      cam.lookAt(c.x + view.look[0], view.look[1], c.z + view.look[2])
      cam.updateMatrixWorld()
    }, v)
    await sleep(1200)
    await page.screenshot({ path: path.join(outDir, `center-m${missionId}-${v.name}.png`) })
  }
  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
