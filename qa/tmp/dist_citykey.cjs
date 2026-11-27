const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
const i = s.indexOf("missionId:");
// find the City element usage in the Scene (the one with key)
const re = /w\.jsx\([A-Za-z0-9_$]+,\{[^}]*missionId[^}]*\}\)/g;
const m = s.match(re);
console.log("City usage candidates:", m ? m.slice(0,6).join("\n") : "none");
