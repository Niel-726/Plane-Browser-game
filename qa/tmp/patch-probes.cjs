// Add a "wait for the dragon GLBs to be ready" step to the QA probes, so the
// probes always measure the imported dragon (the procedural one is gone).
const fs = require('fs')
const path = require('path')

const files = [
  'diag-mission.cjs', 'diag-raid.cjs', 'diag-map.cjs', 'diag-long.cjs',
  'diag-retry.cjs', 'diag-stagger.cjs', 'diag-sustained.cjs',
  'diag-citydrain.cjs', 'diag-radar.cjs', 'diag-citytrace.cjs', 'diag-glb.cjs',
]

const anchor = "  await page.waitForFunction(() => !!window.__store, { timeout: 30000 })\n"
const insert = anchor + "  // The dragons are the imported GLB models - wait for them so the probe\n  // always measures the real dragon.\n  await page.waitForFunction(() => window.__store.getState().dragonAssetsReady, { timeout: 300000 })\n"

for (const f of files) {
  const p = path.join('qa', f)
  if (!fs.existsSync(p)) { console.log('skip (missing):', f); continue }
  let src = fs.readFileSync(p, 'utf8')
  if (src.includes('dragonAssetsReady')) { console.log('already patched:', f); continue }
  const count = src.split(anchor).length - 1
  if (!count) { console.log('NO ANCHOR:', f); continue }
  src = src.split(anchor).join(insert)
  fs.writeFileSync(p, src)
  console.log('patched:', f, `(${count} anchor(s))`)
}
