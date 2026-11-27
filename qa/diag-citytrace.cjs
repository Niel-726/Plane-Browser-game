// QA: precise trace of the city health drain - logs every change together
// with the burning building count, so we can see what drains the city.
const puppeteer = require('puppeteer-core')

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

  // Patch setCityHealth so we can see exactly when and why it drops.
  await page.evaluate(() => {
    const st = window.__store
    window.__trace = []
    const orig = st.getState().setCityHealth
    st.setState({ setCityHealth: (v) => {
      const g = window.__game
      const bs = g.buildings || []
      window.__trace.push({
        t: Date.now(),
        health: v,
        burning: bs.filter((b) => b.burning).length,
        rubble: bs.filter((b) => b.rubble).length,
        n: bs.length,
      })
      orig(v)
    } })
  })

  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
  }, missionId)

  await sleep(12000)
  const trace = await page.evaluate(() => ({
    trace: window.__trace.slice(0, 25),
    final: window.__store.getState().cityHealth,
    buildings: (window.__game.buildings || []).length,
    burning: (window.__game.buildings || []).filter((b) => b.burning).length,
    rubble: (window.__game.buildings || []).filter((b) => b.rubble).length,
  }))
  console.log(JSON.stringify(trace, null, 1))
  console.log('errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
