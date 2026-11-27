const fs=require("fs");
for (const f of ["models/mountain_dragon.glb","models/black_dragon_with_idle_animation.glb"]) {
  const buf=fs.readFileSync(f);
  const jsonLen=buf.readUInt32LE(12);
  const json=JSON.parse(buf.slice(20,20+jsonLen).toString("utf8"));
  console.log("=== "+f);
  for (const a of json.animations) {
    const names=[...new Set((a.channels||[]).map(c=>(json.nodes[c.target.node]&&json.nodes[c.target.node].name)||("node"+c.target.node)))];
    console.log("clip:",a.name,"tracks:",names.length);
    console.log(names.join("\n  "));
    console.log("--- sampler inputs:", [...new Set((a.samplers||[]).map(s=>s.input))].join(","));
    const acc=json.accessors;
    for(const inp of [...new Set((a.samplers||[]).map(s=>s.input))]){
      const ac=acc[inp]; if(ac) console.log("   input accessor", inp, "count", ac.count, "min", JSON.stringify(ac.min), "max", JSON.stringify(ac.max));
    }
  }
}
