// QA: run the animation cost bench and print results.
const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)))
  await page.goto('http://localhost:5173/qa-anim-bench.html', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.__benchResults || window.__benchError, { timeout: 600000 })
  const res = await page.evaluate(() => ({ results: window.__benchResults, error: window.__benchError }))
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
