// QA: report the actual rendered city palette + region for a mission, on any build.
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
  await sleep(3500)

  await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
    } else {
      const btns = [...document.querySelectorAll('button')]
      const op = btns.find((b) => new RegExp('OP\\s*0?' + id + '\\b').test(b.textContent || ''))
      if (op) op.click()
    }
  }, missionId)
  await sleep(1500)
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const launch = btns.find((b) => /LAUNCH SORTIE/i.test(b.textContent || ''))
    if (launch) launch.click()
  })
  await sleep(26000)

  const info = await page.evaluate(() => {
    const scene = window.__r3f && window.__r3f.scene
    const counts = {}
    let heightSum = 0, heightCount = 0, maxH = 0
    if (scene) {
      scene.traverse((o) => {
        if (!o.isMesh || !o.material) return
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        for (const m of mats) {
          if (!m.color || !m.map) continue
          const c = '#' + m.color.getHexString()
          counts[c] = (counts[c] || 0) + 1
        }
        // building heights from the world Y of large boxes
        if (o.geometry && o.geometry.boundingBox === null) o.geometry.computeBoundingBox()
        if (o.geometry && o.geometry.boundingBox) {
          const h = o.geometry.boundingBox.max.y - o.geometry.boundingBox.min.y
          if (h > 8 && h < 200) { heightSum += h; heightCount++; maxH = Math.max(maxH, h) }
        }
      })
    }
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1])
    const hud = document.body.innerText.split('\n').slice(0, 4).join(' | ')
    return {
      hud,
      topColors: entries.slice(0, 8).map(([c, n]) => `${c}x${n}`),
      distinctColors: entries.length,
      avgMeshHeight: heightCount ? +(heightSum / heightCount).toFixed(1) : null,
      maxMeshHeight: +maxH.toFixed(1),
      buildings: (window.__game.buildings || []).length,
    }
  })
  console.log(baseUrl, 'mission', missionId)
  console.log(JSON.stringify(info, null, 1))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
