// Minimal smoke test: load page, log console + errors, check hooks.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const URL = process.env.QA_URL || 'http://localhost:5173'

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 600 })
  page.on('console', (m) => console.log('[console.' + m.type() + ']', m.text().slice(0, 300)))
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)))
  page.on('requestfailed', (r) => console.log('[reqfail]', r.url().slice(0, 160), r.failure()?.errorText))

  console.log('navigating...')
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
  console.log('loaded')
  await new Promise((r) => setTimeout(r, 6000))
  const state = await page.evaluate(() => ({
    hasGame: !!window.__game,
    hasStore: !!window.__store,
    phase: window.__store ? window.__store.getState().phase : null,
    canvas: !!document.querySelector('canvas'),
  }))
  console.log('state:', JSON.stringify(state))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
