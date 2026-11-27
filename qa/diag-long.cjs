// QA: long-run mission probe — confirms dragons raid the city, the city takes
// damage, and dragons can be killed (TTK sanity).
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 6)
const seconds = Number(process.argv[3] || 60)
const outDir = path.resolve('qa/diag')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 560 })
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message.slice(0, 300)))

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  // The dragons are the imported GLB models - wait for them so the probe
  // always measures the real dragon.
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })
  await page.evaluate((id) => {
    const st = window.__store.getState()
    const m = window.__MISSIONS.find((x) => x.id === id)
    st.startMission(m)
  }, missionId)
  await page.waitForFunction(() => window.__game.dragons.length > 0, { timeout: 120000 }).catch(() => {})

  const timeline = []
  const steps = Math.ceil(seconds / 10)
  for (let i = 0; i < steps; i++) {
    await sleep(10000)
    const s = await page.evaluate(() => {
      const g = window.__game
      const st = window.__store.getState()
      const bs = g.buildings || []
      return {
        t: Math.round(g.timeElapsed),
        cityHealth: st.cityHealth,
        kills: g.kills,
        spawned: g.spawned,
        alive: g.dragons.length,
        burning: bs.filter((b) => b.burning).length,
        rubble: bs.filter((b) => b.rubble).length,
        modes: g.dragons.map((d) => d.mode).join(','),
        withTarget: g.dragons.filter((d) => d.targetBuilding).length,
        hp: g.dragons.map((d) => `${d.variant}:${Math.round(d.health)}`).join(' '),
      }
    })
    timeline.push(s)
    console.log(JSON.stringify(s))
  }
  await page.screenshot({ path: path.join(outDir, `mission-${missionId}-long.png`) })
  console.log('errors:', JSON.stringify(errors.slice(0, 5)))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
