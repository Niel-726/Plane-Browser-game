// QA: close-up capture of a spawned dragon to confirm the imported GLB is
// what renders (the procedural dragon has been removed).
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const outDir = path.resolve(process.argv[2] || 'qa/shots/dragon-glb')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 600 })
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message.slice(0, 200)))

  // #closeup spawns the dragons on the flight lane so they pass the camera.
  await page.goto('http://localhost:5173/#closeup', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })
  await page.evaluate(() => {
    const st = window.__store.getState()
    st.startMission(window.__MISSIONS.find((x) => x.id === 1))
  })
  await page.waitForFunction(() => window.__game.dragons.length > 0, { timeout: 120000 }).catch(() => {})

  for (let i = 0; i < 6; i++) {
    await sleep(4000)
    const info = await page.evaluate(() => {
      const s = window.__r3f && window.__r3f.scene
      let skinned = 0, bones = 0
      if (s) s.traverse((o) => { if (o.isSkinnedMesh) { skinned++; bones += o.skeleton?.bones?.length || 0 } })
      const d = window.__game.dragons[0]
      return {
        skinned, bones,
        dragons: window.__game.dragons.length,
        variant: d ? d.variant : null,
        mode: d ? d.mode : null,
        dist: d ? Math.round(d.pos.distanceTo(window.__game.planePos)) : null,
      }
    })
    console.log(JSON.stringify(info))
    await page.screenshot({ path: path.join(outDir, `frame-${i}.png`) })
  }
  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
