const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.setViewport({ width: 1000, height: 650 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => !!window.__store)
  await p.click('.landing-skip')
  await sleep(600)
  await p.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[0]))
  await sleep(3500)
  const out = await p.evaluate(() => {
    const g = window.__game
    const r = Math.hypot(g.planePos.x, g.planePos.z)
    return {
      radius: Math.round(r),
      grace: g.approachGrace,
      outOfBounds: g.outOfBounds,
      warning: !!document.querySelector('.hud-alert.danger'),
      warningText: document.querySelector('.hud-alert.danger')?.textContent.trim() || null,
    }
  })
  console.log(JSON.stringify({ out, errors }, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
