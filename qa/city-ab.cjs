// QA: pixel A/B of the inner city between two builds, same camera, HUD hidden.
// Works on both the old (dist) build and the new one.
//
// Strategy: monkey-patch the camera so Plane.jsx's chase-cam can no longer move
// it, then place it once. The HUD/pause panels are hidden by hiding the app
// root's non-canvas children.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const outDir = path.resolve(process.argv[3] || 'qa/ab')
const missionId = Number(process.argv[4] || 1)
const view = process.argv[5] || 'street'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const VIEWS = {
  street: { pos: [70, 26, 120], look: [0, 18, 0] },
  inner: { pos: [110, 70, 170], look: [0, 20, 0] },
  wide: { pos: [250, 200, 320], look: [0, 20, 0] },
}

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 600 })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90000 })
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
  await sleep(4000)

  const started = await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
      return 'store'
    }
    const btns = [...document.querySelectorAll('button')]
    const op = btns.find((b) => new RegExp('OP\\s*0?' + id + '\\b').test(b.textContent || ''))
    if (op) op.click()
    return 'selected'
  }, missionId)
  // Wait for React to re-render with the new selection before launching.
  await sleep(1200)
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const launch = btns.find((b) => /LAUNCH SORTIE/i.test(b.textContent || ''))
    if (launch) launch.click()
  })
  console.log('start:', started)
  await sleep(26000)

  const v = VIEWS[view] || VIEWS.street
  const applied = await page.evaluate((view) => {
    const cam = (window.__r3f && window.__r3f.camera) || (window.__game && window.__game.camera)
    if (!cam) return 'no camera'
    // Neutralise the chase-cam so it cannot move the camera afterwards.
    cam.position.lerp = () => {}
    cam.position.set = () => {}
    cam.lookAt = () => {}
    cam.rotateZ = () => {}
    cam.rotateX = () => {}
    cam.up.set(0, 1, 0)
    // Set the camera through its matrix so the patched setters do not block us.
    cam.matrixAutoUpdate = true
    cam.position.set = cam.position.constructor.prototype.set.bind(cam.position)
    cam.lookAt = cam.lookAt.bind(cam)
    cam.position.set(view.pos[0], view.pos[1], view.pos[2])
    cam.lookAt(view.look[0], view.look[1], view.look[2])
    cam.updateMatrixWorld()
    return 'ok'
  }, v)
  console.log('camera:', applied)
  await sleep(2000)

  // Hide HUD panels: hide every element that does NOT contain the canvas
  // (ancestors are kept, sibling overlay panels are removed from view).
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    if (!canvas) return
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      if (el === canvas) continue
      if (el.contains(canvas)) continue
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue
      el.style.display = 'none'
    }
  })
  await sleep(800)

  const file = path.join(outDir, `${path.basename(outDir)}-m${missionId}-${view}.png`)
  await page.screenshot({ path: file })
  console.log('->', file)
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
