// Temporary QA: diagnose the hangar "change aircraft" controls.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1400, height: 900 })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.evaluate(() => {
    localStorage.setItem('protectCitySave_v1', JSON.stringify({
      schemaVersion: 2, coins: 99999, xp: 99999, unlocked: 15, ratings: {},
      aircraftUnlocked: 5, purchasedAircraft: [0, 1, 2, 3, 4], selectedAircraft: 0,
      upgrades: { gun: 0, armor: 0, engine: 0, rocket: 0 },
      upgradesByAircraft: {}, difficulty: 'Veteran', endlessUnlocked: true,
      career: { kills: 0, sorties: 0, deaths: 0 },
    }))
  })
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await sleep(2000)

  const before = await page.evaluate(() => ({
    selected: window.__store.getState().selectedAircraft,
    aircraftUnlocked: window.__store.getState().aircraftUnlocked,
    buttons: Array.from(document.querySelectorAll('button')).map((b) => ({
      text: b.textContent.trim().slice(0, 30), disabled: b.disabled, cls: b.className,
    })).filter((b) => /EQUIP|HULL|BUY|CR/.test(b.text)).slice(0, 15),
  }))

  // Click the second hull row.
  const hullClick = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.ht-hull'))
    if (rows.length < 2) return { rows: rows.length }
    const r = rows[1].getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    rows[1].click()
    return { rows: rows.length, hit: hit && hit.className, selected: window.__store.getState().selectedAircraft }
  })
  await sleep(500)
  const afterHull = await page.evaluate(() => ({
    selected: window.__store.getState().selectedAircraft,
    previewText: document.querySelector('.ht-acquire-value')?.textContent,
    equipDisabled: Array.from(document.querySelectorAll('button')).find((b) => /EQUIP/.test(b.textContent))?.disabled,
  }))

  // Click the EQUIP button itself.
  const equipClick = await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent.trim() === 'EQUIP')
    if (!b) return { found: false }
    const r = b.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    b.click()
    return { found: true, disabled: b.disabled, hit: hit && hit.className }
  })
  await sleep(500)
  const afterEquip = await page.evaluate(() => ({
    selected: window.__store.getState().selectedAircraft,
    previewText: document.querySelector('.ht-acquire-value')?.textContent,
    saved: JSON.parse(localStorage.getItem('protectCitySave_v1') || '{}').selectedAircraft,
  }))
  console.log(JSON.stringify({ before, hullClick, afterHull, equipClick, afterEquip, errors }, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
