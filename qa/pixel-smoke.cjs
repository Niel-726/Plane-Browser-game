// Smoke test for the pixel-art presentation layer.
// Starts against an already-running dev server (npm run dev).
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 960, height: 600 })
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 400)))
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push('console: ' + m.text().slice(0, 400)) })
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(`http ${r.status()}: ${r.url().slice(0, 200)}`) })

  await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded', timeout: 90000 })
  const forcedQuality = process.argv[2]
  if (forcedQuality) await page.evaluate((q) => window.__store.getState().setQuality(q), forcedQuality)
  await page.waitForFunction(() => window.__r3f?.gl && window.__r3f.gl.info.render.calls > 0, { timeout: 180000 })
  await sleep(3000)

  const read = () => page.evaluate(() => ({
    pixelArt: window.__store.getState().pixelArt,
    pixelSize: window.__store.getState().pixelSize,
    quality: window.__store.getState().quality,
    dpr: window.__r3f.gl.getPixelRatio(),
    calls: window.__r3f.gl.info.render.calls,
    triangles: window.__r3f.gl.info.render.triangles,
  }))

  const states = { default: await read() }
  await page.screenshot({ path: path.resolve('qa/pixel-smoke-on.png') })

  // Exercise every pixel size and the OFF toggle; shader compilation errors
  // show up in the captured console output.
  for (const size of [1, 3, 2]) {
    await page.evaluate((n) => window.__store.getState().setPixelSize(n), size)
    await sleep(700)
    states['size' + size] = await read()
  }
  await page.evaluate(() => window.__store.getState().setPixelArt(false))
  await sleep(1200)
  states.off = await read()
  await page.screenshot({ path: path.resolve('qa/pixel-smoke-off.png') })

  await page.evaluate(() => window.__store.getState().setPixelArt(true))
  await sleep(1200)
  states.backOn = await read()

  // Launch a real mission so the pixelation is visible over the 3D scene.
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('LAUNCH SORTIE'))
    btn?.click()
  })
  await page.waitForFunction(() => window.__store.getState().phase === 'playing', { timeout: 180000 })
  await page.evaluate(() => window.__store.getState().dismissTutorial())
  await sleep(8000)
  states.playing = await read()
  await page.screenshot({ path: path.resolve('qa/pixel-smoke-game.png') })

  console.log(JSON.stringify({ states, errors }, null, 2))
  await browser.close()
  if (errors.length) process.exitCode = 1
})().catch((e) => { console.error(e); process.exitCode = 1 })
