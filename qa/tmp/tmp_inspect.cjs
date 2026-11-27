const fs=require("fs");
for (const f of ["models/mountain_dragon.glb","models/black_dragon_with_idle_animation.glb"]) {
  const buf=fs.readFileSync(f);
  const jsonLen=buf.readUInt32LE(12);
  const json=JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));
  console.log("=== "+f);
  console.log("animations:", (json.animations||[]).map(a=>a.name+" ("+(a.channels||[]).length+"ch)").join(", "));
  console.log("meshes:", (json.meshes||[]).length, "nodes:", (json.nodes||[]).length, "skins:", (json.skins||[]).length);
  const skin=(json.skins||[])[0];
  if(skin) console.log("skin joints:", skin.joints.length, "skeleton:", skin.skeleton);
  const names=(json.nodes||[]).map((n,i)=>i+":"+(n.name||"<noname>")+(n.children?" children:"+n.children.length:"")).join("\n  ");
  console.log("  nodes:\n  "+names.slice(0,6000));
}
