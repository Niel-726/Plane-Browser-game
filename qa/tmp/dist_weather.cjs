const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
const i=s.indexOf("Stormy Skies");
console.log("weather fn (dist):\n", s.slice(Math.max(0,i-420), i+520).replace(/\s+/g," "));
const j=s.indexOf('attach="fog"');
console.log("\nfog usage (dist):\n", s.slice(Math.max(0,j-200), j+220).replace(/\s+/g," "));
