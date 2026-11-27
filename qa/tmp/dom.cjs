const puppeteer = require("puppeteer-core")
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
;(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", protocolTimeout: 300000,
    args: ["--no-sandbox","--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader","--disable-dev-shm-usage"] })
  const page = await browser.newPage()
  await page.goto("http://localhost:5173", { waitUntil: "domcontentloaded", timeout: 90000 })
  await new Promise(r => setTimeout(r, 8000))
  const tree = await page.evaluate(() => {
    const out = []
    const walk = (el, depth) => {
      if (depth > 4) return
      out.push("  ".repeat(depth) + el.tagName + " id=" + (el.id||"-") + " cls=" + String(el.className||"").slice(0,40))
      for (const c of el.children) walk(c, depth+1)
    }
    walk(document.body, 0)
    return out.join("\n")
  })
  console.log(tree)
  await browser.close()
})()
