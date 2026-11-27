// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does a micro-voxel WWII fighter read at gameplay scale (48-256 px)?
// Date: 2026-11-23
// Headless capture + measurement for index.html. Uses the project's existing
// puppeteer-core dependency and the installed Chrome. Writes screenshots into
// renders/ and prints the measured metrics as JSON.

import puppeteer from 'puppeteer-core'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const shots = resolve(here, 'renders')
mkdirSync(shots, { recursive: true })

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const url = pathToFileURL(resolve(here, 'index.html')).href

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--allow-file-access-from-files', '--force-device-scale-factor=1', '--hide-scrollbars'],
})

try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 1100, deviceScaleFactor: 1 })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

  await page.goto(url, { waitUntil: 'load' })
  await page.waitForFunction('window.__metricsReady === true', { timeout: 30000 })

  const metrics = await page.evaluate(() => window.__metrics)
  console.log(JSON.stringify({ errors, metrics }, null, 2))

  for (const [sel, name] of [['#ladder', 'ladder'], ['#mock', 'mock'], ['#zoom', 'zoom'], ['#density', 'density']]) {
    const el = await page.$(sel)
    if (el) await el.screenshot({ path: resolve(shots, name + '.png') })
  }
  await page.screenshot({ path: resolve(shots, 'full.png'), fullPage: true })
  console.log('\nshots written to ' + shots)
} finally {
  await browser.close()
}
