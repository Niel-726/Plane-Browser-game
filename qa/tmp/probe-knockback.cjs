const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.setViewport({ width: 900, height: 600 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await p.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await p.click('.landing-skip')
  await sleep(700)
  await p.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[7]))
  // The GLB rigs are large; give the first dragon time to actually mount so
  // its useFrame loop (and therefore knockback) is running.
  await sleep(22000)
  const setup = await p.evaluate(() => {
    const g = window.__game
    g.spawnTimer = 0
    return { dragons: g.dragons.length, buildings: g.buildings.length, hasCoreGrid: !!g.coreCityGrid }
  })
  await sleep(1500)
  const injected = await p.evaluate(() => {
    const g = window.__game
    const d = g.dragons[0]
    const b = g.buildings.find((x) => !x.rubble && x.blockH > 30 && x.w >= 8)
    if (!d || !b) return { ok: false, d: !!d, b: !!b }
    d.pos.set(b.x + 2, Math.min(b.h * 0.6, b.blockH - 10), b.z)
    if (!d.heading) d.heading = d.pos.clone()
    if (!d.waypoint) d.waypoint = d.pos.clone()
    d.heading.set(0, 0, 1)
    d.waypoint.set(b.x, b.h + 40, b.z)
    d.mode = 'cruise'
    d.modeTimer = 20
    if (!d.knockVel) d.knockVel = d.pos.clone()
    d.knockVel.set(0, 0, 0)
    d.knockCd = 0
    return { ok: true, id: d.id, bx: b.x, bz: b.z, w: b.w, hx: b.w / 2 + 12, blockH: b.blockH }
  })
  const samples = []
  for (let i = 0; i < 10; i++) {
    await sleep(350)
    samples.push(await p.evaluate(() => {
      const g = window.__game
      const d = g.dragons[0]
      const b = g.buildings.find((x) => !x.rubble && x.blockH > 30 && x.w >= 8)
      if (!d || !b || !d.pos || !d.knockVel) return null
      const dx = d.pos.x - b.x, dz = d.pos.z - b.z
      return {
        dist: Math.round(Math.hypot(dx, dz)),
        outside: Math.abs(dx) > b.w / 2 + 12 || Math.abs(dz) > b.w / 2 + 12,
        knock: Math.round(d.knockVel.length()),
      }
    }))
  }
  console.log(JSON.stringify({ setup, injected, samples, errors }, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
