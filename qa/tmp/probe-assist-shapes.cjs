const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.setViewport({ width: 1280, height: 800 })
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await p.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await p.click('.landing-skip')
  await sleep(800)
  await p.click('button[aria-label="Open settings"]')
  await sleep(400)
  await p.evaluate(() => Array.from(document.querySelectorAll('.ht-drawer-tabs button')).find((x) => x.textContent.includes('RETICLE')).click())
  await sleep(400)

  const out = {}
  for (const style of ['brackets', 'cross', 'dot', 'circle']) {
    await p.evaluate((s) => window.__store.getState().setAimAssistStyle(s), style)
    await sleep(200)
    out[style] = await p.evaluate(() => {
      const el = document.querySelector('.hud-preview-assist-svg')
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { shapes: el.children.length, d: el.children[0]?.getAttribute('d') || el.children[0]?.tagName, w: Math.round(r.width), h: Math.round(r.height) }
    })
    if (style === 'brackets' || style === 'cross') {
      await p.screenshot({ path: `qa/tmp/assist-${style}.png` })
    }
  }

  // Live ring: force a target in front of the camera and inspect the SVG paths.
  await p.evaluate(() => {
    document.querySelector('.ht-drawer-scrim')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    window.__store.getState().startMission(window.__MISSIONS[0])
  })
  await sleep(2200)
  await p.evaluate(() => {
    const cam = window.__r3f?.camera
    const g = window.__game
    if (!cam || !g) return
    const forward = { x: 0, y: 0, z: -1 }
    g.aimTargetPos = { x: cam.position.x + forward.x * 120, y: cam.position.y + forward.y * 120, z: cam.position.z + forward.z * 120, clone() { return { ...this, project() { return { x: 0, y: 0, z: 0.5 } } } }, distanceTo() { return 120 } }
    g.aimTargetScale = 1
    g.camera = cam
  })
  await p.evaluate(() => window.__store.getState().setAimAssistStyle('brackets'))
  await sleep(600)
  const live = await p.evaluate(() => {
    const el = document.querySelector('.hud-aim-ring svg')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { paths: el.querySelectorAll('path').length, w: Math.round(r.width), h: Math.round(r.height) }
  })
  console.log(JSON.stringify({ out, live, errors }, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
