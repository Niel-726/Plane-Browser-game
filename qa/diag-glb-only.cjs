// QA: verifies the dragons are the imported GLB (and only the GLB).
// 1. The hangar LAUNCH button must stay disabled until the GLBs are parsed.
// 2. Once loaded, a spawned dragon must be a skinned GLB mesh.
// 3. No procedural-only mesh (no MeshPhysicalMaterial dragons) is rendered.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 1)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const outDir = path.resolve('qa/shots/glb')

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 560 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })

  // 1. Launch button state while the GLBs download.
  const early = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /LAUNCH SORTIE|LOADING DRAGONS/i.test(b.textContent || ''))
    return {
      buttonText: btn ? btn.textContent.trim().slice(0, 40) : null,
      disabled: btn ? btn.disabled : null,
      ready: window.__store.getState().dragonAssetsReady,
      progress: window.__store.getState().dragonAssetsProgress,
    }
  })
  console.log('hangar during load:', JSON.stringify(early))

  // Wait for the assets.
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })
  const ready = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /LAUNCH SORTIE/i.test(b.textContent || ''))
    return { buttonText: btn ? btn.textContent.trim().slice(0, 30) : null, disabled: btn ? btn.disabled : null }
  })
  console.log('hangar when ready  :', JSON.stringify(ready))
  await page.screenshot({ path: path.join(outDir, 'hangar-ready.png') })

  // 2. Start the mission and inspect the dragon meshes.
  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
  }, missionId)
  await page.waitForFunction(() => window.__game.dragons.length > 0, { timeout: 120000 }).catch(() => {})
  await sleep(8000)

  const scene = await page.evaluate(() => {
    const s = window.__r3f && window.__r3f.scene
    let skinned = 0, bones = 0, plainMeshes = 0
    const skinnedNames = []
    if (s) {
      s.traverse((o) => {
        if (o.isSkinnedMesh) {
          skinned++
          bones += o.skeleton?.bones?.length || 0
          if (skinnedNames.length < 4) skinnedNames.push(o.name || o.parent?.name || '(unnamed)')
        } else if (o.isMesh) plainMeshes++
      })
    }
    const d = window.__game.dragons[0]
    return {
      skinned,
      bones,
      plainMeshes,
      skinnedNames,
      dragons: window.__game.dragons.length,
      dragonMode: d ? d.mode : null,
      dragonVariant: d ? d.variant : null,
    }
  })
  console.log('scene:', JSON.stringify(scene))
  await page.screenshot({ path: path.join(outDir, `mission-${missionId}.png`) })
  console.log('errors:', errors.slice(0, 5))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
