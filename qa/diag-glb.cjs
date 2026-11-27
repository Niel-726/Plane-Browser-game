// QA: why is the procedural dragon showing instead of the GLB?
// Captures every failed request (with URL), whether a skinned GLB mesh is
// present in the scene, and the network activity for the dragon GLBs.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 1)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 520 })

  const failed = []
  const glbReqs = []
  page.on('requestfailed', (r) => failed.push({ url: r.url().slice(0, 160), err: r.failure()?.errorText }))
  page.on('response', (r) => {
    const u = r.url()
    if (/\.glb/i.test(u)) glbReqs.push({ url: u.slice(-60), status: r.status() })
    if (r.status() >= 400) failed.push({ url: u.slice(0, 160), status: r.status() })
  })
  page.on('pageerror', (e) => failed.push({ pageerror: e.message.slice(0, 200) }))
  page.on('console', (m) => {
    const t = m.text()
    if (/error|fail|unable|404/i.test(t)) failed.push({ console: t.slice(0, 200) })
  })

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  // The dragons are the imported GLB models - wait for them so the probe
  // always measures the real dragon.
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })
  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
  }, missionId)

  // Give the GLBs a long time (they are 47-65 MB).
  for (let i = 0; i < 10; i++) {
    await sleep(6000)
    const state = await page.evaluate(() => {
      const scene = window.__r3f && window.__r3f.scene
      let skinned = 0, meshes = 0, bones = 0
      if (scene) {
        scene.traverse((o) => {
          if (o.isSkinnedMesh) { skinned++; bones += o.skeleton?.bones?.length || 0 }
          else if (o.isMesh) meshes++
        })
      }
      return { skinned, bones, meshes, dragons: (window.__game.dragons || []).length }
    })
    console.log(`t=${(i + 1) * 6}s`, JSON.stringify(state))
    if (state.skinned > 0) { console.log('GLB DRAGON PRESENT'); break }
  }

  console.log('glb requests:', JSON.stringify(glbReqs))
  console.log('failures:', JSON.stringify(failed.slice(0, 12), null, 1))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
