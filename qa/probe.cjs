const puppeteer = require('puppeteer-core')
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
;(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
    args: ['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'] })
  const page = await browser.newPage()
  page.on('requestfailed', r => console.log('[reqfail]', r.url(), r.failure()?.errorText))
  page.on('response', r => { if (r.status() >= 400) console.log('[http' + r.status() + ']', r.url()) })
  page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0,400)))
  page.on('console', m => { const t = m.text(); if (/error|Error|Unable|failed|Failed/i.test(t)) console.log('[' + m.type() + ']', t.slice(0,400)) })
  await page.goto('http://localhost:5173/qa-dragon.html?model=brown', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await new Promise(r => setTimeout(r, 25000))
  await browser.close()
})()
