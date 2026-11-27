// QA: capture a contact-sheet of dragon animation frames from the lab page.
// Usage: node qa/contact-sheet.cjs [outDir] [model] [view] [frames]
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const outDir = path.resolve(process.argv[2] || 'qa/sheet')
const model = process.argv[3] || 'brown'
const view = process.argv[4] || 'side'
const frames = Number(process.argv[5] || 8)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 520, height: 380 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
  await page.goto(`http://localhost:5173/qa-dragon.html?model=${model}&view=${view}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.__qaGl && window.__qaGl.info.render.calls > 0, { timeout: 300000 })
  await sleep(2500)

  const log = []
  for (let i = 0; i < frames; i++) {
    const t = await page.evaluate(() => window.__qaClock || 0)
    const file = path.join(outDir, `${model}_${view}_${String(i).padStart(2, '0')}.png`)
    await page.screenshot({ path: file })
    // sample the wing tip world height so we can measure the flap numerically
    const s = await page.evaluate(() => {
      const scene = window.__qaScene
      let sk = null
      scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o })
      if (!sk) return null
      const bones = sk.skeleton.bones
      const pick = (re) => bones.find((b) => re.test(b.name))
      const wing = pick(/WingL_Hand|w9_L_067/)
      const pelvis = pick(/Pelvis_03|pelvic_2/)
      const head = pick(/Head_010|head_022/)
      const foot = pick(/R_Foot_062|Oberschenkel_R/)
      const wp = (b) => (b ? [+b.matrixWorld.elements[12].toFixed(3), +b.matrixWorld.elements[13].toFixed(3), +b.matrixWorld.elements[14].toFixed(3)] : null)
      return { wing: wp(wing), pelvis: wp(pelvis), head: wp(head), foot: wp(foot), clock: window.__qaClock || 0 }
    })
    log.push({ i, file, ...s })
    await sleep(120)
  }
  console.log(JSON.stringify(log, null, 1))
  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
