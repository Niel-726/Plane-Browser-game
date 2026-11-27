const fs = require('fs')

function loadGLB(file) {
  const buf = fs.readFileSync(file)
  const jsonLen = buf.readUInt32LE(12)
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'))
  let off = 12
  let bin = null
  while (off < buf.length) {
    const len = buf.readUInt32LE(off)
    const type = buf.readUInt32LE(off + 4)
    if (type === 0x004e4942) { bin = buf.slice(off + 8, off + 8 + len); break }
    off += 8 + len + ((4 - (len % 4)) % 4)
  }
  return { json, bin }
}

function readAccessor(json, bin, idx) {
  const ac = json.accessors[idx]
  const bv = json.bufferViews[ac.bufferView]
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
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]
      out[c * 4 + r] = s
    }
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
    this.json = json
    this.bin = bin
    this.anim = json.animations[0]
    this.parent = new Array(json.nodes.length).fill(-1)
    json.nodes.forEach((n, i) => (n.children || []).forEach((c) => { this.parent[c] = i }))
    this.order = []
    const dfs = (i) => { this.order.push(i); (json.nodes[i].children || []).forEach(dfs) }
    dfs(0)
    this.name = (i) => (json.nodes[i].name || ('node' + i))
    this.index = {}
    json.nodes.forEach((n, i) => { if (n.name) this.index[n.name] = i })
    // animation channels grouped by node
    this.chan = new Map()
    for (const ch of this.anim.channels) {
      const node = ch.target.node
      if (!this.chan.has(node)) this.chan.set(node, {})
      const s = this.anim.samplers[ch.sampler]
      this.chan.get(node)[ch.target.path] = s
    }
    this.localMats = []
    this.worldMats = []
    for (let i = 0; i < json.nodes.length; i++) { this.localMats.push(new Float64Array(16)); this.worldMats.push(new Float64Array(16)) }
  }

  sample(node, path, t) {
    const s = this.chan.get(node)?.[path]
    if (!s) return null
    const inp = readAccessor(this.json, this.bin, s.input)
    const out = readAccessor(this.json, this.bin, s.output)
    const times = inp.arr
    const n = inp.count
    if (t <= times[0]) return slice(out, 0)
    if (t >= times[n - 1]) return slice(out, n - 1)
    let lo = 0, hi = n - 1
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid }
    const t0 = times[lo], t1 = times[hi]
    const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0
    const a = slice(out, lo), b = slice(out, hi)
    const outArr = new Array(a.length)
    for (let i = 0; i < a.length; i++) outArr[i] = a[i] + (b[i] - a[i]) * f
    return outArr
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
      composeTRS(tr, rot, sc, this.localMats[i])
      const p = this.parent[i]
      if (p >= 0) matMul(this.worldMats[p], this.localMats[i], this.worldMats[i])
      else this.worldMats[i].set(this.localMats[i])
    }
  }

  pos(nodeIdx) {
    const m = this.worldMats[nodeIdx]
    return [m[12], m[13], m[14]]
  }

  dir(nodeIdx, col) {
    const m = this.worldMats[nodeIdx]
    return [m[col * 4], m[col * 4 + 1], m[col * 4 + 2]]
  }

  boneWorldQuat(nodeIdx) {
    const m = this.worldMats[nodeIdx]
    // extract rotation from matrix (assume no scale)
    const tr = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]
    return quatFromMat3(tr)
  }
}

function slice(out, i) {
  const c = out.comps
  return Array.from(out.arr.slice(i * c, i * c + c))
}

function quatFromMat3(m) {
  const m00 = m[0], m01 = m[3], m02 = m[6]
  const m10 = m[1], m11 = m[4], m12 = m[7]
  const m20 = m[2], m21 = m[5], m22 = m[8]
  const trace = m00 + m11 + m22
  let x, y, z, w
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0)
    w = 0.25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22)
    w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22)
    w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11)
    w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s
  }
  return [x, y, z, w]
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
function norm(a) { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
function deg(r) { return r * 180 / Math.PI }

function analyze(file, label, cfg) {
  const rig = new Rig(file)
  console.log('### ' + label)
  const nodes = {}
  for (const [role, pat] of Object.entries(cfg.roles)) {
    const found = Object.keys(rig.index).find((n) => pat.test(n))
    nodes[role] = found !== undefined ? rig.index[found] : -1
    if (nodes[role] < 0) console.log('  MISSING role', role, 'pattern', pat)
  }
  const dur = rig.anim.samplers.length ? (() => {
    let d = 0
    for (const ch of rig.anim.channels) {
      const s = rig.anim.samplers[ch.sampler]
      const inp = readAccessor(rig.json, rig.bin, s.input)
      d = Math.max(d, inp.arr[(inp.count - 1) * inp.comps])
    }
    return d
  })() : 0
  console.log('  clip duration', dur.toFixed(2), 'channels', rig.anim.channels.length)

  const N = 240
  const step = dur / N
  const samples = []
  for (let k = 0; k <= N; k++) {
    const t = k * step
    rig.update(t)
    const head = rig.pos(nodes.head)
    const pelvis = rig.pos(nodes.pelvis)
    const tail = rig.pos(nodes.tail)
    const forward = norm(sub(head, pelvis))
    const wingRoot = rig.pos(nodes.wingRoot)
    const wingTip = rig.pos(nodes.wingTip)
    const span = norm(sub(wingTip, wingRoot))
    // elevation of wing above spine plane: angle between span and forward
    const along = dot(span, forward)
    const perp = norm(sub(span, forward.map((v) => v * along)))
    // signed elevation relative to body up
    const up = norm(cross(forward, perp))
    const bodyUp = norm(cross(forward, norm(sub(wingRoot, pelvis))))
    const elev = deg(Math.acos(Math.max(-1, Math.min(1, dot(perp, bodyUp)))))
    const twist = deg(Math.asin(Math.max(-1, Math.min(1, dot(span, forward)))))
    const leg = nodes.leg >= 0 ? rig.pos(nodes.leg) : null
    const legSwing = leg ? deg(Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(leg, pelvis)), forward))))) : 0
    samples.push({ t, elev, twist, legSwing, tailLen: Math.hypot(...sub(tail, pelvis)) })
  }
  console.log('  elev(deg) samples:', samples.filter((_, i) => i % 12 === 0).map((s) => s.elev.toFixed(0)).join(','))
  console.log('  twist(deg) samples:', samples.filter((_, i) => i % 12 === 0).map((s) => s.twist.toFixed(0)).join(','))
  console.log('  legAngle(deg)     :', samples.filter((_, i) => i % 12 === 0).map((s) => s.legSwing.toFixed(0)).join(','))
  // autocorrelation on elevation
  const sig = samples.map((s) => s.elev)
  const mean = sig.reduce((a, b) => a + b, 0) / sig.length
  const cen = sig.map((v) => v - mean)
  let best = -2, bestLag = 0
  for (let lag = 2; lag < N / 2; lag++) {
    let num = 0, d1 = 0, d2 = 0
    for (let i = 0; i + lag < sig.length; i++) { num += cen[i] * cen[i + lag]; d1 += cen[i] * cen[i]; d2 += cen[i + lag] * cen[i + lag] }
    const r = num / Math.sqrt(Math.max(1e-9, d1 * d2))
    if (r > best) { best = r; bestLag = lag }
  }
  console.log('  elevation: min', Math.min(...sig).toFixed(1), 'max', Math.max(...sig).toFixed(1), 'period', (bestLag * step).toFixed(2), 's  corr', best.toFixed(2))
  return { rig, nodes, dur, samples }
}

analyze('models/mountain_dragon.glb', 'MOUNTAIN DRAGON', {
  roles: {
    head: /Head_010/, pelvis: /Pelvis_03/, tail: /Tail_083/,
    wingRoot: /WingL_Arm/, wingTip: /WingL_Hand/, leg: /L Thigh/,
  },
})

analyze('models/black_dragon_with_idle_animation.glb', 'BLACK DRAGON', {
  roles: {
    head: /^head_022/, pelvis: /pelvic_2_03/, tail: /tail_1_04/,
    wingRoot: /w_C_L\.001/, wingTip: /w9_L_067/, leg: /Oberschenkel_L/,
  },
})
