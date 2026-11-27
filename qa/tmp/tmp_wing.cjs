const fs=require("fs");
function load(f){
  const buf=fs.readFileSync(f);
  const jsonLen=buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));
}
for(const f of ["models/mountain_dragon.glb","models/black_dragon_with_idle_animation.glb"]){
  const json=load(f);
  console.log("=== "+f);
  const nodeNames=json.nodes.map((n,i)=>({i,name:n.name||"node"+i}));
  console.log("wing-ish nodes:", nodeNames.filter(n=>/wing|flap|membrane/i.test(n.name)).map(n=>n.i+":"+n.name).join("\n  "));
  console.log("leg-ish nodes:", nodeNames.filter(n=>/thigh|calf|foot|toe|oberschenkel|lowerleg|horselink|leg_|kneecap|finger/i.test(n.name)).map(n=>n.i+":"+n.name).join(", "));
  const skin=(json.skins||[])[0];
  if(skin) console.log("joint names sample:", skin.joints.map(j=>(json.nodes[j]&&json.nodes[j].name)||("n"+j)).filter(n=>/wing/i.test(n)).join(", "));
}
