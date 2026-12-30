/*
  PAGES: a picture's caption and a picture row's heading, typed where they stand, on a page and on a post, on a computer
  and on a phone. In a browser over the tool (scripts/lib/pages-tool.mjs).
  Usage: node scripts/test-pages-captions.mjs        SHOTS=<folder> also saves pictures.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const bundle = await buildPagesTool(root, 'pages-captions')
const {check, done: finish} = checker({detailOnOk: false})

const pic = (key, more = {}) => ({_type: 'mediaImage', _key: key, image: {_type: 'image', asset: {_ref: `image-${key}abc-1200x800-jpg`}}, ...more})
const linked = [{_type: 'block', _key: 'c', style: 'normal', markDefs: [{_type: 'link', _key: 'l', href: 'https://example.com/'}], children: [{_type: 'span', _key: 'c0', text: 'By ', marks: []}, {_type: 'span', _key: 'c1', text: 'Luke', marks: ['l']}]}]
const rows = () => [
  {_type: 'mediaRowSection', _key: 'fr', heading: 'A row heading', items: [pic('one', {caption: 'A caption'}), pic('two', {caption: linked})]},
  {_type: 'mediaRowSection', _key: 'sr', items: [pic('bare')]},
]
const words = {_type: 'block', _key: 'a', style: 'normal', markDefs: [], children: [{_type: 'span', _key: 'as', text: 'Words', marks: []}]}
const docs = () => ({
  pg1: {_id: 'pg1', _type: 'page', title: 'Captions', slug: {current: 'captions'}, sections: rows()},
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: [words, ...rows()]},
})

const browser = await chromium.launch()
const errors = []
const SIZES = [{name: 'computer', opts: {viewport: {width: 1440, height: 900}}}, {name: 'phone', opts: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}}]
async function open(size, id) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${size.name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${size.name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"/>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate((d) => { window.__docs = d; window.__route = {} }, docs())
  await p.addScriptTag({content: bundle})
  const phone = !!size.opts.hasTouch
  const wait = (ms = 250) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.scrollIntoViewIfNeeded(); /* near its start, where the words are: a phone's plus stands over the middle of a gap */
    const at = sel.includes('heading') ? {position: {x: 8, y: 10}} : {}
    if (phone) await l.tap(at); else await l.click(at); await wait() }
  if (!(await p.locator('[data-page-entry]').count())) await tap('[data-back]')
  await tap(`[data-page-entry="${id}"]`); await wait(600)
  const list = () => p.evaluate((id) => { const d = window.__docs[`drafts.${id}`] ?? window.__docs[id]; return d.sections ?? d.body }, id)
  const row = async (k) => (await list()).find((s) => s._key === k)
  const item = async (r, k) => (await row(r)).items.find((i) => i._key === k)
  const said = (c) => (Array.isArray(c) ? c.map((b) => b.children.map((s) => s.text).join('')).join('\n') : c)
  const writes = () => p.evaluate(() => (window.__tx ?? []).length)
  const typing = () => p.locator('[data-typing]').count()
  const away = async () => { await p.evaluate(() => document.activeElement?.blur()); await wait(400) }
  /* the cursor at the end of what is typed in, or all of it chosen */
  const end = () => p.keyboard.press('End')
  const rubOut = async () => { await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Backspace') }
  const picture = (k) => (id === 'bp1' ? `[data-row-item="${k}"]` : `[data-item="${k}"]`)
  return {p, ctx, phone, wait, tap, list, row, item, said, writes, typing, away, end, rubOut, picture, name: `${size.name} ${id === 'bp1' ? 'post' : 'page'}`}
}

for (const size of SIZES) for (const id of ['pg1', 'bp1']) {
  const t = await open(size, id), {p, name} = t

  /* looking writes nothing */
  await t.tap('[data-caption="one"]')
  check(`${name}: a press on a caption puts the cursor in it`, (await t.typing()) === 1)
  check(`${name}: the buttons are Link, with no Bold`, (await p.locator('[data-link]:visible').count()) >= 1 && (await p.locator('[data-bold]:visible').count()) === 0 && (await p.locator('[data-change-image]:visible').count()) === 0)
  await t.away()
  check(`${name}: looking writes nothing`, (await t.writes()) === 0)

  await t.tap('[data-caption="one"]'); await t.end(); await p.keyboard.type(' two'); await p.keyboard.press('ControlOrMeta+b'); await p.keyboard.type(' #'); await p.keyboard.press('Enter'); await t.wait(400)
  const c1 = (await t.item('fr', 'one')).caption
  check(`${name}: what is typed in a caption is saved, and Enter ends it`, t.said(c1) === 'A caption two #' && (await t.typing()) === 0, JSON.stringify(c1))
  check(`${name}: a caption takes no bold`, c1?.[0]?.children?.every((s) => !s.marks.length), JSON.stringify(c1))

  await t.tap('[data-caption="two"]'); await t.end(); await p.keyboard.press('Home'); await p.keyboard.type('Photo '); await t.away()
  const c2 = (await t.item('fr', 'two')).caption
  check(`${name}: a link in a caption is kept`, t.said(c2) === 'Photo By Luke' && c2[0].markDefs[0]?.href === 'https://example.com/' && c2[0].children.some((s) => s.text === 'Luke' && s.marks.includes('l')), JSON.stringify(c2))

  await t.tap('[data-caption="one"]'); await t.rubOut(); await t.away()
  check(`${name}: a caption rubbed out is gone`, !(await t.item('fr', 'one')).caption, JSON.stringify((await t.item('fr', 'one')).caption))

  await t.tap('[data-row-heading]')
  if (!t.phone) check(`${name}: a heading has no buttons, and no empty box of them`, (await p.locator('[data-bar]').count()) === 0)
  await t.end(); await p.keyboard.type(' here'); await p.keyboard.press('Enter'); await t.wait(400)
  check(`${name}: a row heading is typed where it stands`, (await t.row('fr')).heading === 'A row heading here', JSON.stringify((await t.row('fr')).heading))
  await t.tap('[data-row-heading]'); await t.rubOut(); await t.away()
  check(`${name}: a heading rubbed out is gone`, !(await t.row('fr')).heading, JSON.stringify((await t.row('fr')).heading))

  /* a picture with neither: the two buttons */
  await t.tap(t.picture('bare'))
  check(`${name}: a picked picture with no words has Caption and Heading`, (await p.locator('[data-bar-caption]:visible').count()) === 1 && (await p.locator('[data-bar-heading]:visible').count()) === 1)
  const before = await t.writes()
  await t.tap('[data-bar-caption]')
  check(`${name}: Caption puts the cursor under the picture, and writes nothing yet`, (await t.typing()) === 1 && (await t.writes()) === before)
  await p.keyboard.type('New words'); await t.wait()
  if (id === 'pg1') {
    const clear = await p.evaluate(() => { const a = document.querySelector('[data-caption="bare"]').getBoundingClientRect(), b = document.querySelector('[data-item="bare"]').getBoundingClientRect(); return a.top >= b.bottom - 1 && a.height > 10 })
    check(`${name}: the new caption stands under its picture`, clear)
  }
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `caption-${size.name}-${id}.png`)})
  await t.away()
  check(`${name}: the new caption is saved`, t.said((await t.item('sr', 'bare')).caption) === 'New words', JSON.stringify(await t.item('sr', 'bare')))

  await t.tap(t.picture('bare'))
  if (!(await p.locator('[data-bar-heading]:visible').count())) await t.tap(t.picture('bare'))
  check(`${name}: with a caption there, only Heading is offered`, (await p.locator('[data-bar-caption]:visible').count()) === 0 && (await p.locator('[data-bar-heading]:visible').count()) === 1)
  await t.tap('[data-bar-heading]')
  await p.keyboard.type('Second row'); await p.keyboard.press('Enter'); await t.wait(400)
  check(`${name}: the new heading is saved`, (await t.row('sr')).heading === 'Second row', JSON.stringify(await t.row('sr')))
  await t.tap('[data-undo]'); await t.wait(500)
  check(`${name}: Undo takes the new heading away, and only that`, !(await t.row('sr')).heading && t.said((await t.item('sr', 'bare')).caption) === 'New words', JSON.stringify(await t.row('sr')))
  await t.tap('[data-redo]'); await t.wait(500)
  check(`${name}: Redo brings it back`, (await t.row('sr')).heading === 'Second row', JSON.stringify(await t.row('sr')))
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `saved-${size.name}-${id}.png`)})
  await t.ctx.close()
}

check('no errors in the browser', !errors.length, errors.join('\n'))
await browser.close()
finish()
