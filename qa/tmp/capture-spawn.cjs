// Temporary QA: capture the actual opening view without moving the camera.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 6)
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

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 }).catch(() => {})
  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((m) => m.id === id))
  }, missionId)
  await sleep(7000)
  await page.evaluate(() => {
    document.querySelectorAll('main, [role="dialog"]').forEach((el) => { el.style.display = 'none' })
    const canvas = document.querySelector('canvas')
    let node = canvas
    while (node.parentElement && node.parentElement !== document.body) {
      for (const el of Array.from(node.parentElement.children)) {
        if (el !== node && !el.contains(canvas)) el.style.display = 'none'
      }
      node = node.parentElement
    }
  })
  const info = await page.evaluate(() => ({
    plane: window.__game && window.__game.planePos.toArray(),
    camera: window.__r3f && window.__r3f.scene && window.__r3f.camera.position.toArray(),
    phase: window.__store.getState().phase,
  }))
  await page.screenshot({ path: path.join(outDir, `spawn-m${missionId}.png`) })
  console.log('info:', info, 'errors:', errors.slice(0, 3))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
