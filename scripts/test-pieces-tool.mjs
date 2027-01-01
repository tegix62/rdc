/*
  The Pieces tool (studio/tools/PiecesTool.tsx), mounted in a browser with a stand-in Sanity that keeps an in-memory
  dataset, runs the tool's own queries (groq-js) and counts every transaction. What is on each wall, adding, the panel,
  alt text, Undo, Publish; on a computer and a phone.
  Usage: node scripts/test-pieces-tool.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {buildPagesTool} from './lib/pages-tool.mjs'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const bundle = await buildPagesTool(root, 'pieces-tool', {file: 'PiecesTool', tool: 'piecesTool'})
const SIZES = [{name: 'computer', viewport: {width: 1440, height: 900}}, {name: 'phone', viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}]

const ref = (id) => ({_type: 'reference', _ref: id})
const pic = (n) => ({_type: 'image', asset: ref(`image-${n}-800x1000-jpg`)})
const piece = (id, day, more = {}) => ({_id: id, _type: 'caseStudy', pageType: 'Grid Item', title: id, slug: {_type: 'slug', current: id}, thumbnail: pic(id), _createdAt: `2025-01-${day}T00:00:00Z`, ...more})
const study = (id, title, more = {}) => ({_id: id, _type: 'caseStudy', pageType: 'Case Study', title, slug: {current: id}, _createdAt: '2024-01-01T00:00:00Z', ...more})
const docs = () => Object.fromEntries([
  study('mug', 'Hug a Mug'), study('dump', 'Dumpstat'),
  piece('shirt', '10', {title: 'Skull shirt', category: 'Merch & Apparel', parentBrand: ref('dump')}),
  piece('back', '09', {title: 'Shirt back', category: 'Merch & Apparel', parentBrand: ref('shirt')}),
  piece('cup', '08', {title: 'Cafe cup', category: 'Brand Identity', assetType: 'Packaging', parentBrand: ref('mug'), thumbnail: {}, mainImage: pic('cup')}),
  piece('loose', '07', {title: 'Loose print'}),
  piece('clip', '06', {title: 'A clip', thumbnail: undefined, heroVideo: 'https://youtu.be/SB6vDhZRaxo'}),
  /* two that hang off each other: the chain ends */
  piece('loopa', '05', {title: 'Loop a', parentBrand: ref('loopb')}), piece('loopb', '04', {title: 'Loop b', parentBrand: ref('loopa')}),
  piece('scan', '03', {title: 'Mug scan', category: 'Sketch', slug: undefined, parentBrand: ref('mug')}),
  {...piece('cup', '08', {title: 'Cafe cup, new', category: 'Brand Identity', assetType: 'Packaging', parentBrand: ref('mug'), mainImage: pic('cup')}), _id: 'drafts.cup', thumbnail: {}},
  {...piece('fresh', '02', {title: 'Fresh mark'}), _id: 'drafts.fresh'},
  {_id: 'about', _type: 'page', title: 'About', sections: [{_key: 's', image: pic('hero')}]},
  {_id: 'post', _type: 'blogPost', title: 'A post', sections: [{_key: 's', image: pic('hero')}]},
].map((d) => [d._id, JSON.parse(JSON.stringify(d))]))
const assets = () => ['shirt', 'back', 'cup', 'loose', 'loopa', 'loopb', 'scan', 'fresh', 'hero', 'unused'].map((n) => ({_id: `image-${n}-800x1000-jpg`, _type: 'sanity.imageAsset', originalFilename: `${n}_picture.jpg`, ...(n === 'shirt' ? {altText: 'A black shirt'} : {})}))
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const file = (name, mimeType = 'image/png') => ({name, mimeType, buffer: PNG})

const browser = await chromium.launch()
const errors = []
async function mount({name, ...size}) {
  const ctx = await browser.newContext(size)
  const p = await ctx.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`))
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`) })
  await p.route(/cdn\.sanity\.io/, (r) => r.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="10"><rect width="8" height="10" fill="#8fa5e6"/></svg>'}))
  await p.route('https://tool.test/', (r) => r.fulfill({status: 200, contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><div id=app style="height:${size.viewport.height}px"></div>`}))
  await p.goto('https://tool.test/')
  await p.evaluate(([d, a]) => { window.__docs = d; window.__assets = a; window.__groq = true; window.__stamp = true }, [docs(), assets()])
  await p.addScriptTag({content: bundle})
  await p.waitForSelector('[data-cell]')
  const phone = !!size.hasTouch
  const wait = (ms = 100) => p.waitForTimeout(ms)
  const press = async (sel) => { const l = p.locator(sel).first(); if (phone) await l.tap(); else await l.click(); await wait() }
  const cells = () => p.locator('[data-wall] [data-cell]').evaluateAll((els) => els.map((e) => e.dataset.cell).join())
  const view = (v) => press(`[data-view="${v}"]`)
  const get = (id) => p.evaluate((i) => window.__docs[i] ?? null, id)
  const asset = (n) => p.evaluate((i) => window.__assets.find((a) => a._id === `image-${i}-800x1000-jpg`)?.altText ?? '', n)
  const tx = () => p.evaluate(() => (window.__tx ?? []).length)
  const said = () => p.locator('[data-not-saved]').allInnerTexts().then((x) => x.join())
  const made = () => p.evaluate(() => Object.values(window.__docs).filter((d) => d.thumbnail?.asset?._ref?.startsWith('image-new')))
  /* a panel over the wall (a phone) is closed before another cell is pressed */
  const closePanel = async () => { if (await p.locator('[data-panel-close]').count()) await press('[data-panel-close]') }
  const openPiece = async (id) => { await closePanel(); await press(`[data-cell="${id}"]`); await p.waitForSelector('[data-panel]') }
  const undo = () => press('[data-undo]'), redo = () => press('[data-redo]')
  const setFiles = async (files) => { await p.locator('[data-add-files]').setInputFiles(files); await wait(500) }
  const publishText = () => p.locator('[data-publish]').innerText().then((x) => x.trim())
  return {name, phone, p, ctx, wait, press, cells, view, get, asset, tx, said, made, openPiece, closePanel, undo, redo, setFiles, publishText}
}

/* what is on each wall */
for (const size of SIZES) {
  const t = await mount(size), {p, name} = t
  check(`${name}: opens on Pieces, newest first, no case studies and no sketches`, (await t.cells()) === 'shirt,back,cup,loose,clip,loopa,loopb,fresh', await t.cells())
  check(`${name}: the plus is the first cell`, await p.locator('[data-wall] button').first().evaluate((e) => e.hasAttribute('data-plus-cell')))
  check(`${name}: names are labels only, a piece not on the site says so`, (await p.locator('[data-cell="shirt"]').getAttribute('aria-label')) === 'Skull shirt' && (await p.locator('[data-cell="fresh"]').getAttribute('aria-label')) === 'Fresh mark, Not published' && (await p.locator('[data-cell="cup"] [data-not-published]').count()) === 1 && (await p.locator('[data-wall]').innerText()).trim() === '')
  check(`${name}: an empty tile picture leaves the main image; a video with none shows the film`, (await p.locator('[data-cell="cup"] img').getAttribute('src')).includes('/cup-800x1000.jpg') && (await p.locator('[data-cell="clip"] [data-icon="film"]').count()) === 1)
  check(`${name}: the whole picture, never cropped`, (await p.locator('[data-cell="shirt"] img').evaluate((e) => getComputedStyle(e).objectFit)) === 'contain')
  check(`${name}: square cells, ${t.phone ? 3 : 6} across`, await p.locator('[data-wall] button').evaluateAll((els, n) => { const b = els.map((e) => e.getBoundingClientRect()); return b.filter((x) => Math.abs(x.top - b[0].top) < 2).length === n && b.every((x) => Math.abs(x.width - x.height) < 1.5) }, t.phone ? 3 : 6))
  check(`${name}: three choices, Pieces chosen; the count on Needs alt text`, (await p.locator('[data-view]').allInnerTexts()).map((x) => x.trim()).join() === 'Pieces,Sketches,Needs alt text 7' && (await p.locator('[data-view="pieces"]').getAttribute('aria-pressed')) === 'true', (await p.locator('[data-view]').allInnerTexts()).join())
  /* the project filter follows a shot through its shirt */
  await p.locator('[data-project-filter]').selectOption('dump'); await t.wait()
  check(`${name}: a project has its pieces, through a shirt too`, (await t.cells()) === 'shirt,back', await t.cells())
  check(`${name}: projects by name, then No project`, (await p.locator('[data-project-filter] option').allInnerTexts()).join() === 'All projects,Dumpstat,Hug a Mug,No project')
  await p.locator('[data-project-filter]').selectOption('none'); await t.wait()
  check(`${name}: No project, and a loop ends`, (await t.cells()) === 'loose,clip,loopa,loopb,fresh', await t.cells())
  await p.locator('[data-project-filter]').selectOption('')
  await p.locator('[data-search]').fill('café packaging'); await t.wait()
  check(`${name}: search by name and what it is, accents aside`, (await t.cells()) === 'cup', await t.cells())
  await p.locator('[data-search]').fill('dumpstat'); await t.wait()
  check(`${name}: and by project`, (await t.cells()) === 'shirt,back', await t.cells())
  await p.locator('[data-search]').fill('')
  await t.view('sketches')
  check(`${name}: Sketches has the sketches and only those`, (await t.cells()) === 'scan', await t.cells())
  await t.view('alt')
  check(`${name}: Needs alt text: pictures in use with none, most used first, and none that only a sketch uses`, (await t.cells()).startsWith('image-hero-800x1000-jpg,') && (await t.cells()).split(',').length === 7 && !(await t.cells()).includes('image-scan') && !(await t.cells()).includes('unused') && !(await t.cells()).includes('image-shirt') && (await p.locator('[data-plus-cell]').count()) === 0, await t.cells())
  await t.view('pieces')
  await t.openPiece('loose')
  check(`${name}: the panel has its fields in order`, (await p.locator('[data-panel] [data-field]').evaluateAll((els) => els.map((e) => e.dataset.field).join())) === 'title,alt,project,category,assetType,year,medium,tileSize,tileTreatment,address,homePin,video')
  check(`${name}: and Merch view for merch, no Address for a sketch`, await (async () => {
    await t.openPiece('shirt')
    const merch = await p.locator('[data-field="merchPlacement"]').count()
    await t.closePanel(); await t.view('sketches'); await t.openPiece('scan')
    const none = await p.locator('[data-field="address"]').count()
    await t.closePanel(); await t.view('pieces')
    return merch === 1 && none === 0
  })())
  check(`${name}: looking writes nothing`, (await t.tx()) === 0)
  await t.openPiece('loose')
  if (t.phone) {
    const b = await p.locator('[data-panel]').boundingBox()
    check(`${name}: the panel is the whole area`, b.x === 0 && b.width === 390)
  } else {
    const b = await p.locator('[data-panel]').boundingBox()
    check(`${name}: the panel is the right 360px, and the open cell is outlined in sight`, b.x === 1080 && b.width === 360 && await p.locator('[data-cell="loose"]').evaluate((e) => getComputedStyle(e).outlineWidth === '2px' && e.getBoundingClientRect().right <= 1080))
    await p.keyboard.press('ArrowRight'); await t.wait()
    check(`${name}: right goes to the next piece`, (await p.locator('[data-piece-panel]').getAttribute('data-piece-panel')) === 'clip')
    await p.keyboard.press('ArrowLeft'); await t.wait()
    await p.locator('[data-field="title"]').focus(); await p.keyboard.press('ArrowRight'); await t.wait()
    check(`${name}: not while typing`, (await p.locator('[data-piece-panel]').getAttribute('data-piece-panel')) === 'loose')
    await p.keyboard.press('Escape'); await t.wait()
    check(`${name}: Escape closes, and nothing was written`, (await p.locator('[data-panel]').count()) === 0 && (await t.tx()) === 0)
    await t.openPiece('loose')
  }
  /* sizes */
  const small = () => p.locator('[data-pieces-tool] button:visible, [data-pieces-tool] input:visible:not([type=file]), [data-pieces-tool] select:visible').evaluateAll((els) => els.map((e) => ({e: e.outerHTML.slice(0, 80), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width, f: parseFloat(getComputedStyle(e).fontSize), box: e.matches('input,select,textarea')})).filter((x) => x.h < 39.5 || x.w < 39.5 || (x.box && x.f < 16)))
  if (t.phone) { const low = await p.locator('[data-rbutton]:visible, select:visible, [data-search]').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => `${e.getBoundingClientRect().height} ${e.outerHTML.slice(0, 80)}`))
    check(`${name}: 44px targets and 16px boxes`, (await small()).length === 0 && !low.length, JSON.stringify([await small(), low])) }
  const sideways = () => p.evaluate(() => [...document.querySelectorAll('body, [data-pieces-tool], [data-wall], [data-panel], [data-filter-row], [data-tool-bar]')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.outerHTML.slice(0, 60)))
  check(`${name}: nothing scrolls sideways`, (await sideways()).length === 0, JSON.stringify(await sideways()))
  await t.closePanel()
  for (const v of ['sketches', 'alt']) { await t.view(v); check(`${name}: nor under ${v}`, (await sideways()).length === 0, JSON.stringify(await sideways())) }
  await t.ctx.close()
}

/* adding, and Undo of a batch */
for (const size of SIZES) {
  const t = await mount(size), {p, name} = t
  await p.locator('[data-project-filter]').selectOption('mug')
  await p.evaluate(() => { window.__slow = true })
  await p.locator('[data-add-files]').setInputFiles([file('Cafe_cup.png'), file('cup.png'), file('notes.pdf', 'application/pdf'), file('IMG_1.HEIC', 'image/heic'), file('broken.png')])
  await t.wait()
  check(`${name}: a square for each file at the front while it goes`, (await p.locator('[data-adding]').count()) === 3 && await p.locator('[data-wall] > div > *').nth(1).evaluate((e) => e.hasAttribute('data-adding')))
  check(`${name}: a file that is no picture, or HEIC, is refused in plain words`, (await t.said()).includes('notes.pdf (not a picture)') && (await t.said()).includes('IMG_1.HEIC (HEIC does not show on the web'), await t.said())
  await p.evaluate(() => { window.__failFile = 'broken.png'; window.__slow = false }); await t.wait(900)
  const made = await t.made()
  check(`${name}: each is a draft piece of the project picked, with its tile picture; the rest go on when one fails`, made.length === 2 && made.every((d) => d._id.startsWith('drafts.') && d.pageType === 'Grid Item' && d.parentBrand?._ref === 'mug' && !d.parentBrand._weak && !d.category) && (await t.said()).includes('broken.png (it did not upload)') && (await p.locator('[data-adding]').count()) === 0, JSON.stringify(made))
  check(`${name}: titles from the files, addresses nobody has`, made.map((d) => d.title).sort().join() === 'Cafe cup,cup' && made.map((d) => d.slug.current).sort().join() === 'cafe-cup,cup-2', made.map((d) => d.slug.current).join())
  check(`${name}: they stand first, newest first, not published`, (await t.cells()).split(',').length === 3 && (await p.locator('[data-wall] [data-cell]').first().getAttribute('aria-label')) === 'cup, Not published' && (await t.publishText()) === 'Publish 3', `${await t.cells()} ${await t.publishText()}`)
  const before = await t.cells()
  await t.undo(); await t.wait(300)
  check(`${name}: one Undo takes the whole batch back; the files stay`, (await t.made()).length === 0 && (await t.cells()) === 'cup' && await p.evaluate(() => window.__assets.filter((a) => a._id.startsWith('image-new')).length === 2), await t.cells())
  await t.redo(); await t.wait(300)
  check(`${name}: Redo brings them back where they were`, (await t.cells()) === before && (await t.made()).length === 2, `${before} / ${await t.cells()}`)
  /* dropped on the wall */
  await p.locator('[data-project-filter]').selectOption('')
  const drop = (type) => p.evaluate(([kind, b64]) => {
    const dt = new DataTransfer()
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'Mug_scan 2.png', {type: 'image/png'}))
    document.querySelector('[data-wall]').dispatchEvent(new DragEvent(kind, {bubbles: true, cancelable: true, dataTransfer: dt}))
  }, [type, PNG.toString('base64')])
  await t.view('sketches')
  await drop('dragover'); await t.wait(80)
  check(`${name}: files over the wall light it with a navy outline`, (await p.locator('[data-dropping]').count()) === 1)
  await drop('drop'); await t.wait(600)
  const sketch = (await t.made()).find((d) => d.category === 'Sketch')
  check(`${name}: dropped under Sketches: a sketch, published at once, with no address`, !!sketch && !sketch._id.startsWith('drafts.') && !sketch.slug && !sketch.parentBrand && sketch.title === 'Mug scan 2' && (await p.locator('[data-dropping]').count()) === 0 && (await t.cells()).split(',').length === 2 && (await t.publishText()) === 'Publish', JSON.stringify(sketch))
  await t.undo(); await t.wait(300)
  check(`${name}: and Undo takes it back`, !(await t.get(sketch._id)) && (await t.cells()) === 'scan')
  await t.ctx.close()
}

/* a field, the project, alt text, and Undo of each */
for (const size of SIZES) {
  const t = await mount(size), {p, name} = t
  await t.openPiece('shirt')
  await p.locator('[data-field="title"]').fill('Skull tee'); await p.locator('[data-field="medium"]').focus(); await t.wait(300)
  let d = await t.get('drafts.shirt')
  check(`${name}: a field saves when left, to the draft, in one save; a published address stays`, (await t.tx()) === 1 && d?.title === 'Skull tee' && d.slug.current === 'shirt' && (await t.get('shirt')).title === 'Skull shirt', JSON.stringify([await t.tx(), d?.title]))
  check(`${name}: and the piece says it is not on the site`, (await p.locator('[data-cell="shirt"]').getAttribute('aria-label')) === 'Skull tee, Not published' && (await t.cells()).startsWith('shirt,back'))
  await t.undo(); await t.wait(300)
  check(`${name}: Undo puts the field back, and the mark goes`, (await t.get('drafts.shirt')).title === 'Skull shirt' && (await p.locator('[data-field="title"]').inputValue()) === 'Skull shirt' && (await p.locator('[data-cell="shirt"] [data-not-published]').count()) === 0)
  await t.redo(); await t.wait(300)
  check(`${name}: Redo takes it again`, (await t.get('drafts.shirt')).title === 'Skull tee' && (await p.locator('[data-field="title"]').inputValue()) === 'Skull tee')
  await p.locator('[data-field="year"]').fill('2024'); await t.press('[data-field="tileSize"] [data-choice="large"]')
  await t.press('[data-field="tileTreatment"] [data-choice="bleed"]'); await t.press('[data-field="merchPlacement"] [data-choice="later"]'); await t.wait(300)
  d = await t.get('drafts.shirt')
  check(`${name}: year, size, how it sits, merch view`, d.year === 2024 && d.tileSize === 'large' && d.tileTreatment === 'bleed' && d.merchPlacement === 'later', JSON.stringify(d))
  await t.press('[data-field="tileTreatment"] [data-choice="bleed"]'); await t.wait(200)
  check(`${name}: the chosen one again lets the site decide`, !('tileTreatment' in (await t.get('drafts.shirt'))))
  /* left with the cursor still in a box, to another piece */
  await p.locator('[data-field="medium"]').fill('Screenprint'); await t.closePanel(); await t.wait(300)
  check(`${name}: what was being typed is kept when the panel goes`, (await t.get('drafts.shirt')).medium === 'Screenprint')
  await t.undo(); await t.wait(300)
  check(`${name}: and Undo reaches a piece that is closed`, !('medium' in (await t.get('drafts.shirt'))))
  /* the project: a case study, or another piece */
  await t.openPiece('loose')
  await p.locator('[data-field="project"]').click(); await p.locator('[data-work-search]').fill('skull'); await t.wait()
  check(`${name}: a searchable list by picture and name, without itself`, (await p.locator('[data-work-choose]').evaluateAll((els) => els.map((e) => e.dataset.workChoose).join())) === 'shirt')
  await t.press('[data-work-choose="shirt"]'); await t.wait(200)
  check(`${name}: a shot hung off its shirt, a full pointer at a published one`, (await t.get('drafts.loose')).parentBrand._ref === 'shirt' && !(await t.get('drafts.loose')).parentBrand._weak && (await p.locator('[data-field="project"]').innerText()).includes('Skull tee'))
  await p.locator('[data-field="project"]').click(); await t.press('[data-work-choose="mug"]'); await t.wait(200)
  check(`${name}: or a case study`, (await t.get('drafts.loose')).parentBrand._ref === 'mug')
  await p.locator('[data-field="project"]').click(); await t.wait()
  check(`${name}: the chosen one is marked`, (await p.locator('[data-work-choose="mug"][aria-pressed="true"]').count()) === 1)
  await t.press('[data-work-choose="mug"]'); await t.wait(200)
  check(`${name}: and pressed again takes it off`, !(await t.get('drafts.loose')).parentBrand)
  await p.locator('[data-field="project"]').click(); await t.press('[data-work-choose="mug"]'); await t.wait(200)
  await t.openPiece('shirt')
  await p.locator('[data-field="project"]').click(); await t.wait()
  check(`${name}: never what already hangs off it`, !(await p.locator('[data-work-choose]').evaluateAll((els) => els.map((e) => e.dataset.workChoose))).includes('back'))
  /* alt text: the picture's own, at once, and a step */
  await p.locator('[data-alt-text]').fill('A skull on black'); await p.locator('[data-alt-text]').press('Enter'); await t.wait(300)
  check(`${name}: alt text is saved on the picture at once, not the piece`, (await t.asset('shirt')) === 'A skull on black' && !('altText' in (await t.get('drafts.shirt'))))
  await t.undo(); await t.wait(300)
  check(`${name}: and Undo puts the old words back`, (await t.asset('shirt')) === 'A black shirt' && (await p.locator('[data-alt-text]').inputValue()) === 'A black shirt')
  await t.closePanel()
  await t.view('alt')
  await t.openPiece('image-hero-800x1000-jpg')
  check(`${name}: a picture's panel: the picture, Alt text, where it is used`, (await p.locator('[data-asset-panel] [data-field]').count()) === 1 && /About/.test(await p.locator('[data-used]').innerText()) && /A post/.test(await p.locator('[data-used]').innerText()))
  await p.locator('[data-alt-text]').fill('A hero shot'); await p.locator('[data-alt-text]').press('Enter'); await t.wait(400)
  check(`${name}: Enter saves and goes on to the next`, (await t.asset('hero')) === 'A hero shot' && (await p.locator('[data-asset-panel]').getAttribute('data-asset-panel')) !== 'image-hero-800x1000-jpg')
  check(`${name}: the count goes down; the described one stays in place`, (await p.locator('[data-view="alt"]').innerText()).trim() === 'Needs alt text 6' && (await t.cells()).startsWith('image-hero-800x1000-jpg,'))
  await t.undo(); await t.wait(300)
  check(`${name}: Undo of alt text, and the count comes back`, (await t.asset('hero')) === '' && (await p.locator('[data-view="alt"]').innerText()).trim() === 'Needs alt text 7')
  await t.redo(); await t.wait(300); await t.closePanel(); await t.view('alt')
  check(`${name}: pressed again, the described picture is gone`, (await t.cells()).split(',').length === 6 && !(await t.cells()).includes('image-hero'))
  await t.ctx.close()
}

/* Publish, and the piece as a whole */
for (const size of SIZES) {
  const t = await mount(size), {p, name} = t
  const published = () => p.evaluate(() => window.__publishes ?? [])
  check(`${name}: Publish says how many in what is showing`, (await t.publishText()) === 'Publish 2', await t.publishText())
  await p.locator('[data-search]').fill('cafe'); await t.wait()
  check(`${name}: and only those`, (await t.publishText()) === 'Publish 1')
  await p.locator('[data-search]').fill('')
  await p.evaluate(() => { window.__docs['drafts.fresh'].slug.current = 'shirt' })
  await t.press('[data-publish]'); await t.wait(500)
  check(`${name}: the ones that can be, are; a taken address stops one, in plain words`, (await t.get('cup')).title === 'Cafe cup, new' && !(await t.get('drafts.cup')) && !!(await t.get('drafts.fresh')) && !(await t.get('fresh')) && (await t.said()).includes('Fresh mark needs an address of its own'), await t.said())
  check(`${name}: and the button counts what is left`, (await t.publishText()) === 'Publish 1')
  await t.openPiece('fresh')
  await t.press('[data-publish]'); await t.wait(300)
  check(`${name}: one open: Publish is for it, and shows the box that stops it`, (await published()).length === 0 && (await p.locator('[data-field="address"]').getAttribute('aria-invalid')) === 'true')
  await p.locator('[data-field="address"]').fill('fresh-mark'); await p.locator('[data-field="medium"]').focus(); await t.wait(300)
  await t.press('[data-publish]'); await t.wait(400)
  check(`${name}: put right, it publishes that piece`, JSON.stringify(await published()) === '[["fresh","caseStudy"]]', JSON.stringify(await published()))
  await p.locator('[data-field="title"]').fill(''); await p.locator('[data-field="medium"]').focus(); await t.wait(300)
  await t.press('[data-publish]'); await t.wait(300)
  check(`${name}: no title stops it`, (await published()).length === 1 && (await p.locator('[data-field="title"]').getAttribute('aria-invalid')) === 'true')
  await t.closePanel()
  await t.view('sketches'); await t.openPiece('scan')
  await p.locator('[data-field="medium"]').fill('Pencil'); await p.locator('[data-field="year"]').focus(); await t.wait(300)
  await t.press('[data-publish]'); await t.wait(400)
  check(`${name}: a sketch needs only its title`, (await published()).length === 2)
  await t.press('[data-page-copy]'); await t.wait(600)
  const copy = await p.evaluate(() => Object.values(window.__docs).find((x) => x.title === 'Mug scan copy'))
  check(`${name}: a copy of a sketch has no address`, !!copy && copy._id.startsWith('drafts.') && !copy.slug && copy.category === 'Sketch', JSON.stringify(copy))
  await t.undo(); await t.wait(400)
  check(`${name}: Undo takes the copy away`, !(await t.get(copy._id)))
  await t.closePanel(); await t.view('pieces')
  /* the piece as a whole */
  await t.openPiece('shirt')
  await t.press('[data-page-delete]'); await t.wait(400)
  check(`${name}: what others hang off stays, and says why`, !!(await t.get('shirt')) && (await t.said()).includes('1 piece belongs to it'), await t.said())
  await t.press('[data-page-off]'); await t.wait(400)
  check(`${name}: nor is it unpublished`, !!(await t.get('shirt')))
  await t.openPiece('back')
  await t.press('[data-page-off]'); await t.wait(400)
  check(`${name}: Unpublish keeps it as a draft`, !(await t.get('back')) && !!(await t.get('drafts.back')))
  await t.press('[data-page-copy]'); await t.wait(600)
  const twin = await p.evaluate(() => Object.values(window.__docs).find((x) => x.title === 'Shirt back copy'))
  check(`${name}: Duplicate: a draft piece with an address of its own, opened`, !!twin && twin.slug.current === 'back-copy' && twin.pageType === 'Grid Item' && !twin.orderRank && (await p.locator('[data-field="title"]').inputValue()) === 'Shirt back copy', JSON.stringify(twin))
  await t.press('[data-page-delete]'); await t.wait(400)
  check(`${name}: Delete takes it away, asking nothing`, !(await t.get(twin._id)) && (await p.locator('[data-panel]').count()) === 0 && !(await t.cells()).includes(twin._id.slice(7)))
  await t.undo(); await t.wait(400)
  check(`${name}: and Undo brings it back`, (await t.get(twin._id))?.title === 'Shirt back copy' && (await t.cells()).includes(twin._id.slice(7)))
  await t.redo(); await t.wait(400)
  check(`${name}: Redo deletes it again`, !(await t.get(twin._id)))
  await t.press('[data-cell="clip"]'); await p.waitForSelector('[data-panel]')
  await t.press('[data-panel-edit]')
  check(`${name}: Edit opens the plain form`, JSON.stringify(await p.evaluate(() => window.__intents)) === JSON.stringify([['edit', {id: 'clip', type: 'caseStudy'}]]))
  await t.press('[data-piece-picture]'); await p.waitForSelector('[data-pictures]')
  await t.press('[data-picture="image-loose-800x1000-jpg"]'); await t.wait(300)
  check(`${name}: the picture is changed from the panel`, (await t.get('drafts.clip'))?.thumbnail.asset._ref === 'image-loose-800x1000-jpg')
  /* the fields that used to need the form: video, homepage, magnifier scan, hand-drawn alternate, credits */
  const clip = () => t.get('drafts.clip')
  const video = p.locator('[data-panel] [data-field="video"]')
  check(`${name}: the video's link is in the panel`, (await video.inputValue()) === 'https://youtu.be/SB6vDhZRaxo')
  await video.fill('https://videos.example/a.mp4'); await video.blur(); await t.wait(300)
  check(`${name}: a file's link takes the place of the YouTube one`, (await clip()).heroVideoSrc === 'https://videos.example/a.mp4' && !(await clip()).heroVideo, JSON.stringify(await clip()))
  await t.press('[data-choice="pin"]'); await t.wait(300)
  check(`${name}: pinned to the front of the homepage`, (await clip()).homePin === true)
  await t.press('[data-choice="pin"]'); await t.wait(300)
  check(`${name}: and pressed again it is not`, !(await clip()).homePin)
  check(`${name}: no real width without a scan`, (await p.locator('[data-field="realWidth"]').count()) === 0)
  await t.press('[data-piece-choose="fullScan"]'); await p.waitForSelector('[data-pictures]')
  await t.press('[data-picture="image-cup-800x1000-jpg"]'); await t.wait(300)
  check(`${name}: the magnifier's scan is chosen`, (await clip()).fullScan?.asset?._ref === 'image-cup-800x1000-jpg', JSON.stringify((await clip()).fullScan))
  const width = p.locator('[data-field="realWidth"]')
  await width.fill('12.5'); await width.blur(); await t.wait(300)
  check(`${name}: and its real width is written`, (await clip()).realWidth === 12.5, String((await clip()).realWidth))
  await t.press('[data-piece-choose="archiveMark"]'); await p.waitForSelector('[data-pictures]')
  await t.press('[data-picture="image-hero-800x1000-jpg"]'); await t.wait(300)
  check(`${name}: the hand-drawn alternate is chosen`, (await clip()).archiveMark?.asset?._ref === 'image-hero-800x1000-jpg')
  await t.press('[data-piece-drop="archiveMark"]'); await t.wait(300)
  check(`${name}: and Remove takes it off`, !(await clip()).archiveMark)
  await t.press('[data-piece-credits]'); await p.waitForSelector('[data-panel] [data-typing]')
  await p.keyboard.type('Art Chris'); await t.press('[data-piece-panel] [data-field-label="credits"]'); await t.wait(400)
  check(`${name}: credits are typed in the panel`, (await clip()).creditsText?.[0]?.children?.[0]?.text === 'Art Chris', JSON.stringify((await clip()).creditsText))
  check(`${name}: and show there`, (await p.locator('[data-piece-credits]').innerText()).includes('Art Chris'))
  await t.ctx.close()
}

/* hundreds: only as many as have been scrolled to are drawn */
{
  const t = await mount(SIZES[0]), {p} = t
  await p.evaluate(() => { for (let i = 0; i < 300; i++) window.__docs[`m${i}`] = {_id: `m${i}`, _type: 'caseStudy', pageType: 'Grid Item', title: `m${i}`, _createdAt: '2020-01-01T00:00:00Z'}; (window.__subs ?? new Set()).forEach((o) => (typeof o === 'function' ? o : o.next)({})) })
  await t.wait(700)
  const first = await p.locator('[data-cell]').count()
  for (let i = 0; i < 12; i++) { await p.locator('[data-wall]').evaluate((e) => { e.scrollTop = e.scrollHeight }); await t.wait(80) }
  check('computer: 60 at first, the rest as it is scrolled', first === 60 && (await p.locator('[data-cell]').count()) === 308, `${first} ${await p.locator('[data-cell]').count()}`)
  await t.ctx.close()
}

check('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '))
await browser.close()
done()
