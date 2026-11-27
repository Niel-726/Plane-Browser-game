// QA: watch the city health drain and the burning/rubble bookkeeping over
// time, to confirm the city-attack chain still works with the new map layout.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 3)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
  }, missionId)
  await sleep(3000)

  // Instrument the building list so we can see when it is replaced.
  await page.evaluate(() => {
    const g = window.__game
    window.__watch = { replaced: 0, lastLen: 0 }
    const orig = g.buildings
    Object.defineProperty(g, 'buildings', {
      configurable: true,
      get() { return orig },
      set(v) {
        window.__watch.replaced++
        window.__watch.lastLen = (v || []).length
        orig.splice(0, orig.length, ...(v || []))
      },
    })
  })

  for (let i = 0; i < 8; i++) {
    await sleep(5000)
    const s = await page.evaluate(() => {
      const g = window.__game
      const bs = g.buildings || []
      const st = window.__store.getState()
      return {
        cityHealth: st.cityHealth,
        burning: bs.filter((b) => b.burning).length,
        rubble: bs.filter((b) => b.rubble).length,
        buildingsReplaced: window.__watch.replaced,
        dragons: g.dragons.length,
        modes: g.dragons.map((d) => d.mode).join(','),
        spawned: g.spawned,
        frameMs: Math.round(g.frameMs),
      }
    })
    console.log(JSON.stringify(s))
  }
  console.log('errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
