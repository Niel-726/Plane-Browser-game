// QA: capture the isolated city lab for a given base URL + mission + view.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const outDir = path.resolve(process.argv[3] || 'qa/citylab')
const missionId = Number(process.argv[4] || 1)
const views = (process.argv[5] || 'street,inner,wide').split(',')
const quality = process.argv[6] || 'high'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 600 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))

  for (const view of views) {
    await page.goto(`${baseUrl}/qa-city.html?mission=${missionId}&view=${view}&quality=${quality}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.waitForFunction(() => {
      const el = document.getElementById('hud')
      return el && /drawCalls/.test(el.textContent)
    }, { timeout: 300000 })
    await sleep(2500)
    await page.screenshot({ path: path.join(outDir, `${path.basename(outDir)}-m${missionId}-${view}-${quality}.png`) })
    console.log('captured', view)
  }
  console.log('errors:', errors.slice(0, 4))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
