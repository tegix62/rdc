/*
  A blog post on the Pages canvas (studio/tools/pages/PostCanvas.tsx, moved from the Layout view):
  mount it in a browser with a stubbed Sanity, give it a post and a layout, and
  check that it places the post the way the page does (postCells), scales with
  the pane, follows the draft, and writes nothing in the read-only stage.

  Usage: node scripts/test-post-layout-view.mjs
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
const outdir = path.join(root, 'node_modules', '.cache', 'post-layout-view')
await mkdir(outdir, {recursive: true})

/* The page's own placement, in Node, for comparison */
await build({
  stdin: {contents: `export * from '${root}/src/lib/layout/lattices.ts'; export * from '${root}/src/lib/layout/deal.ts'; export * from '${root}/src/lib/layout/postFlow.ts'; export * from '${root}/src/lib/layout/spec.ts'; export * from '${root}/src/lib/layout/edit.ts'; export * from '${root}/studio/lib/layoutsModel.ts'; export * from '${root}/studio/lib/postLayoutOps.ts'; export * from '${root}/src/lib/layout/dealForPost.ts'; export * from '${root}/src/lib/layout/postInventory.ts'; export * from '${root}/studio/lib/postDeal.ts';`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'core.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const L = await import(path.join(outdir, 'core.mjs'))

const layout = L.deal({
  lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
  measure: {textRows: (w, c, a) => ({little: 6, some: 14, lots: 30})[a], headRows: () => 4, captionRows: () => 2},
})
const blk = (key, text, style = 'normal') => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const img = (key, id) => ({_type: 'image', _key: key, asset: {_type: 'reference', _ref: `image-${id}-800x600-jpg`}})
const SENTENCE = 'Zebra quartz nobody planned the smudged edition'
const body = [
  blk('h1', 'A heading for the first box', 'h2'),
  blk('p1', `${SENTENCE}, it came from a roller that was never cleaned properly.`),
  blk('p2', 'Typographically it is a mess: the counters fill in, the hairlines vanish, and the italic loses its rhythm entirely.'),
  img('i1', 'aaa111'), img('i2', 'bbb222'), img('i3', 'ccc333'),
  blk('p3', 'But the misregistration gives every copy a different temperament, and collectors noticed before the designers did.'),
  blk('p4', 'A fourth paragraph so that two text boxes both have something to show on the page.'),
  blk('p5', 'A fifth paragraph, still ordinary, to give the second box some weight of its own.'),
  blk('p6', 'A sixth paragraph that closes the run of words.'),
]
const spec = L.serializeLayout(layout)
const expected = L.postCells(layout, body)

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
    contents: `import {createRoot} from 'react-dom/client'; import {createElement} from 'react'; import {PostCanvas} from '${root}/studio/tools/pages/PostCanvas.tsx'
/* The Pages tool mounts PostCanvas with the open post and its write; this stands in for the tool: a write is a patch of ops, as the old view sent them */
const ctl = {current: null}
const View = (props) => {
  const doc = props.document.displayed
  const write = (fields) => { const set = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)); const unset = Object.keys(fields).filter((k) => fields[k] === undefined); const ops = []; if (Object.keys(set).length) ops.push({set}); if (unset.length) ops.push({unset}); (window.__patches ||= []).push(ops) }
  return createElement('div', {style: {position: 'relative', height: 2400}}, createElement(PostCanvas, {doc, write, grid: window.__grid ?? 'six', gridOn: !!window.__lines, zoomOut: !!window.__out, projectId: 'p', dataset: 'd', ctlRef: ctl, onState: () => {}, onEdit: () => {}}))
}
window.__ctl = ctl
const root = createRoot(document.getElementById('app'))
window.__unmount = () => root.render(null)
window.__render = (props) => root.render(createElement(View, props))`,
    resolveDir: root, loader: 'tsx',
  },
  outfile, bundle: true, format: 'iife', platform: 'browser', logLevel: 'error', plugins: [stub],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')}, define: {'process.env.NODE_ENV': '"development"'},
})
const bundle = await readFile(outfile, 'utf8')

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1300, height: 2600}})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
await page.route(/cdn\.sanity\.io/, (r) => r.abort())
await page.setContent('<body style="margin:0"><div id=app style="width:1100px"></div>')
await page.addScriptTag({content: bundle})
const render = (displayed) => page.evaluate((d) => { window.__last = {documentId: 'post1', document: {displayed: d}}; window.__render(window.__last) }, displayed)
const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
const cellInfo = () => page.evaluate(() => [...document.querySelectorAll('[data-cell]')].map((c) => ({style: c.getAttribute('data-style'), text: c.textContent})))

const remount = async (d) => { await page.evaluate(() => { window.__patches = [] }); await page.evaluate(() => window.__unmount()); await render(d); await frame(); await frame(); await frame() }

/* no layout: the post as it reads, its blocks in order, and nothing written by looking */
await page.evaluate(() => { window.__patches = [] })
await render({_id: 'drafts.post1', body})
await frame()
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 5000}).catch(() => undefined)
check('a post with nothing laid out yet opens drawn as it reads, with nothing to opt into', (await page.locator('[data-use-layout], [data-picker]').count()) === 0 && !/Not on the page yet/.test(await page.locator('#app').innerText()))
check('and draws it', (await page.locator('[data-cell]').count()) > 0)
check('nothing was written by looking', (await page.evaluate(() => (window.__patches ?? []).length)) === 0)
{
  const kinds = await page.evaluate(() => [...document.querySelectorAll('[data-cell]')].map((c) => (c.querySelector('p[data-key]') ? 'text' : 'other')))
  const want = body.filter((x, i) => x._type !== 'block' || body[i - 1]?._type !== 'block').map((x) => (x._type === 'block' ? 'text' : 'other'))
  check('one box to each run of paragraphs and each picture, in the order written', kinds.join() === want.join(), `${kinds.join()} vs ${want.join()}`)
}

/* a layout (Studio mounts a new view for a document; the preview above goes with the old one) */
await page.evaluate(() => window.__unmount()); await frame()
await render({_id: 'drafts.post1', body, layoutSpec: spec})
await page.waitForFunction(() => document.querySelectorAll('[data-cell]').length > 0, null, {timeout: 5000}).catch(() => undefined) // placement waits for a frame; React may take more than one to commit
let info = await cellInfo()
check('the view has the page\'s cells', info.length === expected.cells.length && info.length > 0, `${info.length} vs ${expected.cells.length}`)
check('each cell sits where the page puts it', info.every((c, i) => c.style === expected.cells[i].style))
check('text boxes show the real words, once', info.filter((c) => c.text.includes(SENTENCE)).length === 1)
check('the words are set in the site\'s reading face', await page.evaluate(() => [...document.querySelectorAll('[data-cell] p[data-key]')].filter((p) => getComputedStyle(p).fontWeight !== '700').every((p) => /Gothic A1/.test(getComputedStyle(p).fontFamily))))
check('headings in the site\'s heading face', await page.evaluate(() => [...document.querySelectorAll('[data-cell] p[data-key]')].filter((p) => getComputedStyle(p).fontWeight === '700').every((p) => /Inter Tight/.test(getComputedStyle(p).fontFamily))))
check('paragraphs hyphenate and wrap as the page does (lang en, hyphens auto, text-wrap pretty)', await page.evaluate(() => [...document.querySelectorAll('[data-cell] p[data-key]')].filter((p) => getComputedStyle(p).fontWeight !== '700').every((p) => { const s = getComputedStyle(p); return s.hyphens === 'auto' && s.textWrap === 'pretty' && p.closest('[lang="en"]') })))
check('a box\'s last paragraph has no space after it, as on the page', await page.evaluate(() => [...document.querySelectorAll('[data-cell]')].filter((c) => c.querySelector('p[data-key]')).every((c) => { const ps = c.querySelectorAll('p[data-key]'); return getComputedStyle(ps[ps.length - 1]).marginBottom === '0px' })))
await page.evaluate(() => document.fonts.ready); await frame(); await frame()
const viewBase = await page.evaluate(() => {
  const g = document.querySelector('[data-grid]'); const gr = g.getBoundingClientRect(); const b = parseFloat(getComputedStyle(g).getPropertyValue('--b')) // a third of a whole pixel count, about half a lattice unit, as on the page
  const out = []
  for (const el of g.querySelectorAll('[data-cell] p[data-key]')) {
    const pr = document.createElement('i'); pr.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
    el.prepend(pr); const y = pr.getBoundingClientRect().bottom - gr.top; pr.remove()
    const r = ((y % b) + b) % b; out.push(Math.min(r, b - r))
  }
  return {b, n: out.length, worst: Math.max(...out)}
})
check('the view\'s text sits on the baseline (half a lattice unit), as on the page: every paragraph and heading within 0.5px', viewBase.n > 3 && viewBase.worst <= 0.5, JSON.stringify(viewBase))
await page.evaluate(() => { window.__lines = true; window.__render(window.__last) }); await frame()
check('no text lines while nothing moves', (await page.locator('[data-grid][data-baseline]').count()) === 0)
const grabbed = await page.locator('[data-grid] > [data-cell]').first().boundingBox()
await page.mouse.move(grabbed.x + 30, grabbed.y + 30); await page.mouse.down(); await page.mouse.move(grabbed.x + 38, grabbed.y + 34, {steps: 3}); await frame(); await page.waitForTimeout(200)
const vov = await page.evaluate(() => {
  const g = document.querySelector('[data-grid]'); const gr = g.getBoundingClientRect()
  const b = parseFloat(getComputedStyle(g).getPropertyValue('--b'))
  const ys = [...g.querySelectorAll('[data-cell] p[data-key]')].map((el) => { const s = document.createElement('i'); s.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; el.prepend(s); const y = s.getBoundingClientRect().bottom - gr.top; s.remove(); return y })
  return {on: g.hasAttribute('data-baseline'), bg: getComputedStyle(g).backgroundImage, b, ys}
})
await page.mouse.move(grabbed.x + 30, grabbed.y + 30, {steps: 2}); await page.mouse.up(); await frame()
check('the text lines are drawn while a box moves', vov.on && /repeating-linear-gradient/.test(vov.bg))
check('and every line\'s baseline is on a drawn line (a whole number of baselines down)', vov.ys.every((y) => { const r = y / vov.b; return Math.abs(r - Math.round(r)) * vov.b <= 0.5 }))
await page.evaluate(() => { window.__lines = false; window.__render(window.__last) }); await frame()
const restCount = await page.locator('[data-rest] [data-piece]').count()
check('pieces past the last box are listed below, as on the page', restCount === expected.rest.length, `${restCount} vs ${expected.rest.length}`)
const restPics = await page.evaluate(() => [...document.querySelectorAll('[data-rest] [data-piece]')].filter((p) => p.querySelector('img, [data-picture]')).map((p) => { const r = p.getBoundingClientRect(); return r.height / r.width }))
check('a picture in the list below keeps its own proportions (800x600)', restPics.length > 0 && restPics.every((q) => Math.abs(q - 0.75) < 0.02), JSON.stringify(restPics))

/* following the draft */
await page.evaluate(() => { window.__placements = 0 })
const longer = [...body, blk('p7', 'ADDED paragraph about the late arrival of the proofs.')]
await page.evaluate(([b, l, sp]) => { for (let i = 0; i < 5; i++) window.__render({documentId: 'post1', document: {displayed: {_id: 'drafts.post1', body: i === 4 ? l : b, layoutSpec: sp}}}) }, [body, longer, spec])
await frame()
check('an edited draft shows up', (await cellInfo()).some((x) => x.text.includes('ADDED') ) || (await page.locator('[data-rest]').innerText()).includes('ADDED'))
const placements = await page.evaluate(() => window.__placements)
check('placement runs at most once per frame while the draft changes', placements <= 2, `${placements} runs for 5 renders in one frame`)

/* the Pages tool's own test (test-pages-tool.mjs) covers what is done with the boxes: Deal, Shuffle, drag, resize, swap, Remove, zoom */
const frameP = frame
await page.evaluate(() => { document.getElementById('app').style.width = '1100px' })
await frame(); await frame()
const withIds = L.ensureIds(L.bakeView(layout))
const specIds = L.serializeLayout(withIds)
const patches = () => page.evaluate(() => (window.__patches ?? []).length)
const resetTo = async (sp) => { await page.evaluate(() => { window.__patches = [] }); await render({_id: 'drafts.post1', body, layoutSpec: sp}); await frame(); await frame() }
const cellSel = (c) => `[data-cell][data-index="${c.index}"]`
/* a sketches box with a set: its pictures drawn in the box, not draggable and not a drop target */
{
  const withSet = {...layout, heightUnits: layout.heightUnits + 22, boxes: [...layout.boxes, {kind: 'sketches', x: 0, y: layout.heightUnits + 2, w: 38, h: 18, layer: 0, cols: 1, tiles: 2, set: 'cluster'}]}
  const setIndex = withSet.boxes.length - 1
  await resetTo(L.serializeLayout(withSet))
  const setCell = `[data-cell][data-index="${setIndex}"]`
  check('a post set is drawn in its box: one tile per picture it took', (await page.locator(`${setCell} [data-tile]`).count()) === 2, String(await page.locator(`${setCell} [data-tile]`).count()))
  const tilesInside = await page.evaluate((sel) => { const c = document.querySelector(sel).getBoundingClientRect(); return [...document.querySelectorAll(sel + ' [data-tile]')].every((t) => { const r = t.getBoundingClientRect(); return r.left >= c.left - 1 && r.top >= c.top - 1 && r.right <= c.right + 1 && r.bottom <= c.bottom + 1 }) }, setCell)
  check('every tile is inside the set box', tilesInside)
}

/* the header image is a picture box */
{
  const main = {_type: 'image', asset: {_type: 'reference', _ref: 'image-hdr999-800x600-jpg'}}
  const hb = body.filter((b) => b._type !== 'image' || b._key === 'i1') // one body picture: the layout's second picture box is spare
  const hbody = L.withHeader(hb, main, 'The title', withIds)
  const hdoc = (sp, extra = {}) => ({_id: 'drafts.post1', title: 'The title', mainImage: main, body: hb, layoutSpec: sp, ...extra})
  await page.evaluate(() => { window.__patches = [] })
  await render(hdoc(specIds)); await frame(); await frame()
  const hc = L.postCells(withIds, hbody)
  const hcell = hc.cells.find((c) => c.piece.items[0]?._key === 'header')
  const hsrc = hcell ? await page.locator(`${cellSel(hcell)} img`).first().getAttribute('src') : null
  check('header: the view draws the header image in a picture box', !!hcell && /hdr999/.test(hsrc ?? ''), String(hsrc))
  /* a layout with a box for each body picture keeps the banner: the header would push a picture below the grid */
  await render({...hdoc(specIds), body}); await frame(); await frame()
  check('header: with no spare picture box the header is not drawn in the grid (the page keeps the banner)', (await page.locator('img[src*="hdr999"]').count()) === 0)
  await render(hdoc(specIds)); await frame(); await frame()
  const textOnly = L.serializeLayout(L.deal({lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 0, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some', measure: {textRows: () => 14, headRows: () => 4, captionRows: () => 2}}))
  await render(hdoc(textOnly)); await frame(); await frame()
  check('header: a layout with no picture box draws no header image', (await page.locator('img[src*="hdr999"]').count()) === 0)
  await render(hdoc(specIds, {mainImage: {_type: 'image'}})); await frame(); await frame()
  check('header: a header image with no file adds nothing', (await page.locator('img[src*="hdr999"]').count()) === 0)
}
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300))

await browser.close()
if (failures) { console.log(`${failures} failed`); process.exit(1) }
console.log('all passed')
