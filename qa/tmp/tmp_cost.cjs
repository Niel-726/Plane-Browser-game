// Confirm: are the imported clips ground-locomotion (legs striding) cycles?
const fs = require('fs')

function loadGLB(file) {
  const buf = fs.readFileSync(file)
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'))
  let off = 12, bin = null
  while (off < buf.length) {
    const len = buf.readUInt32LE(off); const type = buf.readUInt32LE(off + 4)
    if (type === 0x004e4942) { bin = buf.slice(off + 8, off + 8 + len); break }
    off += 8 + len + ((4 - (len % 4)) % 4)
  }
  return { json, bin }
}
function readAccessor(json, bin, idx) {
  const ac = json.accessors[idx]; const bv = json.bufferViews[ac.bufferView]
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[ac.type]
  const arr = new Float32Array(ac.count * comps)
  const base = (bv.byteOffset || 0) + (ac.byteOffset || 0)
  for (let i = 0; i < arr.length; i++) arr[i] = bin.readFloatLE(base + i * 4)
  return { arr, comps, count: ac.count }
}

for (const [file, label, legs] of [
  ['models/mountain_dragon.glb', 'MD', [/Thigh/, /Calf/, /HorseLink/, /Foot_06/, /Toe/]],
  ['models/black_dragon_with_idle_animation.glb', 'BD', [/Oberschenkel/, /lowerleg/, /kneecap/, /upper_arm/, /Hand_/]],
]) {
  const { json, bin } = loadGLB(file)
  const anim = json.animations[0]
  console.log('\n=== ' + label + ' clip "' + anim.name + '"')
  let totalKeys = 0, legKeys = 0, legChannels = 0
  for (const ch of anim.channels) {
    const nm = json.nodes[ch.target.node].name
    const s = anim.samplers[ch.sampler]
    const inp = readAccessor(json, bin, s.input)
    totalKeys += inp.count
    if (legs.some((re) => re.test(nm))) { legKeys += inp.count; legChannels++ }
  }
  console.log('  channels:', anim.channels.length, ' total keyframes:', totalKeys.toLocaleString())
  console.log('  leg/limb channels:', legChannels, ' leg keyframes:', legKeys.toLocaleString(),
    `(${(legKeys / totalKeys * 100).toFixed(1)}% of all keys)`)
  console.log('  duration:', (() => { let d = 0; for (const ch of anim.channels) { const s = anim.samplers[ch.sampler]; const inp = readAccessor(json, bin, s.input); d = Math.max(d, inp.arr[(inp.count - 1) * inp.comps]) } return d.toFixed(1) })(), 's')
  // per-frame mixer cost estimate
  console.log('  -> mixer evaluates', anim.channels.length, 'tracks/frame/dragon')
}
