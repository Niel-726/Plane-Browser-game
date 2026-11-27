const fs=require("fs");
function load(f){const buf=fs.readFileSync(f);const jsonLen=buf.readUInt32LE(12);return JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));}
function comps(json, accIdx, type){
  const ac=json.accessors[accIdx]; const bv=json.bufferViews[ac.bufferView];
  const bin=fs.readFileSync("models/_bin"); // placeholder
  return ac;
}
function readAccessor(json, binBuf, idx){
  const ac=json.accessors[idx]; const bv=json.bufferViews[ac.bufferView];
  const start=bv.byteOffset||0; const n=ac.count; const comps={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[ac.type];
  const arr=new Float32Array(n*comps);
  const base=start+(ac.byteOffset||0);
  for(let i=0;i<n*comps;i++) arr[i]=binBuf.readFloatLE(base+i*4);
  return {arr,comps};
}
function binChunk(file){
  const buf=fs.readFileSync(file);
  let off=12;
  while(off<buf.length){
    const len=buf.readUInt32LE(off); const type=buf.readUInt32LE(off+4);
    if(type===0x004E4942) return buf.slice(off+8,off+8+len);
    off+=8+len+((4-(len%4))%4);
  }
  return null;
}
function analyze(file, label, wantNames){
  const buf=fs.readFileSync(file);
  const jsonLen=buf.readUInt32LE(12);
  const json=JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));
  const binBuf=binChunk(file);
  for(const a of json.animations){
    const interp=new Set((a.samplers||[]).map(s=>s.interpolation||"LINEAR"));
    let dur=0;
    for(const ch of a.channels){ const s=a.samplers[ch.sampler]; const inp=readAccessor(json,binBuf,s.input); dur=Math.max(dur, inp.arr[inp.arr.length-1]); }
    console.log(label, "clip:", a.name, "duration:", dur.toFixed(2), "interp:", [...interp].join(","), "channels:", a.channels.length);
    for(const ch of a.channels){
      const nm=json.nodes[ch.target.node].name;
      if(!wantNames.some(w=>new RegExp(w,"i").test(nm))) continue;
      const s=a.samplers[ch.sampler];
      const out=readAccessor(json,binBuf,s.output);
      const q=out.arr; const n=out.comps===4? out.arr.length/4 : 0;
      if(ch.target.path!=="rotation"||n<2){console.log("   ",nm,ch.target.path,"keys",n);continue;}
      let maxAng=0;
      const q0=[q[0],q[1],q[2],q[3]];
      for(let i=1;i<n;i++){
        const qi=[q[i*4],q[i*4+1],q[i*4+2],q[i*4+3]];
        let dot=Math.abs(q0[0]*qi[0]+q0[1]*qi[1]+q0[2]*qi[2]+q0[3]*qi[3]);
        dot=Math.min(1,dot); const ang=2*Math.acos(dot);
        if(ang>maxAng) maxAng=ang;
      }
      console.log("   ",nm, ch.target.path, "keys",n, "maxDev(deg)", (maxAng*180/Math.PI).toFixed(1));
    }
  }
}
analyze("models/mountain_dragon.glb","MD",["WingL_Arm","WingR_Arm","WingL_ForeArm","Thigh","Spine_04","Pelvis","Tail_083","Head_010"]);
analyze("models/black_dragon_with_idle_animation.glb","BD",["w_C_L","w_C_R","upper_arm","Oberschenkel","pelvic_2","breast","tail_1","head_022","w1_L","w1_R"]);
