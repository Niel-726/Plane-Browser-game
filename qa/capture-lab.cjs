// QA: capture dragon animation frames from the isolated lab page.
// Usage: node qa/capture-lab.cjs [outDir] [model] [frames] [fps]
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const URL_BASE = process.env.QA_LAB_URL || 'http://localhost:5173/qa-dragon.html'
const outDir = path.resolve(process.argv[2] || 'qa/lab')
const model = process.argv[3] || 'brown'
const frames = Number(process.argv[4] || 12)
const fps = Number(process.argv[5] || 8)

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
  await page.setViewport({ width: 900, height: 600 })
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message.slice(0, 300)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })

  const url = `${URL_BASE}?model=${model}`
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 })

  // Wait for the GLB to load and the first frames to render.
  await page.waitForFunction(() => window.__qaGl && window.__qaGl.info.render.calls > 0, { timeout: 300000 })
  console.log('lab ready')
  await sleep(3000)

  const stats = []
  for (let i = 0; i < frames; i++) {
    await page.screenshot({ path: path.join(outDir, `${model}_${String(i).padStart(3, '0')}.png`) })
    const s = await page.evaluate(() => ({
      calls: window.__qaGl.info.render.calls,
      tris: window.__qaGl.info.render.triangles,
      geo: window.__qaGl.info.memory.geometries,
      tex: window.__qaGl.info.memory.textures,
    }))
    stats.push(s)
    await sleep(1000 / fps)
  }

  const hud = await page.evaluate(() => document.getElementById('hud').textContent)
  console.log('HUD:\n' + hud)
  console.log('stats sample:', JSON.stringify(stats[stats.length - 1]))
  console.log('errors:', JSON.stringify(errors.slice(0, 6), null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
