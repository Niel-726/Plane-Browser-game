const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
const i = s.indexOf("function Hg(");
console.log(s.slice(i, i+700).replace(/\s+/g," "));
