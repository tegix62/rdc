/*
  The Pages tool (studio/tools/PagesTool.tsx), mounted in a browser with a stubbed Sanity that keeps an in-memory
  dataset and counts every transaction. Opening writes nothing; each change is one transaction on the draft.
  Usage: node scripts/test-pages-tool.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import {buildTo} from './lib/bundle.mjs'
import * as playwright from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'pages-tool')

const blk = (key, text, marks = [], markDefs = []) => ({_type: 'block', _key: key, style: 'normal', markDefs, children: [{_type: 'span', _key: key + 's', text, marks}]})
const asset = (n, w = 800, h = 1000) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-${w}x${h}-jpg`}})
const pics = (k, n, w, h) => Array.from({length: n}, (_, i) => ({_type: 'mediaImage', _key: `${k}i${i}`, image: asset(`${k}${i}`, w, h)}))
const sectionsFixture = () => [
  {_type: 'textSection', _key: 'tx', body: [blk('p1', 'First words here'), blk('p2', 'Bold words', ['strong'])]},
  {_type: 'mediaRowSection', _key: 'r1', items: pics('r1', 2, 1200, 800)},
  {_type: 'mediaRowSection', _key: 'r3', items: pics('r3', 3, 800, 1000)},
  {_type: 'mediaRowSection', _key: 'r4', items: pics('r4', 4, 800, 1000)},
  {_type: 'statCalloutSection', _key: 'st'},
]

const engine = process.env.BROWSER ?? 'chromium' // or webkit, Safari's engine
const END = engine === 'webkit' && process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End' // on a Mac, End scrolls
/* a real finger is Chromium's alone here; elsewhere the page is told the same events (it cannot scroll by them) */
async function fingerOn(ctx, page) {
  if (engine === 'chromium' && !process.env.TOLD) {
    const cdp = await ctx.newCDPSession(page)
    return (type, x, y) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]})
  }
  return (type, x, y) => page.evaluate(([type, x, y]) => {
    const name = {touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup'}[type]
    if (type === 'touchStart') window.__finger = {el: document.elementFromPoint(x, y), x, y}
    const f = window.__finger
    if (type !== 'touchEnd') Object.assign(f, {x, y})
    f.el.dispatchEvent(new PointerEvent(name, {bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: name === 'pointermove' ? -1 : 0, buttons: name === 'pointerup' ? 0 : 1, clientX: f.x, clientY: f.y}))
  }, [type, x, y])
}
const [TOP_KEY, LAST_KEY] = process.platform === 'darwin' ? ['Meta+ArrowUp', 'Meta+ArrowDown'] : ['Control+Home', 'Control+End']
const browser = await playwright[engine].launch()
const page = await browser.newPage({viewport: {width: 1440, height: 4600}})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
/* a stand-in the size its name says: a picture in a post's words is drawn at its file's own size */
const stubPicture = (r) => { const [, w = 8, h = 8] = /-(\d+)x(\d+)\./.exec(r.request().url()) ?? []; return r.fulfill({status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#8fa5e6"/></svg>`}) }
await page.route(/cdn\.sanity\.io/, stubPicture)
/* an address with https, as the Studio has: the site's drawing needs it */
const blank = (pg, html) => pg.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: html})).then(() => pg.goto('https://tool.test/'))
await blank(page, '<body style="margin:0"><div id=app style="height:4600px"></div>')
/* chance in the tool (deals, new keys) is seeded here, so a run is the same run every time */
await page.evaluate((seed) => { let s = seed; Math.random = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296) }, Number(process.env.SEED ?? 7))
await page.evaluate((s) => {
  window.__docs = {
    cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {_type: 'slug', current: 'chateau-seven'}, sections: s, orderRank: 'a'},
    cs3: {_id: 'cs3', _type: 'caseStudy', pageType: 'Case Study', title: 'Dealt', slug: {_type: 'slug', current: 'dealt'}, layoutSpec: '{"v":1}', sections: [{_type: 'textSection', _key: 'dx', body: []}], orderRank: 'c'},
    cs2: {_id: 'cs2', _type: 'caseStudy', pageType: 'Case Study', title: 'Two Point Oh', sections: [], orderRank: 'b'},
    pg1: {_id: 'pg1', _type: 'page', title: 'About', slug: {current: 'about'}, sections: []},
    home: {_id: 'home', _type: 'page', title: 'Home', slug: {current: 'home'}, sections: []},
    'pg1-empty': {_id: 'pg1-empty', _type: 'page', title: 'Blank', slug: {current: 'blank'}},
  }
  window.__route = {docId: 'cs1'}
}, sectionsFixture())
const word = (n) => Array.from({length: n}, (_, i) => `word${i}`).join(' ')
const postBody = [{...blk('h1', 'A heading'), style: 'h2'}, blk('b1', word(60)), {...asset('pa', 800, 600), _key: 'ia'}, blk('b2', word(90)), {...asset('pb', 600, 800), _key: 'ib'}, blk('b3', word(70)), {...asset('pc', 800, 600), _key: 'ic'}, blk('b4', word(40))]
await page.evaluate((b) => {
  window.__docs.bp1 = {_id: 'bp1', _type: 'blogPost', title: 'Old Post', slug: {current: 'old-post'}, publishedAt: '2024-01-01T00:00:00Z', body: b, mainImage: {_type: 'image', asset: {_type: 'reference', _ref: 'image-hdr-1200x800-jpg'}}}
  window.__docs.bp2 = {_id: 'bp2', _type: 'blogPost', title: 'New Post', slug: {current: 'new-post'}, publishedAt: '2025-06-01T00:00:00Z', body: []}
}, postBody)
await page.addScriptTag({content: bundle})
/* a frame drawn, and every piece that slides (120ms) come to rest */
const atRest = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)).then(() => requestAnimationFrame(r)))))
const frame = () => page.evaluate(atRest)
const settle = async (ms = 60) => { await frame(); await page.waitForTimeout(ms); await frame() }
const tx = () => page.evaluate(() => (window.__tx ?? []).length)
const draft = () => page.evaluate(() => window.__docs['drafts.cs1'] ?? null)
const secs = async () => ((await draft())?.sections ?? []).map((s) => s._key)
const row = (k) => page.locator(`[data-row="${k}"]`)
const box = async (loc) => { const b = await loc.first().boundingBox(); if (!b) throw new Error('no box for ' + loc); return b }
const keys = (list) => list.join()

await page.waitForSelector('[data-page]')
await page.waitForSelector('[data-row="r1"]')
await settle(200)

/* opening writes nothing; the list is there */
check('opening writes nothing', (await tx()) === 0 && (await draft()) === null)
check('the list is folded: the page has the room, and the bar has its name', (await page.locator('[data-page-list]').count()) === 0 && (await page.locator('[data-page-name]').innerText()).trim() === 'Chateau Seven' && (await box(page.locator('[data-computer-page]'))).x === 0)
const list = async () => { if (!(await page.locator('[data-page-list]').count())) { await page.locator('[data-back]').click(); await settle() } }
const labels = (sel) => page.locator(`${sel} button`).evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? b.innerText).join())
await list()
check('the list has Home, Work and Pages headings', (await page.locator('[data-page-list]').innerText()).includes('Home') && (await page.locator('[data-page-list]').innerText()).includes('Work') && (await page.locator('[data-page-list]').innerText()).includes('Pages'))
check('case studies in their order (orderRank)', (await page.locator('[data-page-entry]').allInnerTexts()).map((x) => x.trim()).join('|') === 'Home|Chateau Seven|Two Point Oh|Dealt|About|Blank|Contact|New Post|Old Post', (await page.locator('[data-page-entry]').allInnerTexts()).join('|'))
check('the open one has the chosen look: navy words, bold, a line under them', await page.locator('[data-page-entry="cs1"]').evaluate((e) => { const c = getComputedStyle(e); return c.boxShadow === 'rgb(0, 40, 133) 0px -3px 0px 0px inset' && c.fontWeight === '700' && c.color === 'rgb(0, 40, 133)' && c.backgroundColor === 'rgb(255, 255, 255)' }))
await page.keyboard.press('Escape'); await settle()
check('Escape puts the list away', (await page.locator('[data-page-list]').count()) === 0)
await list(); await page.locator('[data-list-away]').click({position: {x: 900, y: 300}}); await settle()
check('a click beside the list puts it away, and nothing else happens', (await page.locator('[data-page-list]').count()) === 0 && (await page.locator('[data-chooser], [data-pick]').count()) === 0)
check('six rows drawn as rows', (await page.locator('[data-row]').count()) === 5)
check('the grid is behind the pieces', await page.evaluate(() => getComputedStyle(document.querySelector('[data-baseline]')).zIndex === '0' && !!document.querySelector('[data-grid-column]')))
check('looking (moving over the page) writes nothing', await (async () => { const b = await box(row('r1').locator('[data-item]')); await page.mouse.move(b.x + 100, b.y - 20); await settle(); return (await tx()) === 0 })())

/* Place here, then Image: one patch, a media row before r1 */
{
  const b = await box(row('r1').locator('[data-item]'))
  await page.mouse.move(b.x + 100, b.y - 20); await settle()
  check('Place here shows over empty space between rows: a plus, no words, still labelled', (await page.locator('[data-place-here]').count()) === 1 && (await page.locator('[data-place-here]').innerText()).trim() === '' && (await page.locator('[data-place-here] [data-plus]').count()) === 1 && (await page.locator('[data-place-here]').getAttribute('aria-label')) === 'Place here')
  await page.mouse.click(b.x + 100, b.y - 20); await settle()
  check('a plus offers eight drawings, on the page, no heading, no Cancel', (await labels('[data-chooser]')) === 'Media,Text,Button,Embed,Contact form,Mosaic,Gather,Work' && (await page.locator('[data-chooser] button svg').count()) === 8 && await (async () => { const c = await box(page.locator('[data-chooser]')), w = await box(page.locator('[data-page-wrap]')); return c.x >= w.x && c.x + c.width <= w.x + w.width })())
  await page.keyboard.press('Escape'); await settle()
  check('Escape closes the chooser and places nothing', (await page.locator('[data-chooser]').count()) === 0 && (await tx()) === 0)
  await page.mouse.click(b.x + 100, b.y - 20); await settle()
  await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle()
  check('a click outside the page closes it', (await page.locator('[data-chooser]').count()) === 0 && (await tx()) === 0)
  await page.mouse.click(b.x + 100, b.y - 20); await settle()
  { const pg = await box(page.locator('[data-page]')); await page.mouse.click(pg.x + 6, b.y - 20); await settle() }
  check('a click on empty page outside it closes it and does not open another', (await page.locator('[data-chooser]').count()) === 0 && (await tx()) === 0)
  await page.mouse.move(b.x + 100, b.y - 20); await settle()
  await page.mouse.click(b.x + 100, b.y - 20); await settle()
  await page.locator('[data-choose="image"]').click(); await settle()
  const d = await draft()
  check('Image: the pictures show at once', (await page.locator('[data-pictures]').count()) === 1)
  check('Image: one patch, the draft made from the published copy', (await tx()) === 1 && d && d.title === 'Chateau Seven' && d.sections.length === 6 && d.sections[1]._type === 'mediaRowSection' && d.sections[1].items.length === 1, JSON.stringify([await tx(), d?.sections.map((s) => s._key)]))
  check('the published copy is untouched', await page.evaluate(() => window.__docs.cs1.sections.length === 5))
}
/* Text at the bottom, and Text again */
{
  await settle()
  const last = await box(row('st'))
  await page.mouse.move(last.x + 200, last.y + last.height + 40); await settle()
  await page.mouse.click(last.x + 200, last.y + last.height + 40); await settle()
  await page.locator('[data-choose="text"]').click(); await settle()
  let d = await draft()
  check('Text: a text section, one more patch', (await tx()) === 2 && d.sections.length === 7 && d.sections[6]._type === 'textSection')
  const fresh = d.sections[6]
  check('Text: the cursor is in the new box at once', await page.evaluate((k) => { const a = document.activeElement; return !!a && a.hasAttribute('data-typing') && !!a.querySelector(`[data-para="${k}"]`) }, fresh.body[0]._key))
  await page.keyboard.type('Straight in'); await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle()
  check('Text: typing goes into it, one patch', (await tx()) === 3 && (await draft()).sections[6].body[0].children[0].text === 'Straight in')
  const b = await box(row('r1').locator('[data-item]'))
  await page.mouse.move(b.x + 100, b.y - 20); await settle()
  await page.mouse.click(b.x + 100, b.y - 20); await settle()
  await page.locator('[data-choose="text"]').click(); await settle()
  d = await draft()
  check('Text between rows: a text section there, one more patch', (await tx()) === 4 && d.sections.length === 8 && d.sections.filter((s) => s._type === 'textSection').length === 3)
  await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle()
}
/* Add to the row; the fifth is refused */
{
  check('no Add to the row on a row with 4', (await page.locator('[data-add-to-row^="r4:"]').count()) === 0)
  check('Add to the row on a row with room', (await page.locator('[data-add-to-row="r1:end"]').count()) === 1)
  check('the strips show a plus, not words, and keep their label', (await page.locator('[data-add-to-row="r1:end"]').innerText()).trim() === '' && (await page.locator('[data-add-to-row="r1:end"] [data-plus]').count()) === 1 && (await page.locator('[data-add-to-row="r1:end"]').getAttribute('aria-label')) === 'Add to the row' && await page.locator('[data-add-to-row="r1:end"] [data-plus]').evaluate((e) => { const b = e.getBoundingClientRect(); return b.width === 16 && b.height === 16 && [...e.children].every((c) => getComputedStyle(c).backgroundColor === 'rgb(0, 40, 133)') }))
  const before = await tx()
  await page.locator('[data-add-to-row="r1:end"]').click(); await settle()
  check('the plus beside a row asks picture or words, and nothing is written yet', (await labels('[data-chooser]')) === 'Media,Text' && (await tx()) === before)
  await page.locator('[data-choose="text"]').click(); await settle()
  { const it = (await draft()).sections.find((s) => s._key === 'r1').items; check('Text beside a picture: words in the row, one patch, the cursor in them', it.length === 3 && it[2]._type === 'mediaTextItem' && (await tx()) === before + 1 && (await page.locator('[data-typing]').count()) === 1, JSON.stringify(it[2])) }
  await page.keyboard.type('Beside'); await page.keyboard.press('Escape'); await settle()
  check('and they are the row\'s own words', JSON.stringify((await draft()).sections.find((s) => s._key === 'r1').items[2].body).includes('Beside'))
  await page.locator('[data-undo]').click(); await page.locator('[data-undo]').click(); await settle(150)
  check('Undo takes the words, then the piece, back', (await draft()).sections.find((s) => s._key === 'r1').items.length === 2)
  const pre = await tx()
  await page.locator('[data-add-to-row="r1:end"]').click(); await settle()
  await page.locator('[data-choose="image"]').click(); await settle()
  check('Image beside a picture shows the pictures at once', (await page.locator('[data-pictures]').count()) === 1)
  await page.locator('[data-pictures-close]').click(); await settle()
  const d = await draft()
  check('Add to the row: an item, one patch', (await tx()) === pre + 1 && d.sections.find((s) => s._key === 'r1').items.length === 3)
  check('an empty slot shows Image (the new one and the row placed earlier)', (await page.locator('[data-slot-image]').count()) === 2)
  await page.locator('[data-slot-image]').last().click()
  await page.setInputFiles('[data-file]', {name: 'new.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('xx')}); await settle(120)
  const d2 = await draft()
  check('a picture chosen for the slot is uploaded and set, one patch', (await tx()) === pre + 2 && d2.sections.find((s) => s._key === 'r1').items[2].image.asset._ref === 'image-new123-800x1000-jpg' && (await page.evaluate(() => window.__uploads.length)) === 1)
}
/* pick: Edge to edge and Panel */
{
  let before = await tx()
  await page.locator('[data-row="r3"] [data-item]').first().click(); await settle()
  check('click a piece: navy outline and the bar', (await page.locator('[data-pick]').count()) === 1 && (await labels('[data-bar]')) === 'Change image,Caption,Heading,Opens a case study,Row shape,Normal width,Edge to edge,Panel None,Panel Light,Panel Dark,Remove', await labels('[data-bar]'))
  check('the picture has no second Change image on it', (await page.locator('[data-change-image]').count()) === 1)
  { const b = await box(page.locator('[data-bar]')), p = await box(page.locator('[data-pick]')); check('the controls stand on its top edge', Math.abs(b.x - p.x) <= 1 && p.y - b.y - b.height >= 2 && p.y - b.y - b.height <= 6, JSON.stringify([b, p])) }
  check('picking writes nothing', (await tx()) === before)
  await page.locator('[data-bar-edge]').click(); await settle()
  check('Edge to edge patches the row', (await tx()) === before + 1 && (await draft()).sections.find((s) => s._key === 'r3').edgeToEdge === true)
  check('no Add to the row beside an Edge to edge row', (await page.locator('[data-add-to-row^="r3:"]').count()) === 0)
  const edgeBox = await box(row('r3').locator('[data-item]').first())
  check('an Edge to edge row reaches the left edge of the page far beyond the measure', edgeBox.x < (await box(page.locator('[data-page]'))).x + 60)
  await page.locator('[data-panel-value="light"]').click(); await settle()
  check('Panel Light, one patch', (await tx()) === before + 2 && (await draft()).sections.find((s) => s._key === 'r3').panel === 'light' && (await page.locator('[data-panel-value="light"]').getAttribute('aria-pressed')) === 'true')
  await page.locator('[data-panel-value="dark"]').click(); await page.locator('[data-panel-value="none"]').click(); await settle()
  check('Panel Dark, then None', (await draft()).sections.find((s) => s._key === 'r3').panel === 'none')
  /* Remove */
  before = await tx()
  await page.locator('[data-row="r3"] [data-item]').nth(1).click(); await settle()
  await page.locator('[data-bar-remove]').click(); await settle()
  check('Remove: the picture goes, one patch', (await tx()) === before + 1 && (await draft()).sections.find((s) => s._key === 'r3').items.length === 2)
  check('a click on empty space clears the pick', await (async () => { await page.locator('[data-row="r1"] [data-item]').first().click(); await settle(); const b = await box(page.locator('[data-page]')); await page.mouse.click(b.x + 10, b.y + b.height - 400); await settle(); return (await page.locator('[data-pick]').count()) === 0 })())
  /* Delete and Backspace remove what is picked, one change; not while typing or in a field */
  {
    before = await tx()
    const n = () => draft().then((d) => d.sections.find((s) => s._key === 'r3').items.length)
    const had = await n()
    await page.locator('[data-row="r3"] [data-item]').first().click(); await settle()
    await page.keyboard.press('Delete'); await settle()
    check('Delete removes the picked piece, one patch', (await n()) === had - 1 && (await tx()) === before + 1 && (await page.locator('[data-pick]').count()) === 0)
    await page.locator('[data-undo]').click(); await settle()
    await page.locator('[data-row="r3"] [data-item]').first().click(); await settle()
    await page.locator('[data-row="r4"] [data-item]').first().click({modifiers: ['Shift']}); await settle()
    const t4 = await tx()
    const n4 = (await draft()).sections.find((s) => s._key === 'r4').items.length
    await page.keyboard.press('Backspace'); await settle()
    check('Backspace removes every picked piece, in one patch', (await tx()) === t4 + 1 && (await n()) === had - 1 && (await draft()).sections.find((s) => s._key === 'r4').items.length === n4 - 1)
    await page.locator('[data-undo]').click(); await settle()
    check('one Undo brings them all back', (await n()) === had && (await draft()).sections.find((s) => s._key === 'r4').items.length === n4)
    const t5 = await tx()
    await page.keyboard.press('Delete'); await settle()
    check('Delete with nothing picked does nothing', (await tx()) === t5)
  }
  /* Edit on a block */
  await page.locator('[data-row="st"] [data-item]').click(); await settle()
  check('another block: Edit and Remove', (await labels('[data-bar]')) === 'Edit,Remove', await labels('[data-bar]'))
  await page.locator('[data-bar-edit]').click(); await settle()
  const intent = await page.evaluate(() => window.__intents?.[0])
  check('Edit opens the document in Structure at that block', intent && intent[0] === 'edit' && intent[1].id === 'cs1' && intent[1].path === 'sections[_key=="st"]', JSON.stringify(intent))
}
/* a heading in the words on a case study's light panel: the band's ink, and the same on the phone page, as the site draws it */
{
  await page.evaluate(() => { window.__docs.csh = {_id: 'csh', _type: 'caseStudy', pageType: 'Case Study', title: 'Panel', slug: {current: 'panel'}, orderRank: 'z', sections: [{_type: 'mediaRowSection', _key: 'mp', panel: 'light', items: [{_type: 'mediaTextItem', _key: 'mt', body: [{_type: 'block', _key: 'hh', style: 'h2', markDefs: [], children: [{_type: 'span', _key: 'hhs', text: 'A heading', marks: []}]}]}]}]}; window.__route = {docId: 'csh'}; window.__rerender() }); await settle(250)
  const read = async (at) => { await page.waitForTimeout(700); return page.frameLocator(`${at} iframe[data-site]`).getByText('A heading', {exact: true}).evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.lineHeight] }) }
  await page.locator('[data-beside]').click(); await settle(250)
  const comp = await read('[data-computer-page]'), phone = await read('[data-phone-beside]')
  check('a heading on a light panel is in ink, on a whole line', comp[0] === 'rgb(26, 26, 26)' && comp[0] === phone[0] && comp[1] === '24px', JSON.stringify(comp))
  check('on the phone page its line is 19.2px', Math.abs(parseFloat(phone[1]) - 19.2) < 0.01, JSON.stringify(phone))
  await page.locator('[data-beside]').click(); await settle()
  await page.evaluate(() => { delete window.__docs.csh; window.__route = {docId: 'cs1'}; window.__rerender() }); await settle(250)
}
/* the phone's page beside the computer's: both live, one set of controls, on the page pressed last */
{
  await page.evaluate(() => { window.__docs.csb = {_id: 'csb', _type: 'caseStudy', pageType: 'Case Study', title: 'Both', slug: {current: 'both'}, orderRank: 'z', sections: window.__docs.cs1.sections}; window.__route = {docId: 'csb'}; window.__rerender() }); await settle(250)
  const bd = () => page.evaluate(() => window.__docs['drafts.csb'] ?? null)
  const cw = (await box(page.locator('[data-computer-page] [data-page-wrap]'))).width
  await page.locator('[data-beside]').click(); await settle(250)
  const cp = await box(page.locator('[data-computer-page] [data-page-wrap]')), ph = await box(page.locator('[data-phone-beside]'))
  check('Phone puts the phone page beside this one, which draws smaller', Math.round(ph.width) === 391 && cp.width < cw && cp.x + cp.width <= ph.x && (await page.locator('[data-phone-beside] [data-row]').count()) === (await page.locator('[data-computer-page] [data-row]').count()))
  const n = (sec) => sec.items.length
  await page.locator('[data-computer-page] [data-row="r3"] [data-item]').first().click(); await settle()
  check('picked on the computer page: its controls there at full size, and it shows picked on the phone page', (await page.locator('[data-computer-page] [data-bar]').count()) === 1 && (await box(page.locator('[data-bar] button').first())).height === 44 && (await page.locator('[data-phone-beside] [data-pick]').count()) === 1 && !(await page.locator('[data-phone-tools]').isVisible()))
  { const b = await box(page.locator('[data-bar]')), p = await box(page.locator('[data-computer-page] [data-pick]')); check('the controls stay on the piece when the page is smaller', Math.abs(b.x - p.x) <= 1.5 && (Math.abs(p.y - b.y - b.height - 4) <= 1.5 || Math.abs(b.y - p.y - p.height - 4) <= 1.5), JSON.stringify([b, p])) }
  await page.locator('[data-phone-beside] [data-row="r1"] [data-item]').first().click(); await settle()
  check('pressed on the phone page: the controls move under it, none on the computer page', (await page.locator('[data-bar]').count()) === 0 && (await page.locator('[data-phone-tools]').isVisible()) && (await labels('[data-picked-actions]')).endsWith('Remove'))
  const was = (await bd())?.sections ?? (await page.evaluate(() => window.__docs.csb.sections)), t = await tx()
  await page.keyboard.press('Delete'); await settle()
  { const now = (await bd()).sections, picked = was.reduce((m, sec) => m + (sec.items ? n(sec) : 1), 0) - now.reduce((m, sec) => m + (sec.items ? n(sec) : 1), 0); check('Delete is done once, in one patch, though two pages show', (await tx()) === t + 1 && picked >= 1 && picked <= 2, String(picked)) }
  await page.locator('[data-phone-beside] [data-para="p1"]').click(); await settle()
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('Both see it'); await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle()
  check('words typed on the phone page are on the computer page', (await page.locator('[data-computer-page] [data-para="p1"]').innerText()) === 'Both see it')
  await page.locator('[data-beside]').click(); await settle()
  check('Phone again puts it away', (await page.locator('[data-phone-beside]').count()) === 0 && Math.abs((await box(page.locator('[data-page-wrap]'))).width - cw) < 1)
  await page.evaluate(() => { delete window.__docs.csb; delete window.__docs['drafts.csb']; window.__route = {docId: 'cs1'}; window.__rerender() }); await settle(250)
}
/* type in place */
{
  const typing = () => page.locator('[data-typing]').count()
  const away = async () => { await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle() }
  const words = async () => (await draft()).sections.find((s) => s._key === 'tx').body
  const before = await tx()
  const item = page.locator('[data-row="tx"] [data-item]')
  await page.locator('[data-para="p1"]').click(); await settle()
  check('one click on words picks them and puts the cursor there', (await typing()) === 1 && (await page.locator('[data-pick="words"]').count()) === 1 && await page.evaluate(() => document.activeElement?.hasAttribute('data-typing')))
  { const bb = await box(page.locator('[data-bar]')); const ib = await box(item); check('typing in a case study: the bar sits above the box, not over its first line', bb.y + bb.height <= ib.y + 1, `${bb.y + bb.height} vs ${ib.y}`) }
  check('while typing the box is the same filled one: as wide as the column, no white over it', await page.evaluate(() => { const i = document.querySelector('[data-row="tx"] [data-typed]'), a = getComputedStyle(i, '::after'); return a.backgroundColor === 'rgb(223, 231, 250)' && Math.abs(parseFloat(a.width) - i.offsetWidth) < 1 && [...i.children].every((c) => getComputedStyle(c).backgroundColor === 'rgba(0, 0, 0, 0)') }))
  check('while typing it offers the buttons of words and Remove', (await labels('[data-bar]')) === 'Bold,Italic,Heading,Smaller heading,Bulleted list,Numbered list,Quote,Link,Remove', await labels('[data-bar]'))
  const was = await words()
  await page.locator('[data-para="p1"]').click({clickCount: 3}); await page.keyboard.type('Typed words'); await settle()
  check('nothing is written while typing', (await tx()) === before)
  await away()
  let now = await words()
  check('typing saves when it stops, one patch, that paragraph only', (await tx()) === before + 1 && now.length === was.length && now[0].children[0].text === 'Typed words' && JSON.stringify(now.slice(1)) === JSON.stringify(was.slice(1)), JSON.stringify(now))
  check('its marks are untouched', now[1].children[0].marks.join() === 'strong')
  /* a click and nothing typed */
  await page.locator('[data-para="p1"]').click(); await settle(); await away()
  check('a click and nothing typed writes nothing', (await tx()) === before + 1)
  /* the paragraph with bold is typed in like any other, and stays bold */
  await page.locator('[data-para="p2"]').click(); await settle(); await page.keyboard.press(END); await page.keyboard.type('!'); await away()
  now = await words()
  check('a paragraph with bold is typed in too, and keeps it', now[1].children.some((c) => c.marks.includes('strong')) && now[1].children.map((c) => c.text).join('').endsWith('!'), JSON.stringify(now[1]))
  /* Enter, Backspace, bold from the button */
  await page.locator('[data-para="p1"]').click(); await settle(); await page.keyboard.press(END); await page.keyboard.press('Enter'); await page.keyboard.type('A new one'); await page.keyboard.press('Backspace')
  { const t = await tx(), below = () => page.evaluate(() => { const y = (k) => k.getBoundingClientRect().top, all = [...document.querySelectorAll('[data-page] [data-row]')], me = document.querySelector('[data-row="tx"]'); return Math.min(...all.filter((r) => r !== me && y(r) > y(me)).map(y)) - y(me) }), one = await below(), h = (await box(page.locator('[data-pick]'))).height
    await page.keyboard.press('Enter'); await page.keyboard.type('More'); await settle(150)
    check('while typing the box grows and what is below moves down, nothing written', (await below()) > one + 20 && (await box(page.locator('[data-pick]'))).height > h + 20 && (await tx()) === t, JSON.stringify([one, await below(), h]))
    check('a new paragraph has the space above it that it will have on the page', await page.evaluate(() => { const p = [...document.querySelectorAll('[data-typing] > *')]; return p.length > 2 && p.slice(1).every((e, i) => Math.abs(e.getBoundingClientRect().top - p[i].getBoundingClientRect().bottom - 24) < 1) }))
    for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace'); await settle(150) }
  check('Backspace while typing rubs out a letter and removes nothing', (await page.locator('[data-row="tx"]').count()) === 1 && (await typing()) === 1)
  await page.keyboard.press('Shift+Home'); await page.locator('[data-bold]').click(); await settle()
  check('Bold keeps the cursor in the words', (await typing()) === 1)
  await away()
  now = await words()
  check('Enter makes a paragraph, with a key of its own, and Bold makes it bold', now.length === was.length + 1 && now[1].children.map((c) => c.text).join('') === 'A new on' && now[1].children.every((c) => c.marks.includes('strong')) && new Set(now.map((b) => b._key)).size === now.length && now[0].children[0].text === 'Typed words', JSON.stringify(now.slice(0, 2)))
  /* paste */
  await page.locator('[data-para="p1"]').click(); await settle(); await page.keyboard.press(END)
  await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', ' one\n\ntwo'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})) }); await away()
  now = await words()
  check('words pasted with no HTML come in plain, a line a paragraph', now.length === was.length + 2 && now[0].children.map((c) => c.text).join('') === 'Typed wordsone' && now[1].children[0].text === 'two', JSON.stringify(now.slice(0, 2)))
  await page.locator('[data-undo]').click(); await page.locator('[data-undo]').click(); await settle(200)
  check('Undo takes the typing back a sitting at a time', (await words()).length === was.length && (await page.locator('[data-row="tx"] [data-para]').count()) === was.length)
  /* the pencil types; Escape stops typing and keeps the pick */
  await page.locator('[data-para="p1"]').click(); await settle(); await page.keyboard.press('Escape'); await settle()
  check('Escape stops typing and keeps it picked', (await typing()) === 0 && (await page.locator('[data-pick]').count()) === 1)
  const n = await page.evaluate(() => (window.__intents ?? []).length)
  await page.locator('[data-bar-edit]').click(); await settle()
  check('Edit types on the page, it does not leave it', (await typing()) === 1 && (await page.evaluate(() => (window.__intents ?? []).length)) === n)
  /* Link: where it goes is typed in the bar, and the words stay where they are */
  { const linkTo = page.locator('[data-link-to]'), p2 = async () => (await words()).find((b) => b._key === 'p2'), first = await p2(), t = await tx()
    const pick = async () => { await page.locator('[data-para="p2"]').click(); await settle(); await page.keyboard.press(END); await page.keyboard.press('Shift+Control+ArrowLeft') }
    await pick(); await page.locator('[data-bar] [data-link]').click(); await settle(100)
    check('Link asks in the bar where it goes, with the cursor there, still typing', (await linkTo.count()) === 1 && (await linkTo.evaluate((e) => e === document.activeElement)) && (await typing()) === 1)
    await page.keyboard.type('javascript:alert(1)'); await page.keyboard.press('Enter'); await settle(100)
    check('an address that will not work says so and stays', (await page.locator('[data-link-box] [role=alert]').count()) === 1 && (await linkTo.count()) === 1)
    await linkTo.fill('example.com/shop'); await page.keyboard.press('Enter'); await settle(100)
    check('Enter gives the words back the cursor, nothing written yet', (await linkTo.count()) === 0 && (await page.evaluate(() => !!document.activeElement?.closest('[data-typing]'))) && (await tx()) === t)
    await away(); let b = await p2()
    check('the link is on the chosen words, whole address, in one patch; the words are the same', (await tx()) === t + 1 && b.markDefs.length === (first.markDefs?.length ?? 0) + 1 && b.markDefs.at(-1).href === 'https://example.com/shop' && b.markDefs.at(-1)._type === 'link' && b.children.at(-1).marks.includes(b.markDefs.at(-1)._key) && b.children.map((c) => c.text).join('') === first.children.map((c) => c.text).join(''), JSON.stringify(b))
    await pick(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await page.locator('[data-bar] [data-link]').click(); await settle(100)
    check('a link pressed again shows where it goes', (await linkTo.inputValue()) === 'https://example.com/shop', await linkTo.inputValue())
    await linkTo.fill('/about'); await away(); b = await p2()
    check('changed, and kept by a press elsewhere on the page', b.markDefs.at(-1).href === '/about', JSON.stringify(b.markDefs))
    await pick(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft'); await page.locator('[data-bar] [data-link]').click(); await linkTo.fill(''); await page.keyboard.press('Enter'); await away(); b = await p2()
    check('emptied, the link goes and the words stay', b.markDefs.length === (first.markDefs?.length ?? 0) && b.children.map((c) => c.text).join('') === first.children.map((c) => c.text).join(''), JSON.stringify(b))
    await pick(); await page.locator('[data-bar] [data-link]').click(); await page.keyboard.press('Escape'); await away()
    check('Escape leaves no link', JSON.stringify((await p2()).markDefs) === JSON.stringify(b.markDefs))
    const back = (await tx()) - t; for (let i = 0; i < 3; i++) { await page.locator('[data-undo]').click(); await settle(100) }
    check('and Undo takes each back', back === 3 && JSON.stringify(await p2()) === JSON.stringify(first), `${back} ${JSON.stringify(await p2())}`) }
  await away()
  /* moving it while typing: from just outside its box */
  await page.locator('[data-para="p1"]').click(); await settle()
  { const e = await box(page.locator('[data-pick]')); const t = await tx(); await page.mouse.move(e.x - 6, e.y + e.height / 2); await page.mouse.down(); await page.mouse.move(e.x - 6, e.y + e.height / 2 + 600, {steps: 10}); await settle(); check('just outside the box moves it, also while typing', (await typing()) === 0 && (await box(row('tx').locator('[data-item]'))).y > e.y + 100); await page.mouse.up(); await settle(200); check('and it moved, in one patch', (await tx()) === t + 1); await page.locator('[data-undo]').click(); await settle(200) }
  await away()
}
/* dragging */
{
  await page.evaluate(() => window.scrollTo(0, 0))
  const order = async () => keys(await secs())
  const startOrder = await order()
  await page.locator('[data-row="r1"] [data-item]').first().click(); await settle()
  { const one = page.locator('[data-row]').filter({hasNot: page.locator('[data-item] + [data-item]')}).locator('[data-item][data-kind="image"]').first(); if (await one.count()) { await one.click(); await settle() } }
  check('a picture by itself has no bar on it: it moves from anywhere', (await page.locator('[data-pick]').count()) === 1 && (await page.locator('[data-row-handle]').count()) === 0)
  /* words: shown by the lines they stand on, never by a box off the grid, and dragged from anywhere on them */
  await row('tx').locator('[data-item]').click(); await settle(); await page.keyboard.press('Escape'); await settle()
  { const m = await page.evaluate(() => { const a = document.querySelector('[data-row="tx"] [data-item]').getBoundingClientRect(), p = document.querySelector('[data-pick="words"]').getBoundingClientRect(), l = document.querySelector('[data-row="tx"] [data-words-lines]'), one = l.getBoundingClientRect().top + parseFloat(getComputedStyle(l).getPropertyValue('--first')); const off = (y) => { const o = (((y - one) % 24) + 24) % 24; return Math.min(o, 24 - o) }; return {side: Math.abs(p.left - a.left) + Math.abs(p.right - a.right), top: off(p.top), bottom: off(p.bottom)} })
    check('picked words: a box exactly as wide as their column, its top and bottom on their lines, nothing over the words', m.side < 1 && m.top <= 1 && m.bottom <= 1 && (await page.locator('[data-row-handle]').count()) === 0, JSON.stringify(m)) }
  const h = await box(row('tx').locator('[data-item]'))
  const below = await box(row('r1').locator('[data-item]'))
  let before = await tx()
  await page.mouse.move(h.x + h.width / 2, h.y + 12); await page.mouse.down(); await page.mouse.move(h.x + h.width / 2, below.y + below.height - 10, {steps: 8}); await settle()
  check('dragging words: they are where they would land, on the grid, while they are held', (await box(row('tx').locator('[data-item]'))).y > h.y + 100)
  await page.mouse.up(); await settle()
  const after = await order()
  check('words dragged from the middle of them move, one patch, and no typing starts', (await tx()) === before + 1 && after !== startOrder && after.split(',').indexOf('r1') < after.split(',').indexOf('tx') && (await page.locator('[contenteditable]').count()) === 0, after)
  { const many = page.locator('[data-row]').filter({has: page.locator('[data-item] + [data-item]')}).first(); await many.locator('[data-item]').first().click(); await settle(); const bar = await box(page.locator('[data-row-handle]')), first = await box(many.locator('[data-item]').first()); check('several in a row: the bar that moves them together stands beside them, not on them', bar.x + bar.width <= first.x && Math.abs(bar.y - first.y) < 60, JSON.stringify([bar, first])) }
  /* a picture over a full row (r4) does not go in: it stands where it is let go and the row makes room */
  before = await tx()
  const src = await box(page.locator('[data-row="r3"] [data-item]').first())
  const full = await box(row('r4').locator('[data-item]').first())
  await page.mouse.move(src.x + 20, src.y + 20); await page.mouse.down(); await page.mouse.move(full.x + 40, full.y + 40, {steps: 10}); await settle()
  check('over a full row nothing is outlined', (await page.locator('[data-drop-row]').count()) === 0)
  await page.mouse.up(); await settle()
  let d = await draft()
  const clear = (l) => l.boxes.every((a, i) => l.boxes.every((b, j) => i === j || !(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)))
  { const own = d.sections.find((s) => s.items?.length === 1 && s.items[0]._key === 'r3i0'); check('a picture dropped there is by itself, the full row keeps its four, nothing overlaps, one patch', (await tx()) === before + 1 && !!own && d.sections.find((s) => s._key === 'r4').items.length === 4 && clear(JSON.parse(d.layoutSpec)), keys(d.sections)) }
  /* a picture into a row with room joins it */
  before = await tx()
  const s2 = await box(page.locator('[data-row="r3"] [data-item]').first())
  const into = await box(row('r1').locator('[data-item]').first())
  await page.mouse.move(s2.x + 20, s2.y + 20); await page.mouse.down(); await page.mouse.move(into.x + into.width - 10, into.y + 40, {steps: 10}); await page.mouse.up(); await settle()
  d = await draft()
  check('a picture dropped on a row with room joins it', (await tx()) === before + 1 && d.sections.find((s) => s._key === 'r1').items.length === 4)
  /* to empty space: a new row there */
  before = await tx()
  const s3 = await box(page.locator('[data-row="r4"] [data-item]').first())
  const stBox = await box(row('st').locator('[data-item]'))
  await page.mouse.move(s3.x + 20, s3.y + 20); await page.mouse.down(); await page.mouse.move(stBox.x + 100, stBox.y + stBox.height + 30, {steps: 10}); await page.mouse.up(); await settle()
  d = await draft()
  check('a picture dropped on empty space becomes a row there, one patch', (await tx()) === before + 1 && d.sections.every((s) => s._type !== 'mediaRowSection' || s.items.length <= 4) && d.sections.filter((s) => s._type === 'mediaRowSection' && s.items.length === 1).length >= 2)
}
/* Undo */
{
  const before = await tx()
  const prev = JSON.stringify((await draft()).sections)
  await page.locator('[data-undo]').click(); await settle()
  const d = await draft()
  check('Undo steps back one change and writes it', (await tx()) === before + 1 && JSON.stringify(d.sections) !== prev)
  await page.locator('[data-undo]').click(); await settle()
  await page.locator('[data-undo]').click(); await settle()
  check('Undo, undo, undo: three steps, three writes', (await tx()) === before + 3)
}
/* Zoom out and back */
{
  const before = await tx()
  const fullH = (await box(page.locator('[data-page-wrap]'))).height
  await page.locator('[data-zoom]').click(); await settle()
  const small = (await box(page.locator('[data-page-wrap]'))).height
  check('Zoom out draws the page smaller, still the whole page', small <= fullH && (await page.locator('[data-zoom-back]').count()) === 1)
  await page.locator('[data-zoom-back]').click({position: {x: 100, y: 100}}); await settle(200)
  check('a click zooms back in', (await page.locator('[data-zoom-back]').count()) === 0)
  check('zooming writes nothing', (await tx()) === before)
}
/* built where first needed, imported again further down */
let latFile, specFile
/* the grids: the site's own lattices, scaled to the measure; the baseline is the site's text line height */
{
  latFile = await buildTo('pages-tool', 'lat.mjs', {
    stdin: {contents: `export {LATTICES, layerEdges} from '${root}/src/lib/layout/lattices.ts'; export {roomAt} from '${root}/src/lib/measure.ts'; export {GRID_IDS, LATTICE_OF, gridOf} from '${root}/studio/tools/pages/gridLines.ts'`, resolveDir: root, loader: 'ts'},
  })
  const L = await import(latFile)
  const pg = await box(page.locator('[data-page]'))
  const width = Math.round(pg.width)
  const room = L.roomAt(width)
  const left = Math.round((width - room) / 2)
  const drawn = () => page.locator('[data-grid-column]').evaluateAll((els) => els.map((e) => parseFloat(e.style.left)).sort((a, b) => a - b))
  const within = (xs, want) => xs.length === want.length && xs.every((x, i) => Math.abs(x - want[i]) <= 1)
  check('the four grids and Free have five different pictures', new Set(await page.locator('[data-grid-choice] svg, [data-free] svg').evaluateAll((els) => els.map((e) => e.innerHTML))).size === 5)
  { const size = page.viewportSize(); await page.setViewportSize({width: 1024, height: size.height}); await settle(150)
    check('a narrower window: no word in the bar is cut', await page.locator('[data-tool-bar] button').evaluateAll((els) => els.filter((e) => !e.querySelector('[data-name-words]') && e.scrollWidth > e.clientWidth + 1).map((e) => e.innerText).join()) === '')
    for (const w of [900, 820, 720]) { await page.setViewportSize({width: w, height: size.height}); await settle(150)
      check(`a window ${w} wide: everything in the bar is on the screen, each grid with its name for a reader`, await page.locator('[data-tool-bar]').evaluate((b) => [...b.querySelectorAll('button')].every((e) => e.getBoundingClientRect().right <= innerWidth) && [...b.querySelectorAll('[data-grid-choice]')].every((e) => (e.getAttribute('aria-label') ?? '').length > 2))) }
    await page.setViewportSize(size); await settle(150) }
  check('the lit grid has the chosen look, and no box', await page.locator('[data-grid-choice][aria-pressed="true"]').evaluate((e) => { const c = getComputedStyle(e); return c.boxShadow === 'rgb(0, 40, 133) 0px -3px 0px 0px inset' && c.fontWeight === '700' && c.borderTopStyle === 'none' }))
  await page.locator('[data-grid-choice="gerstner"]').click(); await settle()
  for (const [choice, id] of [['six', 'six'], ['times', 'times'], ['tufte', 'tufte']]) {
    await page.locator(`[data-grid-choice="${choice}"]`).click(); await settle()
    const lat = L.LATTICES[id]
    const unit = room / lat.widthUnits
    const starts = new Set(); const ends = new Set()
    for (const layer of lat.layers) { const e = L.layerEdges(layer); e.starts.forEach((p) => starts.add(p)); e.ends.forEach((p) => ends.add(p)) }
    /* each position once; a right edge's line is drawn in the pixel inside it */
    const wantXs = [...new Set([...starts, ...ends])].sort((a, b) => a - b).map((p) => left + p * unit - (starts.has(p) ? 0 : 1))
    const xs = await drawn()
    check(`${choice}: column lines sit at the layerEdges positions scaled to the measure (within 1px)`, within(xs, wantXs), `${xs.length} vs ${wantXs.length}`)
  }
  await page.locator('[data-grid-choice="six"]').click(); await settle()
  check('Six: 12 lines, the gutters as pairs', (await drawn()).length === 12)
  await page.locator('[data-grid-choice="gerstner"]').click(); await settle()
  /* Gerstner is squares: 2, 3, 4, 5 and 6 fields each way, a unit across the measure's 58th and a unit down a line of text */
  const sq = await page.evaluate(() => {
    const s = document.querySelector('[data-squares]'), p = s.querySelector('path'), base = document.querySelector('[data-baseline]')
    return {left: parseFloat(s.style.left), top: parseFloat(s.style.top), tile: parseFloat(s.querySelector('pattern').getAttribute('height')), line: parseFloat(base.style.backgroundPosition.split(' ')[1]),
      fields: p.getAttribute('d').split('Z').filter(Boolean).map((f) => f.match(/M([\d.]+) ([\d.]+)H([\d.]+)V([\d.]+)/).slice(1).map(Number))}
  })
  const gl = L.LATTICES.mobile
  const wantFields = gl.layers.flatMap((l) => { const e = L.layerEdges(l); return e.starts.flatMap((x, i) => e.starts.map((y, j) => [x * room / 58, y * 24, e.ends[i] * room / 58, e.ends[j] * 24])) })
  check('Gerstner: 90 fields, each as many lines tall as it is units wide', sq.fields.length === 90 && (await drawn()).length === 0 && sq.fields.every((f, i) => f.every((v, k) => Math.abs(v - wantFields[i][k]) <= 1.01)), String(sq.fields.length))
  check('Gerstner: the squares start on a text line at the measure, and come again after 60 lines', Math.abs(sq.left - left) <= 1 && sq.tile === 60 * 24 && (((sq.top - sq.line) % 24) + 24) % 24 === 0, JSON.stringify([sq.left, sq.top, sq.line]))
  await page.locator('[data-grid-choice="tufte"]').click(); await settle()
  check('Tufte: a wide column and a margin, 4 lines', (await drawn()).length === 4)
  check('a layout saved before Times was corrected lights Times', L.gridOf('rail') === 'times' && L.GRID_IDS.every((g) => L.gridOf(L.LATTICE_OF[g]) === g) && L.gridOf('room') === undefined)
  check('lines are 1px, grid blue, behind everything, take no clicks', await page.locator('[data-grid-column]').first().evaluate((e) => { const c = getComputedStyle(e); return c.width === '1px' && c.backgroundColor === 'rgb(143, 165, 230)' && c.zIndex === '0' && c.pointerEvents === 'none' }))
  /* the site's text line height at this width, from its own stylesheet */
  const sp = await browser.newPage({viewport: {width, height: 900}})
  const global = await readFile(path.join(root, 'src/styles/global.css'), 'utf8')
  const parts = [...global.matchAll(/@import '\.\/(parts\/[^']+)';/g)].map((m) => m[1])
  const css = (await Promise.all(parts.map((p) => readFile(path.join(root, 'src/styles', p), 'utf8')))).join('\n') + global.replace(/@import[^;]+;/g, '')
  await sp.setContent(`<style>${css}</style><body><div class="work-section work-section--text"><div><p>Words of a text section</p></div></div></body>`)
  const siteLh = await sp.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.work-section--text p')).lineHeight))
  await sp.close()
  const step = await page.locator('[data-baseline]').evaluate((e) => ({step: parseFloat(e.dataset.step), tile: parseFloat(getComputedStyle(e).backgroundSize.split(' ')[1])}))
  check('baseline spacing equals the site text line height at this width', Math.abs(step.step - siteLh) < 0.01 && Math.abs(step.tile - siteLh) < 0.01, `${step.step} ${step.tile} ${siteLh}`)
  const offLine = await page.evaluate(() => {
    const g = document.querySelector('[data-baseline]'), top = g.getBoundingClientRect().top, line = parseFloat(g.style.backgroundPosition.split(' ')[1])
    return [...document.querySelectorAll('[data-row]')].map((r) => { const t = r.querySelector('[data-item]') ?? r; const y = t.getBoundingClientRect().top - top - line; return {words: t.dataset.kind === 'text' && r.querySelectorAll('[data-item]').length === 1, off: ((y % 24) + 24) % 24} })
  })
  check('every picture and block starts on a line of the grid', offLine.filter((r) => !r.words).length >= 3 && offLine.filter((r) => !r.words).every((r) => r.off < 0.6 || r.off > 23.4), JSON.stringify(offLine))
  const words = await page.evaluate(() => {
    const g = document.querySelector('[data-baseline]'), top = g.getBoundingClientRect().top, line = parseFloat(g.style.backgroundPosition.split(' ')[1])
    const f = document.querySelector('iframe[data-site]'), inner = f.contentDocument, at = f.getBoundingClientRect().top
    return [...inner.querySelectorAll('.work-section--text p, .media-row__text p')].filter((t) => t.textContent.trim()).map((t) => { const i = inner.createElement('i'); i.style.cssText = 'display:inline-block;width:0;height:0'; t.prepend(i); const y = at + i.getBoundingClientRect().bottom - top - line; i.remove(); return {row: t.closest('[data-k]')?.dataset.k, size: inner.defaultView.getComputedStyle(t).fontSize, off: +((((y % 24) + 24) % 24).toFixed(1))} })
  })
  check('words stand on the lines, beside a picture too, at the size of the site', words.length >= 2 && words.every((w) => w.size === '16px' && (w.off <= 1 || w.off >= 23)), JSON.stringify(words))
  check('Grid is gone from the bar', (await page.locator('[data-grid-toggle]').count()) === 0)
  await page.locator('[data-grid-choice="tufte"]').click(); await settle()
  check('the lit grid clicked again hides the lines, and none is lit', (await page.locator('[data-grid-column]').count()) === 0 && (await page.locator('[data-baseline]').count()) === 0 && (await page.locator('[data-grid-choice][aria-pressed="true"]').count()) === 0)
  await page.locator('[data-grid-choice="tufte"]').click(); await settle()
  check('clicking it again shows them', (await drawn()).length === 4 && (await page.locator('[data-grid-choice="tufte"]').getAttribute('aria-pressed')) === 'true')
  await page.locator('[data-grid-choice="tufte"]').click(); await settle()
  await page.locator('[data-grid-choice="six"]').click(); await settle()
  check('with the lines hidden, another grid shows its lines', (await drawn()).length === 12 && (await page.locator('[data-grid-choice="six"]').getAttribute('aria-pressed')) === 'true')
  await page.locator('[data-grid-choice="six"]').click(); await settle()
}
/* a blank page opens and takes a first row */
{
  const before = await tx()
  await page.evaluate(() => { window.__route = {docId: 'pg1-empty'}; window.__rerender() }); await settle(150)
  check('a blank page opens (no sections) and writes nothing', (await tx()) === before && (await page.locator('[data-row]').count()) === 0)
  await page.locator('[data-grid-choice="six"]').click()
  const pg = await box(page.locator('[data-page]'))
  await page.mouse.move(pg.x + 200, pg.y + 80); await settle()
  await page.mouse.click(pg.x + 200, pg.y + 80); await settle()
  await page.locator('[data-choose="image"]').click(); await settle()
  const doc = await page.evaluate(() => window.__docs['drafts.pg1-empty'])
  check('Place here on a blank page makes its first row', (await tx()) === before + 1 && doc.sections.length === 1)
}
/* Page settings, Publish, a dealt layout */
{
  const before = await tx()
  await page.evaluate(() => { window.__route = {docId: 'cs1'}; window.__rerender() }); await settle(150)
  check('Page settings is closed until asked for', await page.locator('[data-page-settings]').evaluate((e) => getComputedStyle(e).visibility === 'hidden'))
  check('Page settings is gone from the bar', (await page.locator('[data-settings-open]').count()) === 0)
  await page.locator('[data-page-name]').click(); await settle(250)
  check('Page settings slides over the right 360px', await page.locator('[data-page-settings]').evaluate((e) => e.getBoundingClientRect().width === 360 && getComputedStyle(e).visibility === 'visible'))
  check('Address starts as the page path', (await page.locator('[data-path]').innerText()) === '/work/chateau-seven')
  const t0 = await tx()
  await page.locator('[data-field="title"]').fill('New Name'); await page.locator('[data-field="address"]').focus(); await settle()
  check('a published page keeps its address when its Title changes', (await tx()) === t0 + 1 && (await draft()).title === 'New Name' && (await draft()).slug.current === 'chateau-seven' && (await page.locator('[data-path]').innerText()) === '/work/chateau-seven')
  await page.locator('[data-field="address"]').fill('my-path'); await page.locator('[data-field="title"]').focus(); await settle()
  check('editing Address writes the slug', (await draft()).slug.current === 'my-path' && (await tx()) === t0 + 2)
  await page.locator('[data-field="title"]').fill('Third Name'); await page.locator('[data-field="description"]').focus(); await settle()
  check('after Address was edited, Title no longer moves it', (await draft()).title === 'Third Name' && (await draft()).slug.current === 'my-path')
  await page.locator('[data-field="description"]').fill('About this page'); await page.locator('[data-field="title"]').focus(); await settle()
  check('Description writes seoDescription', (await draft()).seoDescription === 'About this page')
  check('Page settings writes only title, slug, seoDescription', await page.evaluate(() => (window.__tx ?? []).flat().filter((o) => o[0] === 'set').every((o) => o[1].every((k) => ['sections', 'title', 'slug', 'seoDescription', 'layoutSpec'].includes(k)))))
  await page.locator('[data-settings-close]').click(); await settle(250)
  check('Close closes it', await page.locator('[data-page-settings]').evaluate((e) => getComputedStyle(e).visibility === 'hidden'))
  /* Publish: off with no draft, then one publish of the draft */
  await page.evaluate(() => { window.__route = {docId: 'cs2'}; window.__rerender() }); await settle(150)
  check('Publish is off when there is no draft', await page.locator('[data-publish]').evaluate((e) => e.hasAttribute('data-off')))
  await page.evaluate(() => { window.__route = {docId: 'cs1'}; window.__rerender() }); await settle(150)
  check('Publish is on when there is a draft', !(await page.locator('[data-publish]').isDisabled()))
  const pubs = await page.evaluate(() => (window.__publishes ?? []).length)
  await page.locator('[data-publish]').click(); await settle()
  check('Publish sends one publish, of this document', (await page.evaluate(() => window.__publishes)).length === pubs + 1 && (await page.evaluate(() => window.__publishes.at(-1))).join() === 'cs1,caseStudy')
  check('Publish writes nothing itself', (await tx()) === t0 + 4)
  /* a dealt layout */
  const bOpen = await tx()
  await page.evaluate(() => { window.__route = {docId: 'cs3'}; window.__rerender() }); await settle(150)
  check('opening a dealt page writes nothing', (await tx()) === bOpen)
  check('a page with a dealt layout has no banner, still draws its rows, and the rows thumbnail is not lit', (await page.locator('[data-use-rows]').count()) === 0 && !(await page.locator('[data-page-area]').innerText()).includes('dealt layout') && (await page.locator('[data-row]').count()) === 1 && (await page.locator('[data-deal-rows][aria-pressed="false"]').count()) === 1)
  const b4 = await tx()
  await page.locator('[data-deal-rows]').click(); await settle()
  check('the rows thumbnail unsets layoutSpec, one patch', (await tx()) === b4 + 1 && (await page.evaluate(() => 'layoutSpec' in window.__docs['drafts.cs3'])) === false && (await page.locator('[data-deals]').count()) === 0)
  await page.locator('[data-undo]').click(); await settle()
  check('Undo puts the dealt layout back', (await page.evaluate(() => window.__docs['drafts.cs3'].layoutSpec)) === '{"v":1}' && (await page.locator('[data-deal-rows][data-deal-current]').count()) === 0)
}
/* every heading is typed where it stands, the page's first too; Page settings opens from the page's name in the bar */
{
  await page.evaluate((s) => { window.__docs.cs7 = {_id: 'cs7', _type: 'caseStudy', pageType: 'Case Study', title: 'Headed', slug: {current: 'headed'}, sections: s, orderRank: 'g'}; window.__route = {docId: 'cs7'}; window.__rerender() }, [
    {_type: 'textSection', _key: 'h1', heading: 'Headed', body: [blk('hp', 'Words under the heading')]},
    {_type: 'textSection', _key: 'h2', heading: 'Second', body: [blk('hq', 'More words')]},
  ])
  await settle(200)
  const shown = () => page.locator('[data-page-settings]').evaluate((e) => getComputedStyle(e).visibility === 'visible')
  const t0 = await tx()
  await page.getByText('Second', {exact: true}).click(); await settle(250)
  check('another heading is typed in, it does not open Page settings', !(await shown()) && (await page.locator('[data-para="heading"][contenteditable]').count()) === 1)
  await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle()
  await page.getByText('Headed', {exact: true}).last().click(); await settle(250)
  check('so is the first, writing nothing until something is typed', !(await shown()) && (await tx()) === t0 && (await page.locator('[data-row="h1"] [data-para="heading"][contenteditable]').count()) === 1)
  await page.keyboard.press(END); await page.keyboard.type(' anew'); await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle(150)
  check('and what is typed is that heading, not the page\'s name', await page.evaluate(() => { const d = window.__docs['drafts.cs7']; return d?.sections[0].heading === 'Headed anew' && d.title === 'Headed' }))
  await page.locator('[data-page-name]').click(); await settle(250)
  check('the name in the bar opens Page settings', await shown())
  await page.locator('[data-settings-close]').click(); await settle(250)
}
/* each of the other blocks, chosen from a plus, adds that block (the Contact form's turn is with its own checks, below:
   one more placement here would change the chance the Shuffles after it are dealt with) */
{
  const kinds = [['button', 'buttonSection'], ['embed', 'embed'], ['mosaic', 'gridSection'], ['gather', 'gatherSection'], ['work', 'workSection']]
  for (const [id, type] of kinds) {
    await page.evaluate((id) => { window.__docs[`add-${id}`] = {_id: `add-${id}`, _type: 'page', title: id, slug: {current: id}, sections: []}; window.__route = {docId: `add-${id}`}; window.__rerender() }, id)
    await settle(150)
    const pg = await box(page.locator('[data-page]'))
    await page.mouse.move(pg.x + pg.width / 2, pg.y + 80); await settle()
    await page.mouse.click(pg.x + pg.width / 2, pg.y + 80); await settle()
    const t0 = await tx()
    await page.locator(`[data-choose="${id}"]`).click(); await settle()
    const got = await page.evaluate((id) => window.__docs[`drafts.add-${id}`]?.sections, id)
    check(`choosing ${id} adds that block, one patch`, (await tx()) === t0 + 1 && got?.length === 1 && got[0]._type === type, JSON.stringify(got))
  }
  await page.evaluate((ids) => { for (const [id] of ids) { delete window.__docs[`add-${id}`]; delete window.__docs[`drafts.add-${id}`] } }, kinds)
}
/* Shuffle with nothing picked: every piece (on its own page, so the strip below starts fresh) */
{
  await page.evaluate((s) => { window.__docs.cs4 = {_id: 'cs4', _type: 'caseStudy', pageType: 'Case Study', title: 'All', slug: {current: 'all'}, sections: s, orderRank: 'd'}; window.__route = {docId: 'cs4'}; window.__rerender() }, [
    {_type: 'mediaRowSection', _key: 'ra', items: pics('ra', 1, 800, 1000)},
    {_type: 'mediaRowSection', _key: 'rb', items: pics('rb', 2, 800, 1000)},
    {_type: 'mediaRowSection', _key: 'rc', items: pics('rc', 1, 800, 1000)},
    {_type: 'mediaRowSection', _key: 'rd', edgeToEdge: true, items: pics('rd', 1, 1600, 900)},
  ])
  await settle(200)
  check('Shuffle is on with nothing picked, navy words and not filled (Publish is the one filled button), and Select all is gone from the bar', !(await page.locator('[data-shuffle]').isDisabled()) && (await page.locator('[data-shuffle]').evaluate((e) => { const c = getComputedStyle(e); return c.color === 'rgb(0, 40, 133)' && c.backgroundColor === 'rgba(0, 0, 0, 0)' })) && (await page.locator('[data-select-all]').count()) === 0)
  const t0 = await tx()
  await page.locator('[data-shuffle]').click(); await settle(150)
  const d = await page.evaluate(() => window.__docs['drafts.cs4'])
  const all = JSON.parse(d.layoutSpec)
  check('Shuffle with nothing picked shuffles every piece: one patch, rows of pictures stay together, single ones are loose, nothing picked after', (await tx()) === t0 + 1 && d.sections.length === 4 && d.sections[1].items.length === 2 && ['ra', 'rb', 'rc', 'rd'].map((k) => all.pins[k][0]).join('') === 'lrlr' && (await page.locator('[data-pick]').count()) === 0, JSON.stringify(all.pins))
}
/* Shuffle: picks, one patch with the sections and the layout, loose pieces, the rows around them untouched */
{
  const rowsFix = [
    {_type: 'mediaRowSection', _key: 'ra', items: pics('ra', 1, 800, 1000)},
    {_type: 'mediaRowSection', _key: 'rb', items: pics('rb', 2, 800, 1000)},
    {_type: 'mediaRowSection', _key: 'rc', items: pics('rc', 1, 800, 1000)},
    {_type: 'mediaRowSection', _key: 'rd', edgeToEdge: true, items: pics('rd', 1, 1600, 900)},
  ]
  await page.evaluate((s) => { window.__docs.cs5 = {_id: 'cs5', _type: 'caseStudy', pageType: 'Case Study', title: 'Loose', slug: {current: 'loose'}, sections: s, orderRank: 'e'}; window.__route = {docId: 'cs5'}; window.__rerender() }, rowsFix)
  await settle(200)
  const dr = () => page.evaluate(() => window.__docs['drafts.cs5'] ?? null)
  const t0 = await tx()
  const t1a = await tx()
  await page.locator('[data-row="ra"] [data-item]').click(); await settle()
  check('picking writes nothing', (await tx()) === t1a)
  await page.locator('[data-row="rb"] [data-item]').first().click({modifiers: ['Shift']}); await settle()
  check('shift-click picks more', (await page.locator('[data-pick]').count()) === 2)
  await page.locator('[data-shuffle]').click(); await settle(150)
  const d = await dr()
  const lay = JSON.parse(d.layoutSpec)
  check('Shuffle: one patch holding the sections and the layout', (await tx()) === t1a + 1 && d.sections.length === 5 && lay.boxes.length === 5 && lay.boxes.every((b) => b.from === 'pages'))
  check('the picture picked out of the pair is a row of its own after it', d.sections[2]._type === 'mediaRowSection' && d.sections[2].items.length === 1 && d.sections[1].items.length === 1)
  check('the picks stay on the same pieces', (await page.locator('[data-pick]').count()) === 2)
  check('no banner for loose pieces; the rows thumbnail is first in the strip and not lit', !(await page.locator('[data-page-area]').innerText()).includes('loose pieces') && (await page.locator('[data-deals] button').first().getAttribute('data-deal-rows')) === '' && (await page.locator('[data-deal-rows][data-deal-current]').count()) === 0)
  const boxesNow = await page.locator('[data-row]').evaluateAll((els) => els.map((e) => { const it = e.querySelector('[data-item]').getBoundingClientRect(); return [e.dataset.row, it.x, it.y, it.width, it.height] }))
  const ov = boxesNow.some((a, i) => boxesNow.some((b, j) => i < j && a[1] < b[1] + b[3] - 1 && b[1] < a[1] + a[3] - 1 && a[2] < b[2] + b[4] - 1 && b[2] < a[2] + a[4] - 1))
  check('loose pieces and rows are drawn without overlapping', !ov, JSON.stringify(boxesNow.map((b) => b.map((n) => typeof n === 'number' ? Math.round(n) : n))))
  const edgeY = boxesNow.find((b) => b[0] === 'rd')
  const loose = new Set(lay.boxes.filter((b) => b.id.startsWith('l')).map((b) => b.id))
  const looseKeys = Object.entries(lay.pins).filter(([, id]) => loose.has(id)).map(([k]) => k)
  check('nothing loose beside or across the Edge to edge row', looseKeys.length > 0 && looseKeys.every((k) => { const b = boxesNow.find((x) => x[0] === k); return b[2] >= edgeY[2] + edgeY[4] || b[2] + b[4] <= edgeY[2] }), looseKeys.join())
  /* the rows around the loose pieces are the ones that were held */
  const beforeBoxes = JSON.parse(d.layoutSpec).boxes.filter((b) => b.id.startsWith('r')).map((b) => b.id)
  /* Shuffle again: the unpicked boxes do not move */
  const still = (l) => l.boxes.filter((b) => b.id.startsWith('r')).sort((a, b) => a.y - b.y).map((b) => JSON.stringify([b.id, b.x, b.w, b.h])).join() // a tall piece beside a row may push the rows under it down
  const held = still(lay)
  await page.locator('[data-shuffle]').click(); await settle(150)
  const lay2 = JSON.parse((await dr()).layoutSpec)
  const spec2 = (await dr()).layoutSpec
  check('Shuffle again keeps every box that is not picked in its columns, at its size, in order', still(lay2) === held && (await tx()) === t1a + 2)
  /* the deals strip: a thumbnail for each deal of this session; a click makes one the page */
  {
    check('the shuffles stand beside Shuffle in the bar, no words, two of them after the rows', (await page.locator('[data-tray] [data-deals]').innerText()).trim() === '' && (await page.locator('[data-deal]').count()) === 2 && await page.locator('[data-deals]').evaluate((e) => { const a = e.getBoundingClientRect(), b = document.querySelector('[data-shuffle]').getBoundingClientRect(); return a.left - b.right === 8 && a.top > 0 && a.bottom < 56 }))
    check('two shuffles do not look alike', await page.locator('[data-deal]').evaluateAll((els) => new Set(els.map((e) => e.firstElementChild.innerHTML)).size === els.length))
    check('the deal on the page is outlined navy, the other is not', await page.locator('[data-deal]').evaluateAll((els) => els.map((e) => getComputedStyle(e).borderTopColor).join() === 'rgb(195, 205, 232),rgb(0, 40, 133)'))
    check('a thumbnail is never blank: navy pictures, light words, 60px wide', await page.locator('[data-deal]').evaluateAll((els) => els.every((e) => { const box = e.firstElementChild; return box.getBoundingClientRect().width === 60 && [...box.children].some((c) => getComputedStyle(c).backgroundColor === 'rgb(0, 40, 133)' || getComputedStyle(c).backgroundColor === 'rgb(195, 205, 232)') })))
    const bd = await tx()
    await page.locator('[data-deal="0"]').click(); await settle(150)
    check('a click makes that deal the page, in one Undo step', (await tx()) === bd + 1 && (await dr()).layoutSpec === d.layoutSpec && (await page.locator('[data-deal-current]').getAttribute('data-deal')) === '0')
    await page.locator('[data-deal="1"]').click(); await settle(150)
    check('and back to the other', (await dr()).layoutSpec === spec2 && (await tx()) === bd + 2)
    await page.locator('[data-deal="0"]').click(); await settle(150)
    check('the page is the first deal again', (await dr()).layoutSpec === d.layoutSpec && (await tx()) === bd + 3)
  }
  await page.locator('[data-undo]').click(); await settle()
  check('Undo puts the last deal back, in one step', (await dr()).layoutSpec === spec2 && (await tx()) === t1a + 6)
  /* dragging loose pieces, and joining a row */
  {
    const spec0 = (await dr()).layoutSpec
    const lay0 = JSON.parse(spec0)
    const loose0 = Object.entries(lay0.pins).filter(([, id]) => id.startsWith('l')).map(([k]) => k)
    const dragTo = async (from, to, steps = 8) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, {steps}); await page.mouse.up(); await settle(150) }
    const centre = async (k) => { const b = await box(page.locator(`[data-row="${k}"] [data-item]`)); return {x: b.x + b.width / 2, y: b.y + b.height / 2} }
    const b1 = await tx()
    const c0 = await centre(loose0[0])
    { /* the feel: always on the grid while it moves, and nothing jumps on letting go */
      const all = () => page.locator('[data-page] [data-row] [data-item]').evaluateAll((els) => els.sort((a, b) => (a.dataset.item < b.dataset.item ? -1 : 1)).map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top)] }))
      const lit = () => page.locator('[data-baseline]').evaluateAll((els) => els.length > 0 && els.every((e) => getComputedStyle(e).visibility === 'visible'))
      check('the text lines are hidden while nothing moves', !(await lit()))
      const was = await all(), spec = (await dr()).layoutSpec
      await page.mouse.move(c0.x, c0.y); await page.mouse.down(); await page.mouse.move(c0.x + 9, c0.y, {steps: 3}); await settle(200)
      const leant = (await centre(loose0[0])).x - c0.x
      check('a small pull only leans the piece toward the hand', leant > -4 && leant < 9 && (await lit()), String(leant))
      await page.mouse.move(c0.x + 260, c0.y + 420, {steps: 24}); await settle(250)
      const held = await all()
      check('a longer pull steps it along the grid before it is let go', JSON.stringify(held) !== JSON.stringify(was) && (await dr()).layoutSpec === spec)
      await page.mouse.up(); await settle(250)
      const now = await all()
      check('letting go moves nothing by more than the lean', now.every((p, i) => Math.abs(p[0] - held[i][0]) <= 42 && Math.abs(p[1] - held[i][1]) <= 43) && (await dr()).layoutSpec !== spec, JSON.stringify([held, now]))
      await page.locator('[data-undo]').click(); await settle(250)
      check('and Undo puts every piece back', JSON.stringify(await all()) === JSON.stringify(was) && (await dr()).layoutSpec === spec)
      await page.mouse.move(c0.x, c0.y); await page.mouse.down(); await page.mouse.move(c0.x + 200, c0.y + 200, {steps: 9}); await page.mouse.move(c0.x, c0.y, {steps: 9}); await page.mouse.up(); await settle(250)
      check('brought back to where it began, it writes nothing', (await dr()).layoutSpec === spec)
    }
    const b1b = await tx()
    await dragTo(c0, {x: c0.x + 90, y: c0.y + 30})
    const after = await dr()
    const lay1 = JSON.parse(after.layoutSpec)
    const lat = [0, 10, 20, 30, 40, 50]  // Six's column starts
    const bx = lay1.boxes.find((b) => b.id === lay1.pins[loose0[0]])
    check('dragging a loose piece writes one patch: the layout only', (await tx()) === b1b + 1 && JSON.stringify(after.sections) === JSON.stringify((await dr()).sections) && after.layoutSpec !== spec0 && (await page.evaluate(() => window.__tx.at(-1).flat().filter((o) => o[0] === 'set').every((o) => o[1].length === 1 && o[1][0] === 'layoutSpec'))))
    check('it lands with its left edge on a column line and on a whole unit', lat.includes(bx.x) && Number.isInteger(bx.y), JSON.stringify(bx))
    check('it overlaps nothing', lay1.boxes.every((a, i) => lay1.boxes.every((b, j) => i === j || !(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))))
    /* join: a loose picture dropped on a row with room (rc) goes into it */
    const target = await box(page.locator('[data-row="rc"] [data-item]'))
    const src = await centre(loose0[1])
    const b2 = await tx()
    await page.mouse.move(src.x, src.y); await page.mouse.down(); await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, {steps: 10})
    check('a row with room is outlined while a loose piece is over it', (await page.locator('[data-drop-row]').count()) === 1)
    await page.mouse.up(); await settle(150)
    const joined = await dr()
    check('dropped on the row it joins: one patch, the row has two pictures, its box is gone', (await tx()) === b2 + 1 && joined.sections.find((x) => x._key === 'rc').items.length === 2 && !joined.sections.some((x) => x._key === loose0[1]) && JSON.parse(joined.layoutSpec).boxes.length === joined.sections.length)
    /* a page where something was dragged keeps its places when the last loose piece joins a row; the rows thumbnail makes it tidy rows again */
    const rest = Object.entries(JSON.parse(joined.layoutSpec).pins).filter(([, id]) => id.startsWith('l')).map(([k]) => k)
    check('one loose piece is left', rest.length === loose0.length - 1)
    for (let pass = 0; pass < 4; pass++) {
      const cur = await dr()
      if (!cur.layoutSpec) break
      const left = Object.entries(JSON.parse(cur.layoutSpec).pins).filter(([, id]) => id.startsWith('l')).map(([k]) => k)
      if (!left.length) break
      const s2 = await centre(left[0]); const t2 = await box(page.locator('[data-row="rc"] [data-item]').first())
      await page.mouse.move(s2.x, s2.y); await page.mouse.down(); await page.mouse.move(t2.x + 20, t2.y + t2.height / 2, {steps: 10}); await page.mouse.up(); await settle(150)
    }
    const rows2 = await dr()
    check('when the last loose piece joins a row the others stay where they are', JSON.parse(rows2.layoutSpec).boxes.length === rows2.sections.length && !rows2.sections.some((x) => loose0.includes(x._key)), JSON.stringify(rows2.sections.map((x) => [x._key, (x.items ?? []).length])))
    await page.locator('[data-undo]').click(); await page.locator('[data-undo]').click(); await settle()
    await page.locator('[data-undo]').click(); await settle()
  }
  /* The rows thumbnail, then back to a deal */
  {
    const kept = (await dr()).layoutSpec
    const n = await page.locator('[data-deal]').count()
    const at = Number(await page.locator('[data-deal-current]').getAttribute('data-deal'))
    await page.locator('[data-deal-rows]').click(); await settle(150)
    check('the rows thumbnail draws the tidy rows: no layout, it is the lit one', !('layoutSpec' in (await dr())) && (await page.locator('[data-deal-current]').getAttribute('data-deal-rows')) === '' && (await page.locator('[data-deal]').count()) === n)
    await page.locator(`[data-deal="${at}"]`).click(); await settle(150)
    check('and the deal comes back as it was', (await dr()).layoutSpec === kept)
  }
  await page.locator('[data-deal-rows]').click(); await settle()
  check('the rows thumbnail clears the layout; the sections are as Shuffle left them', !('layoutSpec' in (await dr())) && (await dr()).sections.length === 5)
  /* a page of rows only never gets a layout from looking, picking or editing */
  await page.evaluate(() => { window.__route = {docId: 'cs1'}; window.__rerender() }); await settle(150)
  await page.evaluate(() => { delete window.__docs['drafts.cs1'].layoutSpec; window.__route = {docId: 'cs2'}; window.__rerender() }); await settle(150) // it was dragged on above
  await page.evaluate(() => { window.__route = {docId: 'cs1'}; window.__rerender() }); await settle(150)
  await page.locator('[data-row="r4"] [data-item]').first().click(); await settle()
  await page.locator('[data-bar-edge]').click(); await settle()
  check('editing a page of rows writes no layout', !(await page.evaluate(() => 'layoutSpec' in window.__docs['drafts.cs1'])))
  /* Full width: on a row that takes the middle columns, all six on a press; not offered where the row spans the grid already */
  {
    await page.evaluate(() => { const [a, b] = ['r1', 'r4'].map((k) => window.__docs.cs1.sections.find((x) => x._key === k)); window.__docs.cs9 = {_id: 'cs9', _type: 'caseStudy', pageType: 'Case Study', title: 'Wide', slug: {current: 'wide'}, orderRank: 'z', sections: [{...a, items: a.items.slice(0, 1)}, b]}; window.__route = {docId: 'cs9'}; window.__rerender() }); await settle(300)
    const spans = async (key) => { const all = await page.locator(`[data-row="${key}"] [data-item]`).evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.right] })); return [Math.min(...all.map((b) => b[0])), Math.max(...all.map((b) => b[1]))] }
    const t1 = await tx()
    await page.locator('[data-row="r1"] [data-item]').first().click(); await settle()
    const mid = await spans('r1'), full = await spans('r4')
    const col = (full[1] - full[0]) / 58
    check('a lone picture takes the middle four columns', Math.abs(mid[0] - full[0] - 10 * col) < 2 && Math.abs(full[1] - mid[1] - 10 * col) < 2, JSON.stringify([mid, full]))
    check('Full width is in its bar, and Snap to grid is gone', (await page.locator('[data-bar-wide]').count()) === 1 && (await page.locator('[data-bar-snap]').count()) === 0)
    await page.locator('[data-bar-wide]').click(); await settle()
    const dd = await page.evaluate(() => window.__docs['drafts.cs9'])
    check('Full width sets wide on that row, one patch, and writes no layout', (await tx()) === t1 + 1 && dd.sections.find((x) => x._key === 'r1').wide === true && !('layoutSpec' in dd))
    const wide = await spans('r1')
    check('it now spans all six columns, and shows pressed', Math.abs(wide[0] - full[0]) < 2 && Math.abs(wide[1] - full[1]) < 2 && (await page.locator('[data-bar-wide]').getAttribute('aria-pressed')) === 'true', JSON.stringify([wide, full]))
    await page.locator('[data-bar-normal]').click(); await settle()
    check('Normal width puts it back in the middle', Math.abs((await spans('r1'))[0] - mid[0]) < 1)
    await page.locator('[data-row="r4"] [data-item]').first().click(); await settle()
    check('a row that spans the grid already does not offer it', (await page.locator('[data-bar-wide]').count()) === 0)
    await page.evaluate(() => { delete window.__docs.cs9; delete window.__docs['drafts.cs9']; window.__route = {docId: 'cs1'}; window.__rerender() }); await settle(300)
    /* Redo on a page: Undo then Redo gives back the same sections, one patch each */
    await page.locator('[data-row="r4"] [data-item]').first().click(); await settle()
    await page.locator('[data-bar-edge]').click(); await settle()
    const afterEdit = JSON.stringify((await page.evaluate(() => window.__docs['drafts.cs1'])).sections)
    const tr = await tx()
    await page.locator('[data-undo]').click(); await settle()
    const afterUndo = JSON.stringify((await page.evaluate(() => window.__docs['drafts.cs1'])).sections)
    await page.locator('[data-redo]').click(); await settle()
    check('Redo on a page: Undo then Redo gives back the same sections, one patch each', afterUndo !== afterEdit && JSON.stringify((await page.evaluate(() => window.__docs['drafts.cs1'])).sections) === afterEdit && (await tx()) === tr + 2)
    check('Redo is spent after something new is done', await (async () => { await page.locator('[data-undo]').click(); await settle(); await page.locator('[data-row="r4"] [data-item]').first().click(); await settle(); await page.locator('[data-panel-value="light"]').click(); await settle(); return await page.locator('[data-redo]').isDisabled() })())
    /* leaving a page keeps its steps; a change made somewhere else meanwhile drops them */
    const visit = async (id) => { await page.evaluate((d) => { window.__route = {docId: d}; window.__rerender() }, id); await settle(300) }
    const secs = () => page.evaluate(() => JSON.stringify(window.__docs['drafts.cs1'].sections))
    const left = await secs()
    await visit('cs2')
    check('another page has no steps of its own yet', await page.locator('[data-undo]').isDisabled())
    await visit('cs1')
    await page.locator('[data-undo]').click(); await settle()
    const stepped = await secs()
    await visit('cs2'); await visit('cs1')
    await page.locator('[data-redo]').click(); await settle()
    check('Undo and Redo are still there after leaving the page and coming back', stepped !== left && (await secs()) === left)
    await visit('cs2')
    const title = await page.evaluate(() => { const d = window.__docs['drafts.cs1']; const t = d.title; d.title = 'Changed elsewhere'; return t })
    await visit('cs1')
    check('a page changed somewhere else meanwhile starts without old steps', await page.locator('[data-undo]').isDisabled() && await page.locator('[data-redo]').isDisabled())
    await page.evaluate((t) => { window.__docs['drafts.cs1'].title = t }, title); await visit('cs2'); await visit('cs1')
    /* Shuffle with nothing picked uses the lit grid, and the lit grid follows Undo and Redo */
    const gridNow = () => page.evaluate(() => { const l = window.__docs['drafts.cs1'].layoutSpec; return `${l ? JSON.parse(l).latticeId : 'none'} ${document.querySelector('[data-grid-choice][aria-pressed="true"]')?.dataset.gridChoice}` })
    const at0 = await page.evaluate(() => window.__docs['drafts.cs1'].layoutSpec ?? null)
    await page.locator('[data-grid-choice="tufte"]').click(); await settle()
    await page.locator('[data-shuffle]').click(); await settle()
    const g1 = await gridNow()
    await page.locator('[data-grid-choice="gerstner"]').click(); await settle()
    await page.locator('[data-shuffle]').click(); await settle()
    const g2 = await gridNow()
    await page.locator('[data-undo]').click(); await settle()
    const g3 = await gridNow()
    await page.locator('[data-redo]').click(); await settle()
    const g4 = await gridNow()
    check('Shuffle uses the lit grid, and the lit grid follows Undo and Redo', [g1, g2, g3, g4].join() === 'tufte tufte,mobile gerstner,tufte tufte,mobile gerstner', [g1, g2, g3, g4].join())
    await page.locator('[data-undo]').click(); await settle(); await page.locator('[data-undo]').click(); await settle()
    check('and Undo takes the page back to how it was', (await page.evaluate(() => window.__docs['drafts.cs1'].layoutSpec ?? null)) === at0)
    if ((await page.locator('[data-grid-choice="six"]').getAttribute('aria-pressed')) !== 'true') await page.locator('[data-grid-choice="six"]').click(); await settle()
  }
}
/* Posts: Blog in the list, a post on the canvas, Deal, Shuffle, hand editing, Remove */
{
  await page.evaluate(() => { window.__route = {docId: 'bp1'}; window.__rerender() })
  await settle(300)
  const pdr = () => page.evaluate(() => window.__docs['drafts.bp1'] ?? null)
  const t0 = await tx()
  await list()
  const names = await page.locator('[data-page-list]').innerText()
  check('the list has a Blog heading with posts, newest first', /Blog/.test(names) && names.indexOf('New Post') < names.indexOf('Old Post') && names.indexOf('Pages') < names.indexOf('Blog'))
  await page.keyboard.press('Escape'); await settle()
  check('a post opens on the canvas: its title, a grid behind it, boxes, nothing written', (await page.locator('[data-post]').count()) === 1 && (await page.locator('[data-post-title]').innerText()) === 'Old Post' && (await page.locator('[data-columns]').count()) === 1 && (await page.locator('[data-cell]').count()) > 0 && (await tx()) === t0 && (await pdr()) === null)
  check('Shuffle is in the bar and on without a pick; no Deal button', (await page.locator('[data-deal-all]').count()) === 0 && !(await page.locator('[data-shuffle]').isDisabled()))
  await list(); await page.locator('[data-page-entry="bp2"]').click(); await settle(200)
  await page.locator('[data-shuffle]').click(); await settle(200)
  check('a post with nothing in it opens; Shuffle writes nothing', (await tx()) === t0)
  await list(); await page.locator('[data-page-entry="bp1"]').click(); await settle(200)
  /* the first Shuffle lays the post out */
  await page.locator('[data-shuffle]').click(); await settle(300)
  const d1 = await pdr()
  const keysSet = await page.evaluate(() => window.__tx.at(-1).filter((o) => o[0] === 'set').map((o) => o[1].join()).join())
  check('Shuffle writes one patch holding only the layoutSpec', (await tx()) === t0 + 1 && keysSet === 'layoutSpec' && typeof d1.layoutSpec === 'string')
  const P = await import(latFile)
  void P
  check('it is in the strip and on the page', (await page.locator('[data-deal]').count()) === 1 && (await page.locator('[data-deal-current]').getAttribute('data-deal')) === '0')
  {
    const o = await page.locator('[data-grid] [data-cell]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return {t: r.top, b: r.bottom, words: !!e.querySelector('[data-prose]')} }))
    check('no two boxes of words are level', !o.some((a, i) => o.some((b, j) => i < j && a.words && b.words && a.t < b.b - 1 && b.t < a.b - 1)))
  }
  check('post: no banner; the running column is the first thumbnail, not lit', (await page.locator('[data-clear-layout]').count()) === 0 && !(await page.locator('[data-page-area]').innerText()).includes('has a layout') && (await page.locator('[data-deals] button').first().getAttribute('data-deal-rows')) === '' && (await page.locator('[data-deal-rows][data-deal-current]').count()) === 0)
  await page.locator('[data-undo]').click(); await settle(200)
  check('Undo restores the earlier value (no layout) in one step', !('layoutSpec' in (await pdr())) && (await page.locator('[data-deal-rows][data-deal-current]').count()) === 1)
  await page.locator('[data-shuffle]').click(); await settle(300)
  const spec1 = (await pdr()).layoutSpec
  await page.locator('[data-deal="0"]').click(); await settle(300)
  check('a click on another deal puts it on the page, one patch', (await pdr()).layoutSpec !== spec1 && (await tx()) === t0 + 4)
  const stripWas = await page.locator('[data-deal]').count()
  const byKey = (pins) => JSON.stringify(Object.entries(pins).sort()) // which piece is in which box; the order they are written in says nothing
  const pinsWere = byKey(JSON.parse((await pdr()).layoutSpec).pins)
  await page.locator('[data-grid-choice="tufte"]').click(); await settle(400)
  check('a new grid adds no thumbnail, and the lit one is the one on the page', (await page.locator('[data-deal]').count()) === stripWas && (await page.locator('[data-deal][data-deal-current]').count()) === 1)
  check('with a layout, a new grid keeps the arrangement on its own columns, one patch', JSON.parse((await pdr()).layoutSpec).latticeId === 'tufte' && byKey(JSON.parse((await pdr()).layoutSpec).pins) === pinsWere && (await tx()) === t0 + 5, JSON.stringify([JSON.parse((await pdr()).layoutSpec).latticeId, pinsWere, JSON.parse((await pdr()).layoutSpec).pins, (await tx()) - t0]))
  await page.locator('[data-grid-choice="six"]').click(); await settle(400)
  /* the saved layout reads back and holds nothing private */
  specFile = await buildTo('pages-tool', 'spec.mjs', {stdin: {contents: `export {parseLayout, assertNoAssetRefs} from '${root}/src/lib/layout/spec.ts'`, resolveDir: root, loader: 'ts'}})
  const S = await import(specFile)
  const lay = S.parseLayout((await pdr()).layoutSpec)
  let clean = true
  try { S.assertNoAssetRefs(lay) } catch { clean = false }
  check('the saved layout reads back (parseLayout) and has no asset reference', lay.boxes.length > 0 && clean)
  /* pick and Shuffle */
  const cellCount = await page.locator('[data-cell]').count()
  await page.locator('[data-cell]').nth(0).click({position: {x: 30, y: 30}}); await settle(100)
  await page.locator('[data-cell]').nth(1).click({position: {x: 30, y: 30}, modifiers: ['Shift']}); await settle(100)
  check('click picks a box, shift-click another', (await page.locator('[data-cell][data-selected]').count()) === 2)
  let shuffleOk = true
  const overlapB = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  for (let k = 0; k < 10; k++) {
    const before = S.parseLayout((await pdr()).layoutSpec)
    const pickedIdx = await page.locator('[data-cell][data-selected]').evaluateAll((els) => els.map((e) => Number(e.dataset.index)))
    const pickedIds = new Set(pickedIdx.map((i) => before.boxes[i].id))
    const tb = await tx()
    await page.locator('[data-shuffle]').click(); await settle(250)
    const after = S.parseLayout((await pdr()).layoutSpec)
    const held = before.boxes.filter((b) => !pickedIds.has(b.id))
    const same = held.every((b) => { const a = after.boxes.find((x) => x.id === b.id); return a && a.x === b.x && a.w === b.w && a.h === b.h })  // a hole below is closed up, so a held box may move up
    const clear = after.boxes.every((a, i) => after.boxes.every((b, j) => i === j || !overlapB(a, b)))
    const holeOf = (ls) => { const so = [...ls].sort((a, b) => a.y - b.y); let r = so[0].y, h = 0; for (const b of so) { h = Math.max(h, b.y - r); r = Math.max(r, b.y + b.h) } return h }
    const sorted = [...after.boxes].sort((a, b) => a.y - b.y); let reach = sorted[0].y, hole = 0
    for (const b of sorted) { hole = Math.max(hole, b.y - reach); reach = Math.max(reach, b.y + b.h) }
    if (!same || !clear || holeOf(after.boxes) > 4 || (await tx()) !== tb + 1) { shuffleOk = false; console.log('  ', JSON.stringify({same, clear, hole: holeOf(after.boxes), patches: (await tx()) - tb}))}
  }
  check('Shuffle, 10 times: every unpicked box keeps its size and place across (a hole closes up), nothing overlaps, no empty band, one patch each', shuffleOk)
  check('the deals strip grows with each Shuffle', (await page.locator('[data-deal]').count()) >= 4)
  {
    await page.mouse.click(10, 500); await settle(100)
    const was = (await pdr()).layoutSpec
    const tn = await tx()
    await page.locator('[data-shuffle]').click(); await settle(300)
    const l = S.parseLayout((await pdr()).layoutSpec)
    check('post: Shuffle with nothing picked deals every box again, one patch, nothing overlapping', (await tx()) === tn + 1 && (await pdr()).layoutSpec !== was && (await page.locator('[data-cell][data-selected]').count()) === 0 && l.boxes.every((a, i) => l.boxes.every((b, j) => i === j || !overlapB(a, b))))
  }
  /* one picked text box, 10 seeds: no full-width empty band taller than the layout's own gap, nothing overlapping */
  {
    let ok = true
    for (let k = 0; k < 10; k++) {
      await page.mouse.click(10, 500); await settle(60)
      await page.locator('[data-cell]').filter({has: page.locator('[data-prose]')}).nth(k % 2).click({position: {x: 30, y: 30}}); await settle(80)
      await page.locator('[data-shuffle]').click(); await settle(250)
      const l = S.parseLayout((await pdr()).layoutSpec)
      const so = [...l.boxes].sort((a, b) => a.y - b.y); let r = so[0].y, h = 0
      for (const b of so) { h = Math.max(h, b.y - r); r = Math.max(r, b.y + b.h) }
      if (h > 4 || l.boxes.some((a, i) => l.boxes.some((b, j) => i !== j && overlapB(a, b)))) ok = false
    }
    check('Shuffle one picked text box, 10 times: no empty band taller than the layout\'s gap, nothing overlapping', ok)
  }
  /* hand editing: drag a text box, one patch, nothing overlapping */
  await page.mouse.click(10, 500); await settle(100)
  const textCell = page.locator('[data-cell]').filter({has: page.locator('[data-prose]')}).first()
  const tb0 = await textCell.boundingBox()
  const idxT = Number(await textCell.getAttribute('data-index'))
  const lb = S.parseLayout((await pdr()).layoutSpec)
  const t1 = await tx()
  await page.mouse.move(tb0.x + 20, tb0.y + 20); await page.mouse.down(); await page.mouse.move(tb0.x + 20 + 140, tb0.y + 20 + 60, {steps: 8}); await page.mouse.up(); await settle(250)
  const la = S.parseLayout((await pdr()).layoutSpec)
  check('dragging a box writes one patch, the layout only', (await tx()) === t1 + 1 && JSON.stringify(la.boxes[idxT]) !== JSON.stringify(lb.boxes[idxT]))
  check('and nothing overlaps after', la.boxes.every((a, i) => la.boxes.every((b, j) => i === j || !overlapB(a, b))))
  /* resize by a handle */
  const rcell = page.locator('[data-cell]').filter({has: page.locator('[data-prose]')}).first()
  const idxR = Number(await rcell.getAttribute('data-index'))
  await rcell.click({position: {x: 30, y: 30}}); await settle(100)
  const h = page.locator('[data-handle="right"]').first()
  const hb = await h.boundingBox()
  const t2 = await tx()
  const wBefore = S.parseLayout((await pdr()).layoutSpec).boxes[idxR]
  for (const dx of [-260, 200, -120]) {
    if ((await tx()) !== t2) break
    const hh = await page.locator('[data-handle="right"]').first().boundingBox()
    await page.mouse.move(hh.x + 3, hh.y + hh.height / 2); await page.mouse.down(); await page.mouse.move(hh.x + 3 + dx, hh.y + hh.height / 2, {steps: 8}); await page.mouse.up(); await settle(250)
  }
  const wAfter = S.parseLayout((await pdr()).layoutSpec)
  check('dragging an edge resizes the box, one patch, nothing overlapping', (await tx()) === t2 + 1 && wAfter.boxes.every((a, i) => wAfter.boxes.every((b, j) => i === j || !overlapB(a, b))) && JSON.stringify(wAfter.boxes[idxR]) !== JSON.stringify(wBefore))
  /* Free: a dragged box ignores the column lines while it is on; off, it snaps again */
  {
    const starts = new Set(S.parseLayout((await pdr()).layoutSpec).boxes.length ? [0, 10, 20, 30, 40, 50] : [])
    const latId = S.parseLayout((await pdr()).layoutSpec).latticeId
    const onLines = (x) => (latId === 'six' ? starts.has(x) : true)
    check('(the post is on Six for the Free check)', latId === 'six', latId)
    const dragText = async (dx) => {
      await page.mouse.click(10, 500); await settle(60)
      const tc = page.locator('[data-cell]').filter({has: page.locator('[data-prose]')}).first()
      const idx = Number(await tc.getAttribute('data-index'))
      const bb = await tc.boundingBox()
      await page.mouse.move(bb.x + 20, bb.y + 20); await page.mouse.down(); await page.mouse.move(bb.x + 20 + dx, bb.y + 20, {steps: 8}); await page.mouse.up(); await settle(250)
      return S.parseLayout((await pdr()).layoutSpec).boxes[idx].x
    }
    check('Free is in the bar, off', (await page.locator('[data-free]').getAttribute('aria-pressed')) === 'false')
    await page.locator('[data-free]').click(); await settle(50)
    let off = false
    for (const dx of [33, 47, 71, 101]) if (!off) { const x = await dragText(dx); if (!onLines(x)) off = true }
    check('Free on: dragging a box leaves it off the column lines', off)
    await page.locator('[data-free]').click(); await settle(50)
    { const lit = () => page.locator('[data-grid-choice][aria-pressed="true"], [data-free][aria-pressed="true"]').evaluateAll((l) => l.map((e) => e.dataset.gridChoice ?? 'free').join())
      const was = await lit(); await page.locator('[data-free]').click(); await settle(50); await page.locator(`[data-grid-choice="${was}"]`).click(); await settle(50)
      check('the grid the page is on turns Free off, and stays lit', was !== '' && (await lit()) === was, `${was} then ${await lit()}`) }
    let allOn = true
    for (const dx of [33, 47, 71]) { const x = await dragText(dx); if (!onLines(x)) allOn = false }
    check('Free off: dragging snaps to the column lines again', allOn)
  }
  /* Steps on a post: the real page moves, from anywhere on a box, a picture too; what it lands on makes room */
  {
    await page.mouse.click(10, 500); await settle(100)
    const cells = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-grid] > [data-cell]')].map((e) => { const r = e.getBoundingClientRect(), t = new DOMMatrix(getComputedStyle(e).transform); return [e.dataset.piece, {x: e.offsetLeft, y: e.offsetTop, w: Math.round(r.width), h: Math.round(r.height), lx: t.m41, ly: t.m42, words: e.textContent.slice(0, 40)}] })))
    const pic = page.locator('[data-grid] > [data-cell]').and(page.locator('[data-kind="picture"]')).first()
    await pic.scrollIntoViewIfNeeded(); await settle(150)
    const key = await pic.getAttribute('data-piece'), before = S.parseLayout((await pdr()).layoutSpec), body0 = JSON.stringify((await pdr()).body), t3 = await tx(), c0 = await cells()
    const a = await box(pic), sx = a.x + Math.min(a.width / 2, 60), sy = a.y + Math.min(a.height / 2, 40)
    await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + 14, sy + 6, {steps: 3}); await settle(200)
    const c1 = await cells()
    check('post: a little pull leans the picture toward the hand, nothing else moves', c1[key].lx > 1 && c1[key].lx < 14 && Object.keys(c0).every((k) => k === key || (Math.abs(c1[k].x - c0[k].x) <= 1 && Math.abs(c1[k].y - c0[k].y) <= 7)), JSON.stringify([c0[key], c1[key]]))
    check('post: the text lines show only while something moves', (await page.locator('[data-grid][data-baseline]').count()) === 1)
    let last = null, ok = true
    for (const d of [60, 130, 200, 260]) { await page.mouse.move(sx - d / 3, sy + d, {steps: 5}); await settle(180); last = await cells(); const v = Object.values(last); ok = ok && v.every((p, i) => v.every((q, j) => i === j || p.x + p.w <= q.x + 2 || q.x + q.w <= p.x + 2 || p.y + p.h <= q.y + 2 || q.y + q.h <= p.y + 2)) }
    check('post: all the way down the real pieces are drawn, none over another', ok && Object.keys(last).length === Object.keys(c0).length && Object.keys(c0).every((k) => last[k].words === c0[k].words), JSON.stringify(last))
    check('post: nothing is written while it moves', (await tx()) === t3)
    await page.mouse.up(); await settle(300)
    const end = await cells(), after = S.parseLayout((await pdr()).layoutSpec)
    check('post: let go, it stays where it was shown, one patch, the writing unchanged', (await tx()) === t3 + 1 && JSON.stringify((await pdr()).body) === body0 && Object.keys(end).every((k) => Math.abs(end[k].y - last[k].y) <= 1 && Math.abs(end[k].x - last[k].x) <= 1), JSON.stringify([last[key], end[key]]))
    check('post: nothing overlaps in what is saved, every piece in its own box', after.boxes.every((p, i) => after.boxes.every((q, j) => i === j || !overlapB(p, q))) && JSON.stringify(after.boxes) !== JSON.stringify(before.boxes) && Object.keys(before.pins).every((k) => after.pins[k] === before.pins[k]))
    check('post: the text lines are gone again', (await page.locator('[data-baseline][data-grid]').count()) === 0)
    await page.locator('[data-undo]').click(); await settle(250)
    check('post: one Undo puts it all back', JSON.stringify(S.parseLayout((await pdr()).layoutSpec).boxes) === JSON.stringify(before.boxes))
    /* let go where it began */
    const q = await box(pic), t4 = await tx(); await page.mouse.move(q.x + 30, q.y + 30); await page.mouse.down(); await page.mouse.move(q.x + 90, q.y + 90, {steps: 4}); await page.mouse.move(q.x + 30, q.y + 30, {steps: 6}); await page.mouse.up(); await settle(200)
    check('post: brought back to where it began it writes nothing', (await tx()) === t4)
  }
  /* Remove */
  const n0 = S.parseLayout((await pdr()).layoutSpec).boxes.length
  await page.locator('[data-cell]').filter({has: page.locator('[data-prose]')}).first().click({position: {x: 30, y: 30}}); await settle(100); await page.keyboard.press('Escape'); await settle(60)
  check('picking text offers Edit and Remove', (await labels('[data-bar]')) === 'Edit,Remove', await labels('[data-bar]'))
  const t4 = await tx()
  await page.locator('[data-bar-remove]').click(); await settle(250)
  check('Remove takes the box away, one patch', S.parseLayout((await pdr()).layoutSpec).boxes.length === n0 - 1 && (await tx()) === t4 + 1)
  /* typing words in a box: the same typing as on a page */
  {
    const tcell = page.locator('[data-cell]').filter({has: page.locator('[data-prose]')}).first(), typing = () => page.locator('[data-cell] [data-typing]').count()
    const pEl = tcell.locator('p[data-key]').first(), key = await pEl.getAttribute('data-key')
    const cw = await box(tcell)
    const before = (await pdr()).body
    const tt = await tx()
    await pEl.click(); await settle(100)
    check('post: one click on words puts the cursor there, in the same filled box', (await typing()) === 1 && (await tcell.evaluate((e) => getComputedStyle(e).backgroundColor)) === 'rgb(223, 231, 250)' && Math.abs((await box(tcell)).height - cw.height) < 1, JSON.stringify([cw, await box(tcell)]))
    check('post: nothing white over the edges of the box', await tcell.evaluate((e) => [...e.querySelectorAll('[data-handle]')].filter((h) => h.dataset.handle.length > 2).every((h) => getComputedStyle(h).backgroundColor === 'rgba(0, 0, 0, 0)')))
    check('post: the buttons of words, a plus and Remove, as on a page', (await labels('[data-bar]')) === 'Bold,Italic,Heading,Smaller heading,Bulleted list,Numbered list,Quote,Link,Add here,Remove', await labels('[data-bar]'))
    { const bb = await box(page.locator('[data-bar]')); const cb = await box(tcell); check('typing in a post: the bar sits above the box, not over its first line', bb.y + bb.height <= cb.y + 1, `${bb.y + bb.height} vs ${cb.y}`) }
    await page.keyboard.press(END); await page.keyboard.type(' TYPED'); await settle(50)
    check('nothing is written while typing', (await tx()) === tt)
    await page.mouse.click(10, 500); await settle(200)
    const after = (await pdr()).body
    const changed = after.filter((b, i) => JSON.stringify(b) !== JSON.stringify(before[i]))
    check('typing writes one patch when it stops, to that paragraph only', (await tx()) === tt + 1 && after.length === before.length && changed.length === 1 && changed[0]._key === key && /TYPED/.test(changed[0].children.map((c) => c.text).join('')), JSON.stringify(changed))
    { const t0 = await tx(); await pEl.click(); await settle(100); await page.keyboard.press(END); await page.keyboard.press('Shift+Control+ArrowLeft'); await page.locator('[data-bar] [data-link]').click(); await page.keyboard.type('not one'); await page.keyboard.press('Enter'); await settle(100)
      check('post: an address that will not work says so', (await page.locator('[data-link-box] [role=alert]').count()) === 1)
      await page.locator('[data-link-to]').fill('https://example.com'); await page.locator('[data-link-done]').click(); await settle(100); await page.mouse.click(10, 500); await settle(200)
      const b = (await pdr()).body.find((x) => x._key === key)
      check('post: the link is typed in the bar, one patch', (await tx()) === t0 + 1 && b.markDefs?.at(-1)?.href === 'https://example.com', JSON.stringify(b))
      { await pEl.click(); await settle(100); await page.keyboard.press(END); await page.evaluate(() => { const a = [...document.querySelectorAll('[data-typing] a[data-link]')].at(-1), r = document.createRange(); r.selectNodeContents(a); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r) }); await page.locator('[data-bar] [data-link]').click(); await settle(80)
        const words0 = await page.locator('[data-typing]').innerText()
        check('post: beside the link field there is no bin for the words, one for the link', (await page.locator('[data-bar-remove]:visible').count()) === 0 && (await page.locator('[data-link-remove]').count()) === 1)
        await page.locator('[data-link-remove]').click(); await settle(100)
        check('post: it takes the link away and leaves the words', (await page.locator('[data-typing] a').count()) === 0 && (await page.locator('[data-typing]').innerText()) === words0)
        await page.keyboard.press('Escape'); await settle(150); await page.locator('[data-undo]').click(); await settle(150) }
      await page.locator('[data-undo]').click(); await settle(150) }
    await page.mouse.click(10, 500); await settle(100)
    /* the plus of the words, in a post with a layout: the words are cut there, every other box keeps its columns */
    { const was = await pdr(), t0 = await tx(); await pEl.click(); await settle(100); await page.locator('[data-bar] [data-add-here]').click(); await settle(150); await page.locator('[data-choose="image"]').click(); await settle(250)
      const now = await pdr(), i = now.body.findIndex((b) => b._key === key), pic = now.body[i + 1], cols = (d) => Object.fromEntries(Object.entries(S.parseLayout(d.layoutSpec).pins ?? {}).map(([k, id]) => { const b = S.parseLayout(d.layoutSpec).boxes.find((x) => x.id === id); return [k, b && `${b.x},${b.w}`] })), a = cols(was), z = cols(now)
      check('post: a picture from the plus of the words stands behind that paragraph and has a box, one patch', pic?._type === 'mediaRowSection' && !!z[pic._key] && now.body.length === was.body.length + 1 && (await tx()) === t0 + 1, JSON.stringify([i, pic]))
      check('post: and every other box keeps its columns', Object.keys(a).filter((k) => a[k]).every((k) => a[k] === z[k]), JSON.stringify([a, z]))
      await page.locator('[data-pictures-close]').click(); await page.locator('[data-undo]').click(); await settle(200)
      check('post: Undo puts the post back as it was', JSON.stringify((await pdr()).body) === JSON.stringify(was.body) && (await pdr()).layoutSpec === was.layoutSpec) }
    await page.mouse.click(10, 500); await settle(100)
    /* moved by its edge while it is typed in; what was typed is kept, and so is what was typed before clicking another box */
    await pEl.click(); await settle(100); await page.keyboard.press(END); await page.keyboard.type(' KEPT')
    const cb = await box(tcell), t5 = await tx(); await page.mouse.move(cb.x - 8, cb.y + cb.height / 2); await page.mouse.down(); await page.mouse.move(cb.x - 8, cb.y + cb.height / 2 + 160, {steps: 6}); const w = await tcell.evaluate((e) => (e.style.zIndex === '60' ? 1 : 0)); await page.mouse.up(); await settle(250)
    check('post: just outside the box moves it, also while typing, and keeps what was typed', w > 0 && (await typing()) === 0 && (await tx()) === t5 + 2 && JSON.stringify((await pdr()).body).includes(' KEPT'), JSON.stringify([w, await typing(), (await tx()) - t5]))
    await page.locator('[data-undo]').click(); await page.locator('[data-undo]').click(); await settle(200)
    { const two = page.locator('[data-cell]').filter({has: page.locator('[data-prose]')}), a = two.nth(0), b = two.nth(1); await a.locator('p[data-key]').first().click(); await settle(100); await page.keyboard.type('ALSO'); await b.locator('p[data-key]').first().click(); await settle(200)
      check('post: from one box of words straight into another, the first keeps what was typed', (await typing()) === 1 && (await b.locator('[data-typing]').count()) === 1 && JSON.stringify((await pdr()).body).includes('ALSO')); await page.keyboard.press('Escape'); await page.locator('[data-undo]').click(); await settle(200) }
  }
  /* Delete on a post, and double click types too */
  {
    await page.mouse.click(10, 500); await settle(100)
    const tcell = page.locator('[data-cell]').filter({has: page.locator('p[data-key]')}).first()
    const pEl = tcell.locator('p[data-key]').first()
    await pEl.dblclick(); await settle(200)
    check('post: double click on a box of words starts typing', (await page.locator('[data-cell] [data-typing]').count()) === 1)
    await page.mouse.click(10, 500); await settle(100)
    const n0 = S.parseLayout((await pdr()).layoutSpec).boxes.length
    await page.locator('[data-cell]').nth(0).click({position: {x: 30, y: 30}}); await settle(100)
    await page.locator('[data-cell]').nth(1).click({position: {x: 30, y: 30}, modifiers: ['Shift']}); await settle(100)
    const tt = await tx(), was = (await pdr()).body
    await page.keyboard.press('Delete'); await settle(250)
    const left = (await pdr()).body, held = await page.locator('[data-cell]').count()
    check('post: what is removed goes from the post too', left.length < was.length && left.every((b) => was.some((w) => w._key === b._key)), `${was.length} then ${left.length}`)
    check('post: Delete removes the picked boxes, one patch', S.parseLayout((await pdr()).layoutSpec).boxes.length === n0 - 2 && (await tx()) === tt + 1)
    await page.locator('[data-shuffle]').click(); await settle(300)
    check('post: Shuffle does not bring it back', JSON.stringify((await pdr()).body) === JSON.stringify(left) && (await page.locator('[data-cell]').count()) <= held + 1)
    await page.locator('[data-undo]').click(); await settle(250); await page.locator('[data-undo]').click(); await settle(250)
    check('post: and Undo brings it back whole', JSON.stringify((await pdr()).body) === JSON.stringify(was))
  }
  /* a pick is of the piece, not of its place in the list: Undo that puts an earlier piece back leaves it where it is */
  {
    const cell = (k) => page.locator(`[data-cell][data-piece="${k}"]`)
    const chosen = () => page.locator('[data-cell][data-selected]').evaluateAll((els) => els.map((e) => e.dataset.piece).join())
    const keysNow = async () => (await pdr()).body.map((b) => b._key)
    const all = await keysNow()
    await page.mouse.click(10, 500); await settle(100)
    await cell('ia').click({modifiers: ['Shift']}); await settle(100)
    await page.keyboard.press('Delete'); await settle(250)
    await cell('ib').click({modifiers: ['Shift']}); await settle(100)
    await page.locator('[data-undo]').click(); await settle(300)
    check('post: after Undo the pick is still on the same picture', (await chosen()) === 'ib', await chosen())
    await page.keyboard.press('Delete'); await settle(250)
    check('post: and Delete removes that one', (await keysNow()).join() === all.filter((k) => k !== 'ib').join(), (await keysNow()).join())
    await page.locator('[data-undo]').click(); await settle(300)
    await page.mouse.click(10, 500); await settle(100)
  }
  /* add a box: the layout and the post's new block in one patch; Undo takes both back; Redo gives them again */
  {
    const before = await pdr()
    const nBoxes = S.parseLayout(before.layoutSpec).boxes.length
    const tt = await tx()
    await page.locator('[data-add-zone]').click(); await settle(100)
    check('the zone under a post is a plus, no words, labelled Place here', (await page.locator('[data-add-zone]').innerText()).trim() === '' && (await page.locator('[data-add-zone] [data-plus]').count()) === 1 && (await page.locator('[data-add-zone]').getAttribute('aria-label')) === 'Place here')
    check('Place here under the post offers Image and Text and nothing else of the kind', (await page.locator('[data-chooser]').count()) === 1 && (await page.locator('[data-choose="image"]').count()) === 1 && (await page.locator('[data-choose="text"]').count()) === 1 && (await page.locator('[data-choose="mosaic"]').count()) === 0)
    await page.locator('[data-choose="image"]').click(); await settle(300)
    const added = await pdr()
    const ops = await page.evaluate(() => window.__tx.at(-1).filter((o) => o[0] === 'set').map((o) => o[1].slice().sort().join()).join())
    check('Add a box writes the layout and the new block together, one patch', (await tx()) === tt + 1 && ops === 'body,layoutSpec' && S.parseLayout(added.layoutSpec).boxes.length === nBoxes + 1 && added.body.length === before.body.length + 1)
    await page.locator('[data-undo]').click(); await settle(250)
    const undone = await pdr()
    check('Undo removes both: the same layout and body as before', undone.layoutSpec === before.layoutSpec && JSON.stringify(undone.body) === JSON.stringify(before.body))
    await page.locator('[data-redo]').click(); await settle(250)
    const redone = await pdr()
    check('Redo gives back the same document, one patch each way', redone.layoutSpec === added.layoutSpec && JSON.stringify(redone.body) === JSON.stringify(added.body) && (await tx()) === tt + 3)
    await page.locator('[data-undo]').click(); await settle(250)
    check('Text on a post: the cursor is in the new box at once', await (async () => {
      await page.locator('[data-add-zone]').click(); await settle(100)
      await page.locator('[data-choose="text"]').click(); await settle(300)
      const key = (await pdr()).body.at(-1)._key
      const ok = await page.evaluate((k) => { const a = document.activeElement; return !!a && a.hasAttribute('data-typing') && !!a.querySelector(`[data-para="${k}"]`) }, key)
      await page.keyboard.type('New words'); await page.locator('[data-tray]').click({position: {x: 3, y: 3}}); await settle(200)
      const typed = (await pdr()).body.at(-1).children[0].text === 'New words'
      await page.locator('[data-undo]').click(); await settle(200)
      await page.locator('[data-undo]').click(); await settle(250)
      return ok && typed
    })())
  }
  /* Page settings of a post, and Clear the layout */
  await page.locator('[data-post-title]').click(); await settle(250)
  check('Page settings of a post: Title, Address under /blog, Description, Edit', (await page.locator('[data-path]').innerText()) === '/blog/old-post' && (await page.locator('[data-settings-edit]').count()) === 1)
  await page.locator('[data-settings-close]').click(); await settle(250)
  await page.locator('[data-deal-rows]').click(); await settle(200)
  check('the first thumbnail unsets layoutSpec', !('layoutSpec' in (await pdr())))
  await page.locator('[data-undo]').click(); await settle(200)
  check('Undo puts the layout back', typeof (await pdr()).layoutSpec === 'string')
  check('Zoom out draws the post whole', await (async () => { await page.locator('[data-zoom]').click(); await settle(300); const wrap = await box(page.locator('[data-post] [data-page-wrap]')); await page.locator('[data-zoom]').click(); await settle(200); return wrap.height > 0 })())
  /* headings, bold, links and lists: typed in like anything else */
  {
    await page.evaluate(() => { const s = (t, m = []) => ({_type: 'span', _key: 's' + t.slice(0, 4), text: t, marks: m}), b = (k, c, x = {}) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: c, ...x})
      window.__docs.bpw = {_id: 'bpw', _type: 'blogPost', title: 'Words', slug: {current: 'words'}, body: [b('w1', [s('Plain and '), s('bold', ['strong']), s(' and '), s('linked', ['ln'])], {markDefs: [{_key: 'ln', _type: 'link', href: 'https://example.com'}]}), b('w2', [s('A heading')], {style: 'h2'}), b('w3', [s('First')], {listItem: 'bullet', level: 1}), b('w4', [s('Second')], {listItem: 'bullet', level: 1})]}
      window.__route = {docId: 'bpw'}; window.__rerender() }); await settle(350)
    const body = async () => (await page.evaluate(() => (window.__docs['drafts.bpw'] ?? window.__docs.bpw).body))
    const say = (b) => b.map((x) => `${x.style === 'h2' ? '#' : x.listItem ? '-' : ''}${x.children.map((c) => c.text + (c.marks.length ? `[${c.marks}]` : '')).join('')}`).join(' / ')
    const at = (k) => page.locator(`[data-cell] p[data-key="${k}"]`)
    const tops = () => page.evaluate(() => [...document.querySelectorAll('[data-cell] [data-prose] p')].map((p) => Math.round(p.getBoundingClientRect().top)))
    const still = await tops()
    check('post: bold and links look it when not typed in', (await page.evaluate(() => { const d = document.querySelector('iframe[data-site]').contentDocument, p = [...d.querySelectorAll('.blog-article .prose p')].find((x) => x.querySelector('strong, a')); return p ? [...p.querySelectorAll('strong, a')].map((e) => d.defaultView.getComputedStyle(e).fontWeight + d.defaultView.getComputedStyle(e).textDecorationLine).join() : '' })) === '700none,400underline')
    await at('w1').click(); await settle(100)
    check('post: nothing jumps when typing starts', JSON.stringify(await tops()) === JSON.stringify(still), JSON.stringify([still, await tops()]))
    await page.keyboard.press(END); await page.keyboard.type('!'); await page.keyboard.press('Escape'); await settle(200)
    check('post: words with bold and a link are typed in, and keep both', /^Plain and bold\[strong\] and linked!?\[ln\]!? \/ #A heading/.test(say(await body())) && (await body())[0].markDefs[0].href === 'https://example.com', say(await body()))
    await at('w2').click(); await settle(100); await page.keyboard.press(END); await page.keyboard.press('Enter'); await page.keyboard.type('Under it'); await page.keyboard.press('Escape'); await settle(200)
    await at('w4').click(); await settle(100); await page.keyboard.press(END); await page.keyboard.press('Enter'); await page.keyboard.type('Third'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await page.keyboard.type('Out of the list'); await page.keyboard.press('Escape'); await settle(200)
    check('post: Enter after a heading, in a list, and out of it', say(await body()).endsWith('#A heading / Under it / -First / -Second / -Third / Out of the list'), say(await body()))
    await page.locator('[data-undo]').click(); await settle(200)
    check('post: one Undo takes a sitting back', say(await body()).endsWith('Under it / -First / -Second'), say(await body()))
    await page.evaluate(() => { delete window.__docs.bpw; delete window.__docs['drafts.bpw']; window.__route = {docId: 'bp1'}; window.__rerender() }); await settle(350)
  }
  /* the drawn size and the measured height feed each other: on some deals that used to go round for ever and blank the tool */
  check('Zoom out never blanks a post, on 12 more deals', await (async () => {
    const n0 = errors.length
    for (let i = 0; i < 12; i++) {
      await page.locator('[data-shuffle]').click(); await settle(80)
      await page.locator('[data-zoom]').click(); await settle(80)
      if (errors.length > n0 || !(await page.locator('[data-post] [data-page-wrap]').count())) return false
      const g = await box(page.locator('[data-post] [data-grid]')), a = await box(page.locator('[data-canvas]'))
      if (g.height > a.height + 2 && g.width > 242) return false
      await page.locator('[data-zoom]').click(); await settle(80)
    }
    return true
  })())
}
/* Video settings in the bar: each one click, one patch, that item only */
{
  const vid = (k) => ({_type: 'mediaVideo', _key: k, url: 'https://youtu.be/abc', videoPoster: asset('vp' + k, 1600, 900)})
  await page.evaluate(([v, b]) => {
    window.__docs.cs6 = {_id: 'cs6', _type: 'caseStudy', pageType: 'Case Study', title: 'Video', slug: {current: 'video'}, sections: [{_type: 'mediaRowSection', _key: 'rv', items: [v]}], orderRank: 'f'}
    window.__docs.bp3 = {_id: 'bp3', _type: 'blogPost', title: 'Clip', slug: {current: 'clip'}, publishedAt: '2023-01-01T00:00:00Z', body: [b, {_type: 'mediaRowSection', _key: 'pv', items: [v]}]}
    window.__route = {docId: 'cs6'}; window.__rerender()
  }, [vid('v1'), {...blk('pb1', 'A few words before the clip')}])
  await settle(250)
  const cdoc = () => page.evaluate(() => window.__docs['drafts.cs6'])
  const item = () => cdoc().then((d) => d.sections[0].items[0])
  const t0 = await tx()
  await page.locator('[data-row="rv"] [data-item]').click(); await settle()
  check('a picked video shows its settings on it', (await labels('[data-bar]')).startsWith('Click to play,Poster with play button,Autoplay,') && (await labels('[data-bar]')).endsWith('Mute audio,Change video,Change poster,Caption,Heading,Row shape,Remove'), await labels('[data-bar]'))
  check('Poster background is not shown until the playback is Poster with play button', (await page.locator('[data-video-bg]').count()) === 0)
  const orig = JSON.stringify({url: 'https://youtu.be/abc', videoPoster: asset('vpv1', 1600, 900)})
  await page.locator('[data-video-playback="poster"]').click(); await settle()
  let it = await item()
  check('Poster with play button: one patch, that item only', (await tx()) === t0 + 1 && it.videoPlayback === 'poster' && JSON.stringify({url: it.url, videoPoster: it.videoPoster}) === orig && (await cdoc()).sections.length === 1)
  check('Poster background None, Black, White now show', (await page.locator('[data-video-bg]').count()) === 3)
  await page.locator('[data-video-bg="black"]').click(); await settle()
  check('Black: one patch', (await item()).videoPosterBackground === 'black' && (await tx()) === t0 + 2)
  await page.locator('[data-video-playback="autoplay"]').click(); await settle()
  check('Autoplay: one patch', (await item()).videoPlayback === 'autoplay' && (await tx()) === t0 + 3)
  await page.locator('[data-video-muted]').click(); await settle()
  check('Mute audio on: one patch', (await item()).videoMuted === true && (await tx()) === t0 + 4)
  await page.locator('[data-video-muted]').click(); await settle()
  check('Mute audio off: one patch', (await item()).videoMuted === false && (await tx()) === t0 + 5)
  await page.locator('[data-video-poster]').click()
  await page.setInputFiles('[data-file]', {name: 'poster.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('xx')}); await settle(150)
  check('Change poster: one patch, the poster is the new picture', (await item()).videoPoster.asset._ref === 'image-new123-800x1000-jpg' && (await tx()) === t0 + 6)
  check('a video has no pencil left', (await page.locator('[data-bar-edit]').count()) === 0)
  await page.locator('[data-video-change]').click(); await settle(100)
  check('Change video asks for a video and nothing else', (await page.locator('[data-pictures] [data-video-upload]').count()) === 1 && (await page.locator('[data-pictures] [data-picture], [data-pictures] [data-picture-upload]').count()) === 0 && (await page.locator('[data-pictures] [data-file]').getAttribute('accept')).startsWith('video/'))
  await page.locator('[data-pictures] input[data-field="video"], [data-pictures] [data-field="video"] input').first().fill('https://youtu.be/xyz')
  await page.keyboard.press('Enter'); await settle(200)
  it = await item()
  check('a new link swaps the video, the poster and settings stay', it._type === 'mediaVideo' && it.url === 'https://youtu.be/xyz' && !!it.videoPoster && it.videoPlayback === 'autoplay' && (await page.locator('[data-pictures]').count()) === 0, JSON.stringify(it))
  /* on a post */
  await page.evaluate(() => { window.__route = {docId: 'bp3'}; window.__rerender() }); await settle(300)
  const bdoc = () => page.evaluate(() => window.__docs['drafts.bp3'])
  const tp = await tx()
  const vcell = page.locator('[data-cell]').filter({has: page.locator('[data-block-pictures], div')}).last()
  const cells = await page.locator('[data-cell]').count()
  await page.locator('[data-cell]').nth(cells - 1).click({position: {x: 20, y: 20}}); await settle(100)
  check('on a post a picked video shows the same settings', (await page.locator('[data-video-playback]').count()) === 3 && (await page.locator('[data-video-muted]').count()) === 1)
  await page.locator('[data-video-playback="autoplay"]').click(); await settle(200)
  const bd = await bdoc()
  check('a post: one patch to the body, that item only', (await tx()) === tp + 1 && bd.body[1].items[0].videoPlayback === 'autoplay' && JSON.stringify(bd.body[0]) === JSON.stringify(blk('pb1', 'A few words before the clip')) && !('layoutSpec' in bd))
  void vcell
  /* a poster takes a while to upload, and words may be typed meanwhile: they stay */
  if (!(await page.locator('[data-video-poster]').count())) { await page.locator('[data-cell]').nth(cells - 1).click({position: {x: 20, y: 20}}); await settle(100) }
  await page.locator('[data-video-poster]').click(); await page.evaluate(() => { window.__slow = true })
  await page.setInputFiles('[data-file]', {name: 'late.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('xx')}); await settle(100)
  const w = await box(page.locator('p[data-key="pb1"]')); await page.mouse.click(w.x + 20, w.y + 8); await settle(100)
  await page.keyboard.press(END); await page.keyboard.type(' and more'); await page.evaluate(() => document.activeElement?.blur?.()); await settle(200)
  await page.evaluate(() => { window.__slow = false }); await settle(300)
  const late = await bdoc(), said = late.body[0].children.map((c) => c.text).join('')
  check('a post: words typed while a poster uploads are not undone by it', said === 'A few words before the clip and more' && late.body[1].items[0].videoPoster?.asset?._ref === 'image-new123-800x1000-jpg', JSON.stringify([said, late.body[1].items[0].videoPoster]))
}
/*
  A new page, what stops Publish, and the pages that do not draw blocks: at 1440x900 with a pointer and at 390x844 with
  a finger, each on a tool of its own.
*/
/* Saving: a change that cannot be written is said, kept and tried again; never published past, never lost by leaving */
{
  const list = () => ({
    sv: {_id: 'sv', _type: 'caseStudy', pageType: 'Case Study', title: 'Saved', slug: {current: 'saved'}, orderRank: 'a', sections: [{_type: 'textSection', _key: 's1', body: [blk('p1', 'First words')]}, {_type: 'textSection', _key: 's2', body: [blk('p2', 'Second words')]}]},
    sx: {_id: 'sx', _type: 'caseStudy', pageType: 'Case Study', title: 'Other', slug: {current: 'other'}, orderRank: 'b', sections: []},
  })
  const go = async (id) => { await page.evaluate((id) => { window.__route = {docId: id}; window.__rerender() }, id); await settle(200) }
  const words = async () => page.evaluate(() => (window.__docs['drafts.sv'] ?? window.__docs.sv).sections.map((s) => s.body.map((b) => b.children.map((c) => c.text).join('')).join('/')).join('|'))
  const type = async (key, text) => { const b = await box(page.locator(`[data-page] [data-para="${key}"]`)); await page.mouse.click(b.x + 20, b.y + 10); await settle(80); await page.keyboard.press(END); await page.keyboard.type(text) }
  const away = () => page.evaluate(() => document.activeElement?.blur?.())
  const red = page.locator('[data-not-saved]')
  await page.evaluate((d) => { window.__docs = d; window.__publishes = [] }, list()); await go('sv')
  const browsersOwn = () => page.evaluate(() => { const e = new DragEvent('dragstart', {bubbles: true, cancelable: true}); document.querySelector('[data-page] [data-para="p1"]').dispatchEvent(e); return !e.defaultPrevented })
  check('the browser starts no drag of its own on a piece (in Safari the piece stayed on the pointer)', !(await browsersOwn()))
  await page.evaluate(() => { window.__fail = true }); await type('p1', ' kept'); await away(); await settle(100)
  check('a change that is not saved is said, in a line of its own', (await red.count()) === 1 && /Not saved/.test(await red.innerText()) && (await words()) === 'First words|Second words')
  await page.locator('[data-publish]').click(); await settle(200)
  check('Publish does not run past a change that is not saved', await page.evaluate(() => !(window.__publishes ?? []).length))
  const asks = () => page.evaluate(() => { const e = new Event('beforeunload', {cancelable: true}); window.dispatchEvent(e); return e.defaultPrevented })
  check('closing the tab asks first while a change is not saved', await asks())
  await go('sx'); await go('sv')
  check('left and come back to, the page still has the change', /First words kept/.test(await page.locator('[data-page]').first().innerText()))
  await page.evaluate(() => { window.__fail = false }); await page.waitForTimeout(3300); await settle(100)
  check('it is written when it can be, and the line goes', (await words()) === 'First words kept|Second words' && (await red.count()) === 0 && !(await asks()))
  await type('p2', ' left'); await go('sx')
  check('words being typed when the page is left are saved, on their own page', (await words()) === 'First words kept|Second words left' && await page.evaluate(() => !window.__docs['drafts.sx']))
  await go('sv'); await type('p1', ' closing'); const asked = await asks(); await settle(100)
  check('words being typed when the tab is closed are saved', asked && /kept closing/.test(await words()))
  await page.keyboard.press('ControlOrMeta+z'); await settle(100)
  check('Ctrl+Z is Undo', !/closing/.test(await words()))
  await page.keyboard.press('ControlOrMeta+Shift+z'); await settle(100)
  check('Ctrl+Shift+Z is Redo', /closing/.test(await words()))
  await page.evaluate(() => { window.__docs['drafts.sv'].sections[1].body[0].children[0].text = 'From the phone'; window.__subs.forEach((o) => o.next({})) }); await settle(200)
  await page.keyboard.press('ControlOrMeta+z'); await settle(100)
  check('after a change made somewhere else, Undo does not take it back', /From the phone/.test(await words()) && /closing/.test(await words()))
}

/* Typing that ends by a click beside the page, and a hand quicker than the piece */
{
  const pic = (k) => ({_type: 'mediaImage', _key: k, image: {_type: 'image', asset: {_type: 'reference', _ref: `image-${k}-800x600-jpg`}}})
  await page.evaluate((d) => { window.__docs = d; window.__route = {docId: 'md'}; window.__rerender() }, {md: {_id: 'md', _type: 'caseStudy', pageType: 'Case Study', title: 'Margin', slug: {current: 'margin'}, orderRank: 'a', sections: [
    {_type: 'textSection', _key: 'm0', body: [blk('q0', 'Top words')]}, {_type: 'textSection', _key: 'm1', heading: 'A heading', body: [blk('q1', 'Some words')]},
    {_type: 'mediaRowSection', _key: 'm2', items: [pic('i1')]}, {_type: 'mediaRowSection', _key: 'm3', items: [pic('i2')]}]}}); await settle(300)
  const secsOf = () => page.evaluate(() => (window.__docs['drafts.md'] ?? window.__docs.md).sections)
  for (const [name, sel] of [['words', '[data-para="q1"]'], ['a heading', '[data-para="heading"]']]) {
    const b = await box(page.locator(`[data-page] ${sel}`)); await page.mouse.click(b.x + 20, b.y + 10); await settle(100); await page.keyboard.type('QQQ')
    await page.mouse.click(12, 400); await settle(150)
    check(`typing ${name}, then a click beside the page: saved`, (JSON.stringify(await secsOf()).match(/QQQ/g) ?? []).length === (name === 'words' ? 1 : 2))
  }
  await page.locator('[data-undo]').click(); await page.locator('[data-undo]').click(); await settle(150)
  check('and Undo after it takes the words off the page too', !/QQQ/.test(await page.locator('[data-page]').first().innerText()) && !/QQQ/.test(JSON.stringify(await secsOf())))
  /* Chris, 23 Dec: a piece of a case study goes where it is put, on the lit grid; Undo gives the page back; words in bulk are all shown */
  { const at = async (k) => { const e = page.locator(`[data-item="${k}"]`); await e.scrollIntoViewIfNeeded(); return box(e) }
    const was = JSON.stringify(await page.evaluate(() => window.__docs['drafts.md'])), n = await tx(), a = await at('i2')
    await page.mouse.move(a.x + 60, a.y + 60); await page.mouse.down(); await page.mouse.move(a.x - 140, a.y + 260, {steps: 12}); await settle(150); await page.mouse.up(); await settle(200)
    const c = await at('i2'), d = await page.evaluate(() => window.__docs['drafts.md']), l = JSON.parse(d.layoutSpec), bx = l.boxes.find((q) => q.id === l.pins.m3)
    check('a lone picture dragged aside and down stays there, on the columns, one patch', (await tx()) === n + 1 && c.x < a.x - 60 && [0, 10, 20, 30, 40, 50].includes(bx.x), JSON.stringify([a, c, bx]))
    await page.locator('[data-undo]').click(); await settle(200)
    check('and Undo puts the page back as it was', JSON.stringify((await page.evaluate(() => window.__docs['drafts.md'])).sections) === JSON.stringify(JSON.parse(was).sections) && !(await page.evaluate(() => window.__docs['drafts.md'].layoutSpec)))
    const p = await box(page.locator('[data-page] [data-para="q0"]')); await page.mouse.click(p.x + 5, p.y + 8); await settle(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.type('dgfeq'.repeat(90)); await page.mouse.click(12, 400); await settle(200)
    const h = await page.locator('[data-row="m0"] [data-item]').evaluate((e) => [e.offsetHeight, e.querySelector('[data-words-lines]').scrollHeight])
    check('one long word is shown whole after typing', h[1] > 60 && h[0] >= h[1], JSON.stringify(h))
    await page.locator('[data-undo]').click(); await settle(200) }
  const b = await box(page.locator('[data-item="i2"]')); const n0 = await tx()
  await page.mouse.move(b.x + 40, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + 60, 120); await page.mouse.up(); await settle(200)
  check('a piece flicked in one move is dropped where it was let go', (await tx()) === n0 + 1 && (await page.locator('[data-moving]').count()) === 0 && (await secsOf()).findIndex((x) => x._key === 'm3' || x.items?.[0]._key === 'i2') < 3, keys((await secsOf()).map((x) => x._key)))
}

/* Page settings of a case study: what the Portfolio and Home list it by */
{
  await page.evaluate(() => { window.__docs = {st: {_id: 'st', _type: 'caseStudy', pageType: 'Case Study', title: 'Listed', slug: {current: 'listed'}, orderRank: 'a', sections: []}, 'drafts.nw': {_id: 'drafts.nw', _type: 'caseStudy', pageType: 'Case Study', title: 'x', slug: {current: 'x'}, sections: []}}; window.__assets = [{_id: 'image-m1-800x600-jpg', _type: 'sanity.imageAsset', _createdAt: '2024-01-01'}]; window.__route = {docId: 'st'}; window.__rerender() }); await settle(200)
  await page.locator('[data-page-name]').click(); await settle(300)
  check('a case study\'s main image is on its page, not in Page settings', (await page.locator('[data-listed-picture="mainImage"]').count()) === 0)
  await page.locator('[data-opening-add="picture"]').click(); await settle(200); await page.locator('[data-picture="image-m1-800x600-jpg"]').click(); await settle(100)
  if (!(await page.locator('#ps-cat').isVisible())) { await page.locator('[data-page-name]').click(); await settle(300) }
  await page.locator('#ps-cat').selectOption('Merch & Apparel'); await settle(100)
  const d = await page.evaluate(() => window.__docs['drafts.st'])
  check('a case study gets its main image on its page and its category in Page settings', d.mainImage?.asset?._ref === 'image-m1-800x600-jpg' && d.category === 'Merch & Apparel')
  const listed = page.locator('[data-listed-picture="thumbnail"]')
  check('until it has one of its own, its portfolio picture is its main image', /m1-800x600/.test(await listed.locator('img').getAttribute('src')))
  await page.evaluate(() => window.__assets.push({_id: 'image-tile-800x600-jpg', _type: 'sanity.imageAsset', originalFilename: 'tile.jpg'})); await listed.click(); await settle(200); await page.locator('[data-picture="image-tile-800x600-jpg"]').click(); await settle(150)
  await page.locator('[data-field="tileTreatment"] [data-choice="mark"]').click(); await settle(100)
  const own = await page.evaluate(() => window.__docs['drafts.st'])
  check('one chosen for the portfolio leaves the main image alone', own.thumbnail?.asset?._ref === 'image-tile-800x600-jpg' && own.mainImage.asset._ref === 'image-m1-800x600-jpg' && /tile-800x600/.test(await listed.locator('img').getAttribute('src')))
  check('how it sits there is one press, and a second takes it off', own.tileTreatment === 'mark' && await (async () => { await page.locator('[data-field="tileTreatment"] [data-choice="mark"]').click(); await settle(100); return !(await page.evaluate(() => window.__docs['drafts.st'].tileTreatment)) })())
  await page.evaluate(() => { window.__route = {docId: 'nw'}; window.__rerender() }); await settle(200); await page.locator('[data-page-name]').click(); await settle(300)
  await page.locator('[data-field="title"]').fill('Café Noël'); await page.locator('[data-field="description"]').focus(); await settle(100)
  check('an address follows the title until the page is published, accents and all', await page.evaluate(() => window.__docs['drafts.nw'].slug.current === 'cafe-noel'))
  await page.locator('[data-field="address"]').fill('listed'); await page.locator('[data-field="title"]').focus(); await settle(200); await page.locator('[data-publish]').click(); await settle(200)
  check('Publish on an address in use says so', (await page.locator('[data-address-taken]').count()) === 1)
  await page.locator('[data-settings-close]').click()
}

/* Home: its own pieces, from Site Settings until its first change */
{
  const cs = (id, title, rank) => ({_id: id, _type: 'caseStudy', pageType: 'Case Study', title, slug: {current: id}, orderRank: rank, mainImage: {_type: 'image', asset: {_type: 'reference', _ref: `image-${id}-800x600-jpg`}}})
  await page.evaluate((d) => { window.__docs = d; window.__route = {docId: 'hm'}; window.__rerender() }, {
    hm: {_id: 'hm', _type: 'page', title: 'Home', slug: {current: 'home'}, sections: []},
    set: {_id: 'set', _type: 'siteSettings', tagline: 'The headline', bioText: 'The bio', finalCtaHeading: 'The end:'},
    dump: cs('dump', 'DumpStat, a podcast', 'a'), chat: cs('chat', 'Chateau Seven', 'b'), mug: cs('mug', 'Hug a Mug', 'c'),
  }); await settle(400)
  const face = (t) => page.locator(`[data-home-face="${t}"]`)
  const secsOf = () => page.evaluate(() => window.__docs['drafts.hm']?.sections ?? null)
  const n0 = await tx()
  check('Home opens as its four pieces, with the words of Site Settings, writing nothing', keys(await page.locator('[data-home-face]').evaluateAll((e) => e.map((x) => x.dataset.homeFace))) === 'homeTopSection,homeRowSection,homeWorkSection,homeEndSection' && /The headline/.test(await face('homeTopSection').innerText()) && (await secsOf()) === null)
  check('Home has no Shuffle and no grids', (await page.locator('[data-shuffle], [data-grid-choice], [data-free]').count()) === 0)
  const at = await box(face('homeTopSection').locator('[data-line="heading"]')); await page.mouse.click(at.x + 20, at.y + 8); await settle(100); await page.keyboard.press(END); await page.keyboard.type(' typed'); await page.keyboard.press('Enter'); await settle(150)
  let s = await secsOf()
  check('one click types in the headline, one change', s?.[0].heading === 'The headline typed' && s.length === 4 && (await tx()) === n0 + 1, JSON.stringify(s?.[0]))
  check('the field of work begins with the projects Chris named', keys((s?.[2].projects ?? []).map((p) => p._ref)) === 'chat,dump')
  await page.keyboard.press('ControlOrMeta+z'); await settle(150); s = await secsOf()
  check('Undo puts the headline back', s?.[0].heading === 'The headline')
  /* a line of Home's words: Escape leaves it as it was, what is pasted goes in as one line, emptied it says what it is */
  {
    const head = () => face('homeTopSection').locator('[data-line="heading"]')
    const into = async () => { const b = await box(head()); await page.mouse.click(b.x + 20, b.y + 8); await settle(100); await page.keyboard.press(END) }
    const n1 = await tx()
    await into(); await page.keyboard.type(' not this'); await page.keyboard.press('Escape'); await settle(150)
    check('Escape leaves a line of Home as it was, writing nothing', (await secsOf())?.[0].heading === 'The headline' && (await head().innerText()) === 'The headline' && (await tx()) === n1, await head().innerText())
    await into(); await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', ' one\n\ntwo'); d.setData('text/html', '<b>one</b><p>two</p>'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true})) }); await page.keyboard.press('Enter'); await settle(150)
    check('what is pasted into it goes in as one line of words', (await secsOf())?.[0].heading === 'The headline one two', JSON.stringify((await secsOf())?.[0].heading))
    await into(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await settle(150)
    check('emptied, it is saved empty and still a line to press', !(await secsOf())?.[0].heading && (await head().innerText()).trim().length > 0, JSON.stringify((await secsOf())?.[0].heading))
    for (let i = 0; i < 2; i++) { await page.keyboard.press('ControlOrMeta+z'); await settle(150) }
  }
  await page.evaluate(() => { window.__docs = {...window.__docs, ot: {_id: 'ot', _type: 'page', title: 'Another', slug: {current: 'another'}, sections: []}}; delete window.__docs['drafts.hm'] })
  const goTo = async (id) => { await page.evaluate((id) => { window.__route = {docId: id}; window.__rerender() }, id); await settle(250) }
  await goTo('ot'); await goTo('hm')
  await page.evaluate(() => { window.__slow = true })
  const pt = await box(face('homeTopSection').locator('img, [data-line]').last()); await page.mouse.click(pt.x + pt.width / 2, pt.y + pt.height / 2); await settle(100); await page.locator('[data-change-image]').click(); await settle(150)
  await page.locator('[data-file]').last().setInputFiles({name: 'me.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x')}); await goTo('ot')
  await page.evaluate(() => { window.__slow = false }); await page.waitForTimeout(400); await settle(100)
  check('a picture that is there after Home was left still goes on Home, with the rest of its pieces', (await secsOf())?.length === 4 && (await secsOf())[0].image.asset._ref === 'image-new123-800x1000-jpg')
  await goTo('hm')
  await page.keyboard.press('Escape'); const e = await box(face('homeRowSection')); await page.mouse.click(e.x + e.width / 2, e.y + 30); await settle(250)
  for (const id of ['mug', 'chat']) { await page.locator(`[data-work-choose="${id}"]`).click(); await settle(80) }
  s = await secsOf()
  check('the row is chosen by pictures, in the order pressed', keys(s[1].projects.map((p) => p._ref)) === 'mug,chat' && (await page.locator('[data-work-choose="chat"] [data-place]').innerText()) === '2' && (await page.locator('[data-home-tile]').count()) === 2)
  await page.locator('[data-work-choose="mug"]').click(); await settle(80)
  check('pressed again, a project comes off', keys((await secsOf())[1].projects.map((p) => p._ref)) === 'chat')
  await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement?.blur?.()); await page.keyboard.press('Delete'); await settle(100)
  check('a piece of Home is never removed', (await secsOf()).length === 4 && (await page.locator('[data-remove]').count()) === 0)
  await page.setViewportSize({width: 1440, height: 4600})
}

{
  /* Remove while the cursor is in the words: one press, on a post and on a case study; Undo gives back what was typed too */
  for (const [id, doc] of [['rmp', {_type: 'blogPost', title: 'Rm', slug: {current: 'rm'}, body: [blk('w1', 'Words to go'), {...asset('w2'), _key: 'w2'}]}], ['rmc', {_type: 'caseStudy', pageType: 'Case Study', title: 'Rc', slug: {current: 'rc'}, sections: [{_type: 'textSection', _key: 'w1', body: [blk('w1p', 'Words to go')]}, {_type: 'mediaRowSection', _key: 'w2', items: pics('w2', 1, 800, 600)}]}]]) {
    const back = await page.evaluate(([id, doc]) => { const was = window.__route; window.__docs = {...window.__docs, [id]: {_id: id, ...doc}}; window.__route = {docId: id}; window.__rerender(); return was }, [id, doc]); await settle(400)
    const held = () => page.evaluate((id) => { const d = window.__docs[`drafts.${id}`] ?? window.__docs[id]; return JSON.stringify(d.body ?? d.sections) }, id)
    await page.locator('[data-page], [data-post]').first().getByText('Words to go').click(); await settle(150); await page.keyboard.type('QQ'); await page.locator('[data-bar-remove]').click(); await settle(300)
    check(`${doc._type}: Remove while typing removes it at the first press`, !/Words to go|QQ/.test(await held()) && /w2/.test(await held()), (await held()).slice(0, 200))
    await page.locator('[data-undo]').click(); await settle(200)
    check(`${doc._type}: and Undo gives it back with what was typed`, /QQ/.test(await held()))
    await page.evaluate((r) => { window.__route = r; window.__rerender() }, back); await settle(400)
  }
}
const RANK = '0|hzzzzz:'
const SIZES = [{name: '1440x900', viewport: {width: 1440, height: 900}}, {name: '390x844', viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}]
/* a case study's pieces begin under its top: scrolled down to, as a person would, before a check presses a spot on the screen */
const toPieces = (p) => p.evaluate(() => { const top = document.querySelector('[data-case-top]'); if (top) top.closest('[data-canvas]').scrollTop = top.offsetHeight })
async function mount({name, ...size}, docs, assets = []) {
  const ctx = await browser.newContext(size)
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, stubPicture)
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, a]) => { window.__docs = d; window.__assets = a; window.__route = {} }, [docs, assets])
  await p.addScriptTag({content: bundle})
  await p.waitForSelector('[data-page-entry]')
  const phone = !!size.hasTouch
  const wait = async (ms = 80) => { await p.evaluate(atRest); await p.waitForTimeout(ms) }
  const tap = async (sel) => { const l = p.locator(sel).first(); if (phone) await l.tap(); else await l.click(); await wait() }
  const tx = () => p.evaluate(() => (window.__tx ?? []).length)
  const all = () => p.evaluate(() => JSON.stringify(window.__docs))
  /* to the list: on a phone it opens over the page */
  const list = async () => { if ((await p.locator('[data-page-list]').count()) === 0) await tap('[data-back]') }
  const plus = async (type) => { await list(); await tap(`[data-page-list] [data-new="${type}"]`); await p.waitForSelector('[data-page]'); await wait(250) }
  const openPage = async (id) => { await list(); await tap(`[data-page-list] [data-page-entry="${id}"]`); await wait(250); await toPieces(p) }
  const settings = () => p.locator('[data-page-settings]')
  const settingsOpen = () => settings().evaluate((e) => getComputedStyle(e).visibility === 'visible')
  const focused = () => p.evaluate(() => document.activeElement?.getAttribute('data-field') ?? null)
  const newDraft = (known) => p.evaluate((k) => Object.values(window.__docs).find((d) => d._id.startsWith('drafts.') && !k.includes(d._id)) ?? null, known)
  return {name, phone, p, ctx, wait, tap, tx, all, list, plus, openPage, settings, settingsOpen, focused, newDraft}
}
const someDocs = () => ({
  cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {current: 'chateau-seven'}, sections: sectionsFixture(), orderRank: RANK},
  pg1: {_id: 'pg1', _type: 'page', title: 'About', slug: {current: 'about'}, sections: []},
  home: {_id: 'home', _type: 'page', title: 'Home', slug: {current: 'home'}},
  blog: {_id: 'blog', _type: 'page', title: 'Blog page', slug: {current: 'blog'}},
  contact: {_id: 'contact', _type: 'page', title: 'Contact', slug: {current: 'contact'}},
  lic: {_id: 'lic', _type: 'page', title: 'Licence', slug: {current: 'image-license-info'}},
  priv: {_id: 'priv', _type: 'page', title: 'Privacy', slug: {current: 'privacy-policy'}},
  paint: {_id: 'paint', _type: 'page', title: 'MS Paint', slug: {current: 'ms-paint'}},
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Old Post', slug: {current: 'old-post'}, publishedAt: '2024-01-01T00:00:00Z', body: postBody},
})

/* the first text of a new post: the post's typeface, and what words can have, from the first letter */
for (const size of SIZES) {
  const t = await mount(size, someDocs()), {p, name} = t
  await t.plus('blogPost')
  await p.locator('[data-field="title"]').fill('Spring')
  if (t.phone) {
    await p.evaluate(() => { Object.defineProperty(window.visualViewport, 'height', {configurable: true, get: () => 508}); window.visualViewport.dispatchEvent(new Event('resize')) }); await t.wait(200)
    check(`${name}: the end of the settings can be scrolled up over the keyboard`, await t.settings().evaluate((e) => { e.scrollTop = 9999; return e.querySelector('[data-settings-close]').getBoundingClientRect().bottom <= 508 }))
    await p.evaluate(() => { delete window.visualViewport.height }); await t.wait()
  }
  await p.keyboard.press('Enter'); await t.wait(300)
  check(`${name}: Enter after the title goes on to the page`, !(await t.settingsOpen()) && (await p.locator('[data-page-name], [data-phone-title]').first().innerText()).trim() === 'Spring')
  await t.tap('[data-add-zone]'); await t.tap('[data-chooser] [data-choose="text"]'); await t.wait(200)
  await p.keyboard.type('First words')
  check(`${name}: a new post's first text has its typeface`, /Gothic A1/.test(await p.locator('[data-typing]').evaluate((e) => getComputedStyle(e).fontFamily)))
  check(`${name}: and bold, italic and link at once`, await p.locator('[data-bold]:visible, [aria-label="Bold"]:visible').count() === 1 && await p.locator('[aria-label*="ink"]:visible').count() >= 1)
  /* the plus of the words: a picture behind the paragraph the cursor is in, and the words typed are kept */
  const inBody = async () => ((await t.newDraft([]))?.body ?? []).map((b) => (b._type === 'block' ? b.children.map((c) => c.text).join('') : b._type)).join('|')
  await p.keyboard.press('Enter'); await p.keyboard.type('Second words'); await p.keyboard.press('ArrowUp'); await t.wait()
  await t.tap('[data-add-here]:visible'); await t.wait(200)
  check(`${name}: the plus of the words offers what is not words`, (await p.locator('[data-chooser] button').allInnerTexts()).map((x) => x.trim()).join() === 'Media,Button,Embed' && (await inBody()) === 'First words|Second words', await inBody())
  await t.tap('[data-chooser] [data-choose="image"]'); await t.wait(200)
  check(`${name}: a picture goes between the two paragraphs, and the pictures show at once`, (await inBody()) === 'First words|mediaRowSection|Second words' && (await p.locator('[data-pictures]').count()) === 1, await inBody())
  await t.tap('[data-pictures-close]'); await t.tap('[data-undo]:visible'); await t.wait(200)
  check(`${name}: Undo takes the picture back and leaves the words`, (await inBody()) === 'First words|Second words', await inBody())
  /* a heading: the button on the line the cursor is in, and "# " as in the form; Enter after one goes back to words */
  const styles = async () => ((await t.newDraft([]))?.body ?? []).map((b) => `${b.style}:${b.children.map((c) => c.text).join('')}`).join('|')
  const intoWords = async () => { await t.tap('p[data-key]:has-text("First words")'); if (!(await p.locator('[data-typing]').count())) await t.tap('[data-bar-edit]:visible'); await t.wait() }
  await intoWords(); await p.keyboard.press(TOP_KEY); await t.wait()
  await t.tap('[data-heading]:visible'); await t.wait()
  check(`${name}: Heading makes the line a heading while it is typed, and shows it is on`, (await p.locator('[data-typing] [data-h]').count()) === 1 && (await p.locator('[data-heading]:visible').getAttribute('aria-pressed')) === 'true')
  await p.keyboard.press(LAST_KEY); await p.keyboard.press('Enter'); await p.keyboard.type('# Third'); await p.keyboard.press('Enter'); await p.keyboard.type('Fourth'); await p.keyboard.press('Escape'); await t.wait(200)
  check(`${name}: headings are written as headings, words as words`, (await styles()) === 'h2:First words|normal:Second words|h2:Third|normal:Fourth', await styles())
  await intoWords(); await p.keyboard.press(TOP_KEY); await t.wait(); await t.tap('[data-heading]:visible'); await p.keyboard.press('Escape'); await t.wait(200)
  check(`${name}: Heading again makes it words`, (await styles()) === 'normal:First words|normal:Second words|h2:Third|normal:Fourth', await styles())
  await t.ctx.close()
}
/* a double press: its second half does nothing to what has taken the button's place */
{
  const t = await mount(SIZES.find((x) => !x.hasTouch), someDocs()), {p} = t
  await t.openPage('pg1')
  { const b = await p.locator('[data-place-here]').boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2) } await t.wait(200)
  const b = await p.locator('[data-chooser] [data-choose="text"]').boundingBox()
  await p.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2, {delay: 20}); await p.waitForTimeout(500)
  await p.keyboard.type('Kept')
  check('Text pressed twice: one text, with the cursor in it', (await p.locator('[data-typing]').count()) === 1 && (await p.locator('[data-typing]').innerText()).trim() === 'Kept')
  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Backspace'); await p.keyboard.press('Escape'); await t.wait(200)
  check('an empty text shows where it is', (await p.locator('[data-no-words]').count()) === 1)
  await t.ctx.close()
}

/* Page settings lie over the page on a computer */
for (const size of SIZES.filter((x) => !x.hasTouch)) {
  const t = await mount(size, someDocs()), {p, name} = t
  await t.plus('page'); await p.keyboard.type('Kept'); await p.mouse.click(200, 600); await t.wait(200)
  check(`${name}: a press on the page puts Page settings away and keeps what was typed`, !(await t.settingsOpen()) && (await t.newDraft([]))?.title === 'Kept')
  await t.ctx.close()
}

/* a piece held at the foot of the screen: the page goes on scrolling under it, with the hand still */
for (const size of SIZES) for (const [id, piece] of [['cs1', '[data-item]'], ['bp1', '[data-phone-post] [data-cell], [data-canvas] [data-cell]']]) {
  const t = await mount(size, someDocs()), {p, name} = t
  await t.openPage(id)
  /* Pages draws a case study's pictures in the site's frame; its own piece there holds no picture */
  const it = id === 'cs1' ? p.locator('[data-item][data-kind="image"], [data-item][data-kind="pictures"]').first() : p.locator(piece).and(p.locator('[data-kind="picture"]')).first()
  if (t.phone) { await it.tap(); await t.wait(200) }
  const b = await it.boundingBox(), x = b.x + b.width / 2, at = () => p.evaluate(() => document.querySelector('[data-canvas]').scrollTop)
  await p.mouse.move(x, Math.max(b.y + 30, 90)); await p.mouse.down(); if (t.phone) await p.waitForTimeout(400)
  const foot = await p.locator('[data-canvas]').evaluate((e) => e.getBoundingClientRect().bottom)
  await p.mouse.move(x, foot - 20, {steps: 6}); await p.waitForTimeout(60)
  const one = await at(); await p.waitForTimeout(350); const two = await at()
  check(`${name}: ${id}: a piece held at the screen's edge keeps the page scrolling`, two > one + 60, `${one} to ${two}`)
  await p.mouse.up(); await t.ctx.close()
}

/* a plus in the list */
for (const size of SIZES) {
  const t = await mount(size, someDocs())
  const {p, name} = t
  const sizes = await p.locator('[data-page-list] [data-new]').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.new, r.width, r.height, !!b.querySelector('[data-plus]'), b.innerText.trim()] }))
  check(`${name}: a plus beside Work, Pages and Blog, 44px to tap, no words`, sizes.map((x) => x[0]).join() === 'caseStudy,page,blogPost' && sizes.every((x) => x[1] >= 44 && x[2] >= 44 && x[3] && x[4] === ''), JSON.stringify(sizes))
  { const many = await mount(size, Object.fromEntries(Array.from({length: 60}, (_, i) => [`m${i}`, {_id: `m${i}`, _type: ['caseStudy', 'page', 'blogPost'][i % 3], title: `Piece ${i}`, slug: {current: `m-${i}`}, sections: []}])))
    await many.list()
    const seen = () => many.p.locator('[data-page-list]').evaluate((l) => { const b = l.getBoundingClientRect(), low = Math.min(b.bottom, innerHeight); return [...l.querySelectorAll('[data-list-head]')].map((h) => { const r = h.getBoundingClientRect(); return r.top >= b.top - 1 && r.bottom <= low + 1 }) })
    const a = await seen()
    check(`${name}: however long the list, every heading and its plus stay on the screen`, a.length === 3 && a.every(Boolean), JSON.stringify(a))
    await many.p.locator('[data-page-list] [data-list-group] button', {hasText: 'Blog'}).click(); await many.wait(200)
    check(`${name}: a heading pressed goes to its rows`, await many.p.evaluate(() => { const l = document.querySelector('[data-page-list]'), h = [...l.querySelectorAll('[data-list-head]')].at(-1).getBoundingClientRect(), r = l.querySelector('[data-group-start="2"]').nextElementSibling.getBoundingClientRect(); return l.scrollTop > 100 && r.top >= h.bottom - 2 && r.top < innerHeight - 44 }) && (await seen()).every(Boolean))
    await many.ctx.close() }
  const before = await t.all()
  await t.plus('page')
  check(`${name}: the plus beside Pages opens an empty page, Page settings open, the cursor in Title`, (await t.settingsOpen()) && (await t.focused()) === 'title' && (await p.locator('[data-row]').count()) === 0 && (await p.locator('[data-field="title"]').inputValue()) === '')
  { const left = (q) => p.locator(q).first().evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return (e.matches('input') ? e : r).getBoundingClientRect().left }), a = await left('[data-settings-close]'), b = await left('[data-field="title"]')
    check(`${name}: the word Close stands on the left edge of the boxes above it`, Math.abs(a - b) <= 1, `${a} ${b}`) }
  await t.tap('[data-settings-close]')
  check(`${name}: an empty page shows where its first piece goes, before anything is pressed`, (await p.locator('[data-place-here]:visible, [data-plus-spot]:visible').count()) === 1)
  await t.openPage('pg1')
  check(`${name}: a plus pressed and left writes nothing`, (await t.tx()) === 0 && (await t.all()) === before)
  check(`${name}: a page opened after that has Page settings closed`, !(await t.settingsOpen()))
  /* a case study: typed, saved, last in Work */
  await t.plus('caseStudy')
  await p.keyboard.type('Kettle & Co'); await p.locator('[data-field="description"]').focus(); await t.wait(150)
  const study = await t.newDraft([])
  check(`${name}: typing a title is the first write: a case study, its address following the title, one patch`, (await t.tx()) === 1 && study?._type === 'caseStudy' && study.pageType === 'Case Study' && study.title === 'Kettle & Co' && study.slug.current === 'kettle-co', JSON.stringify(study))
  check(`${name}: and it goes last in Work`, typeof study?.orderRank === 'string' && study.orderRank > RANK && study.orderRank.startsWith('0|'), study?.orderRank)
  await t.tap('[data-settings-close]')
  /* a page: something added before it has a title is also the first write */
  await t.plus('page')
  await t.tap('[data-settings-close]')
  const n0 = await t.tx()
  if (t.phone) await t.tap('[data-plus-spot="end"]')
  else { const b = await p.locator('[data-page]').boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + 60); await t.wait() }
  await t.tap('[data-choose="text"]')
  const pg = await t.newDraft([study._id])
  check(`${name}: adding a block is a first write too: a page with that block`, (await t.tx()) === n0 + 1 && pg?._type === 'page' && pg.sections.length === 1 && pg.sections[0]._type === 'textSection', JSON.stringify(pg))
  await p.evaluate(() => document.activeElement?.blur()); await t.wait()
  /* a post */
  await t.plus('blogPost')
  check(`${name}: the plus beside Blog opens an empty post with the cursor in Title`, (await t.settingsOpen()) && (await t.focused()) === 'title' && (await p.locator('[data-post]').count()) === 1 && (await t.tx()) === n0 + 1 && (await p.locator('[data-add-zone]').count()) === 1)
  await p.keyboard.type('Fresh news'); await t.tap('[data-settings-close]')
  await t.tap('[data-add-zone]'); await t.tap('[data-choose="text"]'); await t.wait(200)
  await p.keyboard.type('First line'); await p.evaluate(() => document.activeElement?.blur()); await t.wait(150)
  check(`${name}: a new post takes words at once: Text, typed in place, no layout written`, await p.evaluate(() => { const d = Object.values(window.__docs).find((x) => x._id.startsWith('drafts.') && x.title === 'Fresh news'); return d?.body.length === 1 && d.body[0].children[0].text === 'First line' && !d.layoutSpec }))
  await t.tap('[data-post] p[data-key]'); await p.keyboard.press(END); await p.keyboard.type(' goes on'); await p.evaluate(() => document.activeElement?.blur()); await t.wait(150)
  check(`${name}: its words are typed in again with one click`, await p.evaluate(() => Object.values(window.__docs).find((x) => x._id.startsWith('drafts.') && x.title === 'Fresh news')?.body[0].children[0].text === 'First line goes on'))
  const post = await t.newDraft([study._id, pg._id])
  check(`${name}: a typed post has a date, as Studio's own new post would`, post?._type === 'blogPost' && post.slug.current === 'fresh-news' && !Number.isNaN(Date.parse(post.publishedAt)) && Array.isArray(post.body), JSON.stringify(post))
  await t.ctx.close()
}
/* Publish waits for a title and a free address */
for (const size of SIZES) {
  const t = await mount(size, someDocs())
  const {p, name} = t
  const published = () => p.evaluate(() => window.__publishes ?? [])
  const red = () => p.locator('[data-page-settings] input').evaluateAll((els) => els.filter((e) => getComputedStyle(e).borderTopColor === 'rgb(163, 21, 21)').map((e) => e.dataset.field).join())
  const off = () => p.locator('[data-publish]').evaluate((e) => String(e.hasAttribute('data-off')))
  const type = async (field, text) => { await p.locator(`[data-field="${field}"]`).fill(text) }
  await t.plus('page')
  await t.tap('[data-settings-close]')
  await t.tap('[data-publish]'); await t.wait(150)
  check(`${name}: Publish is off with no title; pressing it opens Page settings with Title outlined in red`, (await off()) === 'true' && (await published()).length === 0 && (await t.settingsOpen()) && (await red()) === 'title' && (await t.focused()) === 'title' && (await t.tx()) === 0, `${await off()} ${await red()}`)
  await type('title', 'Portfolio'); await t.tap('[data-publish]'); await t.wait(150)
  check(`${name}: an address the site's own files hold: off, Address outlined`, (await off()) === 'true' && (await published()).length === 0 && (await red()) === 'address', await red())
  await t.tap('[data-settings-close]'); await t.tap('[data-publish]'); await t.wait(150)
  check(`${name}: pressed again with Page settings shut, it opens again`, (await t.settingsOpen()) && (await published()).length === 0)
  await type('title', 'About'); await t.tap('[data-publish]'); await t.wait(150)
  check(`${name}: an address another page has: off, Address outlined`, (await published()).length === 0 && (await red()) === 'address')
  await type('title', 'Fine Words'); await type('address', ''); await t.tap('[data-publish]'); await t.wait(150)
  check(`${name}: an empty address: off, Address outlined`, (await published()).length === 0 && (await red()) === 'address')
  await type('address', 'fine-words'); await t.tap('[data-publish]'); await t.wait(200)
  check(`${name}: a title and a free address: Publish is on and publishes, no outline`, (await off()) === 'false' && (await published()).length === 1 && (await red()) === '', JSON.stringify([await off(), await published(), await red()]))
  /* a case study only shares /work with case studies: a name the site's root holds is fine there */
  await t.plus('caseStudy'); await type('title', 'Chateau Seven'); await t.tap('[data-publish]'); await t.wait(150)
  check(`${name}: an address another case study has: off`, (await published()).length === 1 && (await red()) === 'address')
  await type('title', 'Video'); await t.tap('[data-publish]'); await t.wait(200)
  check(`${name}: a case study may be at /work/video`, (await published()).length === 2)
  /* a page with a file of its own keeps the address it is published at */
  await t.tap('[data-settings-close]'); await t.openPage('pg1')
  await t.list(); await t.tap('[data-page-list] [data-page-entry="pg1"]')
  await type('description', 'New words'); await t.tap('[data-settings-close]'); await t.tap('[data-publish]'); await t.wait(200)
  check(`${name}: About, which has its own file, still publishes`, (await published()).length === 3 && (await published())[2].join() === 'pg1,page', JSON.stringify(await published()))
  await t.ctx.close()
}
/* A page as a whole: its place in Work, a copy, off the site, gone; Undo and Redo on the list */
for (const size of SIZES) {
  const docs = Object.fromEntries(['One', 'Two', 'Three'].map((title, i) => [`w${i + 1}`, {_id: `w${i + 1}`, _type: 'caseStudy', pageType: 'Case Study', title, slug: {current: title.toLowerCase()}, orderRank: `0|h0000${i + 1}:`, sections: [{_type: 'textSection', _key: 't', body: [blk('a', 'Words')]}]}]))
  docs['drafts.w3'] = {...docs.w3, _id: 'drafts.w3', title: 'Three more'}
  docs.about = {_id: 'about', _type: 'page', title: 'About', slug: {current: 'about'}, sections: [{_type: 'textSection', _key: 't', body: [blk('a', 'Words')]}]}
  docs.piece = {_id: 'piece', _type: 'caseStudy', pageType: 'Grid Item', title: 'A tee', parentBrand: {_type: 'reference', _ref: 'w2'}}
  docs['drafts.mine'] = {_id: 'drafts.mine', _type: 'page', title: 'Mine', slug: {current: 'mine'}, sections: []}
  const t = await mount(size, docs), {p, name} = t
  const press = (l) => (t.phone ? l.tap() : l.click())
  const names = () => p.locator('[data-page-list] [data-order-row]').allInnerTexts().then((x) => x.map((y) => y.trim()).join())
  const now = (id) => p.evaluate((i) => window.__docs[i] ?? null, id)
  /* Sanity tells everyone listening of a save; the stand-in is told to */
  const heard = async () => { await t.wait(150); await p.evaluate(() => (window.__subs ?? new Set()).forEach((o) => (typeof o === 'function' ? o : o.next)({}))); await t.wait(200) }
  const say = () => p.locator('[data-not-saved]').allInnerTexts().then((x) => x.join())
  await t.list()
  const first = await names()
  check(`${name}: only Work is put in order by hand`, first === 'One,Two,Three more', first)
  /* the third row over the first: a mouse at once, a finger once it has been held still */
  const row = async (i) => { const b = await p.locator('[data-page-list] [data-order-row]').nth(i).boundingBox(); return {x: b.x + 60, y: b.y + b.height / 2, h: b.height} }
  const drag = async (a, b, end = true) => {
    const from = await row(a), to = await row(b), y = to.y + (b < a ? -6 : 6)
    if (t.phone) {
      const finger = await fingerOn(t.ctx, p), touch = (type, yy) => finger(type, from.x, yy)
      await touch('touchStart', from.y); await t.wait(330)
      for (let k = 1; k <= 5; k++) await touch('touchMove', from.y + (y - from.y) * k / 5)
      const mid = await names(); await touch('touchEnd'); return mid
    }
    await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move(from.x, y, {steps: 5})
    if (!end) await p.keyboard.press('Escape')
    await p.mouse.up()
  }
  if (!t.phone) { await drag(2, 0, false); await t.wait(120); check(`${name}: Escape puts a row back where it was`, (await names()) === first && (await t.tx()) === 0) }
  await drag(2, 0); await t.wait(250)
  check(`${name}: a row dragged takes its new place, one save, and opens nothing`, (await names()) === 'Three more,One,Two' && (await t.tx()) === 1 && (await p.locator('[data-page-list]').count()) === 1, `${await names()} ${await t.tx()}`)
  check(`${name}: its draft and its published copy both have the place, and nothing else changed`, await p.evaluate(() => { const d = window.__docs; return d.w3.orderRank === d['drafts.w3'].orderRank && d.w3.orderRank < d.w1.orderRank && d.w3.title === 'Three' && !d['drafts.w1'] }))
  const arrows = (id) => p.locator(`[data-${id}]:visible`).last()
  await press(arrows('undo')); await heard()
  check(`${name}: Undo on the list puts it back`, (await names()) === first, await names())
  await press(arrows('redo')); await heard()
  check(`${name}: Redo moves it again`, (await names()) === 'Three more,One,Two', await names())
  if (!t.phone) {
    await p.locator('[data-page-entry="w3"]').focus(); await p.keyboard.press('Alt+ArrowDown'); await t.wait(250)
    check(`${name}: Alt and an arrow move a row too`, (await names()) === 'One,Three more,Two', await names())
  }
  /* the settings of a page: what is done to it as a whole */
  const settings = async (id) => { await t.openPage(id); await t.wait(150); if (!(await t.settingsOpen())) { await press(p.locator('[data-page-name], [data-phone-title]').first()); await t.wait(300) } }
  const has = () => p.evaluate(() => ['copy', 'off', 'delete'].filter((k) => document.querySelector(`[data-page-${k}]`)).join())
  await settings('about')
  check(`${name}: About is always there: not copied, taken off or deleted`, (await has()) === '', await has())
  await settings('mine')
  check(`${name}: a page not on the site has nothing to unpublish`, (await has()) === 'copy,delete', await has())
  await settings('w2')
  check(`${name}: a published case study has all three`, (await has()) === 'copy,off,delete', await has())
  check(`${name}: they fit on one line and can be pressed`, await p.locator('[data-whole-page] button').evaluateAll((bs) => new Set(bs.map((b) => b.getBoundingClientRect().top)).size === 1 && bs.every((b) => b.getBoundingClientRect().right <= innerWidth && b.getBoundingClientRect().height >= 40)))
  for (const k of ['off', 'delete']) {
    await press(p.locator(`[data-page-${k}]`)); await t.wait(250)
    check(`${name}: what a piece belongs to stays, and says why (${k})`, (await say()).includes('1 piece belongs to it') && !!(await now('w2')), await say())
  }
  await settings('w3')
  await press(p.locator('[data-page-off]')); await heard()
  check(`${name}: Unpublish keeps the page as its draft, still open`, !(await now('w3')) && (await now('drafts.w3'))?.title === 'Three more' && (await has()) === 'copy,delete', await has())
  await press(p.locator('[data-page-copy]')); await t.wait(400)
  const copy = await p.evaluate(() => Object.values(window.__docs).find((d) => d.title === 'Three more copy'))
  check(`${name}: Duplicate opens the copy, a draft with its own address, last in Work`, copy?._id.startsWith('drafts.') && copy.slug.current === 'three-copy' && copy.sections.length === 1 && copy.orderRank > (await now('w2')).orderRank && (await t.settingsOpen()) && (await p.locator('[data-field="title"]').inputValue()) === 'Three more copy', JSON.stringify(copy))
  const kept = await p.evaluate(() => JSON.stringify(Object.keys(window.__docs).sort()))
  await press(p.locator('[data-page-delete]')); await t.wait(400)
  check(`${name}: Delete takes it away and shows the list, asking nothing`, !(await now(copy._id)) && (await p.locator('[data-page-list]').isVisible()) && !(await names()).includes('copy'), await names())
  await press(arrows('undo')); await heard()
  check(`${name}: Undo brings it back whole`, (await names()).includes('Three more copy') && (await p.evaluate(() => JSON.stringify(Object.keys(window.__docs).sort()))) === kept && JSON.stringify((await now(copy._id)).sections) === JSON.stringify(copy.sections), await names())
  await p.keyboard.press('ControlOrMeta+Shift+z'); await heard()
  check(`${name}: and the keys take it away again`, !(await now(copy._id)), await names())
  await t.ctx.close()
}
/* Blog, Contact, Privacy and Image License: their words and parts as pieces, written with the first change */
for (const size of SIZES) {
  const docs = someDocs(), key = (slug) => Object.values(docs).find((d) => d.slug?.current === slug)?._id
  const [blog, contact, lic, priv] = ['blog', 'contact', 'image-license-info', 'privacy-policy'].map(key)
  const body = [blk('p1', 'Browsing asks nothing of you.'), {...blk('p2', 'What is kept'), style: 'h2'}, blk('p3', 'Server logs.'), {...blk('l1', 'one thing'), listItem: 'bullet', level: 1}, {...blk('l2', 'another'), listItem: 'bullet', level: 1}, blk('gap', '')]
  Object.assign(docs[priv], {heading: 'Privacy Policy', body})
  delete docs[contact]
  docs.bp1.publishedAt = '2024-01-01T00:00:00Z'
  const t = await mount(size, docs)
  const {p, name} = t
  const listed = await p.locator('[data-page-list] [data-page-entry]').evaluateAll((els) => els.map((e) => e.dataset.pageEntry))
  check(`${name}: ms-paint is not listed; home, blog, licence, privacy and Contact, which has no document, are`, !listed.includes('paint') && ['home', blog, 'page-contact', lic, priv].every((id) => listed.includes(id)), listed.join())
  const kinds = () => p.evaluate(() => [...document.querySelectorAll('[data-page] [data-row]')].map((e) => e.dataset.row).join())
  const draft = (id) => p.evaluate((i) => window.__docs[`drafts.${i}`] ?? null, id)
  for (const [id, want] of [[blog, 'page-words,blog-posts'], ['page-contact', 'page-words,contact-form'], [lic, 'page-words'], [priv, 'page-words']]) {
    await t.openPage(id); await t.wait(150)
    check(`${name}: ${id} opens on the canvas as its pieces`, (await kinds()) === want, await kinds())
  }
  check(`${name}: opening them writes nothing and leaves Pages for nothing`, (await t.tx()) === 0 && (await p.evaluate(() => (window.__intents ?? []).length)) === 0)
  check(`${name}: every paragraph of the policy is there`, (await p.locator('[data-page]').innerText()).includes('Server logs.'))
  const look = async () => { await t.wait(700); return p.evaluate(() => { const els = [...document.querySelector('iframe[data-site]').contentDocument.querySelectorAll('p, h2, h3, li')]; const at = (words) => { const e = els.find((x) => x.textContent.trim() === words), b = e.getBoundingClientRect(), c = e.ownerDocument.defaultView.getComputedStyle(e); return {top: b.top, bottom: b.bottom, left: b.left, disc: c.display + c.listStyleType, w: c.fontWeight} }; const [p1, p2, l1, l2] = ['Browsing asks nothing of you.', 'What is kept', 'one thing', 'another'].map(at); return {disc: l1.disc, close: Math.abs(l2.top - l1.bottom) < 1, inside: l1.left > p1.left, head: p2.w, blank: els.some((x) => !x.textContent.trim() && x.offsetHeight)} }) }
  const seen = await look()
  check(`${name}: a list has its dots and stands close, a heading in the words is bold, a blank line takes no room`, seen.disc === 'list-itemdisc' && seen.close && seen.inside && seen.head === '700' && !seen.blank, JSON.stringify(seen))
  /* the first change writes the pieces and takes the words out of their old field, in one patch */
  const word = p.locator('[data-row="page-words"] [data-para="p1"]').first()
  await word.scrollIntoViewIfNeeded(); await (t.phone ? word.tap() : word.click()); await t.wait(120)
  if (!(await p.locator('[contenteditable="true"]').count())) { await (t.phone ? word.tap() : word.click()); await t.wait(120) }
  await p.keyboard.press(END); await p.keyboard.type(' Really.'); await p.keyboard.press('Escape'); await t.wait(200)
  const d = await draft(priv)
  check(`${name}: words typed on Privacy are saved in its piece, the old field emptied, one patch`, (await t.tx()) === 1 && !!d && !('body' in d) && JSON.stringify(d.sections[0].body).includes('Really.') && d.sections[0].heading === 'Privacy Policy' && d.sections[0].body.length === 5 && d.sections[0].body.filter((x) => x.listItem === 'bullet').length === 2, JSON.stringify(d)?.slice(0, 300))
  /* Blog: the list of posts stays, and there is nothing to shuffle */
  await t.openPage(blog); await t.wait(200)
  check(`${name}: Blog shows its posts and no grids`, (await p.frameLocator('iframe[data-site]').locator('.post-card').count()) >= 1 && (await p.locator('[data-shuffle], [data-grid-choice]').count()) === 0)
  await t.tap('[data-row="blog-posts"] [data-item]'); await t.wait(100)
  check(`${name}: the list of posts cannot be taken off`, (await p.locator('[data-bar-remove]').count()) === 0)
  await p.keyboard.press('Delete'); await t.wait(100)
  check(`${name}: nor by the Delete key`, (await kinds()) === 'page-words,blog-posts' && (await draft(blog)) === null)
  /* Contact: its first change makes its document */
  await t.openPage('page-contact'); await t.wait(150)
  const head = p.locator('[data-row="page-words"] [data-para]').last()
  await (t.phone ? head.tap() : head.click()); await t.wait(120)
  if (!(await p.locator('[contenteditable="true"]').count())) { await (t.phone ? head.tap() : head.click()); await t.wait(120) }
  await p.keyboard.press(END); await p.keyboard.type(' Hello.'); await p.keyboard.press('Escape'); await t.wait(200)
  const c = await draft('page-contact')
  check(`${name}: typing on Contact makes its document, form and all`, c?._type === 'page' && c.slug?.current === 'contact' && c.title === 'Contact' && c.sections.map((x) => x._type).join() === 'textSection,contactFormSection', JSON.stringify(c)?.slice(0, 200))
  await t.tap('[data-publish]'); await t.wait(250)
  check(`${name}: and it can be published at its address`, (await p.evaluate(() => (window.__publishes ?? []).map((x) => x[0]).join())).includes('page-contact'), JSON.stringify(await p.evaluate(() => window.__publishes)))
  await t.ctx.close()
}
/* Video: its words stand above its pieces on the site, so Pages shows them as the first piece */
for (const size of SIZES) {
  const docs = someDocs()
  docs.vid = {_id: 'vid', _type: 'page', title: 'Video | Rumeau Design Co', slug: {current: 'video'}, heading: 'I made a film.', body: [blk('v1', 'Seen at a show.'), blk('v2', 'Cool.')], sections: [{_type: 'mediaRowSection', _key: 'films', items: [{_type: 'mediaVideo', _key: 'f1', url: 'https://youtu.be/abc'}]}]}
  const t = await mount(size, docs)
  const {p, name} = t
  await t.openPage('vid'); await t.wait(200)
  const kinds = () => p.evaluate(() => [...document.querySelectorAll('[data-page] [data-row]')].map((e) => e.dataset.row).join())
  check(`${name}: Video opens with its words above its pieces, and nothing written`, (await kinds()) === 'page-words,films' && (await p.locator('[data-page]').innerText()).includes('Seen at a show.') && (await p.locator('[data-page]').innerText()).includes('I made a film.') && (await t.tx()) === 0, `${await kinds()} ${await t.tx()}`)
  const word = p.locator('[data-row="page-words"] [data-para="v1"]').first()
  await word.scrollIntoViewIfNeeded(); await (t.phone ? word.tap() : word.click()); await t.wait(120)
  if (!(await p.locator('[contenteditable="true"]').count())) { await (t.phone ? word.tap() : word.click()); await t.wait(120) }
  await p.keyboard.press(END); await p.keyboard.type(' Twice.'); await p.keyboard.press('Escape'); await t.wait(200)
  const d = await p.evaluate(() => window.__docs['drafts.vid'] ?? null)
  check(`${name}: words typed on Video are saved in its piece, the old field emptied, one patch`, (await t.tx()) === 1 && !!d && !('body' in d) && JSON.stringify(d.sections[0].body).includes('Twice.') && d.sections[0].heading === 'I made a film.' && d.sections.map((x) => x._key).join() === 'page-words,films', JSON.stringify(d)?.slice(0, 300))
  await t.ctx.close()
}
/* a picture already uploaded, wherever Pages asks for one */
const ASSETS = [['old', 'red-kettle.jpg', '2024-01-01'], ['new', 'blue-poster.png', '2025-01-01'], ['mid', 'IMG_0042.jpg', '2024-06-01', 'A hand drawn pegasus'], ['sketch', 'sketch-one.jpg', '2025-02-01'], ['draftsketch', 'sketch-two.jpg', '2025-03-01']]
  .map(([n, originalFilename, at, altText]) => ({_id: `image-${n}-1200x800-jpg`, _type: 'sanity.imageAsset', _createdAt: `${at}T00:00:00Z`, originalFilename, ...(altText ? {altText} : {})}))
const ref = (n) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}-1200x800-jpg`}})
const pictureDocs = () => ({
  cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {current: 'chateau-seven'}, sections: [
    {_type: 'mediaRowSection', _key: 'r1', items: [{_type: 'mediaImage', _key: 'full', image: ref('old')}, {_type: 'mediaImage', _key: 'none'}]},
    {_type: 'mediaRowSection', _key: 'rv', items: [{_type: 'mediaVideo', _key: 'v1', url: 'https://youtu.be/abc'}]},
  ]},
  sk1: {_id: 'sk1', _type: 'caseStudy', pageType: 'Grid Item', category: 'Sketch', title: 'A sketch', thumbnail: ref('sketch')},
  'drafts.sk2': {_id: 'drafts.sk2', _type: 'caseStudy', pageType: 'Grid Item', category: 'Sketch', title: 'Another', thumbnail: ref('draftsketch')},
  bp1: {_id: 'bp1', _type: 'blogPost', title: 'Old Post', slug: {current: 'old-post'}, publishedAt: '2024-01-01T00:00:00Z', body: postBody},
})
/* a case study's pictures start with its project's pieces; the picture there now has its alt text beside it */
for (const size of SIZES) {
  const docs = {...pictureDocs(),
    tee: {_id: 'tee', _type: 'caseStudy', pageType: 'Grid Item', title: 'Kettle tee', thumbnail: ref('old'), parentBrand: {_type: 'reference', _ref: 'cs1'}},
    shot: {_id: 'shot', _type: 'caseStudy', pageType: 'Grid Item', title: 'Kettle tee back', mainImage: ref('mid'), parentBrand: {_type: 'reference', _ref: 'tee'}}}
  docs.sk1.parentBrand = {_type: 'reference', _ref: 'cs1'}
  const t = await mount(size, docs, structuredClone(ASSETS)), {p, name} = t
  const order = () => p.locator('[data-pictures] [data-picture], [data-pictures] [data-pieces-end]').evaluateAll((els) => els.map((e) => e.dataset.picture?.split('-')[1] ?? '/').join())
  const alt = () => p.locator('[data-alt-text]')
  const change = async () => { if (!(await p.locator('[data-change-image]:visible').count())) await t.tap('[data-row="r1"] [data-item="full"]'); await t.tap('[data-change-image]:visible'); await t.wait(150) }
  await t.openPage('cs1'); await change()
  check(`${name}: the project's pieces first, one belonging to its shirt too, never a sketch; then the rest`, /^(old,mid|mid,old),\/,new$/.test(await order()), await order())
  await p.locator('[data-pictures-search]').fill('tee back'); await t.wait()
  check(`${name}: a piece is found by its name`, (await order()) === 'mid', await order())
  await p.locator('[data-pictures-search]').fill('')
  check(`${name}: the picture there now has its alt text, empty`, (await alt().inputValue()) === '' && !(await alt().isDisabled()))
  const box = await alt().evaluate((e) => ({size: parseFloat(getComputedStyle(e).fontSize), right: e.getBoundingClientRect().right <= innerWidth - 8}))
  check(`${name}: at 16px, inside the panel`, box.size === 16 && box.right, JSON.stringify(box))
  await alt().fill('  A red kettle on a stove '); await p.locator('[data-pictures-search]').focus(); await t.wait(120)
  const words = () => p.evaluate(() => window.__assets.find((a) => a._id.includes('-old-')).altText ?? null)
  check(`${name}: left, it is written on the picture itself and not on the page`, (await words()) === 'A red kettle on a stove' && (await t.tx()) === 0, await words())
  await alt().fill('Half a thought'); await t.tap('[data-pictures-close]'); await t.wait(150)
  check(`${name}: closing with the cursor still in it keeps it too`, (await words()) === 'Half a thought', await words())
  await change()
  check(`${name}: and it is there the next time`, (await alt().inputValue()) === 'Half a thought')
  await alt().fill(''); await p.keyboard.press('Enter'); await t.wait(120)
  check(`${name}: emptied, it is gone`, (await words()) === null, await words())
  await p.evaluate(() => { window.__fail = true }); await alt().fill('Not kept'); await p.keyboard.press('Enter'); await t.wait(150)
  check(`${name}: what is not saved is said`, (await p.locator('[data-not-saved]').innerText()).includes('The alt text was not saved'))
  await p.evaluate(() => { window.__fail = false }); await t.tap('[data-pictures-close]')
  await t.ctx.close()
}
for (const size of SIZES) {
  const t = await mount(size, pictureDocs(), ASSETS)
  const {p, name} = t
  const panel = () => p.locator('[data-pictures]')
  const shown = () => p.locator('[data-pictures] [data-picture]').evaluateAll((els) => els.map((e) => e.dataset.picture.split('-')[1]).join())
  const items = (row) => p.evaluate((r) => window.__docs['drafts.cs1']?.sections.find((s) => s._key === r).items, row)
  const slot = () => p.locator('[data-row="r1"] [data-item="none"]')
  await t.openPage('cs1')
  /* the empty picture itself, not only its button */
  { const b = await slot().boundingBox(); if (t.phone) await p.touchscreen.tap(b.x + b.width - 60, b.y + 100); else await p.mouse.click(b.x + b.width - 20, b.y + b.height - 20); await t.wait(150) }
  check(`${name}: a click on an empty picture shows the uploaded pictures at once, writing nothing`, (await panel().count()) === 1 && (await t.tx()) === 0)
  const where = await panel().evaluate((e) => { const b = e.getBoundingClientRect(); const a = document.querySelector('[data-page-settings]').parentElement.getBoundingClientRect(); return {w: b.width, right: Math.round(a.right - b.right), top: Math.round(b.top - a.top), h: Math.round(a.height - b.height), aw: a.width} })
  check(`${name}: where Page settings is, and its size`, where.w === (t.phone ? 390 : 360) && where.right === 0 && where.top === 0 && where.h === 0, JSON.stringify(where))
  check(`${name}: a plus first, then newest first, and never a Sketch's picture (published or draft)`, (await p.locator('[data-pictures] button[data-picture-upload] ~ [data-picture]').count()) === 3 && (await shown()) === 'new,mid,old', await shown())
  check(`${name}: small versions only, loaded as they scroll into view`, await p.locator('[data-pictures] img').evaluateAll((els) => els.every((e) => /[?]w=240&/.test(e.src) && e.loading === 'lazy')))
  const box = await p.locator('[data-pictures-search]').evaluate((e) => ({tag: e.tagName, size: parseFloat(getComputedStyle(e).fontSize), h: e.getBoundingClientRect().height, ui: !!e.closest('[data-ui]')}))
  check(`${name}: one plain search box`, box.tag === 'INPUT' && box.size >= 16 && box.h >= 44 && !box.ui, JSON.stringify(box))
  await p.locator('[data-pictures-search]').fill('KETTLE'); await t.wait()
  const byName = await shown()
  await p.locator('[data-pictures-search]').fill('pegasus'); await t.wait()
  check(`${name}: it finds by file name and by alt text`, byName === 'old' && (await shown()) === 'mid', `${byName} ${await shown()}`)
  await p.locator('[data-pictures-search]').press('Backspace'); await t.wait()
  check(`${name}: Backspace in the search box removes nothing`, (await t.tx()) === 0)
  await p.locator('[data-pictures-search]').fill('')
  await t.tap(`[data-pictures] [data-picture="image-new-1200x800-jpg"]`)
  check(`${name}: picking one writes the reference in one patch and closes`, (await t.tx()) === 1 && (await items('r1'))[1].image.asset._ref === 'image-new-1200x800-jpg' && (await panel().count()) === 0 && (await p.evaluate(() => window.__uploads ?? [])).length === 0)
  if (t.phone) { await p.evaluate(() => { window.__keep = window.__route }); const b = await p.locator('[data-page]').boundingBox(); await p.touchscreen.tap(b.x + 6, b.y + 4); await t.wait() } // an empty tap drops the pick, and the tools are back
  await t.tap('[data-undo]')
  check(`${name}: Undo takes it back`, !(await items('r1'))[1]?.image, JSON.stringify(await items('r1')))
  /* Change image on a picture that has one; a dropped file still works */
  await p.evaluate(() => { window.__route = {}; window.__rerender() }); await t.wait(150)
  await t.openPage('cs1')
  await t.tap('[data-row="r1"] [data-item="full"]')
  check(`${name}: a click on a picture that has one only picks it`, (await panel().count()) === 0)
  let n = await t.tx()
  await t.tap('[data-change-image]')
  await t.tap('[data-pictures] [data-picture="image-mid-1200x800-jpg"]')
  check(`${name}: Change image shows the pictures; one patch`, (await t.tx()) === n + 1 && (await items('r1'))[0].image.asset._ref === 'image-mid-1200x800-jpg')
  n = await t.tx()
  await t.tap('[data-change-image]'); await t.tap('[data-pictures-close]')
  check(`${name}: Close writes nothing`, (await panel().count()) === 0 && (await t.tx()) === n)
  await t.tap('[data-change-image]')
  await p.setInputFiles('[data-pictures] [data-file]', {name: 'fresh.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('xx')}); await t.wait(150)
  check(`${name}: the plus square uploads, one patch`, (await t.tx()) === n + 1 && (await items('r1'))[0].image.asset._ref === 'image-new123-800x1000-jpg' && (await p.evaluate(() => window.__uploads.length)) === 1)
  n = await t.tx()
  await p.locator('[data-row="r1"] [data-item="full"]').evaluate((e) => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'dropped.jpg', {type: 'image/jpeg'})); e.dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: dt})) }); await t.wait(150)
  check(`${name}: a dropped file still uploads and is set`, (await t.tx()) === n + 1 && (await p.evaluate(() => window.__uploads.at(-1)[1])) === 'dropped.jpg')
  /* a video's poster */
  await p.evaluate(() => { window.__route = {}; window.__rerender() }); await t.wait(150)
  await t.openPage('cs1')
  await t.tap('[data-row="rv"] [data-item]')
  n = await t.tx()
  await t.tap('[data-video-poster]')
  await t.tap('[data-pictures] [data-picture="image-old-1200x800-jpg"]')
  check(`${name}: Change poster shows the pictures; one patch`, (await t.tx()) === n + 1 && (await items('rv'))[0].videoPoster.asset._ref === 'image-old-1200x800-jpg')
  /* a video's link is typed under it; what cannot play is said and not kept */
  const vid = async () => (await items('rv'))[0], link = p.locator('[data-block-fields] [data-field="video"]')
  if (!(await p.locator('[data-video-poster]:visible').count())) await t.tap('[data-row="rv"] [data-item]')
  await t.wait()
  check(`${name}: a picked video has its link under it`, (await link.count()) === 1)
  n = await t.tx(); const src0 = await vid()
  await link.fill('https://example.com/page'); await link.press('Enter'); await t.wait(150)
  check(`${name}: a link that is no video says so and changes nothing`, (await p.locator('[data-field-problem]').count()) === 1 && (await t.tx()) === n)
  await link.fill('vimeo.com/76979871'); await link.press('Enter'); await t.wait(150)
  check(`${name}: a Vimeo link is the video's, one patch`, (await vid()).url === 'https://vimeo.com/76979871' && !(await vid()).videoSrc && (await t.tx()) === n + 1, JSON.stringify(await vid()))
  await link.fill('https://video.example.com/v/clip.mp4'); await link.press('Enter'); await t.wait(150)
  check(`${name}: a file's link takes its place, and the poster stays`, (await vid()).videoSrc === 'https://video.example.com/v/clip.mp4' && !(await vid()).url && !!(await vid()).videoPoster, JSON.stringify(await vid()))
  await t.tap('[data-undo]:visible'); await t.tap('[data-undo]:visible'); await t.wait(150)
  check(`${name}: Undo gives the old one back`, JSON.stringify([(await vid()).url, (await vid()).videoSrc]) === JSON.stringify([src0.url, src0.videoSrc]))
  /* a post: Change image, and a new Image box */
  await t.openPage('bp1')
  const body = () => p.evaluate(() => (window.__docs['drafts.bp1'] ?? window.__docs.bp1).body)
  const cell = t.phone ? '[data-phone-post] [data-cell][data-kind="picture"]' : '[data-grid] [data-cell][data-kind="picture"]'
  await t.tap(cell)
  n = await t.tx()
  await t.tap('[data-change-image]')
  await t.tap('[data-pictures] [data-picture="image-mid-1200x800-jpg"]')
  check(`${name}: a post's Change image shows the pictures; one patch`, (await t.tx()) === n + 1 && (await p.evaluate(() => JSON.stringify(window.__docs['drafts.bp1']).includes('image-mid-1200x800-jpg'))))
  await p.evaluate(() => { window.__route = {}; window.__rerender() }); await t.wait(150)
  await t.openPage('bp1')
  const before = (await body()).length
  await t.tap('[data-add-zone]:not([data-plus-spot])'); await t.tap('[data-choose="image"]'); await t.wait(250)
  check(`${name}: a new Image on a post shows the pictures at once`, (await panel().count()) === 1 && (await body()).length === before + 1)
  await t.tap('[data-pictures-close]')
  n = await t.tx()
  await t.tap(t.phone ? '[data-phone-post] [data-cell] >> nth=-1' : `[data-grid] [data-cell][data-index="${await p.locator('[data-grid] [data-cell]').evaluateAll((els) => Math.max(...els.map((e) => Number(e.dataset.index))))}"]`)
  check(`${name}: and its empty box, clicked again, shows them`, (await panel().count()) === 1 && (await t.tx()) === n)
  await t.tap('[data-pictures] [data-picture="image-new-1200x800-jpg"]')
  check(`${name}: picking fills it, one patch`, (await t.tx()) === n + 1 && (await body()).at(-1).items[0].image?.asset._ref === 'image-new-1200x800-jpg', JSON.stringify((await body()).at(-1)))
  await t.tap('[data-change-image]')
  check(`${name}: and it offers Change image like any other picture`, (await panel().count()) === 1)
  await t.ctx.close()
}
/* Pages draws a page with the site's own files, in a frame: what is in it */
const site = (p) => p.frameLocator('iframe[data-site]')
/* Button and Embed: what they are made of is on the piece; on a page and on a post, on a computer and a phone */
for (const size of SIZES) {
  const t = await mount(size, {pg1: {_id: 'pg1', _type: 'page', title: 'About', slug: {current: 'about'}, sections: [{_type: 'textSection', _key: 'w', body: [blk('w1', word(30))]}]}, bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, body: postBody}})
  const {p, name} = t
  const last = (id, f) => p.evaluate(([id, f]) => (window.__docs[`drafts.${id}`] ?? window.__docs[id])[f].at(-1), [id, f])
  const field = (n) => p.locator(`[data-block-fields] [data-field="${n}"]`)
  const PLAYER = '<iframe style="border: 0; width: 100%; height: 42px;" src="https://bandcamp.com/EmbeddedPlayer/album=3930746620/size=small/" seamless></iframe>'
  await p.route(/bandcamp|youtube|ytimg/, (r) => r.fulfill({status: 200, contentType: 'text/html', body: ''}))
  for (const [id, f] of [['pg1', 'sections'], ['bp1', 'body']]) {
    const what = `${name}: ${f === 'body' ? 'a post' : 'a page'}:`
    await t.openPage(id)
    const place = async (kind) => {
      if (f === 'body') await t.tap('[data-add-zone]:not([data-plus-spot])')
      else if (t.phone) await t.tap('[data-plus-spot="end"]')
      else { const b = await p.locator('[data-row]').last().boundingBox(); await p.mouse.move(b.x + 200, b.y + b.height + 60); await t.wait(); await p.mouse.click(b.x + 200, b.y + b.height + 60); await t.wait() }
      await t.tap(`[data-choose="${kind}"]`); await t.wait(250)
    }
    /* the button and the player as the site draws them (with no link yet it draws none, and the tool's face stands for it) */
    const button = site(p).locator('.work-section--button .button')
    const players = site(p).locator(f === 'body' ? '.blog-article .embed iframe' : '.work-section--embed iframe')
    let n = await t.tx()
    await place('button')
    check(`${what} a new Button shows its words, link and look, the cursor in the words; one patch`, (await t.tx()) === n + 1 && (await field('label').count()) === 1 && (await field('link').count()) === 1 && (await p.locator('[data-look]').count()) === 2 && (await p.evaluate(() => document.activeElement?.dataset.field)) === 'label')
    check(`${what} its fields are on the screen, clear of the tools`, await p.evaluate(() => { const a = document.querySelector('[data-block-fields]').getBoundingClientRect(); const c = document.querySelector('[data-canvas]').getBoundingClientRect(); return a.top >= c.top && a.bottom <= c.bottom + 1 && a.left >= c.left && a.right <= c.right }))
    n = await t.tx()
    await p.keyboard.type('See the work'); await field('link').focus(); await t.wait(100)
    check(`${what} the words are on the button when the field is left; one patch`, (await t.tx()) === n + 1 && (await last(id, f)).label === 'See the work' && (await p.locator('[data-button-face]').innerText()) === 'See the work')
    await p.keyboard.type('contact'); await field('label').focus(); await t.wait(100)
    check(`${what} a link that goes nowhere says so`, (await p.locator('[data-field-problem]').count()) === 1)
    await field('link').fill('rumeaudesign.co/contact'); await field('link').press('Enter'); await t.wait(100)
    check(`${what} an address gets its https://`, (await last(id, f)).link === 'https://rumeaudesign.co/contact' && (await p.locator('[data-field-problem]').count()) === 0, JSON.stringify(await last(id, f)))
    await t.tap('[data-look="outline"]')
    { await t.wait(700); const [a, b] = await button.evaluate((e) => [e, e.closest('[data-cell], [data-k]')].map((x) => { const r = x.getBoundingClientRect(); return [r.right, r.bottom] }))
    /* Safari's engine on Linux has other letters, wider than the button is reckoned for; on a Mac it is held to it */
    if (engine === 'webkit' && process.platform === 'linux') console.log(`not tried in webkit on Linux: ${what} an outlined button is drawn whole`)
    else check(`${what} an outlined button is drawn whole`, a[1] <= b[1] + 0.6 && a[0] <= b[0] + 0.6, `button to ${a}, its box to ${b}`) }
    check(`${what} outlined`, (await last(id, f)).outline === true && (await last(id, f)).label === 'See the work')
    /* left by picking something else while typing: kept */
    await field('label').fill('Still here')
    const under = await p.evaluate(() => { const c = document.querySelector('[data-canvas]').getBoundingClientRect(); const e = document.elementFromPoint(c.left + 3, c.top + 200); const f = document.querySelector('[data-block-fields]')?.getBoundingClientRect(); return `under the finger: ${e?.tagName} ${e && [...e.attributes].map((a) => a.name).filter((n) => n.startsWith('data-')).join(' ')}; canvas top ${c.top | 0}; fields ${f && [f.left, f.top, f.right, f.bottom].map(Math.round)}` })
    await p.evaluate(() => { const say = (e) => { const x = e.target.closest?.('[data-block-fields], [data-cell], [data-piece], [data-page], [data-canvas]'); (window.__heard ||= []).push(`${e.type} ${e.clientX ?? ''},${e.clientY ?? ''} ${e.target.tagName} in ${x ? [...x.attributes].map((a) => a.name).find((n) => n.startsWith('data-')) : '-'} (${document.querySelectorAll('[data-block-fields]').length})`) }; window.__heard = []; for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'focusin', 'focusout']) window.addEventListener(type, say, true) })
    { const c = await p.locator('[data-canvas]').boundingBox(); if (t.phone) await p.touchscreen.tap(c.x + 3, c.y + 200); else await p.mouse.click(c.x + 6, c.y + 300) } await t.wait(150); await p.waitForSelector('[data-block-fields]', {state: 'detached', timeout: 5000}).catch(() => {}) /* the site draws the post again first */
    check(`${what} words typed when the piece is left are kept`, (await last(id, f)).label === 'Still here' && (await p.locator('[data-block-fields]').count()) === 0, `${under}; now ${await p.locator('[data-block-fields]').count()} fields; heard ${JSON.stringify(await p.evaluate(() => window.__heard))}`)
    /* a button low on the screen: its fields come up into view, not under the edge */
    { const low = await button.boundingBox(); await p.evaluate((y) => { const c = document.querySelector('[data-canvas]'); c.scrollTop -= Math.min(c.getBoundingClientRect().bottom, innerHeight - 160) - 60 - y }, low.y); await t.wait() }
    { const b = await button.boundingBox(); if (t.phone) await p.touchscreen.tap(b.x + 30, b.y + 20); else await p.mouse.click(b.x + 30, b.y + 20) } await t.wait(250)
    check(`${what} picked low on the screen, its fields are all in view`, await p.evaluate(() => { const a = document.querySelector('[data-block-fields]').getBoundingClientRect(); const c = document.querySelector('[data-canvas]').getBoundingClientRect(); const top = document.elementFromPoint(a.left + 4, a.bottom - 4); return a.top >= c.top && a.bottom <= c.bottom + 1 && !!top?.closest('[data-block-fields]') }))
    { const c = await p.locator('[data-canvas]').boundingBox(); if (t.phone) await p.touchscreen.tap(c.x + 3, c.y + 200); else await p.mouse.click(c.x + 6, c.y + 300) } await t.wait(150)
    n = await t.tx()
    await place('embed')
    check(`${what} a new Embed asks for its code`, (await t.tx()) === n + 1 && (await field('code').count()) === 1 && (await p.evaluate(() => document.activeElement?.dataset.field)) === 'code')
    n = await t.tx()
    await field('code').fill(PLAYER); await t.wait(200)
    check(`${what} pasted, the player shows at once; one patch`, (await t.tx()) === n + 1 && (await last(id, f)).code === PLAYER && (await players.count()) === 1)
    if (f === 'body' && t.phone) { /* taken off the pick: the last piece is tapped again below */ }
    { const c = await p.locator('[data-canvas]').boundingBox(); if (t.phone) await p.touchscreen.tap(c.x + 3, c.y + 200); else await p.mouse.click(c.x + 6, c.y + 300) } await t.wait(150)
    await place('embed'); await field('code').fill('https://evil.example/x'); await field('code').blur(); await t.wait(100)
    check(`${what} an embed from anywhere else says why`, /evil\.example/.test(await p.locator('[data-field-problem]').innerText()) && (await players.count()) === 1)
    await field('code').fill('<iframe width="560" height="315" src="https://www.youtube.com/embed/abcdefghijk?si=x"></iframe>'); await t.wait(250)
    { const v = await last(id, f); check(`${what} a YouTube paste becomes a Video`, v._type === 'mediaRowSection' && v.items[0]._type === 'mediaVideo' && v.items[0].url === 'https://www.youtube.com/watch?v=abcdefghijk', JSON.stringify(v)) }
    if (process.env.SHOTS) await p.screenshot({path: `${process.env.SHOTS}/be-${name}-${id}.png`})
  }
  await t.ctx.close()
}
/* the Contact form: one to a page, offered nowhere on a post, nothing to set; on a computer and a phone */
for (const size of SIZES) {
  const t = await mount(size, {pg1: {_id: 'pg1', _type: 'page', title: 'About', slug: {current: 'about'}, sections: [{_type: 'textSection', _key: 'w', body: [blk('w1', word(30))]}]}, bp1: {_id: 'bp1', _type: 'blogPost', title: 'Post', slug: {current: 'post'}, body: postBody}})
  const {p, name} = t
  const offered = async () => p.locator('[data-chooser] [data-choose="contact"]').count()
  const openPlus = async (post) => {
    if (post) await t.tap('[data-add-zone]:not([data-plus-spot])')
    else if (t.phone) await t.tap('[data-plus-spot="end"]')
    else { const b = await p.locator('[data-row]').last().boundingBox(); await p.mouse.move(b.x + 200, b.y + b.height + 60); await t.wait(); await p.mouse.click(b.x + 200, b.y + b.height + 60); await t.wait() }
  }
  await t.openPage('pg1')
  await openPlus()
  check(`${name}: a page with no form is offered one`, (await offered()) === 1)
  const n = await t.tx()
  await t.tap('[data-choose="contact"]'); await t.wait(250)
  const made = await p.evaluate(() => window.__docs['drafts.pg1'].sections)
  check(`${name}: choosing it adds one block, one patch`, (await t.tx()) === n + 1 && made.length === 2 && made[1]._type === 'contactFormSection', JSON.stringify(made))
  const face = p.locator('[data-item]').last()
  await t.wait(700)
  const drawn = await site(p).locator('.work-section--contact').evaluate((e) => ({words: e.textContent, over: Math.round(Math.max(...[...e.querySelectorAll('input, textarea, button, label')].filter((x) => x.offsetHeight).map((x) => x.getBoundingClientRect().bottom)) - e.closest('[data-k]').getBoundingClientRect().bottom), tall: Math.round(e.getBoundingClientRect().height)}))
  check(`${name}: it is drawn as the site draws it, the default labels, nothing cut off, its box as tall`, ['Welcome!', 'Full name', 'Email address', 'Company / organisation', 'Next'].every((w) => drawn.words.includes(w)) && drawn.over <= 0 && Math.abs((await face.evaluate((e) => e.offsetHeight)) - drawn.tall) <= 1, JSON.stringify(drawn))
  check(`${name}: its fields cannot be typed in or tabbed to here`, (await p.locator('iframe[data-site]').evaluate((f) => f.inert && getComputedStyle(f).pointerEvents === 'none')))
  if (process.env.SHOTS) { await face.evaluate((e) => e.scrollIntoView({block: 'center'})); await t.wait(); await p.screenshot({path: `${process.env.SHOTS}/form-${name}.png`}) }
  await face.evaluate((e) => e.scrollIntoView({block: 'center'})); await t.wait()
  { const b = await face.boundingBox(); if (t.phone) await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2) } await t.wait(250)
  check(`${name}: picked, it offers Remove and no Edit, and has no fields`, (await p.locator('[data-bar-remove]').count()) === 1 && (await p.locator('[data-bar-edit]').count()) === 0 && (await p.locator('[data-block-fields]').count()) === 0)
  if (process.env.SHOTS) await p.screenshot({path: `${process.env.SHOTS}/form-picked-${name}.png`})
  { const c = await p.locator('[data-canvas]').boundingBox(); if (t.phone) await p.touchscreen.tap(c.x + 3, c.y + 200); else await p.mouse.click(c.x + 6, c.y + 300) } await t.wait(150)
  await openPlus()
  check(`${name}: a page that has one is not offered another`, (await p.locator('[data-chooser]').count()) === 1 && (await offered()) === 0)
  await p.keyboard.press('Escape'); await t.wait()
  await t.openPage('bp1')
  await openPlus(true)
  check(`${name}: a post is not offered it`, (await p.locator('[data-chooser]').count()) === 1 && (await offered()) === 0)
  await t.ctx.close()
}
/* the form's words can be any length (Site tab): its box is as tall as they make it, and what is under it moves down */
for (const size of SIZES) {
  const t = await mount(size, {contactForm: {_id: 'contactForm', _type: 'contactForm', step1Copy: word(90)}, pg1: {_id: 'pg1', _type: 'page', title: 'Contact', slug: {current: 'hello'}, sections: [{_type: 'contactFormSection', _key: 'f'}, {_type: 'textSection', _key: 'w', body: [blk('w1', word(30))]}]}})
  const {p, name} = t
  await t.openPage('pg1'); await t.wait(400)
  await t.wait(700)
  const f = await p.evaluate(() => {
    const inner = document.querySelector('iframe[data-site]').contentDocument, e = inner.querySelector('.work-section--contact'), a = e.getBoundingClientRect()
    return {words: e.textContent.includes('word89'), over: Math.round(Math.max(...[...e.querySelectorAll('input, textarea, button, label, p')].filter((x) => x.offsetHeight).map((x) => x.getBoundingClientRect().bottom)) - a.bottom), gap: Math.round(inner.querySelector('[data-k="w"]').getBoundingClientRect().top - a.bottom)}
  })
  check(`${name}: a form with more words is drawn whole, the next piece under it`, f.words && f.over <= 0 && f.gap >= 0, JSON.stringify(f))
  await t.ctx.close()
}
/* Home on a phone: the words about him are set as the site sets them, so no word ends up on a line of its own */
{
  const t = await mount(SIZES[1], {home: {_id: 'home', _type: 'page', title: 'Home', slug: {current: 'home'}, sections: [{_type: 'homeTopSection', _key: 't', heading: 'A heading', text: "I'm a graphic designer with 7 years of experience growing E-Commerce startups and local businesses, either as solo freelancer or art director. I'm currently helping apparel brands and bands with sellable visual identity and brand design."}]}})
  const {p, name} = t
  await t.openPage('home'); await t.wait(600)
  const last = await p.evaluate(() => {
    const el = document.querySelector('[data-line="text"]'), r = document.createRange(), lines = new Map()
    const walk = document.createTreeWalker(el, 4); let n
    while ((n = walk.nextNode())) for (const m of n.data.matchAll(/[^ \u00a0]+/g)) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const top = Math.round(r.getClientRects()[0].top); lines.set(top, [...(lines.get(top) ?? []), m[0]]) }
    return [...lines.values()].at(-1)
  })
  check(`${name}: Home's words do not end on one word alone`, last.length > 1, JSON.stringify(last))
  await t.ctx.close()
}
/* About: opened as the blocks it becomes, written only by a change to them; a heading is typed in place */
for (const size of SIZES) {
  const about = {_id: 'pg2', _type: 'page', title: 'About', heading: 'Chris Rumeau', slug: {current: 'about'}, heroImage: asset('me', 1900, 1900), body: [blk('a1', word(40)), blk('a2', word(40))]}
  const t = await mount(size, {pg2: about})
  const {p, name} = t
  await t.openPage('pg2')
  const saved = () => p.evaluate(() => window.__docs['drafts.pg2'])
  check(`${name}: About shows its picture, words, work and buttons, and nothing is written`, (await p.locator('[data-row]').evaluateAll((els) => els.map((e) => e.dataset.row).join())) === 'about-picture,about-words,about-work,about-contact,about-portfolio' && (await t.tx()) === 0)
  check(`${name}: the work is under its heading`, (await p.locator('[data-work-face]').innerText()).includes('Recent work'))
  if (!t.phone) {
    const sides = await p.evaluate(() => ['about-picture', 'about-words'].map((k) => document.querySelector(`[data-item="${k === 'about-picture' ? 'about-picture-1' : k}"]`).getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right), Math.round(r.top)]))
    check(`${name}: the words are beside the picture`, sides[1][0] > sides[0][1] && sides[1][2] >= sides[0][2] && sides[1][2] - sides[0][2] < 24 /* down to their line (tops.ts) */, JSON.stringify(sides))
    const tops = () => p.locator('[data-row]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)).join())
    const before = await tops()
    await p.locator('[data-para="heading"]').dblclick(); await t.wait()
    await p.keyboard.press('ControlOrMeta+A'); await p.keyboard.type('Chris'); await p.keyboard.press('Escape'); await t.wait(200)
    const d = await saved()
    check(`${name}: typing in the heading writes the blocks and takes the words out of their old field, one patch`, (await t.tx()) === 1 && d.sections.find((x) => x._key === 'about-words').heading === 'Chris' && !('body' in d) && !('heroImage' in d) && !!d.layoutSpec, JSON.stringify(Object.keys(d)))
    check(`${name}: the published page is as it was`, await p.evaluate(() => 'body' in window.__docs.pg2 && !window.__docs.pg2.sections))
    check(`${name}: nothing on the page moved`, (await tops()) === before, `${before} ${await tops()}`)
    await t.tap('[data-undo]'); await t.wait(200)
    check(`${name}: Undo puts the heading back`, (await saved()).sections.find((x) => x._key === 'about-words').heading === 'Chris Rumeau')
    await p.locator('[data-item="about-work"]').click(); await t.wait(200)
    await p.locator('[data-field="heading"]').fill('Selected work'); await p.keyboard.press('Enter'); await t.wait(200)
    check(`${name}: the work's heading is typed under it`, (await saved()).sections.find((x) => x._key === 'about-work').heading === 'Selected work' && (await p.locator('[data-work-face]').innerText()).includes('Selected work'))
  }
  await t.ctx.close()
}
{
  const t = await mount(SIZES[0], {pg2: {_id: 'pg2', _type: 'page', title: 'About', heading: 'Chris Rumeau', slug: {current: 'about'}, body: [blk('a1', word(40))]}})
  await t.openPage('pg2')
  await t.p.evaluate(() => { const el = document.querySelector('[data-openid], [data-page-id="pg2"], [data-open="pg2"]'); el?.click() })
  await t.openPage('pg2'); await t.wait(250)
  const f = t.p.locator('[data-field="description"]')
  if (await f.isVisible()) { await f.fill('New'); await f.blur(); await t.wait(200) }
  const d = await t.p.evaluate(() => window.__docs['drafts.pg2'])
  check('a new description for About leaves the page as it is drawn now', d?.seoDescription === 'New' && Array.isArray(d.body) && !d.sections, JSON.stringify(d && Object.keys(d)))
  await t.ctx.close()
}
/* a post keeps its description under its own name: typed under a page's, the blog never read it */
{
  const t = await mount(SIZES[0], {bpd: {_id: 'bpd', _type: 'blogPost', title: 'Described', slug: {current: 'described'}, metaDescription: 'As it was', body: [blk('a1', word(40))]}})
  await t.openPage('bpd'); await t.openPage('bpd'); await t.wait(250)
  const f = t.p.locator('[data-field="description"]')
  check('Page settings shows a post the description it has', (await f.inputValue()) === 'As it was', await f.inputValue())
  await f.fill('For search'); await f.blur(); await t.wait(200)
  const d = await t.p.evaluate(() => window.__docs['drafts.bpd'])
  check('a post description is saved where the blog reads it', d?.metaDescription === 'For search' && !('seoDescription' in d), JSON.stringify(d && {m: d.metaDescription, s: d.seoDescription}))
  await t.ctx.close()
}
/* the top of a case study (CaseTop.tsx): drawn over its pieces, changed where it stands */
for (const size of SIZES) {
  const full = {_id: 'ct', _type: 'caseStudy', pageType: 'Case Study', title: 'Kettle', slug: {current: 'kettle'}, mainImage: asset('hero', 1600, 1200), clientLogo: asset('logo', 400, 200), summary: [blk('s1', 'First words'), blk('s2', 'Second words')], creditsText: [blk('c1', 'Type by Ann')], sections: [{_type: 'textSection', _key: 'w', body: [blk('w1', 'A piece')]}]}
  const t = await mount(size, {ct: full, cn: {_id: 'cn', _type: 'caseStudy', pageType: 'Case Study', title: '', sections: []}, pg: {_id: 'pg', _type: 'page', title: 'Plain', slug: {current: 'plain'}, sections: []}})
  const {p, name} = t, top = (k) => `[data-top-part="${k}"]`
  const saved = (id = 'ct') => p.evaluate((i) => window.__docs[`drafts.${i}`] ?? null, id)
  const type = async (part, words, all = true) => { await t.tap(top(part)); if (all) await p.keyboard.press('ControlOrMeta+A'); await p.keyboard.type(words) }
  const undo = async () => { await t.tap('[data-undo]'); await t.wait(150) }
  await t.openPage('pg')
  check(`${name}: a page has no case study top`, (await p.locator('[data-case-top]').count()) === 0)
  await t.openPage('ct')
  check(`${name}: a case study shows its top, and showing it writes nothing`, (await p.locator('[data-case-top]').innerText()).includes('Second words') && (await p.locator(top('headline')).innerText()) === 'Kettle' && (await p.locator('[data-client-logo]').count()) === 1 && (await saved()) === null)
  const [a, b] = await p.evaluate(() => [document.querySelector('[data-case-top]').getBoundingClientRect().bottom, document.querySelector('[data-page]').getBoundingClientRect().top])
  check(`${name}: the pieces begin where the top ends`, Math.abs(a - b) <= 1, `${a} ${b}`)

  await type('headline', 'How a kettle sold out'); await p.keyboard.press('Enter'); await t.wait(150)
  let d = await saved()
  check(`${name}: a headline typed on the page is the page's own, the name stays`, d?.headline === 'How a kettle sold out' && d.title === 'Kettle', JSON.stringify([d?.headline, d?.title]))
  await type('headline', 'Kettle'); await p.keyboard.press('Enter'); await t.wait(150)
  check(`${name}: the name typed again is no headline of its own`, !('headline' in (await saved())))
  await undo(); check(`${name}: Undo gives the headline back`, (await saved()).headline === 'How a kettle sold out')

  await t.tap(`${top('summary')} p`); await p.keyboard.press(END); await p.keyboard.type(' and more')
  check(`${name}: Bold, Italic and Link while the summary is typed`, (await p.locator('[data-bold]').isVisible()) && (await p.locator('[data-link]').first().isVisible()))
  await p.keyboard.press('Escape'); await t.wait(150)
  d = await saved()
  check(`${name}: the summary keeps what was typed, its other paragraph as it was`, d.summary.length === 2 && d.summary.some((x) => x.children[0].text.includes(' and more')) && d.summary.map((x) => x._key).join() === 's1,s2', JSON.stringify(d.summary.map((x) => x.children[0].text)))
  await type('credits', 'Type by Bea'); await p.keyboard.press('Escape'); await t.wait(150)
  check(`${name}: credits are typed there too`, (await saved()).creditsText[0].children[0].text === 'Type by Bea')
  await t.tap(top('stat')); await p.keyboard.type('Sold out in 2 days'); await p.keyboard.press('Enter'); await t.wait(150)
  check(`${name}: a result is typed into its empty spot`, (await saved()).resultStat === 'Sold out in 2 days')
  await type('stat', ''); await p.keyboard.press('Delete'); await p.keyboard.press('Enter'); await t.wait(150)
  check(`${name}: a result rubbed out is gone`, !('resultStat' in (await saved())), JSON.stringify((await saved()).resultStat))

  await t.tap(top('opening')); await t.tap('[data-opening-fit="whole"]'); await t.wait(120)
  check(`${name}: the opening picture is shown whole`, (await saved()).heroFit === 'whole' && (await p.locator('[data-opening-fit="whole"]').getAttribute('aria-pressed')) === 'true')
  await t.tap('[data-opening-video]'); await p.locator('[data-block-fields] input').fill('https://youtu.be/9u9BV9wW9Ik'); await p.keyboard.press('Enter'); await t.wait(150)
  check(`${name}: a link makes the opening a video, its picture kept`, (await saved()).heroVideo === 'https://youtu.be/9u9BV9wW9Ik' && !!(await saved()).mainImage)
  await t.tap('[data-video-playback="click"]'); await t.wait(100)
  check(`${name}: how the video starts`, (await saved()).heroVideoPlayback === 'click')
  await t.tap('[data-bar-remove]'); await t.wait(150)
  d = await saved()
  check(`${name}: the bin takes the video and the picture is there again`, !d.heroVideo && !!d.mainImage)
  await t.tap(top('logo')); await t.tap('[data-bar-remove]'); await t.wait(150)
  check(`${name}: the logo is taken off, and Undo brings it back`, !('clientLogo' in (await saved())))
  await undo(); check(`${name}: the logo is back`, !!(await saved()).clientLogo)

  await t.tap(top('opening')); await p.locator('[data-item="w"]').scrollIntoViewIfNeeded(); await t.tap('[data-item="w"]')
  check(`${name}: a piece picked, nothing at the top is`, (await p.locator('[data-top-part][data-on]').count()) === 0 && (await p.locator('[data-bar-remove]').count()) === 1)
  check(`${name}: nothing is wider than the page area`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))

  await t.openPage('cn'); if (await t.settingsOpen()) await t.tap('[data-settings-close]')
  await t.tap(top('headline')); await p.keyboard.type('Brand New Mug'); await p.keyboard.press('Enter'); await t.wait(150)
  d = await saved('cn')
  check(`${name}: a new case study takes its name and address from its headline`, d?.title === 'Brand New Mug' && d.slug?.current === 'brand-new-mug' && !d.headline, JSON.stringify([d?.title, d?.slug]))
  await t.ctx.close()
}
/* a case study's colour: set in Page settings with Client and Password, and drawn behind its page as the site draws it */
const colorDocs = (extra = {}) => ({
  cl: {_id: 'cl', _type: 'caseStudy', pageType: 'Case Study', title: 'Coloured', slug: {current: 'coloured'}, ...extra, sections: [
    {_type: 'textSection', _key: 'tx', heading: 'A head', body: [blk('p1', 'First words here')]},
    {_type: 'mediaRowSection', _key: 'r1', items: pics('r1', 2, 1200, 800)},
    {_type: 'mediaRowSection', _key: 'pl', panel: 'light', items: [{_type: 'mediaTextItem', _key: 'pli', body: [blk('l1', 'On light gray')]}]},
    {_type: 'mediaRowSection', _key: 'pd', panel: 'dark', items: [{_type: 'mediaTextItem', _key: 'pdi', body: [blk('d1', 'On black')]}]},
  ]},
  pg: {_id: 'pg', _type: 'page', title: 'About', slug: {current: 'about'}, ...extra, sections: [{_type: 'textSection', _key: 'tx', body: [blk('p1', 'First words here')]}]},
})
const WHITE = 'rgb(255, 255, 255)', INKS = 'rgb(26, 26, 26)', NAVYS = 'rgb(0, 40, 133)'
const css = (p, sel, prop) => p.locator(sel).first().evaluate((e, k) => getComputedStyle(e)[k], prop)
const WORDS = (k) => `[data-row="${k}"] [data-item] [data-words-lines]`
/* what the site's drawing has in block k: what its words stand on and their colour */
const siteCss = async (p, k, sel, prop) => { await p.waitForTimeout(500); return p.frameLocator('iframe[data-site]').locator(`[data-k="${k}"] ${sel}`).first().evaluate((e, prop) => getComputedStyle(e)[prop], prop) }
const boxOfText = async (p, k) => { await p.waitForTimeout(500); return p.frameLocator('iframe[data-site]').locator(`[data-k="${k}"] p`).first().evaluate((e) => {
  let on = e; const clear = 'rgba(0, 0, 0, 0)'
  while (on && getComputedStyle(on).backgroundColor === clear) on = on.parentElement
  const page = window.parent.document.querySelector('[data-page]')
  return `${on ? getComputedStyle(on).backgroundColor : window.parent.getComputedStyle(page).backgroundColor} ${getComputedStyle(e).color}`
}) }
for (const size of SIZES) {
  for (const [hex, bg, fg, mark] of [['#db1e32', 'rgb(219, 30, 50)', WHITE, WHITE], ['#333333', 'rgb(51, 51, 51)', WHITE, WHITE], ['#f2e9d8', 'rgb(242, 233, 216)', INKS, NAVYS]]) {
    const t = await mount(size, colorDocs({accentColor: hex})), {p, name} = t
    await t.openPage('cl'); await t.wait(250)
    check(`${name} ${hex}: a case study's page is drawn on its colour`, (await css(p, '[data-page]', 'backgroundColor')) === bg, await css(p, '[data-page]', 'backgroundColor'))
    check(`${name} ${hex}: words on the page are readable on it, heading too`, (await boxOfText(p, 'tx')) === `${bg} ${fg}` && (await siteCss(p, 'tx', 'h1, h2', 'color')) === fg, await boxOfText(p, 'tx'))
    check(`${name} ${hex}: words in a panel keep their own colours`, (await boxOfText(p, 'pl')) === `rgb(244, 244, 244) ${INKS}` && (await boxOfText(p, 'pd')) === `${INKS} ${WHITE}`, `${await boxOfText(p, 'pl')} | ${await boxOfText(p, 'pd')}`)
    check(`${name} ${hex}: the grid's lines show on it, solid`, (await css(p, '[data-grid-column]', 'backgroundColor')) === mark, await css(p, '[data-grid-column]', 'backgroundColor'))
    const base = await css(p, '[data-baseline]', 'backgroundImage')
    check(`${name} ${hex}: the lines drawn while a piece moves stand on it`, base.includes(bg) && base.includes(mark) && (bg === WHITE || !base.includes(WHITE + ' 0px')), base)
    await t.tap('[data-row="r1"] [data-item]')
    check(`${name} ${hex}: the outline of what is picked shows on it`, (await css(p, '[data-pick]', 'borderTopColor')) === mark, await css(p, '[data-pick]', 'borderTopColor'))
    if (!t.phone) check(`${name} ${hex}: the plus beside a row shows on it`, (await css(p, '[data-add-to-row] [data-plus] span', 'backgroundColor')) === mark)
    await t.ctx.close()
  }
  /* no colour, and a page that is no case study: nothing changes */
  for (const [what, id, extra] of [['a case study with no colour', 'cl', {}], ['a page', 'pg', {accentColor: '#db1e32'}], ['a colour that is none', 'cl', {accentColor: 'reddish'}]]) {
    const t = await mount(size, colorDocs(extra)), {p, name} = t
    await t.openPage(id); await t.wait(250)
    const got = [await css(p, '[data-page]', 'backgroundColor'), await boxOfText(p, 'tx'), await css(p, '[data-grid-column]', 'backgroundColor'), await css(p, '[data-baseline]', 'backgroundImage'), await p.locator('[data-page] [style*="--mark"]').count()]
    check(`${name}: ${what} is drawn on white as before`, got[0] === WHITE && got[1] === `${WHITE} ${INKS}` && got[2] === 'rgb(143, 165, 230)' && got[3].includes(`${WHITE} 0px`) && got[3].includes('rgb(195, 205, 232)') && got[4] === 0, JSON.stringify(got))
    await t.ctx.close()
  }
  /* Client, Color and Password */
  const t = await mount(size, colorDocs()), {p, name} = t
  const f = (n) => p.locator(`[data-page-settings] [data-field="${n}"]`)
  const d = () => p.evaluate(() => window.__docs['drafts.cl'] ?? null)
  const openSettings = async () => { if (!(await t.settingsOpen())) { await t.tap('[data-page-name], [data-phone-title]'); await t.wait(250) } }
  await t.openPage('pg'); await openSettings()
  check(`${name}: a page has no Client, Color or Password`, (await f('client').count()) + (await f('color').count()) + (await f('color-pick').count()) + (await f('password').count()) === 0)
  await t.openPage('cl'); await openSettings()
  check(`${name}: a case study has them after Category, and how it sits in the portfolio before it`, (await p.locator('[data-page-settings] [data-field]').evaluateAll((es) => es.map((e) => e.dataset.field).join())) === 'title,address,description,tileTreatment,category,client,color-pick,color,password')
  if (!(await f('client').count())) { await t.ctx.close(); continue }
  const swatch = await f('color-pick').boundingBox()
  check(`${name}: the swatch is a 40px square`, swatch.width === 40 && swatch.height === 40 && (await f('color-pick').getAttribute('type')) === 'color' && (await f('password').getAttribute('type')) !== 'password', JSON.stringify(swatch))
  for (const [n, key, v] of [['client', 'client', 'DumpStat'], ['password', 'accessPassword', 'open sesame']]) {
    let n0 = await t.tx()
    await f(n).fill(v); const early = (await t.tx()) - n0; await f(n).blur(); await t.wait(200)
    check(`${name}: ${n} is saved on leaving it, one write`, early === 0 && (await t.tx()) === n0 + 1 && (await d())?.[key] === v, JSON.stringify([early, await t.tx() - n0]))
    await f(n).fill(''); await f(n).blur(); await t.wait(200)
    check(`${name}: an emptied ${n} takes the field away`, !(key in (await d())) && (await t.tx()) === n0 + 2)
  }
  let n0 = await t.tx()
  await f('color').fill('db1e32'); await f('color').blur(); await t.wait(200)
  check(`${name}: a colour typed without # is saved with it, one write`, (await d()).accentColor === '#db1e32' && (await t.tx()) === n0 + 1 && (await f('color').inputValue()) === '#db1e32' && (await f('color-pick').inputValue()) === '#db1e32')
  check(`${name}: and the page behind takes it`, (await css(p, '[data-page]', 'backgroundColor')) === 'rgb(219, 30, 50)')
  for (const wrong of ['#db1e3', 'red', '#db1e32ff']) {
    await f('color').fill(wrong); await f('color').blur(); await t.wait(150)
    check(`${name}: ${wrong} is not saved, and the box is outlined`, (await d()).accentColor === '#db1e32' && (await t.tx()) === n0 + 1 && (await css(p, '[data-field="color"]', 'borderTopColor')) === 'rgb(163, 21, 21)' && (await f('color').getAttribute('aria-invalid')) === 'true')
  }
  await f('color').fill('#abc'); await f('color').blur(); await t.wait(200)
  check(`${name}: a short colour is saved, and the outline goes`, (await d()).accentColor === '#abc' && (await f('color-pick').inputValue()) === '#aabbcc' && (await f('color').getAttribute('aria-invalid')) === null)
  /* the computer's picker: every move says input, closing it says change */
  const pick = (type, v) => f('color-pick').evaluate((e, [type, v]) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event(type, {bubbles: true})) }, [type, v])
  n0 = await t.tx()
  await pick('input', '#111111'); await pick('input', '#222222'); await pick('input', '#336699'); await t.wait(150)
  check(`${name}: moving in the picker writes nothing`, (await t.tx()) === n0 && (await f('color').inputValue()) === '#336699')
  await pick('change', '#336699'); await t.wait(200)
  check(`${name}: closing it writes once`, (await t.tx()) === n0 + 1 && (await d()).accentColor === '#336699')
  await f('color').fill(''); await f('color').blur(); await t.wait(200)
  check(`${name}: an emptied colour takes the field away, and the page is white`, !('accentColor' in (await d())) && (await css(p, '[data-page]', 'backgroundColor')) === WHITE)
  await f('client').fill('Kept'); await f('client').press('Enter'); await t.wait(300)
  check(`${name}: Enter in Client saves it and goes on to the page`, (await d()).client === 'Kept' && !(await t.settingsOpen()))
  await p.locator('[data-undo]').first().click(); await t.wait(250)
  check(`${name}: Undo takes it back, and the box follows`, !('client' in (await d())) && (await f('client').inputValue()) === '')
  await p.locator('[data-redo]').first().click(); await t.wait(250)
  check(`${name}: Redo brings it again`, (await d()).client === 'Kept' && (await f('client').inputValue()) === 'Kept')
  await p.evaluate(() => { Object.assign(window.__docs['drafts.cl'], {client: 'Theirs', accentColor: '#00ff00', accessPassword: 'other'}); window.__subs.forEach((s) => s.next({})) }); await t.wait(300)
  check(`${name}: the boxes follow a change made elsewhere`, (await f('client').inputValue()) === 'Theirs' && (await f('color').inputValue()) === '#00ff00' && (await f('color-pick').inputValue()) === '#00ff00' && (await f('password').inputValue()) === 'other')
  /* left with the cursor still in a box */
  await openSettings(); await f('password').fill('left behind')
  await p.evaluate(() => { window.__route = {docId: 'pg'}; window.__rerender() }); await t.wait(400)
  check(`${name}: a page left with the cursor in a box keeps what is in it`, (await d()).accessPassword === 'left behind', (await d()).accessPassword)
  await t.ctx.close()
}
/* a phone (part 4): 390x844, a finger. Phone is the page as a phone sees it; Computer the computer page at that width. */
{
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 2})
  const phone = await ctx.newPage()
  phone.on('pageerror', (e) => errors.push(String(e)))
  phone.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
  await phone.route(/cdn\.sanity\.io/, stubPicture)
  await blank(phone, '<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:844px"></div>')
  await phone.evaluate((s) => { window.__docs = {cs1: {_id: 'cs1', _type: 'caseStudy', pageType: 'Case Study', title: 'Chateau Seven', slug: {current: 'chateau-seven'}, sections: s}}; window.__route = {} }, sectionsFixture())
  await phone.evaluate(() => { window.__docs.pg1 = {_id: 'pg1', _type: 'page', title: 'About', slug: {current: 'about'}, sections: []} })
  await phone.evaluate((b) => { window.__docs.bp1 = {_id: 'bp1', _type: 'blogPost', title: 'Old Post', slug: {current: 'old-post'}, body: b} }, postBody)
  await phone.addScriptTag({content: bundle})
  await phone.waitForSelector('[data-page-entry]')
  const pframe = () => phone.evaluate(atRest)
  const psettle = async (ms = 60) => { await pframe(); await phone.waitForTimeout(ms); await pframe() }
  const pbox = async (loc) => { const b = await loc.first().boundingBox(); if (!b) throw new Error('no box for ' + loc); return b }
  const ptx = () => phone.evaluate(() => (window.__tx ?? []).length)
  const pdraft = () => phone.evaluate(() => window.__docs['drafts.cs1'] ?? null)
  const psecs = async () => ((await pdraft())?.sections ?? []).map((x) => x._key).join()
  const touch = await fingerOn(ctx, phone)
  /* outside Chromium the finger is made of the events the tool hears, and the page itself does not scroll by it */
  const scrolls = (name, ok, detail) => (engine === 'chromium' ? check(name, ok, detail) : console.log(`not tried in ${engine}: ${name}`))
  const finger = async (from, to, steps = 10, spend = [2, 812], hold = 0) => {
    await touch('touchStart', from[0], from[1])
    if (hold) await phone.waitForTimeout(hold)
    for (let i = 1; i <= steps; i++) await touch('touchMove', from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps)
    await touch('touchEnd')
    /* the first tap after a scripted gesture is taken as stopping a fling, and makes no click: spend it on nothing */
    await phone.waitForTimeout(100)
    if (engine !== 'chromium') return
    await phone.touchscreen.tap(...spend)
    await phone.waitForTimeout(100)
  }
  const item = (rowKey, n = 0) => phone.locator(`[data-row="${rowKey}"] [data-item]`).nth(n)
  const picksNow = () => phone.locator('[data-item][data-picked]').count()
  const scrollTop = () => phone.evaluate(() => document.querySelector('[data-canvas]').scrollTop)
  const toTop = async () => { await phone.locator('[data-canvas]').evaluate((e) => { e.scrollTop = 0 }); await toPieces(phone) }

  check('phone: the list first, no canvas', (await phone.locator('[data-page]').count()) === 0)
  await phone.locator('[data-page-entry="cs1"]').tap()
  await phone.waitForSelector('[data-page]')
  check('phone: a tap on a page opens it, as a phone sees it; nothing written', (await phone.locator('[data-canvas][data-phone="phone"]').count()) === 1 && (await ptx()) === 0)
  check('phone: no old stack, no Move up or Move down', (await phone.locator('[data-phone-stack], [data-move-up], [data-move-down]').count()) === 0)
  check('phone: the page is the site\'s phone page - one column 358 wide', Math.round((await pbox(item('r1', 0))).width) === 358, String((await pbox(item('r1', 0))).width))
  check('phone: nothing makes the tool wider than the phone, the settings waiting beside it included', await phone.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
  check('phone: a strip scrolls sideways (3 pictures run past the screen)', await phone.locator('[data-strip="r3"]').evaluate((e) => e.scrollWidth > e.clientWidth))

  /* the bar at the top is always the same; in Phone view with nothing picked there is no bar at the bottom */
  const labels = (sel) => phone.locator(sel).evaluateAll((bs) => bs.filter((b) => b.offsetParent).map((b) => b.getAttribute('aria-label') || b.innerText.trim()).join())
  check('phone: the top bar is Pages, the name, Undo, Redo, then the other view and Publish', (await labels('[data-phone-top] button')) === 'Pages,Chateau Seven,Undo,Redo,Computer,Publish', await labels('[data-phone-top] button'))
  /* the same place as in Rooms (test-rooms-phone-room.mjs) */
  check('phone: Undo stands where Rooms has it', Math.round((await phone.locator('[data-phone-top] [data-undo]').boundingBox()).x) === 130, String((await phone.locator('[data-phone-top] [data-undo]').boundingBox()).x))
  check('phone: nothing picked in Phone view, no bar at the bottom and no deals', !(await phone.locator('[data-phone-tools]').isVisible()) && (await phone.locator('[data-deals], [data-shuffle]').count()) === 0)
  /* whole on screen, big enough for a finger, on top of everything, and none over another */
  const reachable = (sel) => phone.locator(sel).evaluateAll((all) => { const bs = all.filter((b) => b.offsetParent); return bs.length > 0 && bs.every((b) => { const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.left >= 0 && r.right <= document.documentElement.clientWidth && r.top >= 0 && r.bottom <= 844 && r.width >= 44 && r.height >= 44 && (hit === b || b.contains(hit)) }) })
  check('phone: every button in the top bar is whole, in reach and at least 44px', await reachable('[data-phone-top] button'))
  await phone.locator('[data-view="computer"]').tap(); await psettle(150)
  check('phone: in Computer view the tools are Shuffle, Gerstner, Six, Times, Tufte, Free', (await labels('[data-tools-row] button')) === 'Shuffle,Gerstner,Six,Times,Tufte,Free', await labels('[data-tools-row] button'))
  check('phone: every tool is whole, in reach and at least 44px, with nothing to swipe', (await reachable('[data-tools-row] button')) && (await phone.locator('[data-tools-row]').evaluate((e) => e.scrollWidth <= e.clientWidth)))
  await phone.locator('[data-view="phone"]').tap(); await psettle(150)

  /* picking: a tap picks one, a tap on another picks that one instead, a tap on a picked one drops it, an empty tap drops it */
  await item('r1', 0).tap(); await psettle(80)
  check('phone: a tap picks', (await picksNow()) === 1)
  const picture = 'Change image,Caption,Heading,Opens a case study,Row shape,Normal width,Edge to edge,Panel None,Panel Light,Panel Dark,Remove'
  check('phone: a picked picture has its own bar: its image, its width, its panel, Remove', (await labels('[data-picked-actions] button')) === picture && !(await phone.locator('[data-tools-row]').isVisible()), await labels('[data-picked-actions] button'))
  check('phone: every one is whole, in reach and at least 44px, with nothing to swipe', (await reachable('[data-picked-actions] button')) && (await phone.locator('[data-picked-actions]').evaluate((e) => e.scrollWidth <= e.clientWidth)))
  await item('r1', 1).tap(); await psettle(80)
  check('phone: a tap on another picks that one and no other', (await picksNow()) === 1 && (await item('r1', 1).getAttribute('data-picked')) !== null)
  check('phone: with all it offers', (await labels('[data-picked-actions] button')) === picture)
  await item('r1', 1).tap(); await psettle(80)
  check('phone: a tap on a picked piece lets go of it', (await picksNow()) === 0)
  await item('r1', 1).tap(); await psettle(80)
  await phone.touchscreen.tap(8, 700); await psettle(80)
  check('phone: a tap on empty page drops the pick, and its bar goes', (await picksNow()) === 0 && !(await phone.locator('[data-phone-tools]').isVisible()))
  check('phone: picking wrote nothing', (await ptx()) === 0)

  /* an unpicked piece lets the page scroll */
  const t0 = await scrollTop()
  const b0 = await pbox(item('r1', 0))
  await finger([b0.x + 100, b0.y + 300], [b0.x + 100, b0.y + 60])
  scrolls('phone: a finger on a piece that is not picked scrolls the page', (await scrollTop()) > t0 + 100 && (await ptx()) === 0 && (await picksNow()) === 0, `${t0} -> ${await scrollTop()}`)
  await toTop()

  /* a picked one lets it scroll too: a swipe never moves a piece */
  await item('r1', 0).tap(); await psettle(80)
  { const t1 = await scrollTop(), b = await pbox(item('r1', 0)), was = await psecs()
    await finger([b.x + 100, b.y + 300], [b.x + 100, b.y + 60])
    scrolls('phone: a swipe over a picked piece scrolls the page, and moves nothing', (await scrollTop()) > t1 + 100 && (await ptx()) === 0 && (await psecs()) === was, `${t1} -> ${await scrollTop()} tx=${await ptx()}`) }
  await toTop()
  /* held and let go, it is picked, and nothing else */
  if (await picksNow()) { await phone.touchscreen.tap(8, 700); await psettle(80) }
  { const b = await pbox(item('r1', 0)); await touch('touchStart', b.x + 100, b.y + 100); await phone.waitForTimeout(400); await touch('touchEnd'); await psettle(120)
    check('phone: a finger held on a piece picks it; letting go writes nothing', (await item('r1', 0).getAttribute('data-picked')) !== null && (await ptx()) === 0)
    for (let i = 0; i < 2; i++) { await phone.touchscreen.tap(8, 700); await psettle(80) } }

  /* a piece held and dragged: one patch, a new order */
  await item('tx', 0).tap(); await psettle(60)
  if (await phone.locator('[contenteditable="true"]').count()) { await phone.locator('[data-keyboard-down]').tap(); await psettle(80) }
  check('phone: with the keyboard away the words are still picked', (await picksNow()) === 1 && (await phone.locator('[contenteditable="true"]').count()) === 0)
  const tb = await pbox(item('tx', 0))
  const target = await pbox(phone.locator('[data-row="r1"]'))
  await finger([tb.x + tb.width / 2, tb.y + 12], [tb.x + tb.width / 2, target.y + target.height - 40], 10, [2, 812], 400)
  const order = await psecs()
  check('phone: a picked piece drags, and writes one patch', (await ptx()) === 1 && order !== 'tx,r1,r3,r4,st' && order.split(',').length === 5, `${order} tx=${await ptx()}`)

  /* the pluses */
  await toTop()
  check('phone: pluses between rows, beside a row with room, and at the end', (await phone.locator('[data-plus-spot="gap"]').count()) >= 3 && (await phone.locator('[data-plus-spot="end"]').count()) === 1 && (await phone.locator('[data-plus-spot="row"]').count()) >= 1)
  const plusBox = await pbox(phone.locator('[data-plus-spot="gap"]'))
  check('phone: a plus is at least 44px to tap', plusBox.height >= 44 && plusBox.width >= 44, `${plusBox.width}x${plusBox.height}`)
  const before = await ptx()
  await phone.locator('[data-plus-spot="end"]').scrollIntoViewIfNeeded()
  await phone.locator('[data-plus-spot="end"]').tap(); await psettle(120)
  check('phone: a plus opens the chooser (Image, Text, the other blocks, no Cancel)', (await phone.locator('[data-chooser] [data-choose="image"]').count()) === 1 && (await phone.locator('[data-chooser] [data-choose="text"]').count()) === 1 && (await phone.locator('[data-chooser] [data-choose="mosaic"]').count()) === 1 && !/Cancel/.test(await phone.locator('[data-chooser]').innerText()))
  const chooserBox = await pbox(phone.locator('[data-chooser]'))
  const canvasBox = await pbox(phone.locator('[data-canvas]'))
  const spotBox = await pbox(phone.locator('[data-plus-open]'))
  check('phone: it is eight drawings across the bottom of the screen, and the plus shows above it', (await labels('[data-chooser] button')) === 'Media,Text,Button,Embed,Contact form,Mosaic,Gather,Work' && (await phone.locator('[data-chooser] button svg').count()) === 8 && (await reachable('[data-chooser] button')) && chooserBox.width === 390 && chooserBox.y >= canvasBox.y && spotBox.y + spotBox.height <= chooserBox.y, JSON.stringify({chooserBox, canvasBox, spotBox}))
  await phone.locator('[data-choose="image"]').tap(); await psettle(150)
  check('phone: choosing Image places a row, one patch', (await ptx()) === before + 1 && (await psecs()).split(',').length === 6)
  check('phone: and shows the pictures at once', (await phone.locator('[data-pictures]').count()) === 1)
  await phone.locator('[data-pictures-close]').tap(); await psettle(100)
  await toTop()
  const countsBefore = await phone.evaluate(() => window.__docs['drafts.cs1'].sections.map((x) => (x.items ?? []).length).join())
  await phone.locator('[data-plus-spot="row"]').first().scrollIntoViewIfNeeded()
  await phone.locator('[data-plus-spot="row"]').first().tap(); await psettle(150)
  check('phone: the plus beside a row asks picture or words', (await labels('[data-chooser] button')) === 'Media,Text')
  await phone.locator('[data-choose="image"]').tap(); await psettle(150); await phone.locator('[data-pictures-close]').tap(); await psettle(100)
  const countsAfter = await phone.evaluate(() => window.__docs['drafts.cs1'].sections.map((x) => (x.items ?? []).length).join())
  check('phone: Add to the row puts one more in a row with room, one patch', countsAfter !== countsBefore && (await ptx()) === before + 2, `${countsBefore} -> ${countsAfter}`)

  /* typing: one tap on words, the cursor where the finger was */
  await toTop()
  const wordsAt = await phone.evaluate(() => { const els = [...document.querySelectorAll('[data-kind="text"][data-item] [data-para][data-plain="true"]')]; const r = els[0].getBoundingClientRect(); return [r.x + 20, r.y + 8] })
  await phone.touchscreen.tap(wordsAt[0] + 60, wordsAt[1]); await psettle(150)
  check('phone: the cursor is where the finger was', await phone.evaluate(() => { const s = getSelection(); return s.anchorOffset > 0 && s.anchorOffset < s.anchorNode.textContent.length }))
  check('phone: typing has its buttons, keyboard away and Remove among them, in reach', (await labels('[data-picked-actions] button')) === 'Bold,Italic,Heading,Smaller heading,Bulleted list,Numbered list,Quote,Link,Close the keyboard,Remove' && (await reachable('[data-picked-actions] button')), await labels('[data-picked-actions] button'))
  check('phone: one tap on words types in them', (await phone.locator('[contenteditable="true"]').count()) === 1 && (await phone.evaluate(() => document.activeElement?.isContentEditable === true)))
  const cbox = await pbox(phone.locator('[contenteditable="true"]'))
  check('phone: the line being typed is on the screen', cbox.y >= 56 && cbox.y + cbox.height <= 844, JSON.stringify(cbox))
  /* the keyboard takes the bottom 336px, as iOS reports it: the bar stands on it, the line is above the bar */
  await phone.evaluate(() => { Object.defineProperty(window.visualViewport, 'height', {configurable: true, get: () => 508}); window.visualViewport.dispatchEvent(new Event('resize')) }); await psettle(500)
  { const bar = await pbox(phone.locator('[data-phone-tools]')); const line = await phone.evaluate(() => { const r = getSelection().getRangeAt(0).getBoundingClientRect(); return {y: r.y, height: r.height} })
    check('phone: with the keyboard up the bar stands on it, and what is typed shows above the bar', Math.abs(bar.y + bar.height - 508) <= 1 && line.y >= 56 && line.y + line.height <= bar.y, JSON.stringify({bar, line})) }
  await phone.evaluate(() => { delete window.visualViewport.height }); await psettle()
  const t1 = await ptx()
  await phone.keyboard.type(' more'); await phone.evaluate(() => document.activeElement.blur()); await psettle(150)
  check('phone: typing is one patch', (await ptx()) === t1 + 1)

  /* Computer / Phone writes nothing */
  const w0 = await ptx()
  await phone.locator('[data-view="computer"]').tap(); await psettle(150)
  check('phone: Computer draws the computer page at the phone\'s width', (await phone.locator('[data-canvas][data-phone="wide"]').count()) === 1 && Math.round((await pbox(phone.locator('[data-page-wrap]'))).width) <= 390)
  await phone.locator('[data-zoom-in]').tap(); await psettle(150)
  check('phone: Zoom in shows it at full size, scrolled sideways', await phone.locator('[data-canvas]').evaluate((e) => e.scrollWidth > e.clientWidth))
  await phone.locator('[data-zoom-in]').tap(); await phone.locator('[data-view="phone"]').tap(); await psettle(150)
  check('phone: switching Computer and Phone writes nothing', (await ptx()) === w0)

  /* Page settings: plain inputs */
  { const lines = await phone.locator('[data-phone-title] [data-name-words]').evaluate((e) => { const was = e.textContent; e.textContent = 'Hug a Mug - Tarot Taurus Tee and a longer name still'; const b = e.closest('[data-phone-top]').getBoundingClientRect(), r = e.getBoundingClientRect(), n = r.height / parseFloat(getComputedStyle(e).lineHeight); e.textContent = was; return [n, r.top >= b.top, r.bottom <= b.bottom] })
    check('phone: a long name takes two lines, inside the bar', Math.round(lines[0]) === 2 && lines[1] && lines[2], JSON.stringify(lines)) }
  await phone.locator('[data-phone-title]').tap(); await psettle(300)
  const plain = await phone.evaluate(() => { const el = document.querySelector('[data-phone-settings]'); return {inputs: el.querySelectorAll('input').length, area: el.querySelectorAll('textarea').length, ui: el.querySelectorAll('[data-ui]').length, w: Math.round(el.getBoundingClientRect().width)} })
  check('phone: Page settings is full width; its boxes are plain <input>s (Title, Address, Client, Color and its swatch, Password), Description a plain <textarea>', plain.inputs === 6 && plain.area === 1 && plain.ui === 0 && plain.w === 390, JSON.stringify(plain))
  await phone.locator('[data-settings-close]').tap(); await psettle(150)

  /* the list: Pages opens it, a tap on a page opens it and closes the list */
  await phone.locator('[data-back]').tap(); await psettle(100)
  check('phone: Pages opens the page list full screen', (await phone.locator('[data-phone-list] [data-page-entry]').count()) >= 2)
  /* Sanity's own menu is at layer 100, before the tool in the page: the list used to be drawn over it, and the menu looked blank */
  check("phone: Sanity's menu opens over the page list", await phone.evaluate(() => { const m = document.createElement('div'); m.style.cssText = 'position:fixed;inset:0;z-index:100'; document.body.prepend(m); const top = document.elementFromPoint(100, 300) === m; m.remove(); return top }))
  await phone.locator('[data-phone-list] [data-page-entry="pg1"]').tap(); await psettle(200)
  check('phone: a tap on a page opens it and closes the list', (await phone.locator('[data-phone-list]').count()) === 0 && (await phone.locator('[data-phone-title]').innerText()).trim() === 'About')

  /* a post: its boxes stacked, a tap picks, Remove in the row */
  await phone.evaluate(() => { window.__route = {docId: 'bp1'}; window.__rerender() }); await psettle(500)
  const pt0 = await ptx()
  check('phone: a post is its boxes stacked, as a phone sees them, nothing written', (await phone.locator('[data-phone-post] [data-cell]').count()) >= 4 && (await ptx()) === pt0)
  await phone.locator('[data-phone-post] [data-cell][data-kind="picture"]').first().tap(); await psettle(100)
  check('phone: on a post a tap picks and the actions take the row', (await phone.locator('[data-phone-post] [data-pick]').count()) === 1 && (await phone.locator('[data-picked-actions] [data-bar-remove]').count()) === 1)
  await phone.locator('[data-picked-actions] [data-bar-remove]').tap(); await psettle(200)
  check('phone: Remove on a post is one patch', (await ptx()) === pt0 + 1)
  /* a post on a phone: the order, the plus between, widths, and Shuffle turning to Computer */
  {
  const S = await import(specFile)
  await phone.evaluate((b) => { window.__docs.bp3 = {_id: 'bp3', _type: 'blogPost', title: 'Third', slug: {current: 'third'}, body: b}; window.__route = {docId: 'bp3'}; window.__rerender() }, postBody); await psettle(500)
  const post = () => phone.evaluate(() => window.__docs['drafts.bp3'] ?? window.__docs.bp3)
  const order = async () => (await post()).body.map((b) => b._key).join()
  const cellOf = (key) => phone.locator(`[data-phone-post] [data-cell]:has(p[data-key="${key}"])`)
  const pic = (n) => phone.locator('[data-phone-post] [data-cell][data-kind="picture"]').nth(n)
  const lineUp = async () => phone.evaluate(() => [...document.querySelectorAll('[data-phone-post] [data-cell]')].map((e) => e.querySelector('p[data-key]')?.dataset.key ?? 'pic').join())
  let k0 = await ptx()
  await phone.locator('[data-view="computer"]').tap(); await psettle(200)
  await phone.locator('[data-shuffle]').tap(); await psettle(400)
  check('phone: Shuffle on a post is in Computer view, where it shows; one patch', (await phone.locator('[data-canvas]').getAttribute('data-phone')) === 'wide' && (await ptx()) === k0 + 1)
  /* a box's width, by its side */
  const wide0 = S.parseLayout((await post()).layoutSpec).boxes
  await phone.locator('[data-grid] [data-cell]:has(p)').first().tap({position: {x: 60, y: 20}}); await psettle(120)
  check('phone: on Computer a picked box has its two sides to hold', (await phone.locator('[data-handle]').count()) === 2)
  { k0 = await ptx(); const h = await pbox(phone.locator('[data-handle="right"]')); const y = Math.max(h.y, 80) + 30; await finger([h.x + 14, y], [h.x - 56, y], 10, [388, 812]); await psettle(200)
    const now = S.parseLayout((await post()).layoutSpec).boxes
    check('phone: a side dragged changes how wide the box is; one patch', (await ptx()) === k0 + 1 && now.filter((b, i) => b.w !== wide0[i].w).length === 1, JSON.stringify([await ptx() - k0])) }
  await phone.locator('[data-grid] [data-selected]').first().tap({position: {x: 40, y: 20}}); await psettle(120)
  check('phone: a picked box taps off again', (await phone.locator('[data-grid] [data-selected]').count()) === 0)
  await phone.locator('[data-view="phone"]').tap(); await psettle(300)
  check('phone: Phone shows the post in the order it is written', (await lineUp()) === 'h1,pic,b2,pic,b3,pic,b4', await lineUp())
  /* an unpicked piece lets the page scroll */
  k0 = await ptx()
  await toTop(); { const b = await pbox(cellOf('b1')); await finger([b.x + 100, 600], [b.x + 100, 300], 10, [3, 400]); await psettle(200) }
  scrolls('phone: a post scrolls under the finger when nothing is picked', (await scrollTop()) > 50 && (await ptx()) === k0)
  /* a picture up, into the words above it */
  await pic(0).scrollIntoViewIfNeeded(); await pic(0).tap(); await psettle(120)
  const specBefore = (await post()).layoutSpec
  const boxesBefore = S.parseLayout(specBefore)
  { const b = await pbox(pic(0)); const to = await pbox(phone.locator('p[data-key="b1"]')); const sx = b.x + 80, sy = b.y + 60
    await touch('touchStart', sx, sy); await phone.waitForTimeout(400); for (let i = 1; i <= 8; i++) await touch('touchMove', sx, sy + ((Math.max(to.y - 14, 70) - sy) * i) / 8); await psettle(60)
    const l = phone.locator('[data-drop-line]')
    check('phone: while it is dragged a line shows where it would land', (await l.count()) === 1)
    if (process.env.SHOTS) await phone.screenshot({path: `${process.env.SHOTS}/lift.png`})
    await touch('touchEnd'); await phone.waitForTimeout(100); await phone.touchscreen.tap(3, 400); await psettle(250) }
  check('phone: a picture dragged up lands between two paragraphs, in the post itself; one patch', (await order()) === 'h1,ia,b1,b2,ib,b3,ic,b4' && (await ptx()) === k0 + 1, await order())
  { const l = S.parseLayout((await post()).layoutSpec); const id = (k) => l.boxes.find((b) => b.id === l.pins[k])
    check('phone: the computer layout follows: cut words keep their column, every box its own name, nothing over another', id('h1').id !== id('b1').id && id('b1').id === id('b2').id && id('h1').x === id('b2').x && new Set(l.boxes.map((b) => b.id)).size === l.boxes.length && l.boxes.every((a, i) => l.boxes.every((b, j) => j <= i || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)) && boxesBefore.latticeId === l.latticeId, JSON.stringify(l.boxes)) }
  check('phone: and Phone shows the new order', (await lineUp()) === 'h1,pic,b1,pic,b3,pic,b4', await lineUp())
  check('phone: Undo is there', await phone.locator('[data-undo]').isVisible())
  await phone.locator('[data-undo]').tap(); await psettle(250)
  check('phone: Undo puts the order and the layout back', (await order()) === 'h1,b1,ia,b2,ib,b3,ic,b4' && (await post()).layoutSpec === specBefore)
  /* back on its own place: nothing */
  await pic(0).scrollIntoViewIfNeeded(); await pic(0).tap(); await psettle(120)
  k0 = await ptx()
  { const b = await pbox(pic(0)); await finger([b.x + 80, b.y + 60], [b.x + 80, b.y + 85], 10, [3, 400], 400); await psettle(150) }
  check('phone: a piece let go over its own place writes nothing', (await ptx()) === k0)
  if (await phone.locator('[data-phone-post] [data-pick]').count()) { await pic(0).tap(); await psettle(100) }
  /* the plus between two pieces */
  const gaps = phone.locator('[data-phone-post] [data-plus-spot="gap"]')
  check('phone: a plus between every two pieces of a post, a finger tall', (await gaps.count()) === 6 && (await gaps.evaluateAll((l) => l.every((e) => e.getBoundingClientRect().height >= 44))))
  k0 = await ptx()
  await gaps.nth(1).scrollIntoViewIfNeeded(); await gaps.nth(1).tap(); await psettle(120); await phone.locator('[data-choose="image"]').tap(); await psettle(300)
  { const b = (await post()).body; const at = b.findIndex((x) => x._key === 'ia')
    check('phone: Image goes where the plus was, the pictures show; one patch', b.length === 9 && b[at + 1]._type === 'mediaRowSection' && b[at + 2]._key === 'b2' && (await phone.locator('[data-pictures]').count()) === 1 && (await ptx()) === k0 + 1, await order()) }
  await phone.locator('[data-pictures-close]').tap(); await psettle(150)
  await gaps.nth(1).tap(); await psettle(120); await phone.locator('[data-choose="text"]').tap(); await psettle(400)
  check('phone: Text goes where the plus was, with the cursor in it', (await phone.locator('[data-phone-post] [data-typing]').count()) === 1)
  await phone.keyboard.type('Between two pictures'); await phone.evaluate(() => document.activeElement.blur()); await psettle(300)
  { const b = (await post()).body; const at = b.findIndex((x) => x._key === 'ia'); check('phone: what is typed is in the post, in its place', b[at + 1].children?.[0].text === 'Between two pictures' && b[at + 2]._type === 'mediaRowSection' && (await phone.locator(`p[data-key="${b[at + 1]._key}"]`).innerText()) === 'Between two pictures', await order()) }
  /* next to words: the new paragraph shows while it is typed in, and goes with those words */
  await gaps.first().scrollIntoViewIfNeeded(); await gaps.first().tap(); await psettle(120); await phone.locator('[data-choose="text"]').tap(); await psettle(400)
  check('phone: a new paragraph beside words shows with them', (await phone.locator('[data-cell]:has([data-para="b1"]) [data-typing]').count()) === 1)
  await phone.keyboard.type('After the words'); await phone.evaluate(() => document.activeElement.blur()); await psettle(300)
  check('phone: and stays there', /^h1,b1,[^,]+,ia/.test(await order()) && (await phone.locator('[data-cell]:has(p[data-key="b1"]) p').last().innerText()) === 'After the words', JSON.stringify([await order(), await phone.locator('[data-cell]:has(p[data-key="b1"]) p').allInnerTexts(), (await post()).body[2].children]))
  /* a post never shuffled keeps having no layout */
  await phone.evaluate((b) => { window.__docs.bp4 = {_id: 'bp4', _type: 'blogPost', title: 'Fourth', slug: {current: 'fourth'}, body: b}; window.__route = {docId: 'bp4'}; window.__rerender() }, postBody); await psettle(500)
  await pic(0).scrollIntoViewIfNeeded(); await pic(0).tap(); await psettle(120)
  { const b = await pbox(pic(0)); await finger([b.x + 80, b.y + 60], [b.x + 80, b.y + b.height + 300], 10, [3, 400], 400); await psettle(250) }
  { const d = await phone.evaluate(() => window.__docs['drafts.bp4']); check('phone: dragged on a post with no layout, only the order changes', !!d && !d.layoutSpec && d.body.map((b) => b._key).join() !== 'h1,b1,ia,b2,ib,b3,ic,b4' && d.body.length === 8, d && d.body.map((b) => b._key).join()) }
  }
  /* Home on a phone */
  await phone.evaluate(() => {
    const cs = (id, title) => ({_id: id, _type: 'caseStudy', pageType: 'Case Study', title, slug: {current: id}, mainImage: {_type: 'image', asset: {_type: 'reference', _ref: `image-${id}-800x600-jpg`}}})
    window.__docs = {hm: {_id: 'hm', _type: 'page', title: 'Home', slug: {current: 'home'}, sections: []}, set: {_id: 'set', _type: 'siteSettings', tagline: 'The headline', bioText: 'The bio', finalCtaHeading: 'The end:'}, chat: cs('chat', 'Chateau Seven'), mug: cs('mug', 'Hug a Mug')}
    window.__route = {docId: 'hm'}; window.__rerender()
  }); await psettle(500)
  const home = () => phone.evaluate(() => window.__docs['drafts.hm']?.sections)
  const headline = phone.locator('[data-home-face="homeTopSection"] [data-line="heading"]')
  const ends = async () => { await phone.keyboard.press('Enter'); await psettle(150) }
  await headline.tap(); await psettle(120); await phone.keyboard.press('ControlOrMeta+a'); await phone.keyboard.press('Backspace')
  check('phone: an emptied headline still has its width', (await headline.boundingBox()).width > 150)
  await phone.evaluate(() => { window.__l = []; for (const k of ['pointerdown', 'pointerup', 'pointercancel', 'touchend', 'click', 'focusin', 'focusout', 'scroll']) window.addEventListener(k, (e) => window.__l.push(k + ':' + (e.target?.dataset?.line ?? e.target?.tagName ?? 'page') + (e.target?.isContentEditable ? '*' : '')), true) })
  await ends(); const emptied = (await headline.boundingBox()).height; await headline.tap(); await psettle(120)
  check('phone: an emptied headline keeps its height under the finger', (await headline.boundingBox()).height >= emptied - 1, `${emptied} ${(await headline.boundingBox()).height}`)
  if (engine === 'webkit' && !(await phone.evaluate(() => document.activeElement?.isContentEditable))) { console.log('note: in webkit a second tap was needed, so soon after the last'); await psettle(500); await headline.tap(); await psettle(120) }
  const under = await headline.evaluate((e) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `${[r.x, r.y, r.width, r.height].map(Math.round)} under it ${h?.outerHTML.slice(0, 90)}` })
  const focused = await phone.evaluate(() => document.activeElement?.tagName + (document.activeElement?.isContentEditable ? ' typed in' : '')); await phone.keyboard.type('Typed again'); await ends()
  check('phone: an emptied headline can be typed again', (await home())?.[0].heading === 'Typed again', JSON.stringify([(await home())?.[0].heading, await headline.innerText(), focused, under, (await phone.evaluate(() => window.__l)).join(' ')]))
  await phone.evaluate(() => { window.__fail = true }); await headline.tap(); await psettle(120); await phone.keyboard.press(END); await phone.keyboard.type(' x'); await ends()
  check('phone: a change that is not saved is said', (await phone.locator('[data-not-saved]').count()) === 1)
  await phone.evaluate(() => { window.__fail = false }); await phone.waitForTimeout(3300)
  check('phone: and is written when it can be', (await home())[0].heading === 'Typed again x' && (await phone.locator('[data-not-saved]').count()) === 0)
  const row = phone.locator('[data-home-face="homeRowSection"]'); await row.scrollIntoViewIfNeeded(); await row.tap(); await psettle(300); await phone.locator('[data-work-choose="mug"]').tap(); await psettle(100)
  check('phone: the row is chosen by pictures', (await home())[1].projects[0]._ref === 'mug')
  await phone.evaluate(() => { const s = document.querySelector('[data-canvas]'); s.scrollTop += document.querySelector('[data-home-face="homeWorkSection"]').getBoundingClientRect().top - 60 }); await psettle(100); await phone.touchscreen.tap(200, 300); await psettle(500)
  check('phone: what the field begins with is chosen on the screen, not under it', await phone.locator('[data-work-picker]').evaluate((e) => e.getBoundingClientRect().bottom <= document.querySelector('[data-canvas]').getBoundingClientRect().bottom + 1))
  /* the projects open under the finger: the tap that opens them does not choose one */
  { const kept = JSON.stringify(await home()); let opened = 0
    for (const y of [420, 500, 580, 640]) {
      await phone.evaluate(() => { window.__route = {}; window.__rerender() }); await psettle(100)
      await phone.evaluate(() => { window.__route = {docId: 'hm'}; window.__rerender() }); await psettle(400)
      await phone.evaluate((y) => { const s = document.querySelector('[data-canvas]'); s.scrollTop += document.querySelector('[data-home-face="homeRowSection"]').getBoundingClientRect().top - y + 40 }, y); await psettle(80)
      await phone.touchscreen.tap(120, y); await psettle(300); opened += await phone.locator('[data-work-picker]').count()
    }
    check('phone: the tap that opens the projects does not choose one', opened > 0 && JSON.stringify(await home()) === kept, String(opened)) }
  await ctx.close()
}
/* A Shuffle thumbnail is an arrangement only: taken later, it leaves today's words and pictures as they are */
{
  await page.evaluate((s) => { window.__docs.cs9 = {_id: 'cs9', _type: 'caseStudy', pageType: 'Case Study', title: 'Later', slug: {_type: 'slug', current: 'later'}, sections: s}; delete window.__docs['drafts.cs9']; window.__route = {docId: 'cs9'}; window.__rerender() },
    [{_type: 'textSection', _key: 'tx', body: [blk('t1', 'First words')]}, {_type: 'mediaRowSection', _key: 'r1', items: pics('r1', 2)}, {_type: 'mediaRowSection', _key: 'r3', items: pics('r3', 3)}])
  await settle(300)
  const doc = () => page.evaluate(() => window.__docs['drafts.cs9'])
  const rowsNow = async () => (await doc()).sections.map((x) => (x.items ? x.items.map((i) => i._key).join('+') : x._key))
  const items = async () => (await doc()).sections.flatMap((x) => (x.items ? x.items.map((i) => i._key) : [x._key])).sort().join()
  const words = async () => (await doc()).sections.find((x) => x._key === 'tx').body[0].children.map((c) => c.text).join('')
  const boxed = async () => { const d = await doc(), l = JSON.parse(d.layoutSpec); return d.sections.every((x) => l.boxes.some((b) => b.id === l.pins[x._key])) && l.boxes.length === d.sections.length && l.boxes.every((a, i) => l.boxes.every((b, j) => i === j || !(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))) }
  await page.locator('[data-shuffle]').click(); await settle(250) // the first thumbnail: every row whole
  await page.locator('[data-item="r3i0"]').click(); await settle()
  await page.locator('[data-shuffle]').click(); await settle(250) // the second: a picture taken out of its row
  const split = await rowsNow()
  check('thumbnails: Shuffle took the picked picture into a row of its own', split.includes('r3i0') && split.includes('r3i1+r3i2'), split.join(' '))
  await page.mouse.click(5, 4000); await settle()
  await page.locator('[data-para="t1"]').click(); await settle(150)
  await page.keyboard.press(END); await page.keyboard.type(' and new ones'); await settle(150)
  await page.mouse.click(5, 4000); await settle(250)
  await page.locator('[data-item="r3i1"]').click(); await settle(); await page.keyboard.press('Delete'); await settle(250)
  await page.locator('[data-item="r1i0"]').click(); await settle(); await page.locator('[data-add-to-row="r1:end"]').click(); await settle(); await page.locator('[data-choose="image"]').click(); await settle(250)
  await page.locator('[data-pictures-close]').click(); await page.mouse.click(5, 4000); await settle(150)
  const had = await items(), typed = await words()
  const added = (await doc()).sections.find((x) => x._key === 'r1').items[2]._key
  check('thumbnails: since then words typed, a picture removed and one added', typed === 'First words and new ones' && !had.includes('r3i1') && had.includes(added))
  const t = await tx()
  await page.locator('[data-deal="0"]').click(); await settle(250)
  check('the first thumbnail: the words typed since stay', (await words()) === typed, await words())
  check('nothing added since is lost, nothing removed comes back', (await items()) === had, `${await items()} / ${had}`)
  check('and its arrangement is back: the picture is in its row again', (await rowsNow()).join(' ') === `tx r1i0+r1i1+${added} r3i0+r3i2`, (await rowsNow()).join(' '))
  check('every row has its box, nothing overlapping, in one change', (await boxed()) && (await tx()) === t + 1)
  await page.locator('[data-deal="1"]').click(); await settle(250)
  check('the second thumbnail splits it out again, with today\'s words and pictures', (await words()) === typed && (await items()) === had && (await rowsNow()).join(' ') === `tx r1i0+r1i1+${added} r3i2 r3i0` && (await boxed()), (await rowsNow()).join(' '))
}
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300))
await browser.close()
done()
