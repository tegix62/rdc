/*
  What a click, a tap, a second tap and Shift do, on a page and on a post, on a computer and on a phone (its Phone
  and Computer views). Each line below is one gesture and what is picked, typed in and opened after it. The two canvases
  share the rule (studio/tools/pages/taps.ts); where a line differs between them, that difference is on purpose here.
  Usage: node scripts/test-pages-taps.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'pages-taps')

const span = (key, text) => ({_type: 'span', _key: key, text, marks: []})
const blk = (key, text) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [span(key + 's', text)]})
/* words with something else in the line cannot be typed on the canvas */
const odd = (key) => ({...blk(key, 'Odd words'), children: [span(key + 's', 'Odd words that go on '.repeat(8)), {_type: 'note', _key: key + 'n'}]})
const asset = (n) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-800x600-jpg`}})
const pic = (key) => ({_type: 'mediaImage', _key: key, image: asset(key)})
const docs = () => ({
  cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Taps', slug: {current: 'taps'}, orderRank: 'a', sections: [
    {_type: 'textSection', _key: 'tx', body: [blk('p1', 'First words here'), blk('p2', 'Second words here')]},
    {_type: 'mediaRowSection', _key: 'r1', items: [pic('a'), pic('b')]},
    {_type: 'mediaRowSection', _key: 're', items: [{_type: 'mediaImage', _key: 'e'}]},
    {_type: 'textSection', _key: 'tz', body: [odd('z1')]},
  ]},
  home: {_id: 'home', _type: 'page', title: 'Home', slug: {current: 'home'}, sections: [{_type: 'homeTopSection', _key: 'ht', heading: 'Hello there', text: 'Words about me'}]},
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: [
    blk('w1', 'First words here'), blk('w2', 'Second words here'), {...asset('ia'), _key: 'ia'}, {...asset('ib'), _key: 'ib'}, {_type: 'image', _key: 'ie'}, odd('z1'),
  ]},
})

const browser = await chromium.launch()
const errors = []
const atRest = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)).then(() => requestAnimationFrame(r)))))

/* view: computer (a mouse), pad (a computer's width under a finger), phone and wide (a phone's Phone and Computer views) */
async function mount(view, id) {
  const narrow = view === 'phone' || view === 'wide'
  const viewport = narrow ? {width: 390, height: 844} : {width: 1440, height: 2600}
  const ctx = await browser.newContext(narrow ? {viewport, hasTouch: true, isMobile: true} : {viewport, hasTouch: view === 'pad'})
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${view}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${view}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => { const [, w = 8, h = 8] = /-(\d+)x(\d+)\./.exec(r.request().url()) ?? []; return r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#8fa5e6"/></svg>`}) }) /* a picture in a post's words is drawn at its file's own size */
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, i]) => { window.__docs = d; window.__assets = []; window.__route = {docId: i} }, [docs(), id])
  await p.addScriptTag({content: bundle})
  await p.waitForSelector('[data-page]')
  const wait = async (ms = 120) => { await p.evaluate(atRest); await p.waitForTimeout(ms) }
  if (view === 'wide') await p.locator('[data-view="computer"]').tap()
  await wait(300)
  /* a gesture: a click or a tap on the middle of an element; `twice` is two in a row, quickly */
  const hit = async (sel, {shift, twice, at, slow, later} = {}) => {
    if (later) await p.waitForTimeout(600)
    const l = p.locator(sel).first()
    await l.scrollIntoViewIfNeeded()
    const mod = shift ? {modifiers: ['Shift']} : {}
    if (twice) {
      const b = await l.boundingBox()
      const x = b.x + (at?.x ?? b.width / 2), y = b.y + (at?.y ?? b.height / 2)
      for (let i = 0; i < 2; i++) {
        if (narrow) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y, {clickCount: i + 1})
        if (slow) await p.waitForTimeout(600)
      }
    } else if (narrow || view === 'pad') await l.tap({...mod, ...(at && {position: at})})
    else await l.click({...mod, ...(at && {position: at})})
    await wait()
  }
  const state = () => p.evaluate(() => {
    const picked = [...document.querySelectorAll('[data-item][data-picked]')].map((e) => e.dataset.item).sort()
    const cells = [...document.querySelectorAll('[data-cell][data-selected]')].map((e) => e.dataset.index).sort()
    const typing = document.querySelector('[data-line-on]') ? 'line ' + document.querySelector('[data-line-on]').dataset.line
      : document.querySelector('[data-canvas] [contenteditable="true"]') ? 'words' : ''
    const form = (window.__intents ?? []).at(-1)?.[1]?.path
    return [(picked.length ? picked : cells).join('+') || '-', typing && `typing ${typing}`, document.querySelector('[data-pictures]') && 'pictures', document.querySelector('[data-chooser]') && 'chooser', form && `form ${form}`].filter(Boolean).join(', ')
  })
  const caretIn = () => p.evaluate(() => { const n = getSelection()?.anchorNode; return (n?.nodeType === 1 ? n : n?.parentElement)?.closest('[data-para]')?.dataset.para ?? null })
  return {p, ctx, hit, state, wait, caretIn}
}

/* One story on a freshly opened document: [what is done, what is so afterwards] in turn. */
async function story(name, view, id, steps) {
  const t = await mount(view, id)
  for (const [i, [sel, how, want]] of steps.entries()) {
    try {
      await t.hit(sel, how)
      const got = await t.state()
      check(`${name}, ${view}, step ${i + 1}: ${want}`, got === want, got)
    } catch (e) { check(`${name}, ${view}, step ${i + 1}: ${want}`, false, String(e).split('\n')[0]); break }
  }
  await t.ctx.close()
}

/* ---- a page ---- */
const item = (k) => `[data-item="${k}"]`
const A = item('a'), B = item('b'), E = item('e'), TX = item('tx'), TZ = item('tz')
const P2 = `${TX} [data-para="p2"]`
const shift = {shift: true}, twice = {twice: true}
const BG = '[data-canvas]', bg = {at: {x: 3, y: 600}}

/* click or tap, and again */
await story('page pictures', 'computer', 'cs1', [[A, {}, 'a'], [A, {}, 'a'], [B, {}, 'b'], [A, shift, 'a+b'], [B, shift, 'a'], [A, shift, '-']])
for (const view of ['phone', 'wide']) {
  await story('page pictures', view, 'cs1', [[A, {}, 'a'], [A, {}, '-'], [A, {}, 'a'], [B, {}, 'b'], [A, shift, 'a'], [A, shift, '-']])
}
await story('page empty picture', 'computer', 'cs1', [[E, {}, 'e, pictures']])
await story('page empty picture, Shift', 'computer', 'cs1', [[A, {}, 'a'], [E, shift, 'a+e']])
await story('page empty picture, another picked', 'computer', 'cs1', [[A, {}, 'a'], [E, {}, 'e, pictures']])
for (const view of ['phone', 'wide']) {
  await story('page empty picture', view, 'cs1', [[E, {}, 'e, pictures']])
  await story('page empty picture, another picked', view, 'cs1', [[A, {}, 'a'], [E, {}, 'e']])
}

/* words */
await story('page words', 'computer', 'cs1', [[P2, {}, 'tx, typing words']])
await story('page words, Shift', 'computer', 'cs1', [[A, {}, 'a'], [P2, shift, 'a+tx'], [P2, shift, 'a']])
await story('page words with a picture picked by two', 'computer', 'cs1', [[A, {}, 'a'], [B, shift, 'a+b'], [P2, {}, 'tx, typing words']])
await story('page words', 'phone', 'cs1', [[P2, {}, 'tx, typing words']])
await story('page words, Shift', 'phone', 'cs1', [[P2, shift, 'tx, typing words']])
await story('page words', 'wide', 'cs1', [[P2, {}, 'tx']])
await story('page words, two taps', 'wide', 'cs1', [[P2, twice, 'tx, typing words']])
await story('page words, two slow taps', 'wide', 'cs1', [[P2, {twice: true, slow: true}, '-']])
await story('page words, Shift', 'wide', 'cs1', [[P2, shift, 'tx'], [P2, {shift: true}, 'tx, typing words']])

/* words that cannot be typed on the page */
await story('page odd words', 'computer', 'cs1', [[TZ, {}, 'tz'], [TZ, {}, 'tz']])
await story('page odd words, double click', 'computer', 'cs1', [[TZ, twice, 'tz, form sections[_key=="tz"].body[_key=="z1"]']])
await story('page odd words', 'phone', 'cs1', [[TZ, {}, 'tz'], [TZ, {later: true}, 'tz']])
/* two quick taps are the browser's double click */
await story('page odd words, two quick taps', 'phone', 'cs1', [[TZ, twice, 'tz, form sections[_key=="tz"].body[_key=="z1"]']])
await story('page odd words, two taps', 'wide', 'cs1', [[TZ, twice, 'tz, form sections[_key=="tz"].body[_key=="z1"]']])

/* Home's own words */
const LINE = '[data-line="heading"]'
await story('home line', 'computer', 'home', [[LINE, {}, 'ht, typing line heading']])
await story('home line, Shift', 'computer', 'home', [[LINE, shift, 'ht']])
await story('home line', 'phone', 'home', [[LINE, {}, 'ht, typing line heading']])
await story('home line, Shift', 'phone', 'home', [[LINE, shift, 'ht']])
await story('home line', 'wide', 'home', [[LINE, {}, 'ht']])
await story('home line, two taps', 'wide', 'home', [[LINE, twice, 'ht, typing line heading']])
await story('home line, two slow taps', 'wide', 'home', [[LINE, {twice: true, slow: true}, '-']])

/* empty page */
await story('page background', 'computer', 'cs1', [[A, {}, 'a'], [BG, bg, '-']])
for (const view of ['phone', 'wide']) await story('page background', view, 'cs1', [[A, {}, 'a'], [BG, bg, '-']])

/* ---- a post: its boxes in reading order are words, a picture, a picture, an empty picture, odd words ---- */
const cell = (i) => `[data-cell][data-index="${i}"]`
const [W, IA, IB, IE, Z] = [0, 1, 2, 3, 4].map(cell)
const PW2 = `${W} p[data-key="w2"]`

await story('post pictures', 'computer', 'bp1', [[IA, {}, '1'], [IA, {}, '1'], [IB, {}, '2'], [IA, shift, '1+2'], [IB, shift, '1'], [IA, shift, '-']])
/* a computer's width under a finger: Shift adds to the pick on a post as on a page */
await story('post pictures, Shift', 'pad', 'bp1', [[IA, {}, '1'], [IB, shift, '1+2']])
await story('page pictures, Shift', 'pad', 'cs1', [[A, {}, 'a'], [B, shift, 'a+b']])
for (const view of ['phone', 'wide']) {
  await story('post pictures', view, 'bp1', [[IA, {}, '1'], [IA, {}, '-'], [IA, {}, '1'], [IB, {}, '2'], [IA, shift, '1'], [IA, shift, '-']])
}
await story('post empty picture', 'computer', 'bp1', [[IE, {}, '3, pictures']])
await story('post empty picture, Shift', 'computer', 'bp1', [[IA, {}, '1'], [IE, shift, '1+3']])
await story('post empty picture, another picked', 'computer', 'bp1', [[IA, {}, '1'], [IE, {}, '3, pictures']])
for (const view of ['phone', 'wide']) {
  await story('post empty picture', view, 'bp1', [[IE, {}, '3, pictures']])
  await story('post empty picture, another picked', view, 'bp1', [[IA, {}, '1'], [IE, {}, '3']])
}

await story('post words', 'computer', 'bp1', [[PW2, {}, '0, typing words']])
await story('post words, Shift', 'computer', 'bp1', [[IA, {}, '1'], [PW2, shift, '0+1'], [PW2, shift, '1']])
await story('post words with two picked', 'computer', 'bp1', [[IA, {}, '1'], [IB, shift, '1+2'], [PW2, {}, '0, typing words']])
await story('post words', 'phone', 'bp1', [[PW2, {}, '0, typing words']])
await story('post words, Shift', 'phone', 'bp1', [[PW2, shift, '0, typing words']])
await story('post words', 'wide', 'bp1', [[PW2, {}, '0']])
await story('post words, two taps', 'wide', 'bp1', [[PW2, twice, '0, typing words']])
await story('post words, two slow taps', 'wide', 'bp1', [[PW2, {twice: true, slow: true}, '-']])
await story('post words, Shift', 'wide', 'bp1', [[PW2, shift, '0'], [PW2, shift, '0, typing words']])

const FORM = 'form body[_key=="z1"]'
await story('post odd words', 'computer', 'bp1', [[Z, {}, '4'], [Z, {}, '4']])
await story('post odd words, double click', 'computer', 'bp1', [[Z, twice, `4, ${FORM}`]])
await story('post odd words', 'phone', 'bp1', [[Z, {}, '4'], [Z, {later: true}, '4']])
await story('post odd words, two quick taps', 'phone', 'bp1', [[Z, twice, `4, ${FORM}`]])
await story('post odd words', 'wide', 'bp1', [[Z, {}, '4']])
await story('post odd words, two taps', 'wide', 'bp1', [[Z, twice, `4, ${FORM}`]])

for (const view of ['computer', 'phone', 'wide']) await story('post background', view, 'bp1', [[IA, {}, '1'], ['[data-canvas]', {at: {x: 3, y: 5}}, '-']])

/* the cursor goes into the paragraph that was pressed */
for (const [name, view, id, sel, para] of [['page', 'computer', 'cs1', P2, 'p2'], ['page', 'phone', 'cs1', P2, 'p2'], ['post', 'computer', 'bp1', PW2, 'w2'], ['post', 'phone', 'bp1', PW2, 'w2']]) {
  const t = await mount(view, id)
  await t.hit(sel)
  const got = await t.caretIn()
  check(`${name}, ${view}: the cursor is in the paragraph pressed`, got === para, String(got))
  await t.ctx.close()
}

check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300))
await browser.close()
done()
