const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
// The default branch of the city shape switch: find the LAST occurrence of "p.shape" chain
const i = s.lastIndexOf("p.shape===4");
console.log(s.slice(Math.max(0,i-2600), i+900).replace(/\s+/g," "));
