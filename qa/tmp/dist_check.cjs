const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
// aurora opacity bug (group has no .material)
const aur = s.match(/\.material\.opacity=0\.18[^;]{0,60}/g);
console.log("aurora opacity line:", aur ? aur.join(" | ") : "not found (fixed/absent)");
// buildings wipe in scene reset
const wipe = s.match(/buildings=\[\][^;]{0,80}/g);
console.log("buildings=[] occurrences:", wipe ? wipe.length : 0);
if (wipe) console.log("  sample:", wipe.slice(0,3).join(" || "));
