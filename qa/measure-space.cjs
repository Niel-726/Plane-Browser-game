// QA: measure geometry in MODEL-OBJECT space (the reference frame the rig should use).
const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const model = process.argv[2] || 'brown'

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
  })
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)))
  await page.goto(`http://localhost:5173/qa-dragon.html?model=${model}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await new Promise((r) => setTimeout(r, 30000))

  const out = await page.evaluate((modelKind) => {
    const scene = window.__qaScene
    let sk = null
    scene.traverse((o) => { if (o.isSkinnedMesh && !sk) sk = o })
    if (!sk) return { error: 'no skinned mesh' }
    const bones = sk.skeleton.bones
    const pick = (re) => bones.find((b) => re.test(b.name))

    // Reference frame = the model OBJECT (GLB root) that holds the skinned mesh.
    let modelObj = sk
    while (modelObj.parent && modelObj.parent !== scene) modelObj = modelObj.parent

    const mq = new (modelObj.quaternion.constructor)()
    modelObj.getWorldQuaternion(mq)
    const inv = mq.clone().invert()

    const THREE_V = sk.position.constructor
    const local = (b) => { const v = new THREE_V(); b.getWorldPosition(v); return v.applyQuaternion(inv) }
    const dir = (a, b) => {
      if (!a || !b) return null
      const p = local(a), q = local(b)
      const d = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }
      const l = Math.hypot(d.x, d.y, d.z) || 1
      return { x: +(d.x / l).toFixed(3), y: +(d.y / l).toFixed(3), z: +(d.z / l).toFixed(3) }
    }

    const names = modelKind === 'brown'
      ? {
          head: /Head_010/, pelvis: /Pelvis_03/, tailTip: /Tail10/, tailRoot: /Tail_083/,
          hipR: /R_Thigh/, footR: /R_Foot_062/, hipL: /L_Thigh/, footL: /L_Foot_074/,
          shoulderL: /WingL_Arm/, tipL: /WingL_FingerB_3/,
          shoulderR: /WingR_Arm/, tipR: /WingR_FingerB_3/,
          spine: /Spine1_05/, foreL: /L_UpperArm/, wristL: /L_Forearm/,
        }
      : {
          head: /head_022/, pelvis: /pelvic_2_03/, tailTip: /ik_ACT_tail_5_end/, tailRoot: /tail_1_04/,
          hipR: /Oberschenkel_R_012/, footR: /kneecap_Act_R_014/, hipL: /Oberschenkel_L_08/, footL: /kneecap_Act_L_010/,
          shoulderL: /w_C_L\.001$/, tipL: /w9_L_end/,
          shoulderR: /w_C_R\.001$/, tipR: /w9_R_end/,
          spine: /breast_018/, foreL: /upper_arm_L_052/, wristL: /ik_underarm_L_053/,
        }

    const b = {}
    for (const [k, re] of Object.entries(names)) b[k] = pick(re)
    const res = { found: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v ? v.name : 'MISSING'])) }
    res.headMinusPelvis = dir(b.pelvis, b.head)
    res.pelvisMinusTailRoot = dir(b.tailRoot, b.pelvis)
    res.tailTipMinusPelvis = dir(b.pelvis, b.tailTip)
    res.legR = dir(b.hipR, b.footR)
    res.legL = dir(b.hipL, b.footL)
    res.wingSpanL = dir(b.shoulderL, b.tipL)
    res.wingSpanR = dir(b.shoulderR, b.tipR)
    res.spineDir = dir(b.pelvis, b.spine)
    res.forearmDir = dir(b.foreL, b.wristL)
    // cross(span, up) and cross(spanR, up) -> expected flap axes
    const cross = (a, c) => ({ x: a.y * c.z - a.z * c.y, y: a.z * c.x - a.x * c.z, z: a.x * c.y - a.y * c.x })
    const up = { x: 0, y: 1, z: 0 }
    if (res.wingSpanL) res.flapAxisL = cross(res.wingSpanL, up)
    if (res.wingSpanR) res.flapAxisR = cross(res.wingSpanR, up)
    // model object world quaternion (so we can confirm the frame)
    res.modelQuat = [mq.x, mq.y, mq.z, mq.w].map((v) => +v.toFixed(3))
    return res
  }, model)

  console.log(model.toUpperCase())
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
