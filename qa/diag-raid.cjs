// QA: verify the full city-attack chain: dragon in raid mode -> reaches the
// staging point -> ignites the building -> building burns -> city health drains.
const puppeteer = require('puppeteer-core')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 6)
const outDir = path.resolve('qa/diag')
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
  await page.waitForFunction(() => window.__game.dragons.length > 0, { timeout: 120000 }).catch(() => {})
  await sleep(12000)

  const before = await page.evaluate(() => {
    const g = window.__game
    const d = g.dragons.find((x) => x.targetBuilding) || g.dragons[0]
    if (!d) return { error: 'no dragon' }
    const b = d.targetBuilding
    // Teleport the dragon onto its raid staging point so the raid resolves
    // within a couple of frames (software rendering is far too slow to fly it).
    if (d.waypoint) d.pos.copy(d.waypoint)
    else if (b) d.pos.set(b.x, b.h + 48, b.z + 30)
    return {
      dragonMode: d.mode,
      target: b ? { id: b.id, x: b.x, z: b.z, h: b.h, burning: b.burning, rubble: b.rubble } : null,
      hasWaypoint: !!d.waypoint,
      cityHealth: window.__store.getState().cityHealth,
    }
  })
  console.log('before:', JSON.stringify(before))

  // Let a few frames run so the raid branch runs.
  await sleep(9000)

  const after = await page.evaluate(() => {
    const g = window.__game
    const bs = g.buildings || []
    const d = g.dragons[0]
    return {
      burning: bs.filter((b) => b.burning).length,
      rubble: bs.filter((b) => b.rubble).length,
      cityHealth: window.__store.getState().cityHealth,
      dragonMode: d ? d.mode : null,
      dragonHasTarget: d ? !!d.targetBuilding : null,
    }
  })
  console.log('after :', JSON.stringify(after))

  // Fast-forward the burn timer so the building collapses and drains the city.
  await page.evaluate(() => {
    for (const b of window.__game.buildings || []) {
      if (b.burning) b.burnTimer = 0.05
    }
  })
  await sleep(6000)

  const settled = await page.evaluate(() => {
    const g = window.__game
    const bs = g.buildings || []
    return {
      burning: bs.filter((b) => b.burning).length,
      rubble: bs.filter((b) => b.rubble).length,
      cityHealth: window.__store.getState().cityHealth,
    }
  })
  console.log('settled:', JSON.stringify(settled))
  console.log('errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
