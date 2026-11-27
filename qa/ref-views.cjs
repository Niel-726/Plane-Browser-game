// QA: dump browser-space rest transform of rig bones + save reference views.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const model = process.argv[2] || 'brown'
const outDir = path.resolve(process.argv[3] || 'qa/ref')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 640, height: 460 })
  await page.goto(`http://localhost:5173/qa-dragon.html?model=${model}&view=side`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => window.__qaGl && window.__qaGl.info.render.calls > 0, { timeout: 300000 })
  await sleep(2500)

  const data = await page.evaluate(() => {
    const scene = window.__qaScene
    let sk = null
    scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o })
    const bones = sk.skeleton.bones
    const rows = bones.map((b) => {
      const e = b.matrixWorld.elements
      const q = b.quaternion
      return {
        name: b.name,
        parent: b.parent ? b.parent.name : '',
        w: [+e[12].toFixed(3), +e[13].toFixed(3), +e[14].toFixed(3)],
        lq: [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4), +q.w.toFixed(4)],
        lt: [+b.position.x.toFixed(3), +b.position.y.toFixed(3), +b.position.z.toFixed(3)],
      }
    })
    // model root world matrix
    let root = sk
    while (root.parent && root.parent.type !== 'Scene') root = root.parent
    const we = root.matrixWorld.elements
    return {
      rows,
      rootName: root.name,
      rootWorld: [+we[12].toFixed(3), +we[13].toFixed(3), +we[14].toFixed(3)],
      rootScale: +root.scale.x.toFixed(4),
    }
  })

  fs.writeFileSync(path.join(outDir, `bones-${model}.json`), JSON.stringify(data, null, 1))

  for (const view of ['side', 'front', 'quarter', 'top']) {
    await page.goto(`http://localhost:5173/qa-dragon.html?model=${model}&view=${view}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await page.waitForFunction(() => window.__qaGl && window.__qaGl.info.render.calls > 0, { timeout: 300000 })
    await sleep(2500)
    await page.screenshot({ path: path.join(outDir, `${model}-${view}.png`) })
    console.log('shot', model, view)
  }
  console.log('bones:', data.rows.length, 'root:', data.rootName, 'scale', data.rootScale)
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
