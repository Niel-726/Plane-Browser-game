const fs=require("fs");
function loadGLB(file){
  const buf=fs.readFileSync(file);
  const jsonLen=buf.readUInt32LE(12);
  const json=JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));
  let off=12, bin=null;
  while(off<buf.length){ const len=buf.readUInt32LE(off); const type=buf.readUInt32LE(off+4); if(type===0x004E4942){bin=buf.slice(off+8,off+8+len);break;} off+=8+len+((4-(len%4))%4); }
  return {json,bin};
}
function readAccessor(json,bin,idx){
  const ac=json.accessors[idx]; const bv=json.bufferViews[ac.bufferView];
  const comps={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[ac.type];
  const arr=new Float32Array(ac.count*comps);
  const base=(bv.byteOffset||0)+(ac.byteOffset||0);
  for(let i=0;i<arr.length;i++) arr[i]=bin.readFloatLE(base+i*4);
  return {arr,comps,count:ac.count};
}
function quatDot(q1,q2){ return Math.abs(q1[0]*q2[0]+q1[1]*q2[1]+q1[2]*q2[2]+q1[3]*q2[3]); }
function analyze(file,label,targets){
  const {json,bin}=loadGLB(file);
  const a=json.animations[0];
  console.log("### "+label+" clip "+a.name+" channels "+a.channels.length);
  for(const ch of a.channels){
    const nm=json.nodes[ch.target.node].name;
    if(!targets.some(t=>nm.includes(t))) continue;
    const s=a.samplers[ch.sampler];
    const inp=readAccessor(json,bin,s.input); const out=readAccessor(json,bin,s.output);
    const path=ch.target.path;
    if(path==="translation"){
      const t0=inp.arr[0], tEnd=inp.arr[(inp.count-1)*inp.comps];
      console.log("  "+nm+" translation t0="+t0.toFixed(2)+" tEnd="+tEnd.toFixed(2)+" keys="+inp.count);
      continue;
    }
    if(path!=="rotation") continue;
    const times=[];for(let i=0;i<inp.count;i++)times.push(inp.arr[i*inp.comps]);
    const q=out.arr; const N=16; const samp=[];
    for(let k=0;k<=N;k++){
      const t=times[times.length-1]*k/N;
      let idx=0; while(idx+1<times.length && times[idx+1]<t) idx++;
      samp.push([q[idx*4],q[idx*4+1],q[idx*4+2],q[idx*4+3]]);
    }
    let maxDev=0; const angles=[];
    for(const s2 of samp){ const ang=2*Math.acos(Math.min(1,quatDot(samp[0],s2))); maxDev=Math.max(maxDev,ang); angles.push((ang*180/Math.PI).toFixed(0)); }
    console.log("  "+nm+" rot keys="+inp.count+" tEnd="+times[times.length-1].toFixed(1)+" maxDevDeg="+(maxDev*180/Math.PI).toFixed(1)+" angles="+angles.join(","));
  }
}
analyze("models/mountain_dragon.glb","MD",["WingL_Arm","WingL_ForeArm","R Thigh","L Thigh","Pelvis_03","Spine_04","root_01","Tail_083","Head_010"]);
console.log();
analyze("models/black_dragon_with_idle_animation.glb","BD",["w_C_L_057","w_C_R_069","Oberschenkel","pelvic_2","breast","tail_1","head_022","root_0167"]);
