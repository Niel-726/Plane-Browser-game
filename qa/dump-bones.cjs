// Diagnostic: dump bind-pose bone tables (local offsets, parent, world pos) for both GLBs.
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
    // find the dragon group (parent chain of the primitive)
    const rows = skinned.skeleton.bones.map((b) => ({
      name: b.name,
      parent: b.parent ? b.parent.name : '',
      t: [+b.position.x.toFixed(3), +b.position.y.toFixed(3), +b.position.z.toFixed(3)],
      q: [+b.quaternion.x.toFixed(3), +b.quaternion.y.toFixed(3), +b.quaternion.z.toFixed(3), +b.quaternion.w.toFixed(3)],
      w: [+b.matrixWorld.elements[12].toFixed(2), +b.matrixWorld.elements[13].toFixed(2), +b.matrixWorld.elements[14].toFixed(2)],
      children: b.children.length,
    }))
    const prim = skinned.parent
    return {
      count: rows.length,
      rows,
      chain: (() => { const c = []; let n = skinned; while (n) { c.push(`${n.type}:${n.name || '-'}`); n = n.parent } return c })(),
    }
  })

  console.log('chain:', info.chain.join(' <- '))
  console.log('bone count:', info.count)
  const show = (re) => {
    console.log('  --- /' + re.source + '/')
    for (const r of info.rows.filter((x) => re.test(x.name))) {
      console.log('   ', r.name.padEnd(30), 'parent=', r.parent.padEnd(28), 'localT=', JSON.stringify(r.t), 'world=', JSON.stringify(r.w))
    }
  }
  if (model === 'brown') {
    show(/Pelvis|Spine|WingL|WingR|Thigh|Calf|HorseLink|Foot_07|Head|Tail_08|Tail10|root_01|__02_9/i)
  } else {
    show(/pelvic|breast|w_C_|w1_L|w1_R|Oberschenkel|lowerleg|head_022|neck_4|tail_1|tail_3|root_0167|__0_02/i)
  }
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
