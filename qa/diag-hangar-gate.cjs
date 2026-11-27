// QA: hangar asset-gate check — the LAUNCH button must be disabled while the
// dragon GLBs download and enabled once they are parsed.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 600 })
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message.slice(0, 200)))

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })

  const readButtons = () => page.evaluate(() => {
    const st = window.__store.getState()
    return {
      ready: st.dragonAssetsReady,
      progress: Math.round((st.dragonAssetsProgress || 0) * 100),
      error: st.dragonAssetsError,
      buttons: [...document.querySelectorAll('button')].map((b) => ({
        text: (b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 44),
        disabled: b.disabled,
      })).filter((b) => /LAUNCH|LOADING|ENDLESS|Play/i.test(b.text)),
    }
  })

  console.log('during load:', JSON.stringify(await readButtons(), null, 1))
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })
  await sleep(500)
  console.log('when ready :', JSON.stringify(await readButtons(), null, 1))
  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
