// Temporary QA: landing splash -> hangar -> pause -> restart.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const outDir = path.resolve('qa/tmp')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 820 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await sleep(1200)

  const splash = await page.evaluate(() => ({
    visible: !!document.querySelector('.landing'),
    title: document.querySelector('.landing-title')?.textContent,
    status: document.querySelector('.landing-status')?.textContent,
    disabled: document.querySelector('.landing-enter')?.disabled,
  }))
  await page.screenshot({ path: path.join(outDir, 'landing.png') })

  await page.waitForFunction(() => {
    const b = document.querySelector('.landing-enter')
    return b && !b.disabled
  }, { timeout: 180000 })
  await page.click('.landing-enter')
  await sleep(900)
  const afterEnter = await page.evaluate(() => ({
    landing: !!document.querySelector('.landing'),
    hangar: !!document.querySelector('.hangar-tactical'),
    phase: window.__store.getState().phase,
  }))
  await page.screenshot({ path: path.join(outDir, 'landing-hangar.png') })

  await page.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[0]))
  await sleep(3500)
  await page.evaluate(() => window.__store.getState().togglePause())
  await sleep(500)
  const before = await page.evaluate(() => ({
    runId: window.__store.getState().runId,
    paused: window.__store.getState().paused,
    buttons: Array.from(document.querySelectorAll('.hud-pause-actions button')).map((b) => b.textContent.trim()),
  }))
  await page.screenshot({ path: path.join(outDir, 'pause-restart.png') })
  await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('.hud-pause-actions button')).find((x) => x.textContent.includes('RESTART'))
    b.click()
  })
  await sleep(700)
  const after = await page.evaluate(() => ({
    runId: window.__store.getState().runId,
    paused: window.__store.getState().paused,
    phase: window.__store.getState().phase,
    cityHealth: window.__store.getState().cityHealth,
  }))
  console.log(JSON.stringify({ splash, afterEnter, before, after, errors: errors.slice(0, 3) }, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
