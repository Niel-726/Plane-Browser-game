// QA: read the ACTUAL rendered mesh material colors of the inner city from the
// three.js scene, so build-vs-build comparison does not depend on the camera.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const baseUrl = process.argv[2] || 'http://localhost:5173'
const missionId = Number(process.argv[3] || 6)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 800, height: 520 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))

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
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 }).catch(() => {})
  await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
    }
  }, missionId)
  await sleep(22000)

  const info = await page.evaluate(() => {
    const scene = window.__r3f && window.__r3f.scene
    if (!scene) return { error: 'no scene handle' }
    // Collect the colours of the big city meshes (Standard/Physical materials
    // with a map, i.e. the detailed core buildings).
    const counts = {}
    let meshes = 0, cityMeshes = 0
    scene.traverse((o) => {
      if (!o.isMesh || !o.material) return
      meshes++
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) {
        if (!m.color) continue
        const c = '#' + m.color.getHexString()
        counts[c] = (counts[c] || 0) + 1
        if (m.map && c !== '#ffffff') cityMeshes++
      }
    })
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])
    return {
      meshes,
      cityMeshes,
      distinctColors: entries.length,
      topColors: entries.slice(0, 10).map(([c, n]) => `${c} x${n}`),
      fog: (() => { const f = scene.fog; return f ? { color: '#' + f.color.getHexString(), near: f.near, far: f.far } : null })(),
      bg: scene.background && scene.background.isColor ? '#' + scene.background.getHexString() : null,
    }
  })
  console.log(baseUrl, JSON.stringify(info, null, 1))
  console.log('errors:', errors.slice(0, 3))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
