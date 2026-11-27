// QA: sustained-fire stagger probe.
// Confirms that continuous fire makes the dragon flinch repeatedly (visible
// hit reaction) but never stun-locks it - it keeps attacking the city.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 1)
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
  await sleep(4000)

  // Continuously fire at the dragon for a while.
  const fire = setInterval(() => {
    page.evaluate(() => {
      const g = window.__game
      const d = g.dragons[0]
      if (!d) return
      const vel = {
        x: 0, y: 0, z: 1,
        lengthSq: () => 1,
        length: () => 1,
        clone() { return this },
        normalize() { return this },
      }
      g.lasers.push({ id: g.nextId++, pos: d.pos.clone(), vel, quat: { x: 0, y: 0, z: 0, w: 1 }, life: 3.5, maxLife: 3.5, damage: 1 })
    }).catch(() => {})
  }, 200)

  const samples = []
  for (let i = 0; i < 24; i++) {
    await sleep(1500)
    const s = await page.evaluate(() => {
      const d = window.__game.dragons[0]
      return d ? { mode: d.mode, used: +(d.staggerUsed || 0).toFixed(2), hp: Math.round(d.health), hasTarget: !!d.targetBuilding } : null
    })
    if (s) samples.push(s)
  }
  clearInterval(fire)
  const staggerFrames = samples.filter((s) => s.mode === 'stagger').length
  console.log('samples:', JSON.stringify(samples))
  console.log(`stagger ${staggerFrames}/${samples.length} · raid target kept: ${samples.every((s) => s.hasTarget || s.mode !== 'stagger')}`)
  console.log('errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
