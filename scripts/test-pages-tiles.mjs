/*
  PAGES: a Mosaic and a Gather are drawn as the site lays them out, and their pictures are added, ordered, changed and
  taken out in the picture panel, on a computer and on a phone. In a browser over the tool (scripts/lib/pages-tool.mjs).
  Usage: node scripts/test-pages-tiles.mjs        SHOTS=<folder> also saves pictures.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const bundle = await buildPagesTool(root, 'pages-tiles')
const {check, done: finish} = checker({detailOnOk: false})

const ref = (n) => `image-${n}abc-${n === 'b' ? '800x1200' : '1200x800'}-jpg`
const image = (n) => ({_type: 'image', asset: {_type: 'reference', _ref: ref(n)}})
const piece = (id, title) => ({_id: id, _type: 'caseStudy', pageType: 'Grid Item', title, category: 'Print', mainImage: image(id)})
const docs = () => ({
  here: {_id: 'here', _type: 'caseStudy', pageType: 'Case Study', title: 'Open One', slug: {current: 'here'}, orderRank: '0|1:', sections: [
    {_type: 'gridSection', _key: 'mo', tiles: [{_type: 'gridPicture', _key: 'ta', image: image('a'), caption: 'Kept'}, {_type: 'gridPicture', _key: 'tb', image: image('b')}]},
    {_type: 'gatherSection', _key: 'ga', openFirst: true, side: 'left', pieces: [{_type: 'reference', _key: 'ra', _ref: 'pa'}, {_type: 'reference', _key: 'rb', _ref: 'pb'}]},
  ]},
  pa: piece('pa', 'Alpha'), pb: piece('pb', 'Beta'), pc: piece('pc', 'Gamma'),
  sk: {...piece('sk', 'Secret'), category: 'Sketch'},
})
const assets = ['a', 'b', 'c'].map((n) => ({_id: ref(n), _type: 'sanity.imageAsset', originalFilename: `${n}.jpg`, _createdAt: '2024-01-01T00:00:00Z'}))

const browser = await chromium.launch()
const errors = []
const SIZES = [{name: 'computer', opts: {viewport: {width: 1440, height: 900}}}, {name: 'phone', opts: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}}]
for (const size of SIZES) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  const name = size.name
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#999"/></svg>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, a]) => { window.__docs = d; window.__assets = a; window.__route = {}; window.__groq = true }, [docs(), assets])
  await p.addScriptTag({content: bundle})
  const phone = !!size.opts.hasTouch
  const wait = (ms = 300) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); await wait() }
  const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `${name}-${n}.png`)}) }
  if (!(await p.locator('[data-page-entry]').count())) await tap('[data-back]')
  await tap('[data-page-entry="here"]'); await wait(800)
  const sec = (k) => p.evaluate((k) => (window.__docs['drafts.here'] ?? window.__docs.here).sections.find((s) => s._key === k), k)
  const tiles = async () => (await sec('mo')).tiles
  const chosen = async () => (await sec('ga')).pieces.map((r) => r._ref)

  /* drawn by the site's own components, in Pages' frame */
  const drawn = p.frameLocator('iframe[data-site]')
  await p.waitForSelector('[data-page][data-drawn]')
  await wait(600)
  check(`${name}: the Mosaic is drawn with its pictures`, (await drawn.locator('.mosaic__tile img').count()) === 2)
  check(`${name}: the Gather is drawn with its pieces, the opening one first`, (await drawn.locator('.gather-block__tile img').count()) === 2
    && await drawn.locator('.gather-block__tile[data-piece="pa"]').evaluate((e) => e.classList.contains('is-open')))
  await shot('page')

  await tap('[data-item="mo"]')
  await tap('[data-change-image]')
  check(`${name}: the Mosaic's pictures open in the panel`, (await p.locator('[data-listed]').count()) === 2)
  await tap(`[data-picture="${ref('c')}"]`)
  check(`${name}: a picture is added, and the panel stays`, (await tiles()).length === 3 && (await p.locator('[data-listed]').count()) === 3)
  await shot('mosaic-panel')
  const first = p.locator('[data-listed="ta"] [data-list-change]')
  await first.focus(); await p.keyboard.press('Alt+ArrowRight'); await wait()
  check(`${name}: pictures are put in order`, (await tiles()).map((t) => t._key).slice(0, 2).join() === 'tb,ta')
  if (!phone) {
    const a = await p.locator('[data-listed="ta"]').boundingBox(), b = await p.locator('[data-listed="tb"]').boundingBox()
    await p.mouse.move(a.x + 20, a.y + 20); await p.mouse.down(); await p.mouse.move(b.x + 10, b.y + 20, {steps: 8}); await p.mouse.up(); await wait()
    check(`${name}: dragging puts it back first`, (await tiles())[0]._key === 'ta', (await tiles()).map((t) => t._key).join())
  }
  await tap('[data-listed="tb"] [data-list-change]')
  await tap(`[data-picture="${ref('c')}"]`)
  const changed = (await tiles()).find((t) => t._key === 'tb')
  check(`${name}: a picked picture is changed, not added`, (await tiles()).length === 3 && changed.image.asset._ref === ref('c'))
  await tap('[data-listed="ta"] [data-list-remove] button')
  check(`${name}: a picture is taken out`, (await tiles()).map((t) => t._key).includes('ta') === false && (await tiles()).length === 2)
  await tap('[data-pictures-close]')
  check(`${name}: the page shows the change`, (await drawn.locator('.mosaic__tile').count()) === 2)

  await tap('[data-item="ga"]')
  await tap('[data-change-image]')
  const offered = await p.locator('[data-piece-pick]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  check(`${name}: the Gather offers the other pieces, never a sketch`, offered.join() === 'Gamma', offered.join())
  await shot('gather-panel')
  await tap('[data-piece-pick="pc"]')
  check(`${name}: a piece is added`, (await chosen()).join() === 'pa,pb,pc')
  await p.locator('[data-listed="rb"] [data-list-change]').focus(); await p.keyboard.press('Alt+ArrowLeft'); await wait()
  check(`${name}: pieces are put in order`, (await chosen()).join() === 'pb,pa,pc', (await chosen()).join())
  await tap('[data-listed="ra"] [data-list-remove] button')
  check(`${name}: a piece is taken out`, (await chosen()).join() === 'pb,pc')
  await tap('[data-pictures-close]')
  await tap('[data-undo]')
  check(`${name}: Undo brings it back`, (await chosen()).join() === 'pb,pa,pc', (await chosen()).join())
  await ctx.close()
}
check('no errors in the page', !errors.length, errors.join('\n'))
await browser.close()
finish()
