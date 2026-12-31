/*
  PAGES: Collage and Portfolio show what the live page shows above their pieces, and the Collage heading is typed where it
  stands, on a computer and on a phone. In a browser over the tool (scripts/lib/pages-tool.mjs).
  Usage: node scripts/test-pages-still.mjs        SHOTS=<folder> also saves pictures.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const bundle = await buildPagesTool(root, 'pages-still')
const {check, done: finish} = checker({detailOnOk: false})

const image = (n) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-1200x1200-jpg`}})
const piece = (id, title, more = {}) => ({_id: id, _type: 'caseStudy', pageType: 'Grid Item', title, mainImage: image(id), ...more})
const page = (slug, more = {}) => ({_id: slug, _type: 'page', title: slug === 'collage' ? 'Collage | Studio' : 'Portfolio | Studio', slug: {current: slug}, sections: [], ...more})
const docs = () => ({
  collage: page('collage', {heading: 'My Collages'}), portfolio: page('portfolio'),
  a: piece('a', 'Collage - Newer 2025'), b: piece('b', 'Collage - Older 2023'), c: piece('c', 'A Tee'), s: piece('s', 'Secret', {category: 'Sketch'}),
})

const browser = await chromium.launch()
const errors = []
const SIZES = [{name: 'computer', opts: {viewport: {width: 1440, height: 900}}}, {name: 'phone', opts: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}}]
for (const size of SIZES) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  const name = size.name
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"><rect width="1200" height="1200" fill="#999"/></svg>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate((d) => { window.__docs = d; window.__route = {}; window.__groq = true }, docs())
  await p.addScriptTag({content: bundle})
  const phone = !!size.opts.hasTouch
  const wait = (ms = 300) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); await wait() }
  const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `${name}-${n}.png`)}) }
  const open = async (id) => { if (!(await p.locator(`[data-page-entry="${id}"]:visible`).count())) await tap('[data-back]'); await tap(`[data-page-entry="${id}"]`); await wait(700) }

  await open('collage')
  const shown = await p.locator('[data-still-piece]').evaluateAll((els) => els.map((e) => e.dataset.stillPiece))
  check(`${name}: the collages, oldest first, and nothing else`, shown.join() === 'b,a', shown.join())
  check(`${name}: nothing is written by looking`, !(await p.evaluate(() => (window.__tx ?? []).length)))
  await shot('collage')
  await tap('h1[data-still-heading]')
  await p.keyboard.press('Control+A'); await p.keyboard.type('Collage'); await p.keyboard.press('Enter'); await wait(900)
  const heading = await p.evaluate(() => (window.__docs['drafts.collage'] ?? window.__docs.collage).heading)
  check(`${name}: the heading is typed on the page`, heading === 'Collage', String(heading))

  await open('portfolio')
  const grid = await p.locator('[data-still-piece]').evaluateAll((els) => els.map((e) => e.dataset.stillPiece))
  check(`${name}: the grid, without sketches`, grid.length === 3 && !grid.includes('s'), grid.join())
  await shot('portfolio')
  await ctx.close()
}
check('no errors in the page', !errors.length, errors.join('\n'))
await browser.close()
finish()
