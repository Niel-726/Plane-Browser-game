const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.setViewport({ width: 1280, height: 800 })
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => !!window.__store)
  await p.click('.landing-skip')
  await sleep(800)
  await p.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[0]))
  await sleep(2500)
  const setup = await p.evaluate(() => {
    const cam = window.__r3f?.camera
    const g = window.__game
    if (!cam || !g) return { r3f: !!window.__r3f, game: !!g }
    const pos = cam.position.clone()
    pos.z -= 120
    g.aimTargetPos = pos
    g.aimTargetScale = 1
    g.camera = cam
    window.__store.getState().setAimAssistStyle('brackets')
    // Pause so the weapon loop stops clearing the forced target each frame.
    window.__store.getState().togglePause()
    return { cam: cam.position.toArray(), target: pos.toArray() }
  })
  await sleep(900)
  const ring = await p.evaluate(() => {
    const wrap = document.querySelector('.hud-aim-ring')
    const svg = wrap?.querySelector('svg')
    return { wrap: !!wrap, svg: !!svg, paths: svg?.querySelectorAll('path').length, size: svg ? Math.round(svg.getBoundingClientRect().width) : 0 }
  })
  await p.screenshot({ path: 'qa/tmp/live-assist-brackets.png' })
  console.log(JSON.stringify({ setup, ring }, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
