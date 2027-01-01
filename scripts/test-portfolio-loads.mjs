/*
  /portfolio fetches pictures as people reach them. It once asked for all of them on arrival, about 250 and 30 MB
  (imagesLoaded, 1 Jan 2027). Checked on the built page, computer and phone, with blank pictures:
    - only pictures that are shown, and not far down the page, are asked for before anyone scrolls
    - no tile lies over another once the page has settled, and again after scrolling to the end
  Usage: node scripts/test-portfolio-loads.mjs   (after npm run build; DIST=folder to point elsewhere)
*/
import {existsSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {checker} from './lib/check.mjs'

const dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist')
if (!existsSync(path.join(dist, 'portfolio/index.html'))) {
  console.log('FAIL  no built /portfolio: run npm run build')
  process.exit(1)
}
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml'}
const server = http.createServer(async (req, res) => {
  let file = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (!path.extname(file)) file = path.join(file, 'index.html')
  try {
    const body = await readFile(path.join(dist, file))
    res.writeHead(200, {'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream'}).end(body)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((ok) => server.listen(0, ok))
const url = `http://localhost:${server.address().port}/portfolio/`

const {check, done} = checker()
const browser = await chromium.launch()

/** Pairs of shown tiles that lie over each other by more than a rounding. */
const overlaps = (page) => page.evaluate(() => {
  const boxes = [...document.querySelectorAll('.pf-grid .pf-item')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect())
  let n = 0
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) n++
  }))
  return {n, tiles: boxes.length}
})

for (const [width, height] of [[1440, 900], [390, 844]]) {
  const page = await browser.newPage({viewport: {width, height}})
  // A video's still comes from YouTube, and is 4:3 whatever the page says.
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>'}))
  const asked = new Set()
  page.on('request', (r) => { if (r.resourceType() === 'image') asked.add(r.url()) })
  await page.goto(url, {waitUntil: 'load'})
  await page.waitForTimeout(3000)
  const before = [...asked]
  // Chromium fetches lazy pictures up to 2500px below the screen on a slow line, and a little of the layout moves as it
  // settles: past 3000px nothing should have been asked for.
  const near = new Set(await page.evaluate((reach) => [...document.images]
    .filter((i) => i.offsetParent && i.getBoundingClientRect().top < reach)
    .map((i) => i.currentSrc), height + 3000))
  const far = before.filter((u) => !near.has(u))
  check(`${width}: only pictures near the screen are fetched on arrival`, !far.length, far.length ? `${far.length} of ${before.length}, e.g. ${far[0].slice(-70)}` : `${before.length} fetched`)
  const all = await page.evaluate(() => document.querySelectorAll('.pf-grid .pf-item__img').length)
  // A phone's grid is so short that all of it is near the screen.
  if (width > 900) check(`${width}: the rest wait`, before.length < all, `${before.length} fetched, ${all} tiles`)
  const first = await overlaps(page)
  check(`${width}: no tile over another on arrival`, first.tiles > 50 && !first.n, `${first.n} pairs, ${first.tiles} tiles`)
  for (let y = 0; y < await page.evaluate(() => document.body.scrollHeight); y += height) {
    await page.evaluate((to) => window.scrollTo(0, to), y)
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(1500)
  const end = await overlaps(page)
  check(`${width}: nor after scrolling to the end`, !end.n, `${end.n} pairs`)
  check(`${width}: and the rest arrive on the way`, asked.size > before.length, `${asked.size} in all`)
  await page.close()
}
await browser.close()
server.close()
done()
