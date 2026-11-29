// Temporary QA: verify the header aircraft controls and the refined evade.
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
  await sleep(2500)

  const nav = await page.evaluate(() => {
    const btns = document.querySelectorAll('.ht-hull-nav button')
    const out = { count: btns.length, states: [window.__store.getState().selectedAircraft] }
    btns[1].click(); out.states.push(window.__store.getState().selectedAircraft)
    btns[1].click(); out.states.push(window.__store.getState().selectedAircraft)
    btns[0].click(); out.states.push(window.__store.getState().selectedAircraft)
    return out
  })
  await page.keyboard.press('ArrowRight')
  await sleep(300)
  const afterKey = await page.evaluate(() => window.__store.getState().selectedAircraft)

  await page.evaluate(() => window.__store.getState().startMission(window.__MISSIONS[0]))
  await sleep(6000)
  const before = await page.evaluate(() => ({
    pos: window.__game.planePos.toArray(),
    evadeTime: window.__game.evasiveTime,
    invuln: window.__game.evadeInvuln,
  }))
  await page.keyboard.down('KeyE')
  await sleep(120)
  await page.keyboard.up('KeyE')
  await sleep(120)
  const during = await page.evaluate(() => ({
    pos: window.__game.planePos.toArray(),
    evadeTime: window.__game.evasiveTime,
    invuln: window.__game.evadeInvuln,
    cd: window.__game.evasiveCd,
  }))
  await sleep(1400)
  const after = await page.evaluate(() => ({
    pos: window.__game.planePos.toArray(),
    evadeTime: window.__game.evasiveTime,
    invuln: window.__game.evadeInvuln,
    cd: window.__game.evasiveCd,
  }))
  const lateral = Math.hypot(after.pos[0] - before.pos[0], after.pos[2] - before.pos[2])
  console.log(JSON.stringify({ nav, afterKey, before, during, after, lateral, errors }, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
