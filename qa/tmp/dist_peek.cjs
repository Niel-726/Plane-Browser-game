const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
const i=s.indexOf("b05e42");
console.log("dist contains new per-mission palette:", i>=0);
console.log(s.slice(Math.max(0,i-700), i+300).replace(/\s+/g," "));
