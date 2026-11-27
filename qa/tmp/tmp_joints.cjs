const fs=require("fs");
function loadGLB(file){const buf=fs.readFileSync(file);const jsonLen=buf.readUInt32LE(12);return JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));}
function sanitize(n){ return n.replace(/\s/g,"_").replace(/[\[\]\.:\/]/g,""); }
for (const [f,label] of [["models/mountain_dragon.glb","MD"],["models/black_dragon_with_idle_animation.glb","BD"]]) {
  const json=loadGLB(f);
  const skin=json.skins[0];
  const joints=skin.joints.map(j=>json.nodes[j].name);
  console.log("=== "+label+" skin joints "+joints.length);
  const want = label==="MD"
    ? [/WingL_Arm/,/WingR_Arm/,/WingL_ForeArm/,/WingR_ForeArm/,/Pelvis_03/,/Head_010/,/Tail_083/,/Tail10/,/R_Thigh/,/L_Thigh/,/Spine_04/,/Spine1/]
    : [/w_C_L/,/w_C_R/,/w1_L/,/w1_R/,/pelvic_2/,/head_022/,/tail_1_04/,/tail_3_06/,/Oberschenkel/,/lowerleg/,/breast_018/,/upper_arm/];
  const parent=new Array(json.nodes.length).fill(-1);
  json.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>parent[c]=i));
  for(const re of want){
    const hits=joints.filter(n=>re.test(n));
    const extra = json.nodes.map((n,i)=>({n,i})).filter(x=>re.test(x.n.name||"") && !joints.includes(x.n.name)).map(x=>x.n.name+" (node, parent="+(parent[x.i]>=0?json.nodes[parent[x.i]].name:"-")+")");
    console.log("  ", re.source.padEnd(20), "joints:", hits.length? hits.join(","):"NONE", extra.length? " || nonjoint: "+extra.join(","):"");
  }
}
