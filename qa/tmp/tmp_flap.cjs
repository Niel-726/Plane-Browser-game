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
function quatToMat(q, m) {
  const [x, y, z, w] = q
  const x2 = x + x, y2 = y + y, z2 = z + z
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2
  const wx = w * x2, wy = w * y2, wz = w * z2
  m[0] = 1 - (yy + zz); m[1] = xy + wz; m[2] = xz - wy; m[3] = 0
  m[4] = xy - wz; m[5] = 1 - (xx + zz); m[6] = yz + wx; m[7] = 0
  m[8] = xz + wy; m[9] = yz - wx; m[10] = 1 - (xx + yy); m[11] = 0
  m[12] = 0; m[13] = 0; m[14] = 0; m[15] = 1
  return m
}
function matMul(a, b, out) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]
    out[c * 4 + r] = s
  }
  return out
}
function composeTRS(t, q, s, m) {
  quatToMat(q, m)
  m[0] *= s[0]; m[1] *= s[0]; m[2] *= s[0]
  m[4] *= s[1]; m[5] *= s[1]; m[6] *= s[1]
  m[8] *= s[2]; m[9] *= s[2]; m[10] *= s[2]
  m[12] = t[0]; m[13] = t[1]; m[14] = t[2]
  return m
}

class Rig {
  constructor(file) {
    const { json, bin } = loadGLB(file)
    this.json = json; this.bin = bin; this.anim = json.animations[0]
    this.parent = new Array(json.nodes.length).fill(-1)
    json.nodes.forEach((n, i) => (n.children || []).forEach((c) => { this.parent[c] = i }))
    this.order = []
    const dfs = (i) => { this.order.push(i); (json.nodes[i].children || []).forEach(dfs) }
    dfs(0)
    this.index = {}
    json.nodes.forEach((n, i) => { if (n.name) this.index[n.name] = i })
    this.chan = new Map()
    for (const ch of this.anim.channels) {
      const node = ch.target.node
      if (!this.chan.has(node)) this.chan.set(node, {})
      this.chan.get(node)[ch.target.path] = this.anim.samplers[ch.sampler]
    }
    this.local = []; this.world = []
    for (let i = 0; i < json.nodes.length; i++) { this.local.push(new Float64Array(16)); this.world.push(new Float64Array(16)) }
    this.duration = 0
    for (const ch of this.anim.channels) {
      const s = this.anim.samplers[ch.sampler]
      const inp = readAccessor(json, bin, s.input)
      this.duration = Math.max(this.duration, inp.arr[(inp.count - 1) * inp.comps])
    }
  }
  sample(node, path, t) {
    const s = this.chan.get(node)?.[path]
    if (!s) return null
    const inp = readAccessor(this.json, this.bin, s.input)
    const out = readAccessor(this.json, this.bin, s.output)
    const times = inp.arr; const n = inp.count
    const get = (i) => Array.from(out.arr.slice(i * out.comps, i * out.comps + out.comps))
    if (t <= times[0]) return get(0)
    if (t >= times[n - 1]) return get(n - 1)
    let lo = 0, hi = n - 1
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid }
    const f = (times[hi] > times[lo]) ? (t - times[lo]) / (times[hi] - times[lo]) : 0
    const a = get(lo), b = get(hi)
    return a.map((v, i) => v + (b[i] - v) * f)
  }
  update(t) {
    const json = this.json
    for (const i of this.order) {
      const node = json.nodes[i]
      let tr = node.translation || [0, 0, 0]
      let rot = node.rotation || [0, 0, 0, 1]
      let sc = node.scale || [1, 1, 1]
      const c = this.chan.get(i)
      if (c) {
        if (c.translation) { const v = this.sample(i, 'translation', t); if (v) tr = v }
        if (c.rotation) { const v = this.sample(i, 'rotation', t); if (v) rot = v }
        if (c.scale) { const v = this.sample(i, 'scale', t); if (v) sc = v }
      }
      composeTRS(tr, rot, sc, this.local[i])
      const p = this.parent[i]
      if (p >= 0) matMul(this.world[p], this.local[i], this.world[i])
      else this.world[i].set(this.local[i])
    }
  }
  pos(i) { const m = this.world[i]; return [m[12], m[13], m[14]] }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.hypot(...a)
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

function run(file, label, roles) {
  const rig = new Rig(file)
  console.log('\n===== ' + label + '  clip="' + rig.anim.name + '" duration=' + rig.duration.toFixed(2) + 's')
  const idx = {}
  for (const [role, pat] of Object.entries(roles)) {
    const key = Object.keys(rig.index).find((n) => pat.test(n))
    idx[role] = key !== undefined ? rig.index[key] : -1
  }
  // root motion check
  const rootName = Object.keys(rig.index).find((n) => roles.root.test(n))
  const rootIdx = rig.index[rootName]
  const N = 300
  const step = rig.duration / N
  const rows = []
  for (let k = 0; k <= N; k++) {
    const t = k * step
    rig.update(t)
    const head = rig.pos(idx.head), pelvis = rig.pos(idx.pelvis)
    const rootP = rig.pos(rootIdx)
    const wingRoot = rig.pos(idx.wingRoot), wingTip = rig.pos(idx.wingTip)
    const span = norm(sub(wingTip, wingRoot))
    const fwd = norm(sub(head, pelvis))
    const bodyUp = norm(cross(fwd, norm(sub(wingRoot, pelvis))))
    const perp = norm(sub(span, mul(fwd, dot(span, fwd))))
    const elev = Math.acos(Math.max(-1, Math.min(1, dot(perp, bodyUp)))) * 180 / Math.PI
    const sweep = Math.asin(Math.max(-1, Math.min(1, dot(span, fwd)))) * 180 / Math.PI
    rows.push({ t, elev, sweep, root: rootP, head })
  }
  console.log('  root motion (root bone world pos):')
  console.log('    t=0   ', rows[0].root.map((v) => v.toFixed(1)).join(','))
  console.log('    t=mid ', rows[Math.floor(N / 2)].root.map((v) => v.toFixed(1)).join(','))
  console.log('    t=end ', rows[N].root.map((v) => v.toFixed(1)).join(','))
  console.log('  wing elevation deg every ~' + (rig.duration / 20).toFixed(1) + 's:')
  console.log('   ', rows.filter((_, i) => i % 15 === 0).map((r) => r.elev.toFixed(0)).join(' '))
  console.log('  wing sweep deg:')
  console.log('   ', rows.filter((_, i) => i % 15 === 0).map((r) => r.sweep.toFixed(0)).join(' '))
  // count local maxima of elevation (flap strokes) with min prominence
  const e = rows.map((r) => r.elev)
  const peaks = []
  for (let i = 2; i < e.length - 2; i++) {
    if (e[i] > e[i - 1] && e[i] >= e[i + 1] && e[i] > e[i - 2] && e[i] >= e[i + 2]) {
      if (!peaks.length || i - peaks[peaks.length - 1] > 2) peaks.push(i)
    }
  }
  const periods = []
  for (let i = 1; i < peaks.length; i++) periods.push((peaks[i] - peaks[i - 1]) * step)
  console.log('  elevation peaks:', peaks.length, 'median period(s):', periods.length ? (periods.sort((a, b) => a - b)[Math.floor(periods.length / 2)]).toFixed(2) : 'n/a', 'range:', Math.min(...e).toFixed(0), '-', Math.max(...e).toFixed(0))
  console.log('  elevation full series (every 5):')
  console.log('   ', e.filter((_, i) => i % 5 === 0).map((v) => v.toFixed(0)).join(' '))
}

run('models/mountain_dragon.glb', 'MOUNTAIN DRAGON', {
  head: /Head_010/, pelvis: /Pelvis_03/, tail: /Tail_083/,
  wingRoot: /WingL_Arm/, wingTip: /WingL_FingerB_3/, leg: /L Thigh/,
  root: /^root_01_8$/,
})
run('models/black_dragon_with_idle_animation.glb', 'BLACK DRAGON', {
  head: /^head_022/, pelvis: /pelvic_2_03/, tail: /tail_1_04/,
  wingRoot: /w_C_L\.001/, wingTip: /w9_L_067/, leg: /Oberschenkel_L/,
  root: /^root_0167$/,
})
