// Temporary QA: sample dragon positions and count any that are inside a
// building footprint below its roof (the visual symptom we want gone).
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 8)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 560 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((m) => m.id === id))
  }, missionId)
  await sleep(25000)

  const samples = []
  for (let i = 0; i < 12; i++) {
    const s = await page.evaluate(() => {
      const g = window.__game
      // Software-rendered QA runs at a low frame rate; force the spawn timer so
      // we actually get a swarm to sample instead of one dragon.
      g.spawnTimer = 0
      const check = (grid) => {
        let hits = 0
        for (const d of g.dragons) {
          const p = d.pos
          const key = `${Math.floor(p.x / grid.cell)},${Math.floor(p.z / grid.cell)}`
          const bucket = grid.get(key) || []
          for (const t of bucket) {
            if (p.y >= t.top) continue
            if (Math.abs(p.x - t.x) < t.hx - 12 && Math.abs(p.z - t.z) < t.hz - 12) { hits++; break }
          }
        }
        return hits
      }
      return {
        dragons: g.dragons.length,
        far: check(g.farCityGrid),
        core: check(g.coreCityGrid),
        modes: g.dragons.reduce((m, d) => { m[d.mode] = (m[d.mode] || 0) + 1; return m }, {}),
      }
    })
    samples.push(s)
    await sleep(2500)
  }
  console.log(JSON.stringify({ missionId, samples, errors: errors.slice(0, 3) }, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
