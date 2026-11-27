// QA: how far does the outer skyline reach, and does it stand in the sea?
// The island ground is a square of half-width 700 and the coast (foam ring)
// is a circle at radius 690 - buildings beyond the coast read as floating.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })
  await page.evaluate(() => {
    window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === 7))
  })
  await sleep(6000)

  const info = await page.evaluate(() => {
    const far = window.__game.farBuildings || []
    let maxR = 0, beyondCoast = 0, beyondGround = 0
    for (const b of far) {
      const r = Math.hypot(b.x, b.z)
      maxR = Math.max(maxR, r)
      if (r > 690) beyondCoast++
      if (Math.abs(b.x) > 700 || Math.abs(b.z) > 700) beyondGround++
    }
    return { count: far.length, maxRadius: Math.round(maxR), beyondCoast, beyondGround }
  })
  console.log(JSON.stringify(info))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
