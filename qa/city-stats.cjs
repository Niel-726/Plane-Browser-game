// QA: objective comparison of the rendered inner city between two builds.
// Reads the actual scene graph (building count, heights, colors, shapes) so the
// result does not depend on camera framing.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const missionId = Number(process.argv[3] || 6)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 520 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.evaluate((id) => {
    try {
      localStorage.setItem('protectCitySave_v1', JSON.stringify({
        version: 1, coins: 99999, xp: 99999, unlocked: id,
        aircraftUnlocked: 5, purchasedAircraft: [0, 1, 2, 3, 4], selectedAircraft: 0,
        upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 }, upgradesByAircraft: {},
        difficulty: 'Veteran', endlessUnlocked: true, career: { kills: 0, sorties: 0, deaths: 0 },
      }))
      localStorage.setItem('dragonDefenseUnlocked', String(id))
    } catch {}
  }, missionId)
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 }).catch(() => {})
  await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
    }
  }, missionId)
  await sleep(22000)

  const info = await page.evaluate(() => {
    const g = window.__game
    const bs = g.buildings || []
    const colors = {}
    let minH = Infinity, maxH = -Infinity, sumH = 0
    for (const b of bs) {
      colors[b.color] = (colors[b.color] || 0) + 1
      minH = Math.min(minH, b.h); maxH = Math.max(maxH, b.h); sumH += b.h
    }
    const entries = Object.entries(colors).sort((a, b) => b[1] - a[1])
    return {
      buildings: bs.length,
      far: (g.farBuildings || []).length,
      minH: +minH.toFixed(1), maxH: +maxH.toFixed(1), avgH: +(sumH / Math.max(1, bs.length)).toFixed(1),
      distinctColors: entries.length,
      topColors: entries.slice(0, 8).map(([c, n]) => `${c}x${n}`),
      shapes: bs.reduce((acc, b) => { acc[b.shape] = (acc[b.shape] || 0) + 1; return acc }, {}),
      groundTint: (window.__REGION_CFG && window.__REGION_CFG(6)) || null,
    }
  })
  console.log(baseUrl, JSON.stringify(info, null, 1))
  console.log('errors:', errors.slice(0, 3))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
