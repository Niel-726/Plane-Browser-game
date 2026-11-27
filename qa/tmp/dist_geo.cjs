const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
// Find how dist built the city core mesh (boxGeometry vs rounded)
const j = s.indexOf("castShadow", s.indexOf("bevel"));
// search for the roundedBox import in dist
for (const needle of ["roundedBox","RoundedBox","roundBox","beveledBox","boxGeometry"]) {
  const i=s.indexOf(needle);
  console.log(needle,"->",i<0?"NOT FOUND":"present @"+i);
}
// Look for the city building shape branch: find "cylinderGeometry" near "args:[i.w/2"
const k = s.indexOf("cylinderGeometry");
console.log("\nctx around city cylinder:\n", s.slice(Math.max(0,k-900), k+200).replace(/\s+/g," "));
