// QA harness: launches the game, starts a mission, and captures dragon animation frames.
// Usage: node qa/capture-dragon.cjs [outDir] [seconds]
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const URL = process.env.QA_URL || 'http://localhost:5173'
const outDir = path.resolve(process.argv[2] || 'qa/out')
const seconds = Number(process.argv[3] || 5)
const fps = 8

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    protocolTimeout: 600000,
    args: [
      '--no-sandbox',
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--disable-dev-shm-usage',
      '--js-flags=--max-old-space-size=4096',
    ],
  })

  const page = await browser.newPage()
  await page.setViewport({ width: 960, height: 600 })
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })

  // Start mission 1
  await page.evaluate(() => {
    const st = window.__store.getState()
    st.startMission({ ...st.currentMission, id: 1, name: 'QA Mission', desc: '', dragonCount: 3, dragonHealth: 3, dragonSpeed: 22, cityHealth: 100, endless: false, timeLimit: 0, dragonVariants: [] })
  })

  // Wait for the dragon to spawn AND its GLB to be ready
  console.log('waiting for dragon spawn...')
  await page.waitForFunction(() => window.__game.dragons.length > 0, { timeout: 120000 })
  console.log('dragon spawned, waiting for model load...')
  await sleep(20000)

  const diag = await page.evaluate(() => {
    const g = window.__game
    const d = g.dragons[0]
    if (!d) return { error: 'no dragon' }
    d.speed = 0
    window.__targetDragonId = d.id
    return { id: d.id, variant: d.variant, mode: d.mode, pos: d.pos.toArray(), spawned: g.spawned, frameMs: g.frameMs }
  })
  console.log('diag:', JSON.stringify(diag))

  const total = Math.ceil(seconds * fps)
  for (let i = 0; i < total; i++) {
    await page.evaluate(() => {
      const g = window.__game
      const d = g.dragons.find((x) => x.id === window.__targetDragonId) || g.dragons[0]
      if (!d) return
      const cam = g.camera
      if (!cam) return
      const h = d.heading || { x: 0, y: 0, z: -1 }
      cam.position.set(d.pos.x - h.x * 24 + 5, d.pos.y + 8, d.pos.z - h.z * 24)
      cam.lookAt(d.pos.x, d.pos.y + 1.5, d.pos.z)
      cam.updateMatrixWorld()
    })
    await page.screenshot({ path: path.join(outDir, `frame_${String(i).padStart(3, '0')}.png`) })
    await sleep(1000 / fps)
  }

  const final = await page.evaluate(() => {
    const g = window.__game
    return { timeElapsed: g.timeElapsed, frameMs: g.frameMs, dragons: g.dragons.length }
  })
  console.log(JSON.stringify({ frames: total, final, errors: errors.slice(0, 8) }, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
