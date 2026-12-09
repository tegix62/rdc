/*
  The client room on a phone (iPhone 13), on the clickable demo.
  Geometry, not screenshots: touch targets are at least 44px, the Loom runs full
  width with its caption beneath (beside it the caption was a ~100px column), and
  nothing pushes the page sideways.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium, devices} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch()
const page = await (await browser.newContext({...devices['iPhone 13']})).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
for (let i = 0; i < 240; i++) { try { if (await page.locator('#bar [data-room]').count()) break } catch {} await page.waitForTimeout(500) }
await page.waitForTimeout(3000)
await page.click('#bar [data-view="client"]').catch(() => {})
await page.click('#bar [data-room="halfmoon-coffee"]').catch(() => {})
await page.waitForSelector('#room .ph', {timeout: 20000})
await page.waitForTimeout(1500)

const small = await page.evaluate(() => [...document.querySelectorAll('#room .ph button, #room .ph a')].map((e) => { const r = e.getBoundingClientRect(); return {t: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height)} }).filter((x) => x.w > 0 && x.h < 44))
check('every button and link in the room is at least 44px tall', small.length === 0, JSON.stringify(small))
const barH = await page.evaluate(() => Math.round(document.querySelector('#room .ph .pbar').getBoundingClientRect().height))
check('the sticky bar takes no more than 90px of the screen', barH <= 90, String(barH))
check('the Loom runs full width, its caption beneath', (await page.locator('#room .ph .c4 .pvid').count()) === 0 && (await page.locator('#room .ph .pvid').count()) >= 1)
check('nothing pushes the page sideways', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)))
check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
