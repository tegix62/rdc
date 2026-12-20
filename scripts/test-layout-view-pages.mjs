/*
  The Layout view on a case study and a page (studio/components/PostLayoutView.tsx, the same component as for posts):
  mounted in a browser with a stubbed Sanity. A page with content and no layout opens on a dealt preview that is not
  saved; Use this layout saves it; Lines shows the grid's columns; Phone shows the stack and Move up and Move down
  change the order of the page's blocks; Back to the page builder's layout clears it. Nothing is written by looking.

  Usage: node scripts/test-layout-view-pages.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const outdir = path.join(root, 'node_modules', '.cache', 'layout-view-pages')
await mkdir(outdir, {recursive: true})

const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onResolve({filter: /^sanity\/structure$/}, () => ({path: 'structure', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, (a) => a.path === 'structure' ? ({
      contents: `export const usePaneRouter = () => ({params: window.__params ?? {id: 'post1', view: 'layout'}, setParams: (p) => { window.__params = p }})`,
      loader: 'js',
    }) : ({
      contents: `const client = {config: () => ({projectId: 'p', dataset: 'd'}), fetch: async (q) => (/_type == "layout"/.test(q) ? (window.__kept ?? []) : /latticeDef/.test(q) ? (window.__latticeDefs ?? []) : (window.__alpha ?? []))}
export const useClient = () => client
export const useDocumentOperation = (id, type) => { (window.__opFor ||= []).push([id, type]); return {patch: {disabled: false, execute: (ops) => { (window.__patches ||= []).push(ops) }}} }`,
      loader: 'js',
    }))
  },
}
const outfile = path.join(outdir, 'view.js')
await build({
  stdin: {
    contents: `import {createRoot} from 'react-dom/client'; import {createElement} from 'react'; import {PostLayoutView} from '${root}/studio/components/PostLayoutView.tsx'
const root = createRoot(document.getElementById('app'))
window.__unmount = () => root.render(null)
window.__render = (props) => root.render(createElement(PostLayoutView, props))`,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, format: 'iife', platform: 'browser', logLevel: 'error', plugins: [stub],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')}, define: {'process.env.NODE_ENV': '"development"'},
})
const bundle = await readFile(outfile, 'utf8')

const blk = (key, text, style = 'normal') => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const words = (n) => Array.from({length: n}, (_, i) => `Word${i}`).join(' ')
const sections = [
  {_type: 'textSection', _key: 'sa', heading: 'The brief', body: [blk('p1', words(60)), blk('p2', words(60))]},
  {_type: 'mediaRowSection', _key: 'r1', items: [{_type: 'mediaImage', _key: 'm1', image: {_type: 'image', asset: {_type: 'reference', _ref: 'image-aaa111-800x600-jpg'}}}]},
  {_type: 'mediaRowSection', _key: 'r2', items: [{_type: 'mediaImage', _key: 'm2', image: {_type: 'image', asset: {_type: 'reference', _ref: 'image-bbb222-800x600-jpg'}}}]},
  {_type: 'textSection', _key: 'sb', body: [blk('p3', words(80))]},
]
const patches = () => page.evaluate(() => window.__patches ?? [])
const more = async () => { if (!(await page.locator('[data-more-panel]').count())) { await page.locator('[data-more]').click(); await frame() } }
await mkdir(outdir, {recursive: true})

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1300, height: 2600}})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
await page.route(/cdn\.sanity\.io/, (r) => r.abort())
await page.setContent('<body style="margin:0"><div id=app style="width:1100px"></div>')
await page.addScriptTag({content: bundle})
const render = (displayed, type = 'caseStudy') => page.evaluate(([d, t]) => window.__render({documentId: 'cs1', schemaType: {name: t}, document: {displayed: d}}), [displayed, type])
const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))

/* a page with content and no layout opens as the page reads, its blocks in order; looking writes nothing */
await render({_id: 'drafts.cs1', title: 'A project', sections})
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
await frame()
check('a case study with content opens with one box to each block, in order', (await page.locator('[data-cell]').count()) === 4)
check('the boxes read: words, picture, picture, words', await page.evaluate(() => [...document.querySelectorAll('[data-cell]')].map((c) => (c.querySelector('p[data-key]') ? 'text' : 'pic')).join() === 'text,pic,pic,text'))
check('there is nothing to opt into', (await page.locator('[data-use-layout]').count()) === 0 && !/Not on the page yet/.test(await page.locator('#app').innerText()))
check('the words are in it', /Word0/.test(await page.locator('#app').innerText()) && /The brief/.test(await page.locator('#app').innerText()))
check('the Deal panel and the picker are not there', (await page.locator('[data-picker]').count()) === 0)
check('nothing was written by looking', (await patches()).length === 0)
check('the grid choices are Gerstner, Six and Tufte', (await page.locator('[data-grid-pick]').allInnerTexts()).join() === 'Gerstner,Six,Tufte')

/* the first change saves the drawn layout with the change in it; Undo goes back to no layout at all */
{
  const first = await page.locator('[data-cell]').nth(1).boundingBox()
  const at = {x: first.x + first.width / 2, y: first.y + first.height / 2}
  await page.mouse.move(at.x, at.y); await page.mouse.down()
  for (let i = 1; i <= 8; i++) await page.mouse.move(at.x + 4 * i, at.y + 6 * i)
  await page.mouse.up(); await frame(); await frame()
  const ps0 = await patches()
  check('dragging a box on a page with no layout saves a layoutSpec, once', ps0.length === 1 && typeof ps0[0][0]?.set?.layoutSpec === 'string' && JSON.parse(ps0[0][0].set.layoutSpec).boxes.length === 4)
  await page.locator('[data-undo]').click(); await frame()
  const ps1 = await patches()
  check('Undo of that first change unsets layoutSpec', ps1.length === 2 && JSON.stringify(ps1[1]) === JSON.stringify([{unset: ['layoutSpec']}]))
  await page.evaluate(() => { window.__patches = [] })
}

/* Shuffle deals what is picked: nothing picked, nothing happens */
await page.locator('[data-shuffle]').click(); await frame()
check('Shuffle with nothing picked writes nothing', (await patches()).length === 0)
await page.locator('[data-select-all]').click(); await frame()
check('Select all picks every box', (await page.locator('[data-cell][data-selected]').count()) === 4)
await page.locator('[data-shuffle]').click(); await frame()
let ps = await patches()
check('Shuffle on a page with no layout writes the layout, once', ps.length === 1 && typeof ps[0][0]?.set?.layoutSpec === 'string' && JSON.parse(ps[0][0].set.layoutSpec).boxes.length > 0)
check('and it holds boxes and counts, no pictures', !/image-|cdn\.sanity/.test(ps[0][0].set.layoutSpec))
const spec = ps[0][0].set.layoutSpec

/* with a layout saved: Lines shows columns, Shuffle saves a new deal, Back clears it */
await render({_id: 'drafts.cs1', title: 'A project', sections, layoutSpec: spec})
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
await page.getByRole('button', {name: 'Grid', exact: true}).click(); await frame()
const cols = await page.locator('[data-columns] > div').count()
check('Lines draws the grid\'s columns', cols >= 7, `${cols} lines`)
check('and the baseline', await page.evaluate(() => /repeating-linear-gradient/.test(document.querySelector('[data-grid]').style.background)))
await page.getByRole('button', {name: 'Grid', exact: true}).click(); await frame()
let before = (await patches()).length
await page.locator('[data-select-all]').click(); await frame()
await page.locator('[data-shuffle]').click(); await frame()
ps = await patches()
check('Select all, then Shuffle, saves a new deal', ps.length === before + 1 && typeof ps[ps.length - 1][0]?.set?.layoutSpec === 'string' && JSON.parse(ps[ps.length - 1][0].set.layoutSpec).boxes.some((b, i) => JSON.stringify(b) !== JSON.stringify(JSON.parse(spec).boxes[i])))
check('and the picks stay on the same pieces', (await page.locator('[data-cell][data-selected]').count()) >= 1)
{
  /* two boxes picked with shift: every other box is the same to the unit */
  await render({_id: 'drafts.cs1', title: 'A project', sections, layoutSpec: spec}); await frame(); await frame()
  const cells = page.locator('[data-cell]')
  const at = await page.evaluate(() => [...document.querySelectorAll('[data-cell]')].map((c) => Number(c.dataset.index)))
  await cells.nth(1).click({position: {x: 5, y: 5}}); await cells.nth(2).click({position: {x: 5, y: 5}, modifiers: ['Shift']}); await frame()
  check('shift-click adds a second box to the picks', (await page.locator('[data-cell][data-selected]').count()) === 2)
  before = (await patches()).length
  await page.locator('[data-shuffle]').click(); await frame()
  ps = await patches()
  const out = JSON.parse(ps[ps.length - 1][0].set.layoutSpec)
  const was = JSON.parse(spec)
  const same = (a, b) => ['x', 'y', 'w', 'h', 'kind'].every((k) => a[k] === b[k])
  const idsOf = (l) => l.boxes.map((b) => `${b.kind}:${b.x},${b.y},${b.w},${b.h}`)
  check('Shuffle of two picked boxes is one patch', ps.length === before + 1)
  check('and the boxes not picked are the same to the unit', was.boxes.filter((b, i) => i !== at[1] && i !== at[2]).every((b) => out.boxes.some((o) => same(o, b))), idsOf(out).join())
  await page.evaluate(() => document.querySelector('[data-grid]').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}))); await frame()
  check('a click on empty page clears the picks', (await page.locator('[data-cell][data-selected]').count()) === 0)
  check('Keep is gone from the box bar', (await page.locator('[data-keep]').count()) === 0)
}
await more()
page.once('dialog', (d) => d.accept())
await page.locator('[data-clear-layout]').click(); await frame()
ps = await patches()
check('Back to the page builder\'s layout clears layoutSpec', JSON.stringify(ps[ps.length - 1]) === JSON.stringify([{unset: ['layoutSpec']}]))

/* The grids Chris built in the Layouts tool are in the grid choice */
{
  const wide = {id: 'latWide', name: 'Wide', unitPx: 10, widthUnits: 58, headerUnits: 10, layers: [{count: 2, colUnits: 28, gapUnits: 2}]}
  await page.evaluate((def) => { window.__latticeDefs = [{_id: 'latWide', spec: JSON.stringify(def)}, {_id: 'latBad', spec: '{"name":"Broken"}'}] }, wide)
  await page.evaluate(() => window.__unmount()); await frame()
  await page.evaluate(() => { window.__patches = [] })
  await render({_id: 'drafts.cs7', title: 'A project', sections})
  await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
  await frame(); await frame()
  check('the grid choice lists Gerstner, Six, Tufte, then Wide; a broken spec is left out', (await page.locator('[data-grid-pick]').allInnerTexts()).join() === 'Gerstner,Six,Tufte,Wide')
  await page.locator('[data-grid-pick="latWide"]').click(); await frame(); await frame()
  check('choosing one before anything is saved only changes the drawing', (await patches()).length === 0 && (await page.locator('[data-grid-pick="latWide"][aria-pressed="true"]').count()) === 1)
  await page.locator('[data-select-all]').click(); await frame()
  await page.locator('[data-shuffle]').click(); await frame()
  const wp = await patches()
  const saved = JSON.parse(wp[wp.length - 1][0].set.layoutSpec)
  check('a deal on it saves a layout that carries the grid', wp.length === 1 && saved.latticeId === 'latWide' && saved.latticeDef?.name === 'Wide')
  await render({_id: 'drafts.cs7', title: 'A project', sections, layoutSpec: wp[0][0].set.layoutSpec}); await frame(); await frame()
  check('and it reads back, drawn on that grid', (await page.locator('[data-cell]').count()) > 0 && (await page.locator('[data-grid-pick="latWide"][aria-pressed="true"]').count()) === 1)
  await page.evaluate(() => { window.__latticeDefs = [] })
  await page.evaluate(() => window.__unmount()); await frame()
  await render({_id: 'drafts.cs8', title: 'A project', sections}); await frame(); await frame()
  check('with none built, the choice is the three', (await page.locator('[data-grid-pick]').allInnerTexts()).join() === 'Gerstner,Six,Tufte')
  await page.evaluate(() => window.__unmount()); await frame()
  await render({_id: 'drafts.cs2', title: 'A project', sections, layoutSpec: spec})
  await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
}

/* The deals float: one thumbnail for the page as it opened, one more for each Shuffle, and a click puts one back */
{
  await page.evaluate(() => window.__unmount()); await frame()
  await page.evaluate(() => { window.__patches = [] })
  await render({_id: 'drafts.cs5', title: 'A project', sections})
  await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
  await frame(); await frame()
  check('the strip starts with one thumbnail, the page as it opened', (await page.locator('[data-deals] [data-deal]').count()) === 1 && (await page.locator('[data-deal="1"]').count()) === 1)
  check('the strip writes nothing', (await patches()).length === 0)
  const follow = async () => { const last = (await patches()).slice(-1)[0]; const set = last?.find((o) => o.set?.layoutSpec)?.set; await render({_id: 'drafts.cs5', title: 'A project', sections, layoutSpec: set.layoutSpec}); await frame(); await frame(); return set.layoutSpec }
  await page.locator('[data-select-all]').click(); await frame()
  await page.locator('[data-shuffle]').click(); await frame()
  const d2 = await follow()
  await page.locator('[data-select-all]').click(); await frame()
  await page.locator('[data-shuffle]').click(); await frame()
  const d3 = await follow()
  check('each Shuffle adds a thumbnail', (await page.locator('[data-deals] [data-deal]').count()) === 3)
  check('the deal on the page is outlined, the others are not', (await page.locator('[data-deal="3"][aria-pressed="true"]').count()) === 1 && (await page.locator('[data-deal][aria-pressed="true"]').count()) === 1)
  check('a thumbnail is about 60 px wide', Math.abs((await page.locator('[data-deal="1"]').boundingBox()).width - 64) <= 6)
  const n1 = (await patches()).length
  await page.locator('[data-deal="1"]').click(); await frame()
  let q = await patches()
  const first = q[q.length - 1][0].set.layoutSpec
  check('clicking a thumbnail saves that deal, once', q.length === n1 + 1 && typeof first === 'string')
  check('deal 1 is the page as it opened: the stacked boxes, full width, in order', (() => { const bx = JSON.parse(first).boxes; return bx.map((b) => b.kind).join() === 'text,image,image,text' && bx.every((b, i) => b.x === 0 && b.w === 58 && (i === 0 || b.y > bx[i - 1].y)) })())
  await render({_id: 'drafts.cs5', title: 'A project', sections, layoutSpec: first}); await frame(); await frame()
  await page.locator('[data-undo]').click(); await frame()
  q = await patches()
  check('Undo goes back to the deal that was on the page', q.length === n1 + 2 && q[q.length - 1][0].set.layoutSpec === d3, '')
  void d2
}

/* the phone's format */
await render({_id: 'drafts.cs1', title: 'A project', sections, layoutSpec: spec})
await page.locator('[data-format="phone"]').click(); await frame()
check('Phone shows the blocks stacked, in order', (await page.locator('[data-phone-row]').count()) === 4)
const n = (await patches()).length
await page.locator('[data-phone-row="1"]').click()
await page.locator('[data-move-down]').click(); await frame()
ps = await patches()
const moved = ps[ps.length - 1]?.[0]?.set?.sections
check('Move down swaps the block with the next in the page\'s order', ps.length === n + 1 && moved && moved.map((s) => s._key).join() === 'sa,r2,r1,sb')
await page.locator('[data-phone-row="0"]').click()
check('the first block cannot move up', await page.locator('[data-move-up]').isDisabled())
check('desktop is one click back', (await page.locator('[data-format="desktop"]').click(), await frame(), (await page.locator('[data-cell]').count()) > 0))

/* a page (the same view; Studio mounts a new view for each document) */
await page.evaluate(() => window.__unmount()); await frame()
await render({_id: 'drafts.pg1', title: 'About', sections}, 'page')
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
check('a page works the same way', (await page.locator('[data-cell]').count()) === 4 && (await page.locator('[data-use-layout]').count()) === 0)
const opFor = await page.evaluate(() => window.__opFor.map((x) => x[1]))
check('and writes to its own document type', opFor.includes('caseStudy') && opFor.includes('page'))

/* the controls: few, the rest folded away */
await page.evaluate(() => window.__unmount()); await frame()
await render({_id: 'drafts.cs2', title: 'A project', sections, layoutSpec: spec})
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
const bar = (await page.locator('[data-controls] button').allInnerTexts()).map((t) => t.trim())
check('the bar reads Shuffle, Select all, the grids, Grid, Zoom out, Add a box, Undo, Redo, More, and nothing else', bar.join('|') === 'Shuffle|Select all|Gerstner|Six|Tufte|Grid|Zoom out|+ Add a box|Undo|Redo|More', bar.join('|'))
check('Free and the modes are folded away', (await page.getByRole('button', {name: 'Free', exact: true}).count()) === 0 && (await page.getByRole('button', {name: 'Zoom', exact: true}).count()) === 0)
await page.locator('[data-more]').click()
check('More shows them', (await page.getByRole('button', {name: 'Free', exact: true}).count()) === 1 && (await page.getByRole('button', {name: 'Boxes', exact: true}).count()) === 1)
await page.locator('[data-more]').click()

/* Grid behind the boxes: it takes no clicks and no drags */
{
  await page.getByRole('button', {name: 'Grid', exact: true}).click(); await frame()
  const order = await page.evaluate(() => {
    const cols = document.querySelector('[data-columns]'); const grid = document.querySelector('[data-grid]')
    const cell = document.querySelector('[data-cell]')
    return {before: !!(cols.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING), z: getComputedStyle(cols).zIndex, pe: getComputedStyle(cols).pointerEvents, cellPos: getComputedStyle(cell).position, cellZ: getComputedStyle(cell).zIndex}
  })
  check('Grid is drawn behind the boxes: before them in the page, no raised stacking order, boxes positioned over it', order.before && (order.z === 'auto' || Number(order.z) <= 0) && order.cellPos === 'relative' && (order.cellZ === 'auto' || Number(order.cellZ) >= 0), JSON.stringify(order))
  check('and takes no pointer events', order.pe === 'none')
  const n0 = (await patches()).length
  const b = await page.locator('[data-cell]').first().boundingBox()
  const at = {x: b.x + b.width / 2, y: b.y + 20}
  await page.mouse.move(at.x, at.y); await page.mouse.down()
  for (let i = 1; i <= 8; i++) await page.mouse.move(at.x + 5 * i, at.y + 3 * i)
  await page.mouse.up(); await frame(); await frame()
  check('a drag on a box with Grid on still moves it', (await patches()).length === n0 + 1)
  await page.getByRole('button', {name: 'Grid', exact: true}).click(); await frame()
}

/* Zoom out is in the bar: the whole page small, a click zooms in where it was clicked, nothing written */
{
  await page.setViewportSize({width: 1300, height: 700})
  await page.evaluate(() => window.__unmount()); await frame()
  await render({_id: 'drafts.cs6', title: 'A project', sections}) // the page as it reads: tall, whatever was dealt before
  await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)
  await frame(); await frame()
  const n0 = (await patches()).length
  const wide = (await page.locator('[data-grid]').boundingBox()).width
  await page.locator('[data-zoom-out]').click(); await frame(); await frame()
  const small = await page.locator('[data-grid]').boundingBox()
  check('Zoom out draws the whole page in the window', small.width < wide && small.y + small.height <= 700 + 1 && (await page.locator('[data-zoom-out][aria-pressed="true"]').count()) === 1, JSON.stringify(small))
  await page.mouse.click(small.x + small.width / 2, small.y + small.height - 5); await frame(); await frame(); await frame()
  check('a click on the small page turns it off', (await page.locator('[data-zoom-out][aria-pressed="false"]').count()) === 1 && Math.abs((await page.locator('[data-grid]').boundingBox()).width - wide) < 2)
  check('and scrolls past the middle of the page', (await page.evaluate(() => window.scrollY)) > 150, String(await page.evaluate(() => window.scrollY)))
  check('zooming writes nothing', (await patches()).length === n0)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.setViewportSize({width: 1300, height: 2600})
}
await page.evaluate(() => window.__unmount()); await frame()
await render({_id: 'drafts.cs2', title: 'A project', sections, layoutSpec: spec})
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 8000}).catch(() => undefined)

/* typing in a box: a click selects, a second click on a paragraph types */
const firstWords = page.locator('[data-cell] p[data-key="p1"]')
await firstWords.click()
check('one click selects the box and does not start typing', (await page.locator('[data-typing]').count()) === 0)
await firstWords.click()
check('a second click on a paragraph of the selected box starts typing', (await page.locator('[data-typing]').count()) === 1)
let n0 = (await patches()).length
await page.keyboard.press('End')
await page.keyboard.type(' and more')
await page.keyboard.press('Enter'); await frame()
ps = await patches()
const typed = ps[ps.length - 1]?.[0]?.set
check('typing writes the paragraph once, as that paragraph\'s words', ps.length === n0 + 1 && typed && Object.keys(typed)[0] === 'sections[_key=="sa"].body[_key=="p1"].children' && Object.values(typed)[0][0].text.endsWith(' and more') && Object.values(typed)[0].length === 1)
const typedSections = sections.map((sec) => sec._key === 'sa' ? {...sec, body: sec.body.map((b) => b._key === 'p1' ? {...b, children: Object.values(typed)[0]} : b)} : sec)
await render({_id: 'drafts.cs2', title: 'A project', sections: typedSections, layoutSpec: spec}); await frame() // the document follows what was saved
check('and the Undo button is live after it', await page.locator('[data-undo]').isEnabled())
await page.locator('[data-undo]').click(); await frame()
ps = await patches()
const back = ps[ps.length - 1]?.[0]?.set?.sections
check('Undo puts the words back as they were', back && back[0].body[0].children[0].text.startsWith('Word0') && !back[0].body[0].children[0].text.endsWith(' and more'))
await render({_id: 'drafts.cs2', title: 'A project', sections, layoutSpec: spec}); await frame()
check('Redo is live after an Undo', await page.locator('[data-redo]').isEnabled())
await page.locator('[data-redo]').click(); await frame()
ps = await patches()
const again = ps[ps.length - 1]?.[0]?.set?.sections
check('Redo puts the typed words back', again && again[0].body[0].children[0].text.endsWith(' and more'))
check('and Redo is spent again', await page.locator('[data-redo]').isDisabled())
await render({_id: 'drafts.cs2', title: 'A project', sections: typedSections, layoutSpec: spec}); await frame()
await page.locator('[data-undo]').click(); await frame()
await render({_id: 'drafts.cs2', title: 'A project', sections, layoutSpec: spec}); await frame()
ps = await patches()
n0 = ps.length
await firstWords.click(); await firstWords.click(); await page.keyboard.press('Escape'); await frame()
check('Escape gives the words back and writes nothing', (await patches()).length === n0 && (await page.locator('[data-typing]').count()) === 0)

/* Remove on a selected box; there is no Keep any more */
const box = page.locator('[data-cell]').nth(1)
await box.click({position: {x: 5, y: 5}}); await frame()
check('a selected box offers Remove, and no Keep', (await page.locator('[data-keep]').count()) === 0 && (await page.locator('[data-remove]').count()) === 1)

/* a blank page: an empty grid, built by Add a box */
await page.evaluate(() => window.__unmount()); await frame()
await page.evaluate(() => { window.__patches = [] })
await render({_id: 'drafts.pg2', title: 'Empty', sections: []}, 'page')
await frame()
await page.waitForFunction(() => document.querySelector('[data-grid]'), null, {timeout: 8000}).catch(() => undefined)
check('a blank page opens as an empty grid, with nothing to save', (await page.locator('[data-grid]').count()) === 1 && (await patches()).length === 0 && (await page.locator('[data-use-layout]').count()) === 0)
for (const [kind, type] of [['text', 'textSection'], ['image', 'mediaRowSection'], ['video', 'mediaRowSection'], ['mosaic', 'gridSection'], ['gather', 'gatherSection']]) {
  await page.locator('[data-add]').click()
  await page.locator(`[data-add-kind="${kind}"]`).click(); await frame()
  ps = await patches()
  const last = ps[ps.length - 1]
  const sets = Object.assign({}, ...last.map((o) => o.set ?? {}))
  const made = sets.sections?.[sets.sections.length - 1]
  const lay = JSON.parse(sets.layoutSpec)
  check(`Add a box, ${kind}: one step adds the ${type} and a box pinned to it`, ps.length === ['text', 'image', 'video', 'mosaic', 'gather'].indexOf(kind) + 1 && made?._type === type && lay.boxes.length === ['text', 'image', 'video', 'mosaic', 'gather'].indexOf(kind) + 1 && Object.keys(lay.pins ?? {}).length >= 1)
  // the page the view now shows is the one it just saved: the view follows the document
  await render({_id: 'drafts.pg2', title: 'Empty', sections: sets.sections, layoutSpec: sets.layoutSpec}, 'page')
  await frame()
}
check('the empty ones ask for their content in the box', (await page.locator('[data-pick]').count()) >= 2 && (await page.locator('[data-video-address]').count()) === 1)
n0 = (await patches()).length
await page.locator('[data-video-address]').fill('https://youtu.be/abc')
await page.locator('[data-video-address]').press('Enter'); await frame()
ps = await patches()
check('a video box takes its address', ps.length === n0 + 1 && Object.values(ps[ps.length - 1][0].set)[0] === 'https://youtu.be/abc' && /items\[_key=="[^"]+"\]\.url$/.test(Object.keys(ps[ps.length - 1][0].set)[0]))
n0 = ps.length
page.once('dialog', (d) => d.accept())
await page.locator('[data-cell]').first().click({position: {x: 5, y: 5}}); await frame()
await page.locator('[data-remove]').click(); await frame()
ps = await patches()
const gone = Object.assign({}, ...ps[ps.length - 1].map((o) => o.set ?? {}))
check('Remove takes the box and its content off together', ps.length === n0 + 1 && gone.sections.length === 4 && JSON.parse(gone.layoutSpec).boxes.length === 4)
n0 = ps.length
await render({_id: 'drafts.pg2', title: 'Empty', sections: gone.sections, layoutSpec: gone.layoutSpec}, 'page'); await frame()
await page.getByRole('button', {name: 'Undo', exact: true}).click(); await frame()
ps = await patches()
const undone = Object.assign({}, ...ps[ps.length - 1].map((o) => o.set ?? {}))
check('Undo puts the box and its content back together', ps.length === n0 + 1 && undone.sections?.length === 5 && JSON.parse(undone.layoutSpec).boxes.length === 5)
await render({_id: 'drafts.pg2', title: 'Empty', sections: undone.sections, layoutSpec: undone.layoutSpec}, 'page'); await frame()
await page.locator('[data-redo]').click(); await frame()
ps = await patches()
const redone = Object.assign({}, ...ps[ps.length - 1].map((o) => o.set ?? {}))
check('Redo takes the box and its content off again, together', redone.sections?.length === 4 && JSON.parse(redone.layoutSpec).boxes.length === 4)

/* Looks on the phone's stack */
await page.evaluate(() => window.__unmount()); await frame()
await render({_id: 'drafts.cs3', title: 'A project', sections, layoutSpec: spec})
await page.locator('[data-format="phone"]').click(); await frame()
await page.locator('[data-phone-row="1"]').click()
await page.locator('[data-looks]').click(); await frame()
n0 = (await patches()).length
await page.locator('[data-arrangement="cluster"]').click(); await frame()
ps = await patches()
check('Looks sets a media row\'s Arrangement', ps.length === n0 + 1 && ps[ps.length - 1][0].set['sections[_key=="r1"].arrangement'] === 'cluster')
await page.locator('[data-edge]').click(); await frame()
ps = await patches()
check('and Edge to edge', ps[ps.length - 1][0].set['sections[_key=="r1"].edgeToEdge'] === true)
await page.locator('[data-phone-row="0"]').click()
check('a text block has no Looks', (await page.locator('[data-looks]').count()) === 0)

check('no page errors', errors.length === 0, errors.join('; '))
await browser.close()
console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
