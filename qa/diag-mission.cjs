// QA: in-game diagnostic for mission 6 — checks for runtime errors and probes
// gameplay state (buildings list, dragon HP, raid behaviour, flap rate).
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 6)
const outDir = path.resolve('qa/diag')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 560 })
  const errors = []
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message.slice(0, 400)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)) })

  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  // The dragons are the imported GLB models - wait for them so the probe
  // always measures the real dragon.
  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })

  // Start the real mission from the config (no synthetic objects).
  const startInfo = await page.evaluate((id) => {
    const st = window.__store.getState()
    // MISSIONS is not exported to window; reconstruct via the store's mission list.
    const mission = (window.__MISSIONS || []).find((m) => m.id === id)
    if (!mission) return { error: 'MISSIONS not on window' }
    st.startMission(mission)
    return { id: mission.id, name: mission.name, dragonHealth: mission.dragonHealth, dragonCount: mission.dragonCount }
  }, missionId)

  console.log('start:', JSON.stringify(startInfo))

  await page.waitForFunction(() => window.__game.dragons.length > 0, { timeout: 120000 }).catch(() => {})
  await sleep(20000)

  // Probe gameplay state.
  const probe = await page.evaluate(() => {
    const g = window.__game
    const st = window.__store.getState()
    const dragons = g.dragons.map((d) => ({
      id: d.id, variant: d.variant, mode: d.mode, hp: d.health, maxHp: d.maxHealth,
      isBoss: !!d.isBoss,
      hasTargetBuilding: !!d.targetBuilding,
      dist: Math.round(Math.hypot(d.pos.x, d.pos.y, d.pos.z)),
    }))
    return {
      phase: st.phase,
      cityHealth: st.cityHealth,
      buildingsCount: (g.buildings || []).length,
      farBuildingsCount: (g.farBuildings || []).length,
      burningCount: (g.buildings || []).filter((b) => b.burning).length,
      rubbleCount: (g.buildings || []).filter((b) => b.rubble).length,
      dragonsAlive: dragons.length,
      dragonsSpawned: g.spawned,
      dragonsKills: g.kills,
      dragonsLeft: st.dragonsLeft,
      dragonSample: dragons.slice(0, 5),
      frameMs: Math.round(g.frameMs),
    }
  })
  console.log('probe:', JSON.stringify(probe, null, 1))

  // Measure the actual wing flap rate from the rendered skeleton.
  const flap = await page.evaluate(async () => {
    const scene = window.__r3f && window.__r3f.scene
    if (!scene) return { error: 'no scene' }
    let sk = null
    scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o })
    if (!sk) return { error: 'no skinned mesh' }
    const bone = sk.skeleton.bones.find((b) => /WingL_Hand|WingR_Hand|w_C_L_057|w_C_R_069/.test(b.name))
    if (!bone) return { error: 'no wing bone' }
    const samples = []
    const t0 = performance.now()
    await new Promise((resolve) => {
      const tick = () => {
        samples.push(bone.getWorldPosition(new bone.position.constructor()).y)
        if (performance.now() - t0 < 4000) requestAnimationFrame(tick)
        else resolve()
      }
      requestAnimationFrame(tick)
    })
    // Count zero-crossings of the mean to estimate cycles per second.
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length
    let crossings = 0
    for (let i = 1; i < samples.length; i++) {
      if ((samples[i - 1] - mean) * (samples[i] - mean) < 0) crossings++
    }
    const dur = 4
    return {
      samples: samples.length,
      cycles: crossings / 2,
      cyclesPerSec: +(crossings / 2 / dur).toFixed(2),
      minY: +Math.min(...samples).toFixed(2),
      maxY: +Math.max(...samples).toFixed(2),
    }
  })
  console.log('flap:', JSON.stringify(flap))

  await page.screenshot({ path: path.join(outDir, `mission-${missionId}.png`) })
  console.log('errors:', JSON.stringify(errors.slice(0, 8), null, 1))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
