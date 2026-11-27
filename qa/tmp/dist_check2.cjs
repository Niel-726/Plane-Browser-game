const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
for (const pat of [/opacity=0\.18[^;]{0,80}/g, /\.children\.forEach\([^)]{0,40}material\.opacity/g]) {
  const m = s.match(pat);
  console.log(String(pat), "->", m ? m.slice(0,3).join(" || ") : "NOT FOUND");
}
// how many times does the Scene reset effect clear buildings?
const i = s.indexOf("buildings=[],K.farBuildings=[],c([])");
console.log("\ncontext:", s.slice(i-260, i+120).replace(/\s+/g," "));
