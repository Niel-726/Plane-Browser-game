const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
for (const needle of ["#9aa0a6","formwork","Aggregates","storey","makeCanvas","_concrete"]) {
  const i=s.indexOf(needle);
  console.log(needle,"->",i<0?"NOT FOUND":"present @"+i);
}
// the concrete texture generator in dist
const j=s.indexOf("#9aa0a6");
if(j>0) console.log("\nconcrete ctx:\n", s.slice(Math.max(0,j-300), j+900).replace(/\s+/g," "));
