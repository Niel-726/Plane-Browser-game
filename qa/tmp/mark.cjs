const fs = require("fs")
const p = "src/game/Dragon.jsx"
const lines = fs.readFileSync(p, "utf8").split(/\r?\n/)
// lines are 0-indexed here; file line N == lines[N-1]
const start = 605 // "if (!model) {" block start (search below)
console.log("605:", lines[604])
console.log("606:", lines[605])
console.log("670:", lines[669])
console.log("695:", lines[694])
