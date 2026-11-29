const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
  await p.setViewport({ width: 1280, height: 800 })
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => !!window.__store)
  await p.click('.landing-skip')
  await sleep(800)
  await p.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[0]))
  await sleep(2500)
  const results = []
  for (const v of [{ w: 800, h: 600 }, { w: 1920, h: 1080 }, { w: 2560, h: 1440 }]) {
    await p.setViewport({ width: v.w, height: v.h })
    await sleep(900)
    const out = await p.evaluate(async () => {
      const cam = window.__r3f?.camera
      const g = window.__game
      if (!cam || !g) return null
      const target = cam.position.clone(); target.z -= 120
      g.aimTargetPos = target; g.aimTargetScale = 1; g.camera = cam
      window.__store.getState().setAimAssistStyle('brackets')
      if (!window.__store.getState().paused) window.__store.getState().togglePause()
      await new Promise((r) => setTimeout(r, 400))
      const svg = document.querySelector('.hud-aim-ring svg')
      const r = svg?.getBoundingClientRect()
      const hudScale = document.querySelector('.hud-tactical')?.style.getPropertyValue('--hud-scale')
      window.__store.getState().togglePause()
      return { scale: hudScale, px: r ? Math.round(r.width) : 0, paths: svg?.querySelectorAll('path').length }
    })
    results.push({ viewport: v, ...out })
  }
  console.log(JSON.stringify(results, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
