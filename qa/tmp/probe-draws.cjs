// Temporary QA: report scene draw-call / triangle budget for a mission.
const puppeteer = require('puppeteer-core')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const missionId = Number(process.argv[2] || 8)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=4096'],
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 900, height: 560 })
  await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })
  await page.evaluate((id) => {
    window.__store.getState().startMission(window.__MISSIONS.find((m) => m.id === id))
  }, missionId)
  await sleep(22000)
  const stats = await page.evaluate(() => {
    const gl = window.__r3f && window.__r3f.gl
    const scene = window.__r3f && window.__r3f.scene
    let instanced = 0, instancedCount = 0, meshes = 0
    scene.traverse((o) => {
      if (o.isInstancedMesh) { instanced++; instancedCount += o.count }
      else if (o.isMesh) meshes++
    })
    return {
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      lines: gl.info.render.lines,
      programs: gl.info.programs.length,
      textures: gl.info.memory.textures,
      geometries: gl.info.memory.geometries,
      instancedMeshes: instanced,
      instances: instancedCount,
      plainMeshes: meshes,
      farBuildings: window.__game.farBuildings.length,
      coreBuildings: window.__game.buildings.length,
    }
  })
  console.log(JSON.stringify(stats, null, 2))
  await browser.close()
})().catch((e) => { console.error('FATAL', e); process.exit(1) })
