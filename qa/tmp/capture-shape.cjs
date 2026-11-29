// Temporary QA: frame the first core building of a given shape.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const missionId = Number(process.argv[3] || 9)
const shape = Number(process.argv[4] || 12)
const outDir = path.resolve('qa/tmp')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1000, height: 680 })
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

  const info = await page.evaluate((targetShape) => {
    document.querySelectorAll('main, [role="dialog"]').forEach((el) => { el.style.display = 'none' })
    const canvas = document.querySelector('canvas')
    let node = canvas
    while (node.parentElement && node.parentElement !== document.body) {
      for (const el of Array.from(node.parentElement.children)) {
        if (el !== node && !el.contains(canvas)) el.style.display = 'none'
      }
      node = node.parentElement
    }
    const g = window.__game
    const list = (g && g.buildings) || []
    const b = list.find((x) => x.shape === targetShape)
    if (!b) return { found: false, shapes: [...new Set(list.map((x) => x.shape))] }
    const cam = g.camera
    const dist = Math.max(b.w * 3.2, b.h * 0.85, 26)
    cam.position.set(b.x + dist * 0.8, b.h * 1.1 + 14, b.z + dist)
    cam.lookAt(b.x, b.h * 0.45, b.z)
    cam.updateMatrixWorld()
    return { found: true, shape: b.shape, x: b.x, z: b.z, h: b.h, w: b.w, blockH: b.blockH }
  }, shape)

  await sleep(1400)
  await page.screenshot({ path: path.join(outDir, `shape-${shape}-m${missionId}.png`) })
  console.log('info:', info, 'errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
