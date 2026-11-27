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
// dominant axis of rotation for a track, and dominant frequency via autocorrelation
function signal(file,target,path){
  const {json,bin}=loadGLB(file);
  const a=json.animations[0];
  for(const ch of a.channels){
    const nm=json.nodes[ch.target.node].name;
    if(!nm.includes(target)||ch.target.path!==path) continue;
    const s=a.samplers[ch.sampler];
    const inp=readAccessor(json,bin,s.input); const out=readAccessor(json,bin,s.output);
    const times=[];for(let i=0;i<inp.count;i++)times.push(inp.arr[i*inp.comps]);
    const q=out.arr;
    // build relative rotation vectors vs first sample
    const q0=[q[0],q[1],q[2],q[3]];
    const pts=[];
    for(let i=0;i<inp.count;i++){
      let a0=q0[0]*q[i*4]+q0[1]*q[i*4+1]+q0[2]*q[i*4+2]+q0[3]*q[i*4+3];
      let sign=a0<0?-1:1; a0=Math.abs(a0);
      const w=Math.min(1,a0);
      const ang=2*Math.acos(w);
      const s2=Math.sqrt(Math.max(0,1-w*w));
      if(s2<1e-6){pts.push([0,0,0]);continue;}
      pts.push([ (q[i*4+1]*q0[3]-q0[1]*q[i*4+3]+q[i*4+2]*q0[0]-q0[2]*q[i*4+3])*sign/s2*ang,
                 (q[i*4+2]*q0[3]-q0[2]*q[i*4+3]+q0[3]*q[i*4]-q0[3]*q[i*4])*0 + (q[i*4+3]*q0[1]-q0[3]*q[i*4+1])*0,
                 0]);
    }
    // simpler: compute axis-angle using quaternion difference directly
    const vecs=[];
    for(let i=0;i<inp.count;i++){
      let dot=q0[0]*q[i*4]+q0[1]*q[i*4+1]+q0[2]*q[i*4+2]+q0[3]*q[i*4+3];
      let sign=dot<0?-1:1; dot=Math.abs(dot);
      let dq=[(q[i*4]*q0[3]-q0[0]*q[i*4+3])*sign,(q[i*4+1]*q0[3]-q0[1]*q[i*4+3])*sign,(q[i*4+2]*q0[3]-q0[2]*q[i*4+3])*sign,(q[i*4+3]*q0[3]-q0[3]*q[i*4+3])*0];
      // dq = q * conj(q0)
      dq[3]=q[i*4+3]*q0[3]+q[i*4]*q0[0]+q[i*4+1]*q0[1]+q[i*4+2]*q0[2];
      dq[0]=q[i*4+3]*q0[0]-q[i*4]*q0[3]-q[i*4+1]*q0[2]+q[i*4+2]*q0[1];
      dq[1]=q[i*4+3]*q0[1]+q[i*4]*q0[2]-q[i*4+1]*q0[3]-q[i*4+2]*q0[0];
      dq[2]=q[i*4+3]*q0[2]-q[i*4]*q0[1]+q[i*4+1]*q0[0]-q[i*4+2]*q0[3];
      const n=Math.hypot(dq[0],dq[1],dq[2]);
      const ang=2*Math.atan2(n,dq[3]);
      vecs.push(n<1e-9?[0,0,0]:[dq[0]/n*ang,dq[1]/n*ang,dq[2]/n*ang]);
    }
    // dominant axis = eigenvector of sum of outer products (power iteration)
    let M=[[0,0,0],[0,0,0],[0,0,0]];
    for(const v of vecs){for(let i=0;i<3;i++)for(let j=0;j<3;j++)M[i][j]+=v[i]*v[j];}
    let ax=[1,0.3,0.1];
    for(let it=0;it<50;it++){
      const n=[0,0,0];
      for(let i=0;i<3;i++)for(let j=0;j<3;j++)n[i]+=M[i][j]*ax[j];
      const len=Math.hypot(...n)||1; ax=n.map(v=>v/len);
    }
    // project
    const proj=vecs.map(v=>v[0]*ax[0]+v[1]*ax[1]+v[2]*ax[2]);
    // resample at 20Hz over full duration
    const dur=times[times.length-1];
    const step=0.05;
    const N=Math.floor(dur/step);
    const sig=[];
    let idx=0;
    for(let k=0;k<=N;k++){
      const t=k*step;
      while(idx+1<inp.count && times[idx+1]<t) idx++;
      sig.push(proj[idx]);
    }
    // find period via autocorrelation
    const mean=sig.reduce((a,b)=>a+b,0)/sig.length;
    const cen=sig.map(v=>v-mean);
    let best=0,bestLag=0;
    for(let lag=4;lag<Math.min(600,sig.length-4);lag++){
      let num=0,den1=0,den2=0;
      for(let i=0;i+lag<sig.length;i++){num+=cen[i]*cen[i+lag];den1+=cen[i]*cen[i];den2+=cen[i+lag]*cen[i+lag];}
      const r=num/Math.sqrt(Math.max(1e-9,den1*den2));
      if(r>best){best=r;bestLag=lag;}
    }
    console.log(target, "axis",ax.map(v=>v.toFixed(2)).join(","), "ampDeg", (Math.max(...proj)-Math.min(...proj))*180/Math.PI/Math.max(...proj.map(Math.abs)||[1])*0+ (Math.max(...proj.map(Math.abs))*180/Math.PI).toFixed(1), "periodSec", (bestLag*step).toFixed(2), "corr", best.toFixed(2), "dur", dur.toFixed(1));
    // print coarse signal
    const coarse=[];for(let k=0;k<=40;k++){const i=Math.floor(k*(sig.length-1)/40);coarse.push((sig[i]*180/Math.PI).toFixed(0));}
    console.log("   signal(deg):", coarse.join(","));
    return;
  }
}
signal("models/mountain_dragon.glb","WingL_Arm","rotation");
signal("models/mountain_dragon.glb","WingL_ForeArm","rotation");
signal("models/mountain_dragon.glb","R Thigh","rotation");
signal("models/black_dragon_with_idle_animation.glb","w_C_L_057","rotation");
signal("models/black_dragon_with_idle_animation.glb","Oberschenkel_L","rotation");
