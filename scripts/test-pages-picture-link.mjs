/*
  PAGES: the link that makes a picture in a row open a case study, chosen by the case study's picture and name, on a page and
  on a post, on a computer and on a phone. In a browser over the tool (scripts/lib/pages-tool.mjs).
  Usage: node scripts/test-pages-picture-link.mjs        SHOTS=<folder> also saves pictures.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const bundle = await buildPagesTool(root, 'pages-picture-link')
const {check, done: finish} = checker({detailOnOk: false})

const asset = (n) => ({_type: 'image', asset: {_ref: `image-${n}abc-1200x800-jpg`}})
const study = (id, title, more = {}) => ({_id: id, _type: 'caseStudy', pageType: 'Case Study', title, slug: {current: id}, mainImage: asset(id), sections: [], ...more})
const rows = () => [{_type: 'mediaRowSection', _key: 'fr', items: [{_type: 'mediaImage', _key: 'one', image: asset('one')}, {_type: 'mediaVideo', _key: 'vid', videoSrc: 'https://video.test/a.mp4'}]}]
const words = {_type: 'block', _key: 'a', style: 'normal', markDefs: [], children: [{_type: 'span', _key: 'as', text: 'Words', marks: []}]}
const docs = () => ({
  here: study('here', 'Open One', {sections: rows(), orderRank: '0|1:'}),
  alpha: study('alpha', 'Alpha Club', {orderRank: '0|2:'}),
  beta: study('beta', 'Beta Coffee', {orderRank: '0|3:'}),
  'drafts.gamma': study('drafts.gamma', 'Not Published Yet', {orderRank: '0|4:'}),
  piece: study('piece', 'A Piece', {pageType: 'Grid Item'}),
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: [words, {...rows()[0], items: [rows()[0].items[0]]}]},
})

const browser = await chromium.launch()
const errors = []
const SIZES = [{name: 'computer', opts: {viewport: {width: 1440, height: 900}}}, {name: 'phone', opts: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}}]
for (const size of SIZES) for (const id of ['here', 'bp1']) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  const name = `${size.name} ${id === 'bp1' ? 'post' : 'case study'}`
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"/>'}))
  await p.route(/video\.test/, (r) => r.fulfill({status: 204, body: ''}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate((d) => { window.__docs = d; window.__route = {}; window.__groq = true }, docs())
  await p.addScriptTag({content: bundle})
  const phone = !!size.opts.hasTouch
  const wait = (ms = 300) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.scrollIntoViewIfNeeded(); if (phone) await l.tap(); else await l.click(); await wait() }
  if (!(await p.locator('[data-page-entry]').count())) await tap('[data-back]')
  await tap(`[data-page-entry="${id}"]`); await wait(600)
  const item = (k) => p.evaluate(([id, k]) => { const d = window.__docs[`drafts.${id}`] ?? window.__docs[id]; return (d.sections ?? d.body).find((s) => s._key === 'fr').items.find((i) => i._key === k) }, [id, k])
  const writes = () => p.evaluate(() => (window.__tx ?? []).length)
  const picture = (k) => (id === 'bp1' ? `[data-row-item="${k}"]` : `[data-item="${k}"]`)
  const listed = () => p.locator('[data-work-choose]').allInnerTexts()

  await tap(picture('one'))
  check(`${name}: a picked picture has the link button, and no pencil`, (await p.locator('[data-bar-link]:visible').count()) === 1 && (await p.locator('[data-bar-edit]:visible').count()) === 0)
  await tap('[data-bar-link]')
  const names = (await listed()).map((t) => t.trim())
  check(`${name}: it shows the other published case studies, in their order`, names.join('|') === (id === 'here' ? 'Alpha Club|Beta Coffee' : 'Open One|Alpha Club|Beta Coffee'), names.join('|'))
  check(`${name}: each with its picture`, (await p.locator('[data-work-choose] img').count()) === names.length)
  const inside = await p.locator('[data-case-list]').evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight })
  check(`${name}: the whole list is on the screen`, inside)
  check(`${name}: looking writes nothing`, (await writes()) === 0)
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `link-${size.name}-${id}.png`)})

  await p.locator('[data-work-search]').fill('betax'); await p.locator('[data-work-search]').press('Backspace'); await wait()
  check(`${name}: search narrows the list, and Backspace in it takes nothing off the page`, (await listed()).join() === 'Beta Coffee' && !!(await item('one')) && (await writes()) === 0)
  await tap('[data-work-choose="beta"]')
  const to = (await item('one')).linkTo
  check(`${name}: a press links the picture`, to?._ref === 'beta' && to?._type === 'reference', JSON.stringify(to))
  check(`${name}: the list closes, and the button says the picture has a link`, (await p.locator('[data-case-list]').count()) === 0 && (await p.locator('[data-bar-link][aria-pressed="true"]:visible').count()) === 1)
  await tap('[data-undo]'); await wait(300)
  check(`${name}: Undo takes the link away`, !(await item('one')).linkTo)
  await tap('[data-redo]'); await wait(300)
  if (!(await p.locator('[data-bar-link]:visible').count())) await tap(picture('one'))
  await tap('[data-bar-link]')
  check(`${name}: the one it opens is marked`, (await p.locator('[data-work-choose="beta"][aria-pressed="true"]').count()) === 1)
  await tap('[data-work-choose="beta"]')
  check(`${name}: pressed again, the link is gone`, !(await item('one')).linkTo, JSON.stringify(await item('one')))
  await tap('[data-bar-link]')
  await p.keyboard.press('Escape'); await wait()
  check(`${name}: Escape closes the list`, (await p.locator('[data-case-list]').count()) === 0)

  if (id === 'here') {
    await tap(picture('vid'))
    check(`${name}: a video has no link button`, (await p.locator('[data-bar-link]:visible').count()) === 0)
  }
  await ctx.close()
}

/* many more case studies than fit: every one is there, and the list scrolls inside the screen */
for (const size of SIZES) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  const name = `${size.name} with 30 case studies`
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"/>'}))
  await p.route(/video\.test/, (r) => r.fulfill({status: 204, body: ''}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  const many = docs()
  for (let i = 10; i < 40; i++) many[`s${i}`] = study(`s${i}`, `Study ${i}`, {orderRank: `0|a${i}:`})
  await p.evaluate((d) => { window.__docs = d; window.__route = {}; window.__groq = true }, many)
  await p.addScriptTag({content: bundle})
  const tap = async (sel) => { const l = p.locator(`${sel}:visible`).first(); await l.scrollIntoViewIfNeeded(); if (size.opts.hasTouch) await l.tap(); else await l.click(); await p.waitForTimeout(400) }
  if (!(await p.locator('[data-page-entry]').count())) await tap('[data-back]')
  await tap('[data-page-entry="here"]'); await p.waitForTimeout(600)
  await tap('[data-item="one"]'); await tap('[data-bar-link]')
  const seen = await p.locator('[data-case-list]').evaluate((e) => { const r = e.getBoundingClientRect(); return {n: e.querySelectorAll('[data-work-choose]').length, inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, scrolls: e.scrollHeight > e.clientHeight, tall: Math.round(r.height)} })
  check(`${name}: all of them are listed`, seen.n === 32, JSON.stringify(seen))
  check(`${name}: the list stays on the screen and scrolls`, seen.inside && seen.scrolls && seen.tall >= 200, JSON.stringify(seen))
  await tap('[data-work-choose="s39"]')
  const to = await p.evaluate(() => window.__docs['drafts.here'].sections[0].items[0].linkTo?._ref)
  check(`${name}: the last one can be reached and picked`, to === 's39', String(to))
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `many-${size.name}.png`)})
  await ctx.close()
}

check('no errors in the browser', !errors.length, errors.join('\n'))
await browser.close()
finish()
