import * as THREE from 'three'

// Procedural flight rig for the imported GLB dragons.
//
// Why not the imported animation clips?
//   - mountain_dragon.glb "Take 001" is a 96.8s ground WALK cycle: 262 tracks,
//     ~688k keyframes, and 28.9% of those keyframes are on leg/limb bones.
//     That is exactly what made the dragons look like they were crawling
//     through the air, and the mixer had to evaluate 262 tracks per dragon
//     per frame.
//   - black_dragon_with_idle_animation.glb "Scene" is 22.5s with 708 tracks
//     (translation+scale on all 232 joints) - even more expensive, and its legs
//     still shuffle.
//
// Instead we author the motion ourselves on the model's own skeleton: a proper
// wing stroke, a tucked flight pose for the limbs, a travelling tail wave and
// a soft neck bob.
//
// Frames
//   Everything is computed in the MODEL frame (the top-most bone's frame), so
//   the rig keeps working while the dragon banks and turns in world space.
//   The model's own axes are never assumed - "forward", "right" and "up" are
//   all derived from the skeleton at load time:
//
//     forward = normalize(head - pelvis)              (along the spine)
//     right   = normalize(rightShoulder - leftShoulder)
//     up      = normalize(forward x right)             (dorsal side)
//
//   The dorsal sign is verified against the legs (which hang down), so the rig
//   self-corrects if an asset is re-exported with a different orientation.
//
// Flap axis
//   For a limb whose bind-pose span is `span`, the rotation axis is
//
//     axis = normalize(span x up)
//
//   because (span x up) x span == up for span perpendicular to up. Rotating
//   the limb by +theta about that axis therefore always sweeps its tip
//   TOWARD the dorsal side, and the rotation plane stays perpendicular to the
//   axis for any theta. Left and right wings get mirror-image axes from their
//   own geometry, so a single sign drives both symmetrically - no manual
//   mirroring and no per-asset constants.

const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _v3 = new THREE.Vector3()
const SIDES = ['L', 'R']

// Shared wing-lift curve. The body bob and the GLB wing bones use the same
// function, so the torso and wings move as one animal instead of drifting
// apart at high frame rates.
export function wingLift(phase, amp = 1) {
  const cycle = ((phase / (Math.PI * 2)) % 1 + 1) % 1
  const down = 0.4
  const strokeT = cycle < down ? cycle / down : (cycle - down) / (1 - down)
  const eased = strokeT * strokeT * (3 - 2 * strokeT)
  const stroke = cycle < down ? eased : 1 - eased
  return (stroke * 2 - 1) * amp
}

function collectBones(root) {
  if (root.isSkinnedMesh && root.skeleton) return root.skeleton.bones.slice()
  const bones = []
  root.traverse((o) => { if (o.isBone) bones.push(o) })
  return bones
}

function findBone(bones, pattern) {
  for (const b of bones) if (pattern.test(b.name)) return b
  return null
}

function findBones(bones, pattern) {
  return bones.filter((b) => pattern.test(b.name))
}

// Bone tables per model. Regexes match the sanitised GLB node names
// ("MountainDragon_ WingL_Arm_024_31" -> "MountainDragon_WingL_Arm_024_31").
const RIGS = {
  brown: {
    wings: {
      L: { root: /WingL_Arm/, mid: /WingL_ForeArm/, hand: /WingL_Hand/, tip: /WingL_FingerB_3/, fingers: /WingL_Finger/ },
      R: { root: /WingR_Arm/, mid: /WingR_ForeArm/, hand: /WingR_Hand/, tip: /WingR_FingerB_3/, fingers: /WingR_Finger/ },
    },
    hindLegs: [
      { hip: /R_Thigh/, knee: /R_Calf/, ankle: /R_HorseLink/ },
      { hip: /L_Thigh/, knee: /L_Calf/, ankle: /L_HorseLink/ },
    ],
    frontLegs: [
      { shoulder: /R_Clavicle/, elbow: /R_UpperArm/, wrist: /R_Forearm/ },
      { shoulder: /L_Clavicle/, elbow: /L_UpperArm/, wrist: /L_Forearm/ },
    ],
    tailRoot: /Tail_083/,
    tailBone: /Tail/,
    neckRoot: /Neck_06/,
    neckBone: /Neck/,
    head: /Head_010/,
    spine: [/Spine_04/, /Spine1_05/],
    headBone: /Head_010/,
    pelvis: /Pelvis_03/,
    leftShoulder: /WingL_Arm/,
    rightShoulder: /WingR_Arm/,
  },
  green: {
    wings: {
      // The black dragon's wing is: shoulder (w_C_L001) -> wrist (w_C_L_057)
      // -> three membrane-finger chains (w1..w9). There is no separate elbow.
      L: { root: /w_C_L001/, mid: /w_C_L_057/, tip: /w9_L_end/, fingers: /^w\d+_L/ },
      R: { root: /w_C_R001/, mid: /w_C_R_069/, tip: /w9_R_end/, fingers: /^w\d+_R/ },
    },
    hindLegs: [
      { hip: /Oberschenkel_L_08/, knee: /lowerleg_L_09/, ankle: /kneecap_Act_L/ },
      { hip: /Oberschenkel_R_012/, knee: /lowerleg_R_013/, ankle: /kneecap_Act_R/ },
    ],
    frontLegs: [
      { shoulder: /upper_arm_L_052/, elbow: /ik_underarm_L_053/, wrist: /Hand_L_0133/ },
      { shoulder: /upper_arm_R_054/, elbow: /ik_underarm_R_055/, wrist: /Hand_R_099/ },
    ],
    tailRoot: /tail_1_04/,
    tailBone: /^tail_/,
    neckRoot: /ACT_neck_4_01/,
    neckBone: /ACT_neck_/,
    head: /head_022/,
    spine: [/pelvic_2_03/, /breast_018/],
    headBone: /head_022/,
    pelvis: /pelvic_2_03/,
    leftShoulder: /w_C_L001/,
    rightShoulder: /w_C_R001/,
  },
}

// Walk down from `root` collecting descendants that match `pattern`, in order.
function chainFrom(root, pattern, max = 24) {
  const out = []
  if (!root) return out
  let level = [root]
  while (level.length && out.length < max) {
    const next = []
    for (const b of level) {
      for (const c of b.children) {
        if (c.isBone) {
          if (pattern.test(c.name)) out.push(c)
          next.push(c)
        }
      }
    }
    level = next
  }
  return out
}

export function createFlightRig(model, kind) {
  const spec = RIGS[kind]
  if (!spec || !model) return null

  const bones = collectBones(model)
  if (!bones.length) return null

  // Model frame = the top-most bone (its world rotation defines model space).
  let modelRoot = bones[0]
  for (const b of bones) {
    let p = b.parent
    while (p && p.isBone) p = p.parent
    if (!p) { modelRoot = b; break }
  }

  const modelQuat = new THREE.Quaternion()
  const modelQuatInv = new THREE.Quaternion()

  const refreshModelFrame = () => {
    modelRoot.updateWorldMatrix(true, true)
    modelRoot.getWorldQuaternion(modelQuat)
    modelQuatInv.copy(modelQuat).invert()
  }

  // World position of a bone.
  const worldPos = (bone, out) => {
    bone.updateWorldMatrix(true, false)
    return out.setFromMatrixPosition(bone.matrixWorld)
  }

  // Model-space position of a bone.
  const modelPos = (bone, out) => {
    worldPos(bone, out)
    return out.sub(_v3.setFromMatrixPosition(modelRoot.matrixWorld)).applyQuaternion(modelQuatInv)
  }

  // Model-space unit direction from `a` to `b`.
  const modelDir = (a, b, out) => {
    modelPos(b, out)
    modelPos(a, _v)
    return out.sub(_v).normalize()
  }

  // Bone orientation expressed in model space.
  const boneModelQuat = (bone, out) => {
    bone.updateWorldMatrix(true, false)
    bone.getWorldQuaternion(_q)
    return out.copy(modelQuatInv).multiply(_q)
  }

  // Convert a model-space axis into a bone's own local frame.
  const toBoneLocal = (bone, modelAxis, out) => {
    boneModelQuat(bone, _q2)
    return out.copy(modelAxis).applyQuaternion(_q2.invert())
  }

  // ---- derive the model's own axes from the skeleton -----------------------
  refreshModelFrame()

  const headBone = findBone(bones, spec.headBone)
  const pelvisBone = findBone(bones, spec.pelvis)
  const leftShoulder = findBone(bones, spec.leftShoulder)
  const rightShoulder = findBone(bones, spec.rightShoulder)

  if (!headBone || !pelvisBone || !leftShoulder || !rightShoulder) return null

  const FORWARD = new THREE.Vector3()
  const RIGHT = new THREE.Vector3()
  const UP = new THREE.Vector3()

  modelDir(pelvisBone, headBone, FORWARD)
  modelPos(rightShoulder, _v)
  modelPos(leftShoulder, _v2)
  RIGHT.copy(_v).sub(_v2).normalize()
  UP.crossVectors(FORWARD, RIGHT).normalize()

  // Sanity-check the dorsal sign against the legs (they hang down, so the
  // average leg direction should point away from `up`).
  const hipR = spec.hindLegs[0] && findBone(bones, spec.hindLegs[0].hip)
  const footR = spec.hindLegs[0] && findBone(bones, spec.hindLegs[0].ankle)
  if (hipR && footR) {
    modelDir(hipR, footR, _v)
    if (_v.dot(UP) > 0) UP.negate()
  }

  // ---- build the rig ------------------------------------------------------
  const swingAxis = (bone, dirModel, out) => {
    out.copy(dirModel).cross(UP)
    if (out.lengthSq() < 1e-8) out.copy(FORWARD)
    out.normalize()
    return toBoneLocal(bone, out, out)
  }

  // Axis for "rotate this bone so its span folds toward `target`".
  // With axis = normalize(span x target), rotating by +theta moves the span
  // toward `target` (since (span x target) x span is the component of target
  // perpendicular to span).
  const foldAxis = (bone, spanModel, targetModel, out) => {
    out.copy(spanModel).cross(targetModel)
    if (out.lengthSq() < 1e-8) out.copy(RIGHT)
    out.normalize()
    return toBoneLocal(bone, out, out)
  }

  const fixedAxis = (bone, modelAxis, out) => toBoneLocal(bone, modelAxis, out)

  const makeLimb = (rootBone, midBone, tipBone) => {
    if (!rootBone) return null
    const span = new THREE.Vector3()
    if (tipBone) modelDir(rootBone, tipBone, span)
    else span.copy(FORWARD)
    const axis = new THREE.Vector3()
    swingAxis(rootBone, span, axis)
    const out = { bone: rootBone, axis, rest: rootBone.quaternion.clone(), mid: null }
    if (midBone && tipBone && midBone !== rootBone) {
      const span2 = new THREE.Vector3()
      modelDir(midBone, tipBone, span2)
      const axis2 = new THREE.Vector3()
      swingAxis(midBone, span2, axis2)
      out.mid = midBone
      out.midAxis = axis2
      out.midRest = midBone.quaternion.clone()
    }
    return out
  }

  const wings = {}
  for (const side of ['L', 'R']) {
    const w = spec.wings[side]
    const rootBone = findBone(bones, w.root)
    const midBone = findBone(bones, w.mid)
    const handBone = w.hand ? findBone(bones, w.hand) : null
    const tipBone = findBone(bones, w.tip)
    const limb = makeLimb(rootBone, midBone, tipBone)
    if (!limb) continue
    if (handBone && handBone !== rootBone && handBone !== midBone && tipBone) {
      const span3 = new THREE.Vector3()
      modelDir(handBone, tipBone, span3)
      const axis3 = new THREE.Vector3()
      swingAxis(handBone, span3, axis3)
      limb.hand = handBone
      limb.handAxis = axis3
      limb.handRest = handBone.quaternion.clone()
    }
    // Membrane fingers: curl on the downstroke, spread on the recovery.
    limb.fingers = findBones(bones, w.fingers).map((b) => {
      const span = new THREE.Vector3()
      modelDir(b, b.children.find((c) => c.isBone) || b, span)
      const axis = new THREE.Vector3()
      swingAxis(b, span, axis)
      return { bone: b, axis, rest: b.quaternion.clone() }
    })
    wings[side] = limb
  }

  if (!wings.L && !wings.R) return null

  // Hind legs: tuck them under the body so the dragon reads as flying.
  // The thigh folds FORWARD (toward the chest) and the shin folds BACK, which
  // is the classic bird-like tucked-leg silhouette.
  const BACK = FORWARD.clone().negate()
  const hindLegs = []
  for (const set of spec.hindLegs) {
    const hip = findBone(bones, set.hip)
    const knee = findBone(bones, set.knee)
    const ankle = findBone(bones, set.ankle)
    if (!hip) continue
    const hipSpan = new THREE.Vector3()
    modelDir(hip, knee || hip, hipSpan)
    const entry = {
      hip,
      hipAxis: foldAxis(hip, hipSpan, FORWARD, new THREE.Vector3()),
      hipRest: hip.quaternion.clone(),
      knee: null,
    }
    if (knee && ankle) {
      const kneeSpan = new THREE.Vector3()
      modelDir(knee, ankle, kneeSpan)
      entry.knee = knee
      entry.kneeAxis = foldAxis(knee, kneeSpan, BACK, new THREE.Vector3())
      entry.kneeRest = knee.quaternion.clone()
    }
    hindLegs.push(entry)
  }

  // Front limbs: fold back and up against the chest.
  const frontLegs = []
  for (const set of spec.frontLegs) {
    const shoulder = findBone(bones, set.shoulder)
    const elbow = findBone(bones, set.elbow)
    const wrist = findBone(bones, set.wrist)
    if (!shoulder) continue
    const span = new THREE.Vector3()
    modelDir(shoulder, elbow || shoulder, span)
    const entry = {
      shoulder,
      axis: foldAxis(shoulder, span, BACK, new THREE.Vector3()),
      rest: shoulder.quaternion.clone(),
      elbow: null,
    }
    if (elbow && wrist) {
      const span2 = new THREE.Vector3()
      modelDir(elbow, wrist, span2)
      entry.elbow = elbow
      entry.elbowAxis = foldAxis(elbow, span2, FORWARD, new THREE.Vector3())
      entry.elbowRest = elbow.quaternion.clone()
    }
    frontLegs.push(entry)
  }

  const tailRoot = findBone(bones, spec.tailRoot)
  const tail = chainFrom(tailRoot, spec.tailBone, 16).map((b) => ({
    bone: b,
    axis: fixedAxis(b, UP, new THREE.Vector3()),
    rest: b.quaternion.clone(),
  }))

  const neckRoot = findBone(bones, spec.neckRoot)
  const neck = chainFrom(neckRoot, spec.neckBone, 8).map((b) => ({
    bone: b,
    axis: fixedAxis(b, RIGHT, new THREE.Vector3()),
    rest: b.quaternion.clone(),
  }))

  const head = headBone
    ? {
        bone: headBone,
        axis: fixedAxis(headBone, RIGHT, new THREE.Vector3()),
        rest: headBone.quaternion.clone(),
      }
    : null

  const spine = spec.spine.map((re) => {
    const b = findBone(bones, re)
    if (!b) return null
    return {
      bone: b,
      axis: fixedAxis(b, RIGHT, new THREE.Vector3()),
      rest: b.quaternion.clone(),
    }
  }).filter(Boolean)

  function applySwing(bone, axis, rest, angle) {
    if (!bone) return
    _q2.setFromAxisAngle(axis, angle)
    bone.quaternion.copy(rest).multiply(_q2)
  }

  // Accept (phase, amplitude) from the game (zero allocations at 30 Hz) while
  // keeping the object form used by the animation benchmark.
  let appliedTuck = -1
  function update(arg = {}, ampOverride) {
    const numeric = typeof arg === 'number'
    const time = numeric ? arg : (arg.time || 0)
    const flapSpeed = numeric ? 1 : (arg.flapSpeed ?? 2.4)
    const flapAmp = numeric ? (ampOverride ?? 0.85) : (arg.flapAmp ?? 0.85)
    const tuck = numeric ? 1 : (arg.tuck ?? 1)
    const t = time * flapSpeed
    const lift = wingLift(t, flapAmp)

    for (const side of SIDES) {
      const w = wings[side]
      if (!w) continue
      // Each side has its own geometry-derived axis, so one sign keeps both
      // wings in sync without manual mirroring.
      applySwing(w.bone, w.axis, w.rest, lift)
      if (w.mid) {
        // Elbow follows with a small lag -> the membrane trails the arm.
        applySwing(w.mid, w.midAxis, w.midRest, Math.sin(t - 0.85) * flapAmp * 0.42)
      }
      if (w.hand) {
        applySwing(w.hand, w.handAxis, w.handRest, Math.sin(t - 1.5) * flapAmp * 0.22)
      }
      if (w.fingers) {
        const curl = 0.1 + Math.max(0, -lift) * 0.3
        for (const f of w.fingers) applySwing(f.bone, f.axis, f.rest, curl)
      }
    }

    // Tuck the limbs into a flight pose (static offset, so the silhouette reads
    // as a gliding dragon instead of one walking on air).
    if (tuck !== appliedTuck) {
      appliedTuck = tuck
      for (const leg of hindLegs) {
        applySwing(leg.hip, leg.hipAxis, leg.hipRest, 1.15 * tuck)
        if (leg.knee) applySwing(leg.knee, leg.kneeAxis, leg.kneeRest, -1.7 * tuck)
      }
      for (const f of frontLegs) {
        applySwing(f.shoulder, f.axis, f.rest, 0.9 * tuck)
        if (f.elbow) applySwing(f.elbow, f.elbowAxis, f.elbowRest, -1.4 * tuck)
      }
    }

    // Tail: a travelling wave towards the tip.
    for (let i = 0; i < tail.length; i++) {
      const seg = tail[i]
      const amp = 0.06 + (i / Math.max(1, tail.length - 1)) * 0.16
      applySwing(seg.bone, seg.axis, seg.rest, Math.sin(t * 0.9 - i * 0.55) * amp)
    }

    // Neck + head: a soft bob, slightly lagging the wings.
    for (let i = 0; i < neck.length; i++) {
      const seg = neck[i]
      applySwing(seg.bone, seg.axis, seg.rest, Math.sin(t * 0.7 - 0.5 - i * 0.35) * (0.02 + i * 0.012))
    }
    if (head) applySwing(head.bone, head.axis, head.rest, Math.sin(t * 0.7 - 1.6) * 0.05)

    // Spine: subtle flex so the body breathes with the stroke.
    for (let i = 0; i < spine.length; i++) {
      const seg = spine[i]
      applySwing(seg.bone, seg.axis, seg.rest, Math.sin(t - i * 0.4) * 0.03)
    }
  }

  return {
    kind,
    update,
    describe: () => ({
      kind,
      bones: bones.length,
      wingL: wings.L?.bone.name || null,
      wingR: wings.R?.bone.name || null,
      wingTipL: findBone(bones, spec.wings.L.tip)?.name || null,
      fingers: wings.L ? wings.L.fingers.length : 0,
      tail: tail.length,
      neck: neck.length,
      hindLegs: hindLegs.length,
      frontLegs: frontLegs.length,
      forward: [+FORWARD.x.toFixed(3), +FORWARD.y.toFixed(3), +FORWARD.z.toFixed(3)],
      right: [+RIGHT.x.toFixed(3), +RIGHT.y.toFixed(3), +RIGHT.z.toFixed(3)],
      up: [+UP.x.toFixed(3), +UP.y.toFixed(3), +UP.z.toFixed(3)],
    }),
  }
}
