// Offline analysis of the two dragon GLB rigs: computes a flight rig descriptor
// (bone names + local flap axes) directly from the bind pose.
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
// --- quaternion helpers ---
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
const qConj = (q) => [-q[0], -q[1], -q[2], q[3]]
const qNorm = (q) => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
const qAxisAngle = (axis, ang) => {
  const s = Math.sin(ang / 2)
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2)]
}
const qRot = (q, v) => {
  const [x, y, z, w] = q
  const ix = w * v[0] + y * v[2] - z * v[1]
  const iy = w * v[1] + z * v[0] - x * v[2]
  const iz = w * v[2] + x * v[1] - y * v[0]
  const iw = -x * v[0] - y * v[1] - z * v[2]
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ]
}
const qFromMat3 = (m) => {
  const m00 = m[0], m01 = m[3], m02 = m[6], m10 = m[1], m11 = m[4], m12 = m[7], m20 = m[2], m21 = m[5], m22 = m[8]
  const trace = m00 + m11 + m22
  let x, y, z, w
  if (trace > 0) { const s = 0.5 / Math.sqrt(trace + 1); w = 0.25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s }
  return qNorm([x, y, z, w])
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a) => Math.hypot(...a)
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const deg = (r) => (r * 180) / Math.PI

class Rig {
  constructor(file) {
    const { json, bin } = loadGLB(file)
    this.json = json; this.bin = bin
    this.parent = new Array(json.nodes.length).fill(-1)
    json.nodes.forEach((n, i) => (n.children || []).forEach((c) => { this.parent[c] = i }))
    this.order = []
    const dfs = (i) => { this.order.push(i); (json.nodes[i].children || []).forEach(dfs) }
    dfs(0)
    this.index = {}
    json.nodes.forEach((n, i) => { if (n.name) this.index[n.name] = i })
    this.local = []; this.world = []
    for (let i = 0; i < json.nodes.length; i++) { this.local.push(new Float64Array(16)); this.world.push(new Float64Array(16)) }
    this.update(0)
  }
  update(t) {
    const json = this.json
    for (const i of this.order) {
      const node = json.nodes[i]
      const tr = node.translation || [0, 0, 0]
      const rot = node.rotation || [0, 0, 0, 1]
      const sc = node.scale || [1, 1, 1]
      composeTRS(tr, rot, sc, this.local[i])
      const p = this.parent[i]
      if (p >= 0) matMul(this.world[p], this.local[i], this.world[i])
      else this.world[i].set(this.local[i])
    }
  }
  pos(i) { const m = this.world[i]; return [m[12], m[13], m[14]] }
  worldQuat(i) {
    const m = this.world[i]
    return qFromMat3([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]])
  }
  localQuat(i) { return this.json.nodes[i].rotation || [0, 0, 0, 1] }
}

function find(rig, re) {
  const key = Object.keys(rig.index).find((n) => re.test(n))
  return key === undefined ? -1 : rig.index[key]
}

function analyze(file, label, cfg) {
  console.log('\n########## ' + label + '  (' + file + ')')
  const rig = new Rig(file)
  const I = {}
  for (const [role, re] of Object.entries(cfg.roles)) I[role] = find(rig, re)
  for (const [role, i] of Object.entries(I)) if (i < 0) console.log('  MISSING', role)

  const pelvis = rig.pos(I.pelvis)
  const head = rig.pos(I.head)
  const forward = norm(sub(head, pelvis))
  // model up: legs hang toward -Y (verified: feet below pelvis)
  const up = [0, 1, 0]
  console.log('  pelvis', pelvis.map((v) => v.toFixed(1)).join(','), 'head', head.map((v) => v.toFixed(1)).join(','))
  console.log('  bodyForward(unit)', forward.map((v) => v.toFixed(3)).join(','), ' bodyUp', up.join(','))

  // Wing side analysis: span direction from root -> tip
  for (const side of ['L', 'R']) {
    const rootI = I['wingRoot' + side]
    const tipI = I['wingTip' + side]
    const rootP = rig.pos(rootI)
    const tipP = rig.pos(tipI)
    const span = norm(sub(tipP, rootP))
    console.log(`  --- wing ${side}: root=${rig.json.nodes[rootI].name}`)
    console.log('      span(unit)', span.map((v) => v.toFixed(3)).join(','), ' dot(span,fwd)=', dot(span, forward).toFixed(3))
    const q = rig.worldQuat(rootI)
    const axisLocal = qRot(qConj(q), forward) // bone-local axis matching body forward
    console.log('      axisLocal(bodyFwd)', axisLocal.map((v) => v.toFixed(4)).join(','))
    // verify: rotate about axisLocal by +0.1 rad -> where does tip move?
    const qRest = rig.localQuat(rootI)
    const delta = qAxisAngle(axisLocal, 0.1)
    // local (parent-space) rotation applied before qRest:  qNew = delta * qRest
    const qNew = qMul(delta, qRest)
    // rebuild world matrix for root and recompute tip world pos
    const parentQ = I.pelvis >= 0 ? rig.worldQuat(rig.parent[rootI]) : [0, 0, 0, 1]
    const wq = qMul(parentQ, qNew)
    const oldTip = rig.pos(tipI)
    const rel = sub(oldTip, rootP)
    const newTip = add(rig.pos(rootI), qRot(wq, sub(rig.pos(tipI), rig.pos(rig.parent[rootI]))))
    const d = sub(newTip, oldTip)
    console.log('      tip move for +0.1rad:', d.map((v) => v.toFixed(2)).join(','),
      ' | up comp', dot(d, up).toFixed(2), ' | fwd comp', dot(d, forward).toFixed(2))
  }

  // Tail / neck bones present?
  console.log('  tail chain:', cfg.tailChain.map((re) => {
    const i = find(rig, re)
    return i < 0 ? 'MISSING(' + re.source + ')' : rig.json.nodes[i].name
  }).join(' -> '))
  console.log('  neck chain:', cfg.neckChain.map((re) => {
    const i = find(rig, re)
    return i < 0 ? 'MISSING(' + re.source + ')' : rig.json.nodes[i].name
  }).join(' -> '))
  console.log('  legs:', cfg.legs.map((re) => {
    const i = find(rig, re)
    return i < 0 ? 'MISSING(' + re.source + ')' : rig.json.nodes[i].name
  }).join(', '))
  return { rig, I, forward }
}

analyze('models/mountain_dragon.glb', 'MOUNTAIN DRAGON (brown)', {
  roles: {
    pelvis: /Pelvis_03/, head: /Head_010/,
    wingRootL: /WingL_Arm/, wingTipL: /WingL_FingerB_3/,
    wingRootR: /WingR_Arm/, wingTipR: /WingR_FingerB_3/,
  },
  tailChain: [/Tail_083/, /Tail1_084/, /Tail2_085/, /Tail3_086/, /Tail4_087/, /Tail5_088/, /Tail6_089/, /Tail7_090/, /Tail8_091/, /Tail9_092/, /Tail10_093/],
  neckChain: [/Neck_06/, /Neck1_07/, /Neck2_08/, /Neck3_09/, /Head_010/],
  legs: [/R_Thigh/, /L_Thigh/, /R_Calf/, /L_Calf/, /R_HorseLink/, /L_HorseLink/, /R_Foot/, /L_Foot/],
})

analyze('models/black_dragon_with_idle_animation.glb', 'BLACK DRAGON (green)', {
  roles: {
    pelvis: /pelvic_2_03/, head: /head_022/,
    wingRootL: /w_C_L_057/, wingTipL: /w9_L_end_0193/,
    wingRootR: /w_C_R_069/, wingTipR: /w9_R_end_0186/,
  },
  tailChain: [/tail_1_04/, /tail_2_05/, /tail_3_06/],
  neckChain: [/ACT_neck_4_01/, /ACT_neck_3_019/, /ACT_neck_2_020/, /ACT_neck_1_021/, /head_022/],
  legs: [/Oberschenkel_L_08/, /Oberschenkel_R_012/, /lowerleg_L_09/, /lowerleg_R_013/],
})
