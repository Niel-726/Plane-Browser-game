const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
  const p = await b.newPage()
  await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
  await p.waitForFunction(() => !!window.__store)
  await p.evaluate(() => document.querySelector('.landing-skip')?.click())
  await sleep(1200)
  await p.evaluate(() => document.querySelector('button[aria-label="Open settings"]').click())
  await sleep(700)
  await p.evaluate(() => Array.from(document.querySelectorAll('.ht-drawer-tabs button')).find((x) => x.textContent.includes('RETICLE')).click())
  await sleep(700)
  await p.evaluate(() => window.__store.getState().setAimAssistStyle('dot'))
  await sleep(700)
  const out = await p.evaluate(() => {
    const e = document.querySelector('.hud-preview-assist')
    const cs = getComputedStyle(e)
    const rules = []
    for (const s of document.styleSheets) {
      let rs
      try { rs = s.cssRules } catch { continue }
      for (const r of rs) if (r.selectorText && r.selectorText.includes('preview-assist')) rules.push(r.cssText)
    }
    const before = { w: cs.width, h: cs.height, inline: e.getAttribute('style') }
    e.style.width = '22px'
    const manual = getComputedStyle(e).width
    return { cls: e.className, matches: e.matches('.hud-preview-assist.assist-dot'), before, manual, radius: cs.borderRadius, rules }
  })
  console.log(JSON.stringify(out, null, 2))
  await b.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
