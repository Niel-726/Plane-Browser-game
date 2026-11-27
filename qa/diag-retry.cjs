// QA: retry-state probe that works on BOTH the old (dist) build and the new one
// (the old build has no __store/__MISSIONS QA hooks, so it drives the hangar UI).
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
  await sleep(3000)

  const started = await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
      return 'store'
    }
    const btns = [...document.querySelectorAll('button')]
    const op = btns.find((b) => new RegExp('OP\\s*0?' + id + '\\b').test(b.textContent || ''))
    if (op) op.click()
    const launch = btns.find((b) => /LAUNCH SORTIE/i.test(b.textContent || ''))
    if (launch) { launch.click(); return 'ui' }
    return 'failed'
  }, missionId)
  console.log('started via', started)
  await sleep(25000)

  const read = () => page.evaluate(() => {
    const g = window.__game
    const bs = g.buildings || []
    return {
      listLen: bs.length,
      burning: bs.filter((b) => b.burning).length,
      rubble: bs.filter((b) => b.rubble).length,
      cityHealth: window.__store ? window.__store.getState().cityHealth : null,
    }
  })

  console.log('after start :', JSON.stringify(await read()))

  // Simulate a raid outcome: some buildings burning, some collapsed.
  await page.evaluate(() => {
    const bs = window.__game.buildings || []
    for (let i = 0; i < 10 && i < bs.length; i++) { bs[i].burning = true; bs[i].burnTimer = 5 }
    for (let i = 10; i < 16 && i < bs.length; i++) bs[i].rubble = true
  })
  console.log('after damage:', JSON.stringify(await read()))

  // Retry the same mission.
  await page.evaluate((id) => {
    if (window.__store && window.__MISSIONS) {
      window.__store.getState().startMission(window.__MISSIONS.find((x) => x.id === id))
    } else {
      const btns = [...document.querySelectorAll('button')]
      const launch = btns.find((b) => /LAUNCH SORTIE/i.test(b.textContent || ''))
      if (launch) launch.click()
    }
  }, missionId)
  await sleep(25000)

  console.log('after retry :', JSON.stringify(await read()))
  console.log('errors:', errors.slice(0, 3))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
