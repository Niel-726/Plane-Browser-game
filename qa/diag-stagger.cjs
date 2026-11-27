// QA: hit-reaction probe.
// Fires a laser at a dragon and verifies the dragon enters the 'stagger'
// reaction (slow, low-amplitude wing beat) instead of the old fast 'break'
// sprint, and that it resumes its behaviour afterwards.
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
  await sleep(6000)

  const before = await page.evaluate(() => {
    const d = window.__game.dragons[0]
    return d ? { mode: d.mode, hp: d.health, prevMode: d.prevMode } : null
  })
  console.log('before hit:', JSON.stringify(before))

  // Put a laser right on the dragon so the Scene collision path fires.
  const hit = await page.evaluate(() => {
    const g = window.__game
    const d = g.dragons[0]
    if (!d) return { error: 'no dragon' }
    g.lasers.push({
      id: g.nextId++,
      pos: d.pos.clone(),
      vel: { x: 0, y: 0, z: 1, clone() { return this }, normalize() { return this } },
      quat: { x: 0, y: 0, z: 0, w: 1 },
      life: 3.5, maxLife: 3.5, damage: 1,
    })
    return { pushed: true, mode: d.mode }
  })
  console.log('laser pushed:', JSON.stringify(hit))

  await sleep(4000)

  const after = await page.evaluate(() => {
    const g = window.__game
    const d = g.dragons[0]
    return d ? {
      mode: d.mode,
      prevMode: d.prevMode,
      staggerUsed: d.staggerUsed,
      hp: d.health,
      hpDropped: before => before,
    } : null
  })
  console.log('after hit :', JSON.stringify(after))

  // Fire a burst to confirm sustained fire cannot stun-lock the dragon.
  await page.evaluate(() => {
    const g = window.__game
    for (let i = 0; i < 12; i++) {
      const d = g.dragons[0]
      if (!d) break
      g.lasers.push({ id: g.nextId++, pos: d.pos.clone(), vel: { x: 0, y: 0, z: 1, clone() { return this }, normalize() { return this } }, quat: { x: 0, y: 0, z: 0, w: 1 }, life: 3.5, maxLife: 3.5, damage: 1 })
    }
  })
  await sleep(5000)
  const burst = await page.evaluate(() => {
    const d = window.__game.dragons[0]
    return d ? { mode: d.mode, staggerUsed: d.staggerUsed, hp: d.health } : null
  })
  console.log('after burst:', JSON.stringify(burst))

  // Let the stagger expire and confirm the dragon resumes.
  await sleep(9000)
  const resumed = await page.evaluate(() => {
    const d = window.__game.dragons[0]
    return d ? { mode: d.mode, prevMode: d.prevMode, staggerUsed: d.staggerUsed, hp: d.health } : null
  })
  console.log('resumed   :', JSON.stringify(resumed))
  console.log('errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
