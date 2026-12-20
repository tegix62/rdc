/*
  The Layout view on a blog post (studio/components/PostLayoutView.tsx):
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

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1300, height: 2600}})
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
await page.route(/cdn\.sanity\.io/, (r) => r.abort())
await page.setContent('<body style="margin:0"><div id=app style="width:1100px"></div>')
await page.addScriptTag({content: bundle})
const render = (displayed) => page.evaluate((d) => window.__render({documentId: 'post1', document: {displayed: d}}), displayed)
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
await page.getByRole('button', {name: 'Grid', exact: true}).click(); await frame()
const vov = await page.evaluate(() => {
  const g = document.querySelector('[data-grid]'); const gr = g.getBoundingClientRect()
  const b = parseFloat(getComputedStyle(g).getPropertyValue('--b'))
  const ys = [...g.querySelectorAll('[data-cell] p[data-key]')].map((el) => { const s = document.createElement('i'); s.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; el.prepend(s); const y = s.getBoundingClientRect().bottom - gr.top; s.remove(); return y })
  return {on: g.hasAttribute('data-baseline'), bg: getComputedStyle(g).backgroundImage, b, ys}
})
check('Lines draws the baseline in the view', vov.on && /repeating-linear-gradient/.test(vov.bg))
check('and every line\'s baseline is on a drawn line (a whole number of baselines down)', vov.ys.every((y) => { const r = y / vov.b; return Math.abs(r - Math.round(r)) * vov.b <= 0.5 }))
await page.getByRole('button', {name: 'Grid', exact: true}).click(); await frame()
const restCount = await page.locator('[data-rest] [data-piece]').count()
check('pieces past the last box are listed below, as on the page', restCount === expected.rest.length, `${restCount} vs ${expected.rest.length}`)
const restPics = await page.evaluate(() => [...document.querySelectorAll('[data-rest] [data-piece]')].filter((p) => p.querySelector('img, [data-picture]')).map((p) => { const r = p.getBoundingClientRect(); return r.height / r.width }))
check('a picture in the list below keeps its own proportions (800x600)', restPics.length > 0 && restPics.every((q) => Math.abs(q - 0.75) < 0.02), JSON.stringify(restPics))

/* scaling */
const sizeAt = async (w) => {
  await page.evaluate((w) => { document.getElementById('app').style.width = w + 'px' }, w)
  await frame(); await frame()
  return page.evaluate(() => {
    const t = [...document.querySelectorAll('[data-cell]')].find((c) => c.querySelector('p'))
    return {font: parseFloat(getComputedStyle(t.querySelector('p')).fontSize), cells: [...document.querySelectorAll('[data-cell]')].map((c) => c.getAttribute('data-style'))}
  })
}
const a = await sizeAt(1104), b = await sizeAt(700), c = await sizeAt(1100)
check('at the page\'s width the text is 18px', Math.abs(a.font - 18) < 0.5, `${a.font}`)
check('the text scales with the pane', Math.abs(b.font - (18 * 700) / 1104) < 0.5, `${b.font}`)
check('placement does not depend on the pane\'s width', JSON.stringify(a.cells) === JSON.stringify(b.cells) && JSON.stringify(a.cells) === JSON.stringify(c.cells))

/* following the draft */
await page.evaluate(() => { window.__placements = 0 })
const longer = [...body, blk('p7', 'ADDED paragraph about the late arrival of the proofs.')]
await page.evaluate(([b, l, sp]) => { for (let i = 0; i < 5; i++) window.__render({documentId: 'post1', document: {displayed: {_id: 'drafts.post1', body: i === 4 ? l : b, layoutSpec: sp}}}) }, [body, longer, spec])
await frame()
check('an edited draft shows up', (await cellInfo()).some((x) => x.text.includes('ADDED') ) || (await page.locator('[data-rest]').innerText()).includes('ADDED'))
const placements = await page.evaluate(() => window.__placements)
check('placement runs at most once per frame while the draft changes', placements <= 2, `${placements} runs for 5 renders in one frame`)

/* the pane at the page's own width from here on, so a unit is a whole number of pixels' worth */
await page.evaluate(() => { document.getElementById('app').style.width = '1100px' })
await frame(); await frame()
const patches = () => page.evaluate(() => (window.__patches ?? []).length)
const resetTo = async (sp) => { await page.evaluate(() => { window.__patches = [] }); await render({_id: 'drafts.post1', body, layoutSpec: sp}); await frame(); await frame() }
const saved = () => page.evaluate(() => JSON.parse(window.__patches[0].map((o) => o.set?.layoutSpec).find(Boolean)))
const more = async () => { if (!(await page.locator('[data-more-panel]').count())) { await page.locator('[data-more]').click(); await frame() } } // Zoom, Undo, Free and the modes are folded under More
const centre = async (sel) => { const b = await page.locator(sel).boundingBox(); return {x: b.x + b.width / 2, y: b.y + b.height / 2} }
const unitPx = (await page.locator('[data-grid]').boundingBox()).width / 52
const lat = L.layoutLattice(layout)
const drag = async (from, dx, dy) => {
  await page.mouse.move(from.x, from.y); await page.mouse.down()
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + (dx * i) / 8, from.y + (dy * i) / 8)
  const during = { patches: await patches(), wire: await page.locator('[data-wire]').count(), ghost: await page.locator('[data-ghost]').count(), drop: await page.locator('[data-drop]').count() }
  await page.mouse.up(); await frame(); await frame()
  return during
}
const cellOf = (l, kind) => L.postCells(l, body).cells.find((c) => (kind === 'text') === (c.piece.items[0]?._type === 'block'))
const sameBoxes = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/* click selects, writes nothing */
await resetTo(spec)
const pic = cellOf(layout, 'picture')
await page.mouse.click(...Object.values(await centre(`[data-cell][data-index="${pic.index}"]`)))
check('a click selects the box', (await page.locator(`[data-cell][data-index="${pic.index}"][data-selected]`).count()) === 1)
check('a click writes nothing', (await patches()) === 0)
await page.keyboard.press('Escape')
check('Escape clears the selection', (await page.locator('[data-selected]').count()) === 0)

/* resize by an edge: one patch, on drop */
await resetTo(spec)
const text = cellOf(layout, 'text')
const base = L.bakeView(layout)
let pick = null
for (const edge of ['left', 'right', 'top', 'bottom'])
  for (const d of [-12, -8, -4, -2, 2, 4, 8, 12]) if (!pick && !sameBoxes(L.resizeBox(base, lat, text.index, edge, d, {free: false}), base)) pick = {edge, d}
check('the fixture has an edge drag that changes the layout', pick !== null, JSON.stringify(pick))
const px = Math.round(pick.d * unitPx)
const horizontal = pick.edge === 'left' || pick.edge === 'right'
await page.mouse.click(...Object.values(await centre(`[data-cell][data-index="${text.index}"]`)))
const handle = await centre(`[data-cell][data-index="${text.index}"] [data-handle="${pick.edge}"]`)
const mid = await drag(handle, horizontal ? px : 0, horizontal ? 0 : px)
check('nothing is written while dragging', mid.patches === 0)
check('while dragging, the boxes are shown as drawn', mid.wire > 0, `${mid.wire} wireframe boxes`)
check('one patch on drop', (await patches()) === 1)
const wantW = L.resizeBox(base, lat, text.index, pick.edge, px / unitPx, {free: false})
const gotW = await saved()
check('the saved layout is the layout edit.ts gives for that drag', sameBoxes(gotW.boxes, JSON.parse(JSON.stringify(wantW.boxes))))
/* a picture the text now lies over is marked off (pictures may overlap anything); nothing else about it changes */
const placeOf = ({off, ...rest}) => rest
check('only that box changed (a picture it now covers is only marked off)', gotW.boxes.every((b, i) => i === text.index ? !sameBoxes(b, base.boxes[i]) : sameBoxes(placeOf(b), placeOf(base.boxes[i]))), JSON.stringify(gotW.boxes.map((b, i) => [i, b, base.boxes[i]]).filter(([i, b, o]) => i !== text.index && !sameBoxes(b, o))))
check('the patch goes to the post by its published id', await page.evaluate(() => window.__opFor.every(([id, type]) => id === 'post1' && type === 'blogPost')))
check('the wireframe is gone after the drop', (await page.locator('[data-wire]').count()) === 0)

/* a layout viewed mirrored is baked before the first edit */
const flagged = {...layout, mirror: true}
await resetTo(L.serializeLayout(flagged))
const mt = cellOf(flagged, 'text')
const baseM = L.bakeView(flagged)
let mv = null
for (const [dx, dy] of [[0, 120], [0, -120], [60, 0], [-60, 0], [0, 240]]) if (!sameBoxes(L.moveBox(baseM, lat, mt.index, dx / unitPx, dy / unitPx, {free: false}), baseM)) { mv = [dx, dy]; break }
check('the fixture has a move that changes the mirrored layout', mv !== null)
await drag(await centre(`[data-cell][data-index="${mt.index}"]`), mv[0], mv[1])
const gotM = await saved()
check('a mirrored layout is saved without the flag', gotM.mirror === undefined && (await patches()) === 1)
check('and with its boxes as seen, edited as the tool edits them', sameBoxes(gotM.boxes, JSON.parse(JSON.stringify(L.moveBox(baseM, lat, mt.index, mv[0] / unitPx, mv[1] / unitPx, {free: false}).boxes))))

/* Free lets a drop land off the lattice lines */
await resetTo(spec)
await more(); await page.getByRole('button', {name: 'Free', exact: true}).click()
await drag(await centre(`[data-cell][data-index="${pic.index}"]`), 23, 17)
const wantF = L.moveBox(base, lat, pic.index, 23 / unitPx, 17 / unitPx, {free: true})
check('with Free on, the move is the unsnapped one', (await patches()) === 1 && sameBoxes((await saved()).boxes, JSON.parse(JSON.stringify(wantF.boxes))))
await more(); await page.getByRole('button', {name: 'Free', exact: true}).click()

/* text never overlaps text: a push into the other text box stops at the edge */
await resetTo(spec)
const bigDx = Math.round(60 * unitPx)
const wantO = L.moveBox(base, lat, text.index, bigDx / unitPx, 0, {free: false})
await drag(await centre(`[data-cell][data-index="${text.index}"]`), bigDx, 0)
check('a big push goes as far as edit.ts lets it', sameBoxes(wantO, base) ? (await patches()) === 0 : (await patches()) === 1 && sameBoxes((await saved()).boxes, JSON.parse(JSON.stringify(wantO.boxes))))

/* add and remove: a box and the block it holds go together */
await resetTo(spec)
await page.keyboard.press('Escape') // the last drag left its box selected
const count = (l, k) => l.boxes.filter((b) => b.kind === k).length
check('Remove is not offered with nothing selected', (await page.locator('[data-remove]').count()) === 0)
await page.locator('[data-add]').click()
await page.locator('[data-add-kind="image"]').click(); await frame()
check('Add a box, image: one patch', (await patches()) === 1)
const added = await saved()
check('with one more picture box and the others as they were', count(added, 'image') === count(layout, 'image') + 1 && layout.boxes.every((b) => added.boxes.some((a) => a.kind === b.kind && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h))) // ids are given so the new block can be pinned to its box
check('and the post gets the block that fills it', await page.evaluate(() => { const ops = window.__patches[0]; const b = ops.map((o) => o.set?.body).find(Boolean); return Array.isArray(b) && b[b.length - 1]._type === 'mediaRowSection' }))
await resetTo(spec)
await page.locator('[data-add]').click()
await page.locator('[data-add-kind="text"]').click(); await frame()
check('Add a box, text: adds a text box and a paragraph', (await patches()) === 1 && count(await saved(), 'text') === count(layout, 'text') + 1 && await page.evaluate(() => window.__patches[0].map((o) => o.set?.body).find(Boolean).slice(-1)[0]._type === 'block'))
await resetTo(spec)
await page.mouse.click(...Object.values(await centre(`[data-cell][data-index="${pic.index}"]`)))
page.once('dialog', (d) => d.accept())
await page.locator('[data-remove]').click(); await frame()
const dropped = await saved()
check('Remove writes one patch with one box fewer', (await patches()) === 1 && dropped.boxes.length === layout.boxes.length - 1 && count(dropped, 'image') === count(layout, 'image') - 1)
check('and takes its picture off the post', await page.evaluate(() => { const b = window.__patches[0].map((o) => o.set?.body).find(Boolean); return Array.isArray(b) && !b.some((i) => i._key === 'i1') }))
check('and the selection is cleared', (await page.locator('[data-selected]').count()) === 0)
await resetTo(spec)
await page.mouse.click(...Object.values(await centre(`[data-cell][data-index="${pic.index}"]`)))
page.once('dialog', (d) => d.accept())
await page.keyboard.press('Delete'); await frame()
check('the Delete key does the same', (await patches()) === 1 && (await saved()).boxes.length === layout.boxes.length - 1)

/* moving content: pins */
const pointOn = async (sel) => centre(sel)
const toContent = async () => { await more(); await page.getByRole('button', {name: 'Content', exact: true}).click(); await frame() }
const toBoxes = async () => { await more(); await page.getByRole('button', {name: 'Boxes', exact: true}).click(); await frame() }
const cellForKey = (l, key) => L.postCells(l, body).cells.find((c) => c.piece.items.some((i) => i._key === key))
const withIds = L.ensureIds(L.bakeView(layout))
const specIds = L.serializeLayout(withIds)
const cellSel = (c) => `[data-cell][data-index="${c.index}"]`
const restPoint = async () => { const b = await page.locator('[data-rest]').boundingBox(); return {x: b.x + 20, y: b.y + 20} }
const dragTo = async (from, to) => drag(from, to.x - from.x, to.y - from.y)

await resetTo(spec)
await page.keyboard.press('Escape')
await toContent()
const c1 = cellForKey(layout, 'i1'), c2 = cellForKey(layout, 'i2')
const mid1 = await dragTo(await pointOn(cellSel(c1)), await pointOn(cellSel(c2)))
check('dragging content shows a ghost and the box it would go to, and writes nothing yet', mid1.patches === 0 && mid1.ghost === 1 && mid1.drop === 1, JSON.stringify(mid1))
check('a picture dropped on another picture box swaps them: one patch', (await patches()) === 1)
const sw = await saved()
const idA = sw.boxes[c1.index].id, idB = sw.boxes[c2.index].id
check('boxes get ids, and both pictures are pinned where they now sit', !!idA && !!idB && idA !== idB && sw.pins.i1 === idB && sw.pins.i2 === idA)
check('the pinned layout reads back and holds no asset reference', (() => { try { L.parseLayout(JSON.stringify(sw)) } catch { return false } return !/image-|cdn\.sanity|\.jpg/.test(JSON.stringify(sw)) })())
check('the page puts them there (pinTakes for both)', L.pinTakes(sw, body, 'i1') && L.pinTakes(sw, body, 'i2'))

/* a paragraph to the other text box */
await resetTo(specIds)
const t1c = L.postCells(withIds, body).cells.filter((c) => c.piece.items[0]?._type === 'block')
const t2id = withIds.boxes[t1c[1].index].id
const keys = body.filter((b) => b._type === 'block').map((b) => b._key)
const takes = (k) => L.pinTakes(L.pinItem(withIds, L.dragUnit(body, k), t2id), body, L.dragUnit(body, k))
const ok = keys.find((k) => takes(k) && !t1c[1].piece.items.some((i) => i._key === k) ) // a paragraph that is not already first in the second box
const bad = keys.find((k) => !takes(k))
check('the fixture has a drop that takes and one that does not', !!ok && !!bad, `${ok} / ${bad}`)
const paraPoint = async (k) => pointOn(`[data-cell] p[data-key="${k}"]`)
await dragTo(await paraPoint(ok), await pointOn(cellSel(t1c[1])))
check('a paragraph dropped on the other text box pins its unit there: one patch', (await patches()) === 1 && (await saved()).pins[L.dragUnit(body, ok)] === t2id)
await resetTo(specIds)
await dragTo(await paraPoint(bad), await pointOn(cellSel(t1c[1])))
check('a drop the page could not honour saves nothing', (await patches()) === 0)

/* back out: dropping a pinned item on the list below unpins it */
const pinnedSpec = L.serializeLayout(L.pinItem(withIds, 'i1', withIds.boxes[c1.index].id))
await resetTo(pinnedSpec)
check('a pinned item shows a mark', (await page.locator(`${cellSel(c1)} [data-pinned]`).count()) === 1)
check('and an unpinned one does not', (await page.locator(`${cellSel(c2)} [data-pinned]`).count()) === 0)
await dragTo(await pointOn(cellSel(c1)), await restPoint())
check('dropping a pinned item on the list below removes its pin: one patch', (await patches()) === 1 && (await saved()).pins === undefined)
await resetTo(spec)
await dragTo(await pointOn(cellSel(c1)), await restPoint())
check('dropping an item that was never pinned there saves nothing', (await patches()) === 0)

/* the two modes keep to their own work */
await resetTo(pinnedSpec)
await toBoxes()
const tb = cellForKey(withIds, 'p1')
let moved = null
for (const [dx, dy] of [[0, 120], [0, -120], [60, 0], [-60, 0], [0, 240]]) if (!moved && !sameBoxes(L.moveBox(withIds, lat, tb.index, dx / unitPx, dy / unitPx, {free: false}), withIds)) moved = [dx, dy]
await drag(await centre(cellSel(tb)), moved[0], moved[1])
check('in Boxes mode a drag keeps the pins as they were', (await patches()) === 1 && JSON.stringify((await saved()).pins) === JSON.stringify({i1: withIds.boxes[c1.index].id}))

/* review fixes: letting go with nothing below the grid, and boxes with nothing in them */
const bodyOne = body.filter((x) => x._key !== 'i2' && x._key !== 'i3')
const renderWith = async (b, sp) => { await page.evaluate(() => { window.__patches = [] }); await render({_id: 'drafts.post1', body: b, layoutSpec: sp}); await frame(); await frame() }
const bodyTwo = body.filter((x) => x._key !== 'i3')
const withBoxId = L.pinItem(withIds, 'i1', withIds.boxes[cellForKey(withIds, 'i1').index].id)
await renderWith(bodyTwo, L.serializeLayout(withBoxId))
await page.keyboard.press('Escape')
await toContent()
check('with nothing flowing below the grid there is no list below', (await page.locator('[data-rest]').count()) === 0)
const iCell = L.postCells(withBoxId, bodyTwo).cells.find((c) => c.piece.items.some((i) => i._key === 'i1'))
await dragTo(await pointOn(cellSel(iCell)), await pointOn('[data-unpin]'))
check('a pinned item can still be let go: dropped on Unpin, one patch, no pins left', (await patches()) === 1 && (await saved()).pins === undefined)
await renderWith(bodyTwo, spec)
await dragTo(await pointOn(cellSel(iCell)), await pointOn('[data-unpin]'))
check('dropping an item that was never pinned on Unpin saves nothing', (await patches()) === 0)

await renderWith(bodyOne, spec)
await toBoxes()
const emptyCount = layout.boxes.length - L.postCells(layout, bodyOne).cells.length
check('a box with nothing in it is listed, so it can be seen', emptyCount > 0 && (await page.locator('[data-empty]').count()) === emptyCount, `${await page.locator('[data-empty]').count()} vs ${emptyCount}`)
await page.locator('[data-empty]').first().click()
check('and it can be selected', (await page.locator('[data-empty][data-selected]').count()) === 1)
await page.keyboard.press('Delete'); await frame()
const afterEmpty = await saved()
check('and deleted: one patch, one box fewer', (await patches()) === 1 && afterEmpty.boxes.length === layout.boxes.length - 1)
await renderWith(body, spec)

/* touch: a finger on a selected box or a grip drags; anywhere else the page scrolls */
const ta = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).touchAction)
const touchDrag = (sel, dx, dy) => page.evaluate(([s, dx, dy]) => {
  const el = document.querySelector(s); const r = el.getBoundingClientRect()
  const x = r.x + r.width / 2, y = r.y + r.height / 2
  const mk = (type, X, Y, buttons) => new PointerEvent(type, {bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: X, clientY: Y, buttons})
  el.dispatchEvent(mk('pointerdown', x, y, 1))
  for (let i = 1; i <= 8; i++) window.dispatchEvent(mk('pointermove', x + (dx * i) / 8, y + (dy * i) / 8, 1))
  window.dispatchEvent(mk('pointerup', x + dx, y + dy, 0))
}, [sel, dx, dy])
await resetTo(spec)
await toBoxes()
await page.keyboard.press('Escape')
check('an unselected box leaves the finger free to scroll', (await ta(`[data-cell][data-index="${text.index}"]`)) !== 'none')
await page.mouse.click(...Object.values(await centre(`[data-cell][data-index="${text.index}"]`)))
check('a selected box takes the finger', (await ta(`[data-cell][data-index="${text.index}"]`)) === 'none')
check('and so do its handles', (await ta(`[data-cell][data-index="${text.index}"] [data-handle="${pick.edge}"]`)) === 'none')
await touchDrag(`[data-cell][data-index="${text.index}"] [data-handle="${pick.edge}"]`, horizontal ? px : 0, horizontal ? 0 : px)
await frame(); await frame()
check('a finger on a handle resizes: one patch', (await patches()) === 1)
await toContent()
check('Content mode: a grip on each box', (await page.locator('[data-grip]').count()) === L.postCells(layout, body).cells.length)
check('the grip takes the finger', (await ta('[data-grip]')) === 'none')
check('the rest of the box leaves it free', (await ta(`[data-cell][data-index="${text.index}"]`)) !== 'none')
await toBoxes()

/* a phone-width pane: the controls wrap, and the layout opens zoomed, panned sideways */
await page.evaluate(() => { document.getElementById('app').style.width = '390px' })
await remount({_id: 'drafts.post1', body, layoutSpec: spec})
await frame(); await frame()
const gridW = async () => (await page.locator('[data-grid]').boundingBox()).width
const rowFits = await page.evaluate(() => { const r = document.querySelector('[data-controls]'); return [...r.children].every((c) => c.getBoundingClientRect().right <= r.getBoundingClientRect().right + 1) })
check('on a phone every control is on screen (the row wraps)', rowFits)
check('a phone-width pane opens zoomed', Math.round(await gridW()) === 780, `${await gridW()}`)
await page.locator('[data-zoom-out]').click(); await frame(); await frame()
check('Zoom out fits the pane', Math.round(await gridW()) === 390, `${await gridW()}`)
await page.evaluate(() => { document.getElementById('app').style.width = '1100px' })
await remount({_id: 'drafts.post1', body, layoutSpec: spec})
check('a wide pane opens at the pane\'s width', Math.round(await gridW()) === 1100, `${await gridW()}`)

/* the Studio's own Editor and Layout tabs switch views, phones included: no Form button */
check('no Form button', (await page.getByRole('button', {name: 'Form', exact: true}).count()) === 0)

/* fit: a wide pane opens at its width; Zoom out draws the whole layout small enough for the window's height */
await page.setViewportSize({width: 1300, height: 700})
await remount({_id: 'drafts.post1', body, layoutSpec: spec})
await frame(); await frame()
check('it opens at the pane\'s width', Math.round((await page.locator('[data-grid]').boundingBox()).width) === 1100)
await page.locator('[data-zoom-out]').click(); await frame(); await frame()
const fitBox = await page.locator('[data-grid]').boundingBox()
check('Zoom out: the whole layout fits the window', fitBox.y + fitBox.height <= 700 + 1 && fitBox.width < 1100, JSON.stringify(fitBox))
check('zoomed out, the boxes are for looking: nothing there takes a drag', await page.locator('[data-cell]').evaluateAll((els) => els.every((e) => getComputedStyle(e).pointerEvents === 'none')))
await page.evaluate(() => { window.__patches = [] })
await page.mouse.click(fitBox.x + fitBox.width / 2, fitBox.y + fitBox.height - 10); await frame(); await frame(); await frame()
check('a click on the small page turns Zoom out off', (await page.locator('[data-zoom-out][aria-pressed="false"]').count()) === 1 && Math.round((await page.locator('[data-grid]').boundingBox()).width) === 1100)
check('and scrolls to the spot clicked, near the bottom of the page', (await page.evaluate(() => window.scrollY)) > 100, String(await page.evaluate(() => window.scrollY)))
check('zooming writes nothing', (await patches()) === 0)
await page.evaluate(() => window.scrollTo(0, 0))
await toBoxes()
check('in Boxes mode every box is outlined', (await page.locator('[data-cell]').evaluateAll((els) => els.every((e) => getComputedStyle(e).outlineStyle === 'solid'))))
await page.setViewportSize({width: 1300, height: 2600})


/* a draft with no real movement still writes nothing */
await resetTo(spec)
await drag(await centre(`[data-cell][data-index="${pic.index}"]`), 2, 1)
check('under 3px is a click, not a drag', (await patches()) === 0)
/* a sketches box with a set: its pictures drawn in the box, not draggable and not a drop target */
{
  const withSet = {...layout, heightUnits: layout.heightUnits + 22, boxes: [...layout.boxes, {kind: 'sketches', x: 0, y: layout.heightUnits + 2, w: 38, h: 18, layer: 0, cols: 1, tiles: 2, set: 'cluster'}]}
  const setIndex = withSet.boxes.length - 1
  await resetTo(L.serializeLayout(withSet))
  await toContent()
  const setCell = `[data-cell][data-index="${setIndex}"]`
  check('a post set is drawn in its box: one tile per picture it took', (await page.locator(`${setCell} [data-tile]`).count()) === 2, String(await page.locator(`${setCell} [data-tile]`).count()))
  const tilesInside = await page.evaluate((sel) => { const c = document.querySelector(sel).getBoundingClientRect(); return [...document.querySelectorAll(sel + ' [data-tile]')].every((t) => { const r = t.getBoundingClientRect(); return r.left >= c.left - 1 && r.top >= c.top - 1 && r.right <= c.right + 1 && r.bottom <= c.bottom + 1 }) }, setCell)
  check('every tile is inside the set box', tilesInside)
  const before = await patches()
  await dragTo(await pointOn(`${setCell} [data-grip]`), await pointOn(cellSel({index: layout.boxes.findIndex((b) => b.kind === 'image')})))
  await frame()
  check('a set cannot be dragged onto a picture box', (await patches()) === before)
  const pic = layout.boxes.findIndex((b) => b.kind === 'image')
  await dragTo(await pointOn(`[data-cell][data-index="${pic}"] [data-grip]`), await pointOn(setCell))
  await frame()
  check('nothing can be dropped on a set', (await patches()) === before)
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
  await page.evaluate(() => { window.__patches = [] })
  await render(hdoc(specIds)); await frame(); await frame()
  await page.keyboard.press('Escape')
  await toContent()
  const other = hc.cells.find((c) => c.piece.items[0]?._key === 'i1')
  await dragTo(await pointOn(cellSel(hcell)), await pointOn(cellSel(other)))
  check('header: dragging it onto another picture box is one patch', (await patches()) === 1, String(await patches()))
  const hs = await saved()
  check('header: it is pinned by the key header to that box, and i1 to the first', hs.pins?.header === hs.boxes[other.index].id && hs.pins?.i1 === hs.boxes[hcell.index].id, JSON.stringify(hs.pins))
  check('header: the saved layout holds no asset reference', !/image-|cdn\.sanity|\.jpg|hdr999/.test(JSON.stringify(hs)))
  check('header: the page would put it there (pinTakes)', L.pinTakes(hs, hbody, 'header') === true)
}

check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300))

await browser.close()
if (failures) { console.log(`${failures} failed`); process.exit(1) }
console.log('all passed')
