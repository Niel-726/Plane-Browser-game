// QA: in-game perf probe. Starts a mission, spawns dragons, and measures
// frame time + renderer info over a window. Used to compare animation costs.
//
// Usage: node qa/perf-probe.cjs [label] [seconds] [dragons]
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const label = process.argv[2] || 'run'
const seconds = Number(process.argv[3] || 6)
const wantDragons = Number(process.argv[4] || 6)
const outDir = path.resolve('qa/perf')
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
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 250)))

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })

  await page.evaluate(() => {
    const st = window.__store.getState()
    st.startMission({ id: 1, name: 'Perf QA', desc: '', dragonCount: 20, dragonHealth: 3, dragonSpeed: 22, cityHealth: 100, endless: false, timeLimit: 0 })
  })
  await page.waitForFunction(() => window.__game.dragons.length > 0, { timeout: 120000 })

  // Force a known number of dragons for a repeatable measurement.
  await page.evaluate((n) => {
    const g = window.__game
    // Let the game spawn naturally, then top up to n by cloning the spawn.
    g.__perfTarget = n
  }, wantDragons)

  // Wait for the GLB to load and dragons to be alive.
  await sleep(25000)

  const before = await page.evaluate(() => {
    const g = window.__game
    const gl = window.__r3f && window.__r3f.gl
    return { dragons: g.dragons.length, spawned: g.spawned, frameMs: g.frameMs, calls: gl ? gl.info.render.calls : null, tris: gl ? gl.info.render.triangles : null }
  })

  // Measure rAF frame times over the window (independent of the game's own counter).
  const perf = await page.evaluate(async (secs) => {
    const times = []
    let last = performance.now()
    await new Promise((resolve) => {
      const t0 = last
      const tick = () => {
        const now = performance.now()
        times.push(now - last)
        last = now
        if (now - t0 < secs * 1000) requestAnimationFrame(tick)
        else resolve()
      }
      requestAnimationFrame(tick)
    })
    times.sort((a, b) => a - b)
    const avg = times.reduce((a, b) => a + b, 0) / times.length
    const gl = window.__r3f && window.__r3f.gl
    return {
      frames: times.length,
      avgMs: +avg.toFixed(2),
      medianMs: +times[Math.floor(times.length / 2)].toFixed(2),
      p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
      fps: +(1000 / avg).toFixed(1),
      calls: gl ? gl.info.render.calls : null,
      tris: gl ? gl.info.render.triangles : null,
      geometries: gl ? gl.info.memory.geometries : null,
      textures: gl ? gl.info.memory.textures : null,
    }
  }, seconds)

  await page.screenshot({ path: path.join(outDir, `${label}.png`) })
  console.log(label, JSON.stringify({ before, perf }, null, 1))
  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
