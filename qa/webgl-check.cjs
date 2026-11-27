// Reproduce WebGL context creation in a browser with no forced software-GL flags.
const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new', protocolTimeout: 120000,
    args: ['--no-sandbox'],
  })
  const page = await browser.newPage()
  if (process.argv.includes('--no-webgl')) {
    await page.evaluateOnNewDocument(() => {
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null
        return original.call(this, type, ...args)
      }
    })
  }
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 200)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })
  await page.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(6000)
  const result = await page.evaluate(() => {
    const c = document.createElement('canvas')
    return {
      hasWebGL2: !!c.getContext('webgl2'),
      hasWebGL1: !!c.getContext('webgl'),
      canvasCount: document.querySelectorAll('canvas').length,
      canvases: [...document.querySelectorAll('canvas')].map((c) => ({
        cls: c.className, w: c.width, h: c.height,
        parent: c.parentElement?.tagName,
        webgl: !!c.getContext('webgl2'),
      })),
      rootHTML: document.getElementById('root')?.innerHTML.slice(0, 200),
      fallbackVisible: document.body.innerText.includes('WEBGL UNAVAILABLE'),
    }
  })
  console.log(JSON.stringify({ result, errors }, null, 2))
  await browser.close()
})().catch((e) => { console.error(e); process.exitCode = 1 })
