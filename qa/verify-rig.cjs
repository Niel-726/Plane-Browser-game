// QA: verify the flight rig resolves bones + measure FPS + capture frames.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const model = process.argv[2] || 'brown'
const outDir = path.resolve(process.argv[3] || 'qa/rig')
const frames = Number(process.argv[4] || 10)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 640, height: 460 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })

  await page.goto(`http://localhost:5173/qa-dragon.html?model=${model}&view=side`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.__qaGl && window.__qaGl.info.render.calls > 0, { timeout: 300000 })
  await sleep(2000)

  const log = []
  for (let i = 0; i < frames; i++) {
    const s = await page.evaluate((modelKind) => {
      const scene = window.__qaScene
      let sk = null
      scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o })
      if (!sk) return null
      const bones = sk.skeleton.bones
      const pick = (re) => bones.find((b) => re.test(b.name))
      const wing = pick(modelKind === 'brown' ? /WingL_Hand/ : /w9_L_end|w_C_L_057/)
      const pelvis = pick(/Pelvis_03|pelvic_2/)
      const head = pick(/Head_010|head_022/)
      const wp = (b) => (b ? [+b.matrixWorld.elements[12].toFixed(3), +b.matrixWorld.elements[13].toFixed(3), +b.matrixWorld.elements[14].toFixed(3)] : null)
      return {
        clock: +(window.__qaClock || 0).toFixed(3),
        wing: wp(wing), pelvis: wp(pelvis), head: wp(head),
        calls: window.__qaGl.info.render.calls, tris: window.__qaGl.info.render.triangles,
      }
    }, model)
    await page.screenshot({ path: path.join(outDir, `${model}_${String(i).padStart(2, '0')}.png`) })
    log.push(s)
    await sleep(110)
  }

  // Measure FPS over a fixed window
  const fps = await page.evaluate(async () => {
    let frames = 0
    const t0 = performance.now()
    await new Promise((resolve) => {
      const tick = () => {
        frames++
        if (performance.now() - t0 < 3000) requestAnimationFrame(tick)
        else resolve()
      }
      requestAnimationFrame(tick)
    })
    return +(frames / ((performance.now() - t0) / 1000)).toFixed(1)
  })

  // Verify the rig actually rotated wing bones (quaternion changed from bind)
  const rigInfo = await page.evaluate(() => window.__qaRig || null)

  console.log('frames:', log.length, 'fps(swiftshader):', fps)
  console.log('wing tip track:')
  for (const l of log) console.log('  ', l.clock, JSON.stringify(l.wing))
  console.log('rig:', JSON.stringify(rigInfo))
  console.log('errors:', errors.slice(0, 6))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
