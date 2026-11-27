const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
// find definition of Hg (used as geometry for city shapes)
const m = s.match(/Hg\s*=\s*\([^)]*\)\s*=>\s*\{[\s\S]{0,400}?\}/);
console.log("Hg def:\n", m ? m[0].replace(/\s+/g," ") : "not matched");
const m2 = s.match(/function Hg\([^)]*\)\{[\s\S]{0,400}?\}/);
console.log("\nHg fn:\n", m2 ? m2[0].replace(/\s+/g," ") : "not matched");
// what class is used?
const i = s.indexOf("Hg=");
console.log("\naround Hg=:\n", s.slice(Math.max(0,i-120), i+600).replace(/\s+/g," "));
