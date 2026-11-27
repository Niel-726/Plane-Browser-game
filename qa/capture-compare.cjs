// QA: capture the same fixed camera views for a given base URL, so two builds
// can be compared side by side.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const outDir = path.resolve(process.argv[3] || 'qa/cmp')
const missionId = Number(process.argv[4] || 6)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 520 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90000 })
  // Unlock up to the target mission so the SAME mission id is reachable on old
  // and new builds (the old build has no QA store hook).
  await page.evaluate((id) => {
    try {
      localStorage.setItem('protectCitySave_v1', JSON.stringify({
        version: 1, coins: 99999, xp: 99999, unlocked: id,
        aircraftUnlocked: 5, purchasedAircraft: [0, 1, 2, 3, 4], selectedAircraft: 0,
        upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 }, upgradesByAircraft: {},
        difficulty: 'Veteran', endlessUnlocked: true, career: { kills: 0, sorties: 0, deaths: 0 },
      }))
      localStorage.setItem('dragonDefenseUnlocked', String(id))
    } catch {}
  }, missionId)
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 }).catch(() => {})
  const started = await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
      return true
    }
    return false
  }, missionId)
  if (!started) {
    // Older build without QA hooks: drive the hangar UI instead.
    const ok = await page.evaluate((id) => {
      const btns = [...document.querySelectorAll('button')]
      const missionBtn = btns.find((b) => /OP\s*0?6/i.test(b.textContent || ''))
      if (missionBtn) missionBtn.click()
      const launch = btns.find((b) => /LAUNCH SORTIE/i.test(b.textContent || ''))
      if (launch) { launch.click(); return true }
      return false
    }, missionId)
    if (!ok) { console.log('could not start mission on', baseUrl); await browser.close(); return }
  }
  await sleep(20000)

  const views = [
    { name: 'inner', pos: [95, 95, 150], look: [0, 20, 0] },
    { name: 'street', pos: [40, 25, 95], look: [0, 18, 0] },
    { name: 'wide', pos: [230, 190, 300], look: [0, 25, 0] },
  ]
  for (const v of views) {
    // Freeze the chase camera so both builds render the exact same view:
    // Plane.jsx drives camera.position/lookAt every frame, so neutralise those
    // on the camera instance and place it once.
    await page.evaluate((view) => {
      const g = window.__game
      const cam = g && g.camera
      if (!cam) return
      if (!cam.__qaPatched) {
        cam.__qaPatched = true
        cam.__qaPos = cam.position.set.bind(cam.position)
        cam.__qaLook = cam.lookAt.bind(cam)
        cam.position.lerp = () => {}
        cam.position.set = () => {}
        cam.lookAt = () => {}
        cam.rotateZ = () => {}
        cam.rotateX = () => {}
      }
      cam.__qaPos({ x: view.pos[0], y: view.pos[1], z: view.pos[2] }, 1)
      cam.__qaLook(view.look[0], view.look[1], view.look[2])
      cam.updateMatrixWorld()    }, v)
    await sleep(1200)
    await page.screenshot({ path: path.join(outDir, `${path.basename(outDir)}-${v.name}.png`) })
  }
  console.log(baseUrl, '->', outDir, 'errors:', errors.slice(0, 3))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
