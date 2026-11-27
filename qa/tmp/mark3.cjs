const fs = require("fs")
const p = "src/game/Dragon.jsx"
const lines = fs.readFileSync(p, "utf8").split(/\r?\n/)
for (let i = 985; i < 1002; i++) console.log(i+1, JSON.stringify(lines[i]))
