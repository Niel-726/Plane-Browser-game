const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
// Find the destructible core city map() in dist: look for the shape branch with b.w/2 cylinder
const idx = s.indexOf("args:[", s.indexOf("castShadow", 1000000));
// simpler: search for a segment containing "/2,i.w/2" style cylinder args for buildings
const re = /cylinderGeometry",\{args:\[\w+\.w\/2,\w+\.w\/2,\w+\.h,14\]\}/g;
const m = s.match(re);
console.log("dist city cylinder (shape 3) found:", !!m);
if (m) {
  const i = s.indexOf(m[0]);
  console.log(s.slice(Math.max(0,i-1500), i+900).replace(/\s+/g," "));
}
