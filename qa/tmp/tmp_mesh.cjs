const fs=require("fs");
function loadGLB(file){const buf=fs.readFileSync(file);const jsonLen=buf.readUInt32LE(12);return JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));}
const md=loadGLB("models/mountain_dragon.glb");
console.log("MD meshes:", md.meshes.map((m,i)=>i+":"+m.name).join(", "));
for(const i of [0,1,2,3,4,5,6,7,8,105,106,107,108]){
  const n=md.nodes[i]; if(!n){console.log(i,"missing");continue;}
  console.log("MD node",i,n.name,"mesh",n.mesh,"skin",n.skin,"T",JSON.stringify(n.translation||null),"R",JSON.stringify(n.rotation||null),"children",JSON.stringify(n.children||[]));
}
console.log("MD scene roots:", JSON.stringify(md.scenes[md.scene||0].nodes));
const bd=loadGLB("models/black_dragon_with_idle_animation.glb");
console.log("BD meshes:", bd.meshes.map((m,i)=>i+":"+m.name).join(", "));
for(const i of [0,1,2,3,9,10,243,244,245,246,247]){
  const n=bd.nodes[i]; if(!n){console.log(i,"missing");continue;}
  console.log("BD node",i,n.name,"mesh",n.mesh,"skin",n.skin,"T",JSON.stringify(n.translation||null),"R",JSON.stringify(n.rotation||null),"children",JSON.stringify(n.children||[]));
}
console.log("BD scene roots:", JSON.stringify(bd.scenes[bd.scene||0].nodes));
