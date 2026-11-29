const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.setViewport({ width: 1400, height: 900 })
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await p.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await p.click('.landing-skip')
  await sleep(700)
  await p.click('button[aria-label="Open settings"]')
  await sleep(300)
  await p.evaluate(() => {
    const tab = Array.from(document.querySelectorAll('.ht-drawer-tabs button')).find((x) => x.textContent.includes('RETICLE'))
    tab.click()
  })
  await sleep(400)

  const options = await p.evaluate(() => {
    const row = Array.from(document.querySelectorAll('.ht-setting')).find((x) => x.textContent.includes('ASSIST STYLE'))
    return { labels: Array.from(row.querySelectorAll('button')).map((x) => x.textContent.trim()), active: row.querySelector('button.active')?.textContent.trim() }
  })
  await p.screenshot({ path: 'qa/tmp/settings-choices.png' })
  const preview = {}
  for (const style of ['brackets', 'dot', 'cross', 'circle']) {
    await p.evaluate((s) => {
      const row = Array.from(document.querySelectorAll('.ht-setting')).find((x) => x.textContent.includes('ASSIST STYLE'))
      const btn = Array.from(row.querySelectorAll('button')).find((x) => x.textContent.trim() === s.toUpperCase())
      btn.click()
    }, style)
    await sleep(120)
    preview[style] = await p.evaluate(() => {
      const el = document.querySelector('.hud-preview-assist')
      const cs = getComputedStyle(el)
      return { cls: el.className, size: `${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`, radius: cs.borderRadius, clip: cs.clipPath.slice(0, 24) }
    })
  }

  // Systems tab: every render-quality choice is visible and directly selectable.
  await p.evaluate(() => {
    const tab = Array.from(document.querySelectorAll('.ht-drawer-tabs button')).find((x) => x.textContent.includes('SYSTEMS'))
    tab.click()
  })
  await sleep(300)
  const quality = await p.evaluate(() => {
    const row = Array.from(document.querySelectorAll('.ht-setting')).find((x) => x.textContent.includes('RENDER QUALITY'))
    const btn = Array.from(row.querySelectorAll('button')).find((x) => x.textContent.trim() === 'HIGH')
    btn.click()
    return { labels: Array.from(row.querySelectorAll('button')).map((x) => x.textContent.trim()), after: window.__store.getState().quality }
  })

  // Pause lab segmented AIM STYLE control.
  await p.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[0]))
  await sleep(2000)
  await p.evaluate(() => window.__store.getState().togglePause())
  await sleep(400)
  const pause = await p.evaluate(() => {
    const row = Array.from(document.querySelectorAll('.hud-lab-row')).find((x) => x.textContent.includes('AIM STYLE'))
    const btns = Array.from(row.querySelectorAll('button'))
    btns.find((x) => x.textContent.trim() === 'DOT').click()
    return { labels: btns.map((x) => x.textContent.trim()), after: window.__store.getState().aimAssistStyle }
  })

  console.log(JSON.stringify({ options, preview, quality, pause, errors }, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
