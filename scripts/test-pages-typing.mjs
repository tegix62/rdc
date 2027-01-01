/*
  PAGES: typing body text has the writing features of the form: two headings, lists, quotes, and a paste that keeps them.
  In a browser over the tool (scripts/lib/pages-tool.mjs), on a post, a page's text, and a case study's summary and
  credits, on a computer and on a phone.
  Usage: node scripts/test-pages-typing.mjs        SHOTS=<folder> also saves pictures of the bar.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const bundle = await buildPagesTool(root, 'pages-typing')
const {check, done: finish} = checker({detailOnOk: false})

const blk = (key, text, more = {}, marks = []) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks}], ...more})
const docs = () => ({
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, publishedAt: '2024-01-01T00:00:00Z', body: [blk('a', 'First'), blk('b', 'Small one', {style: 'h3'}), blk('c', 'Under', {}, ['underline'])]},
  pg1: {_id: 'pg1', _type: 'page', title: 'About', slug: {current: 'about'}, sections: [{_type: 'textSection', _key: 'tx', body: [blk('a', 'First'), blk('b', 'Small one', {style: 'h3'}), blk('c', 'Under', {}, ['underline'])]}]},
  pg2: {_id: 'pg2', _type: 'page', title: 'Beside', slug: {current: 'beside'}, sections: [{_type: 'mediaRowSection', _key: 'mr', items: [{_type: 'mediaTextItem', _key: 'mt', body: [blk('a', 'First'), blk('b', 'Old small', {style: 'h4'}), blk('c', 'Under')]}]}]},
  ph1: {_id: 'ph1', _type: 'page', title: 'Studio', slug: {current: 'studio'}, sections: [{_type: 'textSection', _key: 'hx', heading: 'Second heading', body: [blk('a', 'Words under it')]}]},
  ph2: {_id: 'ph2', _type: 'page', title: 'Privacy', slug: {current: 'privacy-policy'}, sections: [{_type: 'textSection', _key: 'hy', heading: 'Main heading', body: [blk('a', 'Words under it')]}]},
  cs2: {_id: 'cs2', _type: 'caseStudy', pageType: 'Case Study', title: 'Forevs', slug: {current: 'forevs'}, sections: [], summary: [blk('a', 'A heading', {style: 'h2'}), blk('b', 'Words')]},
  pf1: {_id: 'pf1', _type: 'page', title: 'Captions', slug: {current: 'captions'}, sections: [{_type: 'mediaRowSection', _key: 'fr', heading: 'A row heading', items: [{_type: 'mediaImage', _key: 'one', image: {asset: {_ref: 'image-oneabc-1200x800-jpg'}}, caption: 'A caption'}, {_type: 'mediaImage', _key: 'two', image: {asset: {_ref: 'image-twoabc-1200x800-jpg'}}, caption: [blk('cap', 'A rich caption')]}]}]},
  bf1: {_id: 'bf1', _type: 'blogPost', title: 'Captions post', slug: {current: 'captions-post'}, publishedAt: '2024-01-01T00:00:00Z', body: [blk('a', 'Words'), {_type: 'mediaRowSection', _key: 'fr', heading: 'A row heading', items: [{_type: 'mediaImage', _key: 'one', image: {asset: {_ref: 'image-oneabc-1200x800-jpg'}}, caption: 'A caption'}]}]},
  cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau', slug: {current: 'chateau'}, sections: [], summary: [blk('a', 'Summary words')], creditsText: [blk('a', 'Credit words')]},
})

const browser = await chromium.launch()
const errors = []
async function open(size, id) {
  const ctx = await browser.newContext(size.opts)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${size.name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${size.name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.opts.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate((d) => { window.__docs = d; window.__route = {} }, docs())
  await p.addScriptTag({content: bundle})
  const phone = !!size.opts.hasTouch
  const wait = (ms = 150) => p.waitForTimeout(ms)
  const tap = async (sel) => { const l = p.locator(sel).first(); if (phone) await l.tap(); else await l.click(); await wait() }
  if (!(await p.locator('[data-page-entry]').count())) await tap('[data-back]')
  await tap(`[data-page-entry="${id}"]`); await wait(400)
  return {p, ctx, phone, wait, tap, name: `${size.name} ${id}`}
}
const SIZES = [{name: 'computer', opts: {viewport: {width: 1440, height: 900}}}, {name: 'phone', opts: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}}]
const bodyOf = (p, id) => p.evaluate((id) => {
  const d = window.__docs[`drafts.${id}`] ?? window.__docs[id]
  return id === 'bp1' ? d.body : id === 'pg1' ? d.sections[0].body : null
}, id)
const say = (body) => (body ?? []).map((b) => `${b.listItem ?? (b.style === 'blockquote' ? 'quote' : b.style)}:${b.children.map((c) => c.text + (c.marks.length ? `[${c.marks.map((m) => b.markDefs.find((d) => d._key === m)?.href ?? m)}]` : '')).join('')}`).join(' / ')
const paste = (p, html, text = 'plain') => p.evaluate(([html, text]) => {
  const dt = new DataTransfer(); if (html) dt.setData('text/html', html); dt.setData('text/plain', text)
  document.querySelector('[data-typing]').dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}))
}, [html, text])
/* The words as the site draws them in Pages' frame: what each line is (heading, list, quote), and its weight. */
const SITE_WORDS = () => [...document.querySelector('iframe[data-site]').contentDocument.querySelectorAll(':is(.work-section--text, .media-row__text) :is(p, h1, h2, h3, h4, li, blockquote)')]
  .filter((e) => !e.parentElement.closest('li, blockquote'))
  .map((e) => ({tag: /^H/.test(e.tagName) ? 'h' : e.tagName === 'LI' ? (e.parentElement.tagName === 'OL' ? 'number' : 'bullet') : e.tagName === 'BLOCKQUOTE' ? 'q' : 'p', el: e}))
const site = async (p) => { await p.waitForTimeout(700); return p.evaluate(`(${SITE_WORDS})().map((w) => { const s = w.el.ownerDocument.defaultView.getComputedStyle(w.el), r = w.el.getBoundingClientRect(); return {tag: w.tag, weight: s.fontWeight, look: [s.fontWeight, s.fontStyle, s.borderLeftWidth].join("/"), font: s.fontSize + '/' + s.lineHeight, top: r.top, bottom: r.bottom} })`) }
/* into the words, the cursor at the end of the last paragraph */
async function intoLast(t, id) {
  if (id === 'bp1') await t.tap('p[data-key="c"]')
  else await t.tap('[data-words-lines] p[data-para="c"]')
  if (!(await t.p.locator('[data-typing]').count())) await t.tap('[data-bar-edit]:visible')
  await t.p.evaluate(() => { const last = document.querySelector('[data-typing]').lastElementChild, r = document.createRange(); r.selectNodeContents(last); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r) })
  await t.wait()
}
const done = async (t) => { await t.p.evaluate(() => document.activeElement?.blur()); await t.wait(300) }
const BUTTONS = ['data-bold', 'data-italic', 'data-heading', 'data-subheading', 'data-bullets', 'data-numbers', 'data-quote', 'data-link']

for (const size of SIZES) for (const id of ['bp1', 'pg1']) {
  const t = await open(size, id), {p, name} = t
  await intoLast(t, id)
  /* the bar */
  const boxes = await p.evaluate((all) => all.map((a) => { const b = [...document.querySelectorAll(`button[${a}]`)].find((x) => x.offsetParent); if (!b) return null; const r = b.getBoundingClientRect(); return {x: r.x, right: r.right, w: r.width, h: r.height} }), BUTTONS)
  check(`${name}: every button of words is there, 44px, on the screen`, boxes.every((b) => b && b.w >= 44 && b.h >= 44 && b.x >= 0 && b.right <= size.opts.viewport.width), JSON.stringify(boxes))
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `bar-${size.name}-${id}.png`)})
  /* shortcuts */
  await p.keyboard.press('Enter'); await p.keyboard.type('# Big'); await p.keyboard.press('Enter'); await p.keyboard.type('## Little'); await p.keyboard.press('Enter')
  await p.keyboard.type('- one'); await p.keyboard.press('Enter'); await p.keyboard.type('two'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter')
  await p.keyboard.type('1. first'); await p.keyboard.press('Enter'); await p.keyboard.type('second'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('Words')
  await done(t)
  let got = say(await bodyOf(p, id))
  check(`${name}: # ## - and 1. make headings and lists, an empty line ends a list`, got === 'normal:First / h3:Small one / normal:Under[underline] / h2:Big / h3:Little / bullet:one / bullet:two / number:first / number:second / normal:Words', got)
  /* an h3 typed in stays one; buttons turn things on and off */
  await t.tap(id === 'bp1' ? 'p[data-key="b"]' : '[data-words-lines] p[data-para="b"]')
  if (!(await p.locator('[data-typing]').count())) await t.tap('[data-bar-edit]:visible')
  const at = (key) => p.evaluate((key) => { const el = document.querySelector(`[data-typing] [data-para="${key}"]`), r = document.createRange(); r.selectNodeContents(el); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r) }, key)
  await at('b'); await p.keyboard.type('!'); await t.wait()
  check(`${name}: on an h3 the small heading shows it is on`, (await p.locator('[data-subheading]:visible').getAttribute('aria-pressed')) === 'true' && (await p.locator('[data-heading]:visible').getAttribute('aria-pressed')) !== 'true')
  await at('a'); await t.wait(); await t.tap('[data-quote]:visible')
  await done(t)
  got = say(await bodyOf(p, id))
  check(`${name}: an h3 stays h3 when typed in; Quote makes a quote`, got.startsWith('quote:First / h3:Small one! / normal:Under[underline]'), got)
  for (const [btn, want] of [['data-bullets', 'bullet'], ['data-numbers', 'number'], ['data-heading', 'h2'], ['data-subheading', 'h3'], ['data-subheading', 'normal']]) {
    await t.tap(id === 'bp1' ? 'p[data-key="a"]' : '[data-words-lines] p[data-para="a"]')
    if (!(await p.locator('[data-typing]').count())) await t.tap('[data-bar-edit]:visible')
    await at('a'); await t.wait(); await t.tap(`[${btn}]:visible`); await done(t)
    got = say(await bodyOf(p, id)).split(' / ')[0]
    check(`${name}: ${btn.slice(5)} makes the line ${want}`, got === `${want}:First`, got)
  }
  /* how it is drawn when not typed in */
  const drawn = id !== 'bp1' ? (await site(p)).map((w) => w.tag + w.weight).join() : await p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((x) => !x.closest('[data-typing]')).map((x) => `${x.hasAttribute('data-h') ? 'h' : x.hasAttribute('data-list') ? (x.dataset.list || 'bullet') : x.hasAttribute('data-q') ? 'q' : 'p'}${getComputedStyle(x).fontWeight}`).join(), '[data-prose] > p')
  check(`${name}: drawn: headings bold, lists as lists`, drawn === 'p400,h700,p400,h700,h700,bullet400,bullet400,number400,number400,p400', drawn)
  await t.ctx.close()

  /* pasting */
  const t2 = await open(size, id)
  await intoLast(t2, id); await t2.p.keyboard.press('Enter')
  await paste(t2.p, '<meta charset="utf-8"><h2>Head</h2><p>A <b>bold</b> <i>slant</i> <a href="https://x.test/">link</a> <a href="javascript:alert(1)">bad</a></p><ul><li>dot</li></ul><ol><li>num</li></ol><blockquote><p>said</p></blockquote><h3>Low</h3><img src=x onerror="window.__bad=1"><script>window.__bad=2</script>')
  await t2.wait(200)
  const inPage = await t2.p.evaluate(() => ({bad: window.__bad ?? null, tags: [...new Set([...document.querySelectorAll('[data-typing] *')].map((e) => e.tagName))].sort().join(), href: document.querySelectorAll('[data-typing] [href]').length}))
  check(`${t2.name}: nothing of the pasted page is in ours: no script, picture, address or handler`, inPage.bad === null && !/IMG|SCRIPT|UL|OL|LI|H\d|BLOCKQUOTE/.test(inPage.tags) && inPage.href === 0, JSON.stringify(inPage))
  await done(t2)
  got = say(await bodyOf(t2.p, id))
  check(`${t2.name}: paste keeps headings, bold, italic, safe links, lists and quotes`, got === 'normal:First / h3:Small one / normal:Under[underline] / h2:Head / normal:A bold[strong] slant[em] link[https://x.test/] bad / bullet:dot / number:num / quote:said / h3:Low', got)
  /* into the middle of a line */
  await intoLast(t2, id).catch(() => {})
  await t2.p.evaluate(() => { const el = document.querySelector('[data-typing] [data-para="a"]'), r = document.createRange(); r.setStart(el.firstChild, 2); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r) })
  await paste(t2.p, '<span>XX <b>YY</b></span>'); await done(t2)
  got = say(await bodyOf(t2.p, id)).split(' / ')[0]
  check(`${t2.name}: a few words pasted into a line stay in it`, got === 'normal:FiXX YY[strong]rst', got)
  await intoLast(t2, id).catch(() => {})
  await t2.p.evaluate(() => { const el = document.querySelector('[data-typing] [data-para="b"]'), r = document.createRange(); r.setStart(el.firstChild, 5); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r) })
  await paste(t2.p, '<p>one</p><ul><li>two</li></ul>'); await done(t2)
  got = say(await bodyOf(t2.p, id)).split(' / ').slice(1, 4).join(' / ')
  check(`${t2.name}: paragraphs pasted into the middle of a heading leave the rest of it a heading`, got === 'h3:Smallone / bullet:two / h3: one', got)
  await intoLast(t2, id).catch(() => {}); await t2.p.keyboard.press('Enter')
  await paste(t2.p, '', 'x **not** <b>html</b>\ny'); await done(t2)
  got = say(await bodyOf(t2.p, id))
  check(`${t2.name}: with no HTML the words come in as they are`, /normal:x \*\*not\*\* <b>html<\/b> \/ (normal|h3):y$/.test(got), got)
  await t2.ctx.close()
}

/* a text's box is as tall as its headings, lists and quotes: nothing is cut off, also in a layout */
for (const size of SIZES) {
  const t = await open(size, 'pg1'), {p, name} = t
  const long = 'These words are long enough to take several lines of a column, so that an estimate a line short would show. '.repeat(3).trim()
  await p.evaluate((long) => {
    const b = (key, text, more = {}) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}], ...more})
    const body = [b('h', 'A heading that is long enough to go over more than one line of the column it is in, and then some more of it', {style: 'h2'}), b('q', long, {style: 'blockquote'}), b('l', long, {listItem: 'bullet', level: 1}), b('n', long, {listItem: 'number', level: 1}), b('s', 'Small', {style: 'h3'})]
    const next = structuredClone(window.__docs.pg1); next.sections[0].body = body; window.__docs['drafts.pg1'] = next
    window.__subs?.forEach((o) => o.next({}))
  }, long)
  await t.wait(600)
  const lines = await site(p)
  const fit = await p.evaluate(() => { const el = document.querySelector('[data-words-lines]'), f = document.querySelector('iframe[data-site]').contentDocument; return {box: el.closest('[data-item]').offsetHeight, block: f.querySelector('[data-k]').offsetHeight, n: el.children.length} })
  check(`${name}: the box holds a heading, a quote and both lists`, fit.n === 5 && lines.length === 5 && Math.abs(fit.box - fit.block) <= 1, JSON.stringify([fit, lines.length]))
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `drawn-${size.name}.png`)})
  await t.ctx.close()
}

/* joined by Backspace, words keep their own marks and gain none */
{
  const t = await open(SIZES[0], 'bp1'), {p, name} = t
  await intoLast(t, 'bp1')
  for (const key of ['c', 'b']) {
    await p.evaluate((key) => { const el = document.querySelector(`[data-typing] [data-para="${key}"]`), r = document.createRange(); r.selectNodeContents(el); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r) }, key)
    await p.keyboard.press('Backspace'); await t.wait()
  }
  await done(t)
  const got = say(await bodyOf(p, 'bp1'))
  check(`${name}: Backspace joins lines without adding bold or losing underline`, got === 'normal:FirstSmall oneUnder[underline]', got)
  await t.ctx.close()
}

/* everything chosen and pasted over, and words pasted into an empty line of a list */
for (const id of ['bp1', 'pg1']) {
  const t = await open(SIZES[0], id), {p, name} = t
  await intoLast(t, id)
  await p.keyboard.press('Control+a'); await paste(p, '<h2>New</h2><ul><li>item</li></ul>'); await done(t)
  let got = say(await bodyOf(p, id))
  check(`${name}: pasted over everything, headings and lists still come`, got === 'h2:New / bullet:item', got)
  await t.tap(id === 'bp1' ? 'p[data-key]:has-text("item")' : '[data-words-lines] p[data-para]:has-text("item")')
  if (!(await p.locator('[data-typing]').count())) await t.tap('[data-bar-edit]:visible')
  await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('[data-typing]').lastElementChild); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r) })
  await p.keyboard.press('Enter'); await paste(p, '<span>more</span>'); await done(t)
  got = say(await bodyOf(p, id))
  check(`${name}: words pasted into an empty bullet stay a bullet`, got === 'h2:New / bullet:item / bullet:more', got)
  await t.ctx.close()
}

/* words beside a picture: the same buttons, and what is there stays */
for (const size of SIZES) {
  const t = await open(size, 'pg2'), {p, name} = t
  const body = () => p.evaluate(() => (window.__docs['drafts.pg2'] ?? window.__docs.pg2).sections[0].items[0].body)
  const at = (key) => p.evaluate((key) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(`[data-typing] [data-para="${key}"]`)); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r) }, key)
  await intoLast(t, 'pg2')
  await at('b'); await p.keyboard.type(' words'); await at('a'); await t.tap('[data-heading]:visible'); await at('c'); await t.tap('[data-quote]:visible')
  await done(t)
  const got = say(await body())
  check(`${name}: beside a picture, Heading and Quote are saved and an h4 typed in stays h4`, got === 'h2:First / h4:Old small words / quote:Under', got)
  const drawn = (await site(p)).map((w) => w.look).join(' ')
  check(`${name}: beside a picture, both headings are bold and the quote has its line`, drawn === '700/normal/0px 700/normal/0px 400/italic/3px', drawn)
  await t.ctx.close()
}

/* a Text block's heading is drawn at the site's size: 16px, and 28px only as the page's main heading */
for (const size of SIZES) for (const [id, font, under] of [['ph1', '16px/19.2px', 35.2], ['ph2', '28px/33.6px', 49.6]]) {
  const t = await open(size, id), {p, name} = t
  const [h, w] = await site(p)
  const got = {font: h.font, under: Math.round((w.top - h.top) * 10) / 10, fits: await p.evaluate((bottom) => document.querySelector('[data-words-lines]').closest('[data-item]').offsetHeight >= bottom - document.querySelector('iframe[data-site]').contentDocument.querySelector('[data-k]').getBoundingClientRect().top - 1, w.bottom)}
  check(`${name}: the heading is ${font}, its words ${under}px under its top, all in the box`, got.font === font && Math.abs(got.under - under) <= 1 && got.fits, JSON.stringify(got))
  await t.ctx.close()
}

/* a heading in a case study's summary is drawn on the site's own line (h2, line height 1.2) */
for (const size of SIZES) {
  const t = await open(size, 'cs2'), {p, name} = t
  const got = await p.evaluate(() => [...document.querySelectorAll('[data-top-part="summary"] p[data-para]')].map((e) => `${getComputedStyle(e).fontWeight}/${e.offsetHeight}`).join(' '))
  check(`${name}: the summary's heading is bold on a 19px line`, got === '700/19 400/24', got)
  await t.ctx.close()
}

/* a row's heading and captions are drawn, and a picked picture opens its form */
for (const size of SIZES) for (const id of ['pf1', 'bf1']) {
  const t = await open(size, id), {p, name} = t
  const got = await p.evaluate(() => [...document.querySelectorAll('[data-row-heading], [data-caption]')].map((e) => e.textContent.trim()).join(' | '))
  check(`${name}: the row's heading and captions are on the page`, got === (id === 'pf1' ? 'A row heading | A caption | A rich caption' : 'A row heading | A caption'), got)
  if (id === 'pf1') {
    const under = await p.evaluate(() => { const i = document.querySelector('[data-item="one"]').getBoundingClientRect(), c = document.querySelector('[data-caption="one"]').getBoundingClientRect(), h = document.querySelector('[data-row-heading]').getBoundingClientRect(); return c.top >= i.bottom && h.bottom <= i.top })
    check(`${name}: the heading is over the picture and the caption under it`, under)
    await t.tap('[data-item="one"]')
    if (!t.phone) check(`${name}: the buttons of the picked picture leave the row's heading clear`, await p.evaluate(() => document.querySelector('[data-bar]').getBoundingClientRect().bottom <= document.querySelector('[data-row-heading]').getBoundingClientRect().top))
  } else await t.tap('[data-block-pictures] img')
  /* nothing on a picture in a row still needs the form (test-pages-captions, test-pages-picture-link) */
  check(`${name}: a picked picture has its link button and no pencil`, (await p.locator('[data-bar-link]:visible').count()) === 1 && (await p.locator('[data-bar-edit]:visible').count()) === 0)
  await t.ctx.close()
}

/* a case study's summary and credits */
for (const size of SIZES) for (const [part, field] of [['summary', 'summary'], ['credits', 'creditsText']]) {
  const t = await open(size, 'cs1'), {p} = t, name = `${t.name} ${part}`
  await t.tap(`[data-top-part="${part}"] p[data-para="a"]`)
  await p.evaluate(() => { const el = document.querySelector('[data-typing]').lastElementChild, r = document.createRange(); r.selectNodeContents(el); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r) })
  check(`${name}: the buttons of words`, (await p.locator('[data-bullets]:visible').count()) === 1 && (await p.locator('[data-quote]:visible').count()) === 1)
  if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, `bar-${size.name}-${part}.png`)})
  await p.keyboard.press('Enter'); await p.keyboard.type('## Who'); await p.keyboard.press('Enter'); await p.keyboard.type('- me'); await done(t)
  const got = await p.evaluate((f) => (window.__docs['drafts.cs1']?.[f] ?? []), field)
  check(`${name}: a heading and a list are saved`, say(got).endsWith('h3:Who / bullet:me'), say(got))
  const drawn = await p.evaluate((part) => [...document.querySelectorAll(`[data-top-part="${part}"] p`)].map((x) => `${getComputedStyle(x).fontWeight} ${getComputedStyle(x).display}`).join(), part)
  check(`${name}: and drawn as they are`, drawn === '400 block,700 block,400 list-item', drawn)
  await t.ctx.close()
}

await browser.close()
check('no errors in the page', !errors.length, errors.slice(0, 5).join(' | '))
finish()
