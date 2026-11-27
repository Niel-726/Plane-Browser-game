// One-off surgery: remove the procedural geometry useMemo blocks.
const fs = require('fs')
const p = 'src/game/Dragon.jsx'
const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/)

const starts = [
  'const wingGeo = useMemo(() => {',
  'const wingAccentGeo = useMemo(() => {',
  'const wingTipGeo = useMemo(() => {',
  'const wingRootRibGeo = useMemo(() => makeWingRibs([',
  'const wingTipRibGeo = useMemo(() => makeWingRibs([',
  'const torsoGeo = useMemo(() => {',
  'const tailFinGeo = useMemo(() => {',
]

for (const s of starts) {
  const idx = lines.findIndex((l) => l.trim().startsWith(s))
  if (idx < 0) { console.log('SKIP:', s); continue }
  // Find the closing "  }, [])" of this useMemo.
  let end = -1
  for (let i = idx; i < lines.length; i++) {
    if (lines[i].trim() === '}, [])') { end = i; break }
  }
  if (end < 0) { console.log('NO CLOSE:', s); continue }
  lines.splice(idx, end - idx + 1)
  console.log('removed:', s)
}

fs.writeFileSync(p, lines.join('\n'))
console.log('remaining lines:', lines.length)
