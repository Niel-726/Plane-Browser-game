// Diagnostic: inspect the live dragon scene graph + skeleton in the QA lab.
const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
  })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)))
  await page.goto('http://localhost:5173/qa-dragon.html?model=brown', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await new Promise((r) => setTimeout(r, 30000))

  const info = await page.evaluate(() => {
    const scene = window.__qaScene
    const out = { skinned: 0, meshes: [], bones: [], mixers: 0, names: [] }
    if (!scene) return { error: 'no scene handle' }
    scene.traverse((o) => {
      if (o.isSkinnedMesh) {
        out.skinned++
        out.meshes.push({ name: o.name, verts: o.geometry?.attributes?.position?.count, bones: o.skeleton?.bones?.length })
      }
      if (o.isMesh && !o.isSkinnedMesh) out.meshes.push({ name: o.name, plain: true, verts: o.geometry?.attributes?.position?.count })
    })
    const root = scene.getObjectByName('Dragon') || scene.children.find((c) => c.type === 'Group')
    out.names = scene.children.map((c) => c.type + ':' + c.name)
    return out
  })
  console.log(JSON.stringify(info, null, 2).slice(0, 4000))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
