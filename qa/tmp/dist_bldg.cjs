const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
for (const needle of ["RoundedBoxGeometry","beveledBox","concreteTexture","panelTexture"]) {
  const i=s.indexOf(needle);
  console.log(needle,"->",i<0?"NOT FOUND":"present @"+i);
}
// find the building mesh material in dist
const j=s.indexOf("bumpScale");
console.log("\nbuilding material ctx:\n", s.slice(Math.max(0,j-700), j+260).replace(/\s+/g," "));
