const fs = require("fs")
const p = "src/game/Dragon.jsx"
const lines = fs.readFileSync(p, "utf8").split(/\r?\n/)
const start = lines.findIndex((l) => l.startsWith("  return ("))
console.log("return at", start+1)
for (let i = start; i < start + 30; i++) console.log(i+1, lines[i])
