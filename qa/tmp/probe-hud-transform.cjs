const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'] })
  const p = await b.newPage()
  await p.setViewport({ width: 1920, height: 1080 })
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await p.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await p.evaluate(() => { document.querySelector('.landing-skip')?.click(); window.__store.getState().startMission(window.__MISSIONS[0]) })
  await sleep(3500)
  const out = await p.evaluate(() => {
    const roots = Array.from(document.querySelectorAll('.hud-tactical'))
    return roots.map((el) => {
      const cs = getComputedStyle(el)
      return {
        inline: el.getAttribute('style'),
        transform: cs.transform,
        width: cs.width, height: cs.height,
        rect: el.getBoundingClientRect().toJSON(),
        scaleVar: cs.getPropertyValue('--hud-scale'),
      }
    })
  })
  console.log(JSON.stringify(out, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
