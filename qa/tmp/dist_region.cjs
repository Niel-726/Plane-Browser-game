const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
function ctx(needle, before, after){
  const i=s.indexOf(needle);
  if(i<0) return "NOT FOUND: "+needle;
  return s.slice(Math.max(0,i-before), i+after).replace(/\s+/g," ");
}
console.log("--- regionConfig golden storm (dist):");
console.log(ctx("Golden Storm", 200, 420));
console.log("\n--- groundTint usage (dist):");
console.log(ctx("groundTint", 120, 220));
