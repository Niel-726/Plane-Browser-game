const fs=require("fs");
const f=fs.readdirSync("dist/assets").find(n=>/^index-.*\.js$/.test(n));
const s=fs.readFileSync("dist/assets/"+f,"utf8");
for (const needle of ["Stormy Skies","Frozen Blizzard","Ash Rain","8a94a6","dbeafe","93c5fd"]) {
  const i=s.indexOf(needle);
  console.log(needle, "->", i<0?"NOT FOUND":(" @"+i+" ctx: "+s.slice(Math.max(0,i-260),i+160).replace(/\s+/g," ")));
  console.log();
}
