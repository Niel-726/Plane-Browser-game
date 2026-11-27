// QA: capture multi-view animation frames for a model (for visual review).
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const model = process.argv[2] || 'brown'
const outDir = path.resolve(process.argv[3] || 'qa/views')
const views = (process.argv[4] || 'side,front,quarter').split(',')
const frames = Number(process.argv[5] || 4)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 560, height: 400 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 250)))

  for (const view of views) {
    await page.goto(`http://localhost:5173/qa-dragon.html?model=${model}&view=${view}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.waitForFunction(() => window.__qaGl && window.__qaGl.info.render.calls > 0, { timeout: 300000 })
    await sleep(2500)
    for (let i = 0; i < frames; i++) {
      await page.screenshot({ path: path.join(outDir, `${model}-${view}-${i}.png`) })
      await sleep(220)
    }
    console.log('captured', model, view)
  }
  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
