// One-off surgery: strip the now-unused procedural dragon scaffolding from
// src/game/Dragon.jsx (refs, procedural geometry, helpers).
const fs = require('fs')
const p = 'src/game/Dragon.jsx'
let src = fs.readFileSync(p, 'utf8')
const lines = src.split(/\r?\n/)

function findBlock(startText, { openLine, closeLine }) {
  const start = lines.findIndex((l) => l.trim() === startText)
  if (start < 0) return null
  let depth = 0
  for (let i = start; i < lines.length; i++) {
    const l = lines[i]
    if (l.trim() === openLine) depth++
    else if (l.trim() === closeLine) {
      depth--
      if (depth === 0) return [start, i]
    }
  }
  return null
}

function removeBlock(startText, openLine, closeLine) {
  const range = findBlock(startText, { openLine, closeLine })
  if (!range) { console.log('SKIP (not found):', startText); return false }
  lines.splice(range[0], range[1] - range[0] + 1)
  console.log('removed:', startText)
  return true
}

// Procedural geometry useMemo blocks (each starts with "const X = useMemo(() => {").
const geometryBlocks = [
  'const wingGeo = useMemo(() => {',
  'const wingAccentGeo = useMemo(() => {',
  'const wingTipGeo = useMemo(() => {',
  'const wingRootRibGeo = useMemo(() => makeWingRibs([',
  'const wingTipRibGeo = useMemo(() => makeWingRibs([',
  'const torsoGeo = useMemo(() => {',
  'const tailFinGeo = useMemo(() => {',
]
for (const g of geometryBlocks) removeBlock(g, 'const wingGeo = useMemo(() => {', '  }, [])')

// The helper that builds wing ribs.
{
  const start = lines.findIndex((l) => l.startsWith('function makeWingRibs('))
  if (start >= 0) {
    let end = start
    for (let i = start; i < lines.length; i++) {
      if (lines[i] === '}') { end = i; break }
    }
    lines.splice(start, end - start + 1)
    console.log('removed: function makeWingRibs')
  }
}

// The procedural BodyScales component.
{
  const start = lines.findIndex((l) => l.startsWith('function BodyScales('))
  if (start >= 0) {
    let end = start
    for (let i = start; i < lines.length; i++) {
      if (lines[i] === '}') { end = i; break }
    }
    lines.splice(start, end - start + 1)
    console.log('removed: function BodyScales')
  }
}

// Unused refs.
const refLines = [
  '  const wingL = useRef()',
  '  const wingR = useRef()',
  '  const elbowL = useRef()',
  '  const elbowR = useRef()',
  '  const legs = useRef([])',
  '  const matRef = useRef()',
  '  const chestRef = useRef()',
  '  const weakRef = useRef()',
  '  const headRef = useRef()',
  '  const tailRef = useRef()',
  '  const tailMidRef = useRef()',
  '  const tailTipRef = useRef()',
  '  const bossTailRefs = useRef([])',
  '  const breathRef = useRef()',
  '  const torsoRef = useRef()',
  '  const torsoBaseScale = useRef(null)',
  '  const tailSpring = useRef({ x: 0, y: 0 })',
]
for (const rl of refLines) {
  const i = lines.findIndex((l) => l === rl)
  if (i >= 0) { lines.splice(i, 1); console.log('removed ref:', rl.trim()) }
}

fs.writeFileSync(p, lines.join('\n'))
console.log('remaining lines:', lines.length)
