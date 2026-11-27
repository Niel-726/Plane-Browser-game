// Diagnostic: read live skeleton bone roles + world orientation from the QA lab.
const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

const model = process.argv[2] || 'brown'

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
  })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)))
  await page.goto(`http://localhost:5173/qa-dragon.html?model=${model}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await new Promise((r) => setTimeout(r, 30000))

  const info = await page.evaluate(() => {
    const scene = window.__qaScene
    let skinned = null
    scene.traverse((o) => { if (o.isSkinnedMesh && !skinned) skinned = o })
    if (!skinned) return { error: 'no skinned mesh' }
    const bones = skinned.skeleton.bones
    const names = bones.map((b) => b.name)
    const wp = (b) => { const v = new (window.__qaScene.constructor.prototype.constructor ? Object : Object)(); return null }
    // world positions via matrixWorld
    const v = skinned.parent ? null : null
    const out = []
    for (const b of bones) {
      const p = { x: 0, y: 0, z: 0 }
      const e = b.matrixWorld.elements
      out.push({ name: b.name, x: +e[12].toFixed(1), y: +e[13].toFixed(1), z: +e[14].toFixed(1) })
    }
    // group the primitive's root transform
    let root = skinned
    while (root.parent) root = root.parent
    return {
      boneCount: bones.length,
      bones: out,
      rootType: root.type,
      rootChildren: root.children.map((c) => c.type + ':' + (c.name || '')),
    }
  })

  // print compactly
  console.log('boneCount', info.boneCount)
  console.log('root', JSON.stringify(info.rootType), JSON.stringify(info.rootChildren))
  const interesting = info.bones.filter((b) => /wing|arm|forearm|hand|thigh|calf|foot|toe|head|neck|spine|pelvis|tail|root|w[0-9]/i.test(b.name))
  for (const b of interesting) console.log('  ', b.name.padEnd(46), b.x, b.y, b.z)
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
