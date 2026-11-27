const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
const i=s.indexOf('attach:"fog"');
console.log("fog ctx (dist):\n", s.slice(Math.max(0,i-700), i+200).replace(/\s+/g," "));
