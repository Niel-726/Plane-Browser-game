const fs=require("fs");
function load(f){const buf=fs.readFileSync(f);const jsonLen=buf.readUInt32LE(12);return JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));}
const json=load("models/black_dragon_with_idle_animation.glb");
const nodes=json.nodes.map((n,i)=>i+":"+(n.name||"node"+i)+(n.mesh!==undefined?" [mesh "+n.mesh+"]":"")+(n.skin!==undefined?" [skin]":""));
console.log(nodes.join("\n"));
console.log("--- meshes:", json.meshes.map((m,i)=>i+":"+m.name).join(", "));
console.log("--- skin joints:", (json.skins[0]?.joints||[]).length);
console.log("--- clip track names (unique):");
const a=json.animations[0];
console.log([...new Set(a.channels.map(c=>json.nodes[c.target.node].name))].join(", "));
