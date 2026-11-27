// One-off surgery: delete the procedural dragon from src/game/Dragon.jsx.
// The dragon is always the imported GLB now (see ADR-008).
const fs = require('fs')
const p = 'src/game/Dragon.jsx'
const src = fs.readFileSync(p, 'utf8')
const lines = src.split(/\r?\n/)

// --- 1) useFrame: drop the `if (!model) { ...procedural... } else { ... }` ---
const frameStart = lines.findIndex((l) => l.trim() === 'if (!model) {')
if (frameStart < 0) throw new Error('frame block not found')
const elseIdx = lines.findIndex((l, i) => i > frameStart && l.trim() === '} else {')
if (elseIdx < 0) throw new Error('else not found')
// The else block ends at the matching "    }" (4-space indent).
let closeIdx = -1
for (let i = elseIdx + 1; i < lines.length; i++) {
  if (lines[i] === '    }') { closeIdx = i; break }
}
if (closeIdx < 0) throw new Error('else close not found')

const newFrame = [
  '    // The dragon is ALWAYS the imported GLB - the procedural dragon has been',
  '    // removed (ADR-008). The flight rig drives the imported skeleton.',
  '    if (flightRig) {',
  '      flightRig.update({',
  '        time: state.clock.elapsedTime + data.phase,',
  '        flapSpeed: b.flapSpeed * GLB_FLAP_SCALE * (data.isBoss ? 0.82 : data.variant === \'drake\' ? 0.9 : 1),',
  '        flapAmp: b.flapAmp,',
  '      })',
  '    }',
  '    // Gameplay flash feedback on the imported materials.',
  '    const isFlashing = data.flash > 0',
  '    if (modelFlashState.current !== isFlashing) {',
  '      modelFlashState.current = isFlashing',
  '      const intensity = isFlashing ? 1.2 : 0.025',
  '      for (const material of modelMaterials.current) {',
  '        if (material.emissive) material.emissiveIntensity = intensity',
  '      }',
  '    }',
]
lines.splice(frameStart, closeIdx - frameStart + 1, ...newFrame)

// --- 2) JSX: drop the `model ? (...) : (procedural)` ternary ---
const ternaryStart = lines.findIndex((l) => l.trim() === '{model ? (')
if (ternaryStart < 0) throw new Error('ternary not found')
const elseJsxIdx = lines.findIndex((l, i) => i > ternaryStart && l.trim() === ') : (')
if (elseJsxIdx < 0) throw new Error('jsx else not found')
// The procedural branch ends with "      )}".
let jsxClose = -1
for (let i = elseJsxIdx + 1; i < lines.length; i++) {
  if (lines[i].trim() === ')}') { jsxClose = i; break }
}
if (jsxClose < 0) throw new Error('jsx close not found')

const newJsx = [
  '    {/* Both supplied dragon rigs face +Z; game headings use -Z as forward. */}',
  '    <group rotation={[0, Math.PI, 0]}>',
  '      <primitive ref={modelRef} object={model} dispose={null} />',
  '    </group>',
  '    {/* Health bar */}',
]
lines.splice(ternaryStart, jsxClose - ternaryStart + 1, ...newJsx)

fs.writeFileSync(p, lines.join('\n'))
console.log('done: removed procedural dragon blocks')
