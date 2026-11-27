const fs=require("fs");
function loadGLB(file){
  const buf=fs.readFileSync(file);
  const jsonLen=buf.readUInt32LE(12);
  const json=JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));
  return json;
}
function quatToMat(q){ // [x,y,z,w]
  const [x,y,z,w]=q;
  const m=new Array(16).fill(0);
  const x2=x+x,y2=y+y,z2=z+z;
  const xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2,wx=w*x2,wy=w*y2,wz=w*z2;
  m[0]=1-(yy+zz); m[1]=xy+wz; m[2]=xz-wy; m[3]=0;
  m[4]=xy-wz; m[5]=1-(xx+zz); m[6]=yz+wx; m[7]=0;
  m[8]=xz+wy; m[9]=yz-wx; m[10]=1-(xx+yy); m[11]=0;
  m[12]=0;m[13]=0;m[14]=0;m[15]=1;
  return m;
}
function mul(a,b){ // a*b column-major 4x4
  const o=new Array(16).fill(0);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++){
    let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];
    o[c*4+r]=s;
  }
  return o;
}
function compose(n){
  const t=n.translation||[0,0,0], q=n.rotation||[0,0,0,1], s=n.scale||[1,1,1];
  const m=quatToMat(q);
  for(let c=0;c<3;c++){ m[c*4+0]*=s[0]; m[c*4+1]*=s[1]; m[c*4+2]*=s[2]; }
  m[12]=t[0];m[13]=t[1];m[14]=t[2];
  return m;
}
function analyze(file,label,wanted){
  const json=loadGLB(file);
  const n=json.nodes.length;
  const parent=new Array(n).fill(-1);
  json.nodes.forEach((node,i)=>(node.children||[]).forEach(c=>{parent[c]=i;}));
  const world=new Array(n);
  const order=[];
  (function dfs(i){ order.push(i); (json.nodes[i].children||[]).forEach(dfs); })(0);
  for(const i of order){
    const local=compose(json.nodes[i]);
    world[i]= parent[i]>=0 ? mul(world[parent[i]],local) : local;
  }
  console.log("### "+label);
  for(const [key,re] of wanted){
    const idx=json.nodes.findIndex(nd=>new RegExp(re,"i").test(nd.name||""));
    if(idx<0){console.log("  ",key,"NOT FOUND");continue;}
    const w=world[idx];
    const pos=[w[12],w[13],w[14]];
    // forward = -Z axis of world matrix
    const fwd=[-w[8],-w[9],-w[10]];
    const up=[w[4],w[5],w[6]];
    console.log("  ",key, "pos", pos.map(v=>v.toFixed(1)).join(","), "fwd(-Z)", fwd.map(v=>v.toFixed(2)).join(","), "up(Y)", up.map(v=>v.toFixed(2)).join(","));
  }
}
analyze("models/mountain_dragon.glb","MD",[
  ["pelvis","Pelvis_03"],["spine","Spine_04"],["head","Head_010"],["neck","Neck_06"],
  ["wingL_arm","WingL_Arm"],["wingL_fore","WingL_ForeArm"],["wingL_hand","WingL_Hand"],["wingL_fingerA1","WingL_FingerA_1"],["wingL_fingerB3","WingL_FingerB_3"],
  ["wingR_arm","WingR_Arm"],["wingR_fore","WingR_ForeArm"],["wingR_hand","WingR_Hand"],
  ["tailRoot","Tail_083"],["tailTip","Tail10"],["Rthigh","R Thigh"],["Rfoot","R Foot"],["Lthigh","L Thigh"],
]);
console.log();
analyze("models/black_dragon_with_idle_animation.glb","BD",[
  ["pelvic2","pelvic_2_03"],["breast","breast_018"],["head","head_022"],["neck4","ACT_neck_4"],
  ["wCL001","w_C_L.001_056"],["wCL057","w_C_L_057"],["w1L","w1_L_058"],["w9L","w9_L_069"],["w9R","w9_R_079"],["wCL_R","w_C_R_069"],
  ["upperarmL","upper_arm_L_052"],["HandL","Hand_L_0133"],["thighL","Oberschenkel_L_08"],["lowerlegL","lowerleg_L_09"],
  ["tail1","tail_1_04"],["tail3","tail_3_06"],
]);
