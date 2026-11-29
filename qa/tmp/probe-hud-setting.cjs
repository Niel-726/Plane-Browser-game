const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.setViewport({ width: 1366, height: 768 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await p.waitForFunction(() => !!window.__store, { timeout: 30000 })
  const landing = await p.evaluate(() => ({
    skip: !!document.querySelector('.landing-skip'),
    busy: document.querySelector('.landing').getAttribute('aria-busy'),
    progress: document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuetext'),
  }))
  await p.click('.landing-skip')
  await sleep(800)
  await p.click('button[aria-label="Open settings"]')
  await sleep(500)
  const settings = await p.evaluate(() => {
    const row = Array.from(document.querySelectorAll('.ht-setting')).find((x) => x.textContent.includes('HUD SCALE'))
    const btn = row?.querySelector('button')
    return { found: !!row, value: btn?.textContent.trim(), before: window.__store.getState().hudScale }
  })
  await p.evaluate(() => {
    const row = Array.from(document.querySelectorAll('.ht-setting')).find((x) => x.textContent.includes('HUD SCALE'))
    row.querySelector('button').click()
  })
  await sleep(300)
  const after = await p.evaluate(() => ({
    value: window.__store.getState().hudScale,
    saved: localStorage.getItem('ddHudScale'),
    label: Array.from(document.querySelectorAll('.ht-setting')).find((x) => x.textContent.includes('HUD SCALE'))?.querySelector('button')?.textContent.trim(),
  }))
  console.log(JSON.stringify({ landing, settings, after, errors }, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
