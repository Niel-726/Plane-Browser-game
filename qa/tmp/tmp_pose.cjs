const fs=require("fs");
function load(f){const buf=fs.readFileSync(f);const jsonLen=buf.readUInt32LE(12);return JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));}
function show(json, idxs){
  for(const i of idxs){
    const n=json.nodes[i];
    if(!n){console.log(i,"missing");continue;}
    console.log(i, n.name, "parent?", "children:", JSON.stringify(n.children||[]), "T:", JSON.stringify(n.translation||null), "R:", JSON.stringify(n.rotation||null), "S:", JSON.stringify(n.scale||null));
  }
}
const md=load("models/mountain_dragon.glb");
console.log("== mountain dragon");
console.log("node13 children:", JSON.stringify(md.nodes[13].children));
show(md,[13,14,15,16,17,18,19,20,22,23,24,34,35,36,70,71,72,73,82,83,84,85,12,11,10,9,8]);
const bd=load("models/black_dragon_with_idle_animation.glb");
console.log("== black dragon");
console.log("node13 (pelvic_2) children:", JSON.stringify(bd.nodes[13].children));
console.log("node33 (breast) children:", JSON.stringify(bd.nodes[33].children));
console.log("node12 (__0_02) children:", JSON.stringify(bd.nodes[12].children));
show(bd,[12,13,33,19,20,25,26,36,37,40,90,93,96,97,111,112,128,151,193,214,216,224,226,241,3,10,11]);
