/*
  The layout tool's core (src/lib/layout/): seeded random, inventory,
  lattices, dealer. Pure TypeScript, bundled with esbuild and run in Node.

  Usage: node scripts/test-layout-core.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {JSDOM} from 'jsdom'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const outdir = path.join(root, 'node_modules', '.cache', 'layout-core')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'core.mjs')
await build({
  stdin: {
    contents: `export * from './src/lib/layout/rng.ts'; export * from './src/lib/layout/lattices.ts'; export * from './src/lib/layout/deal.ts'; export * from './src/lib/layout/render.ts'; export * from './src/lib/layout/spec.ts'; export * from './src/lib/layout/exportCss.ts'; export * from './src/lib/layout/toPost.ts'; export * from './src/lib/layout/postFlow.ts'; export * from './studio/lib/layoutsModel.ts'; export * from './src/lib/layout/edit.ts'; export * from './studio/lib/postLayoutOps.ts';`,
    resolveDir: root, loader: 'ts',
  },
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const L = await import(outfile)

/* Task 1: seeded random and the inventory */
const run = (s) => { const r = L.mulberry32(s); return [r(), r(), r(), r(), r()] }
check('mulberry32(7) repeats', same(run(7), run(7)))
check('different seeds differ', !same(run(7), run(8)))
check('mulberry32 stays in [0,1)', run(3).every((n) => n >= 0 && n < 1))
check('normalizeInventory clamps and floors',
  same(L.normalizeInventory({image: -3, text: 2.7, sketches: 999}), {head: 0, text: 2, image: 0, video: 0, sketches: 60}))

/* Task 2: lattices and guide lines */
for (const [n, c] of [[2, 28], [3, 18], [4, 13], [5, 10], [6, 8]]) {
  const l = L.columnLayer(n)
  check(`columnLayer(${n}) is ${c} units`, l.colUnits === c && n * l.colUnits + (n - 1) * l.gapUnits === 58)
}
check('columnLayer(7) throws', (() => { try { L.columnLayer(7); return false } catch { return true } })())
const M = L.LATTICES.mobile
const edges = [...new Set([...M.starts, ...M.ends])].sort((a, b) => a - b)
check('Gerstner has its 22 edges', same(edges, [0,8,10,12,13,15,18,20,22,24,28,30,34,36,38,40,43,45,46,48,50,58]), edges.join(','))
check('Six is 6 columns of 8', L.LATTICES.six.layers.length === 1 && L.LATTICES.six.layers[0].count === 6 && L.LATTICES.six.layers[0].colUnits === 8)
const rail = L.trackLayer([4, 12, 8, 8, 8, 8], 2)
check('Tufte tracks sum to 58', rail.ends[rail.ends.length - 1] === 58 && rail.starts[0] === 0 && rail.starts[1] === 6)
check('Tufte lattice uses those tracks', same(L.LATTICES.rail.starts, rail.starts) && same(L.LATTICES.rail.ends, rail.ends))
const g = L.guideLines(M)
check('units 10 and 48 are both start and end', g.filter((x) => x.mark === 'both').map((x) => x.pos).join() === '10,48')
check('guideLines ascending, one per position', g.every((x, i) => i === 0 || x.pos > g[i - 1].pos))
check('guidePx: end at 8 is 79, start at 10 is 100',
  L.guidePx({pos: 8, mark: 'end'}, 10) === 79 && L.guidePx({pos: 10, mark: 'start'}, 10) === 100 && L.guidePx({pos: 10, mark: 'both'}, 10) === 100)

/* Task 3: the dealer */
const measure = {
  textRows: (w, cols, amount) => ({little: 6, some: 14, lots: 30})[amount],
  headRows: () => 4,
  captionRows: () => 2,
}
const ids = ['mobile', 'six', 'rail']
const LOOSE = [0, 0.3, 0.6, 1]
const inv = {head: 1, text: 6, image: 3, video: 1, sketches: 12}
const dealOf = (id, seed, loose = 0, inventory = inv, m = measure, amount = 'some') =>
  L.deal({lattice: L.LATTICES[id], inventory, seed, loose, amount, measure: m})
const foot = (b) => ({x: b.x, y: b.y, w: b.w, h: b.h + (b.caption ? b.caption.rows : 0)})
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const anyOverlap = (boxes) => boxes.some((a, i) => boxes.slice(i + 1).some((b) => hit(foot(a), foot(b))))
const count = (lay, kind) => lay.boxes.filter((b) => b.kind === kind).length

let bad = 0
for (const id of ids) for (let s = 1; s <= 200; s++) {
  const lay = dealOf(id, s, LOOSE[s % 4])
  const ok = Object.keys(lay.unplaced).length === 0 && count(lay, 'head') === 1 && count(lay, 'text') === 6 &&
    count(lay, 'image') === 3 && count(lay, 'video') === 1 && count(lay, 'sketches') === 1 &&
    lay.boxes.find((b) => b.kind === 'sketches').tiles === 12
  if (!ok) bad++
}
check('every piece is placed, 200 seeds x 3 lattices', bad === 0, `${bad} bad`)

const inPage = (lay) => lay.boxes.every((b) => b.x >= 0 && b.x + b.w <= 58 && b.y >= 0 && Number.isInteger(b.y) && Number.isInteger(b.h) && Number.isInteger(b.w))
let offLattice = 0, nonSquare = 0, outPage = 0, textLayer = 0
for (let s = 1; s <= 200; s++) {
  const lay = dealOf('mobile', s, 0)
  if (!inPage(lay)) outPage++
  for (const b of lay.boxes) {
    if (b.kind === 'head') continue
    if (!L.LATTICES.mobile.starts.includes(b.x) || !L.LATTICES.mobile.ends.includes(b.x + b.w)) offLattice++
    if (b.kind === 'image' && b.w !== b.h) nonSquare++
    if (b.kind === 'text' && (L.LATTICES.mobile.layers[b.layer].count > 4 || b.w < 13)) textLayer++
  }
}
check('Mobile edges sit on lattice starts and ends', offLattice === 0, `${offLattice} violations`)
check('Mobile pictures are blocks of modules and vary in shape at loose 0', nonSquare > 30, `${nonSquare} non-square`)
check('boxes are whole units and inside the page', outPage === 0, `${outPage}`)
check('Mobile text uses 2 to 4 columns and is at least 13 units wide', textLayer === 0, `${textLayer}`)

let overlaps = 0, textOnText = 0
for (const id of ids) for (let s = 1; s <= 200; s++) {
  if (anyOverlap(dealOf(id, s, 0.3).boxes)) overlaps++
  for (const lo of LOOSE) {
    const t = dealOf(id, s, lo).boxes.filter((b) => b.kind === 'text' || b.kind === 'head')
    if (anyOverlap(t)) textOnText++
  }
}
check('no overlaps at loose 0.3', overlaps === 0, `${overlaps}`)
check('text never overlaps text at any loose', textOnText === 0, `${textOnText}`)

let offLow = 0, offLeft = 0, offSeen = 0
for (const id of ids) for (let s = 1; s <= 200; s++) {
  for (const lo of [0, 0.3]) if (dealOf(id, s, lo).boxes.some((b) => b.off)) offLow++
  const lay = dealOf(id, s, 1)
  const l = L.LATTICES[id]
  if (lay.boxes.some((b) => b.off)) offSeen++
  for (const b of lay.boxes) {
    if (b.kind === 'head') continue
    const left = !l.starts.includes(b.x) || !l.ends.includes(b.x + b.w)
    if (left && !b.off) offLeft++
  }
}
check('no off-lattice boxes below loose 0.6', offLow === 0, `${offLow}`)
check('every box that leaves the lattice is marked off', offLeft === 0, `${offLeft}`)
check('loose 1 does break the lattice sometimes', offSeen > 0, `${offSeen} layouts`)

{
  const h = dealOf('mobile', 4, 0, {head: 3}).boxes.filter((b) => b.kind === 'head')
  check('headers carry their size in rows (first big, the rest smaller)', h.length === 3 && h.every((b) => Number.isInteger(b.rows) && b.rows >= 2) && h[0].rows >= 5 && h[1].rows <= 3, h.map((b) => b.rows).join())
}
{
  let n = 0, multi = 0, narrow = 0, wideImg = 0
  for (let sd = 1; sd <= 60; sd++) {
    const lay = dealOf('mobile', sd, 0, {text: 6, image: 6})
    for (const b of lay.boxes) {
      if (b.kind === 'text') { n++; if (!Number.isInteger(b.tcols) || b.tcols < 1) narrow++; if (b.tcols > 1) multi++ }
      if (b.kind === 'image' && b.w >= 38) wideImg++
    }
  }
  check('text boxes carry their column count, many run in several columns', n > 100 && narrow === 0 && multi > n * 0.3, `${n} text, ${multi} multi, ${narrow} bad`)
  check('some pictures run wide, as they did before the ranges were capped', wideImg > 15, `${wideImg}`)
  const t = dealOf('mobile', 7, 0, {text: 1}).boxes[0]
  const inner = (t.w - (t.tcols - 1) * 2) / t.tcols
  check('the columns inside a text box are as wide as the lattice columns it spans', Number.isInteger(inner) && inner >= 13, `${t.w} wide, ${t.tcols} columns -> ${inner}`)
}
check('deal is deterministic', same(dealOf('mobile', 5, 0.3), dealOf('mobile', 5, 0.3)))
check('another seed deals another layout', !same(dealOf('mobile', 5, 0.3).boxes, dealOf('mobile', 6, 0.3).boxes))

for (const id of ids) {
  const e = dealOf(id, 1, 0.3, {})
  const json = JSON.stringify(e)
  check(`${id}: empty inventory is an empty screen, no NaN`, e.boxes.length === 0 && e.heightUnits >= e.headerUnits + 58 && !json.includes('null'))
  const h = dealOf(id, 1, 0.3, {head: 1})
  check(`${id}: header only gives one header box`, h.boxes.length === 1 && h.boxes[0].kind === 'head')
}
const t0 = Date.now()
const big = dealOf('mobile', 3, 0.3, {image: 60, text: 40})
check('large inventory terminates, places all, page grows', Date.now() - t0 < 2000 && Object.keys(big.unplaced).length === 0 &&
  big.boxes.length === 100 && big.heightUnits > 58 * 3, `${Date.now() - t0}ms, height ${big.heightUnits}`)
for (const [name, rows] of [['zero rows', () => 0], ['absurd rows', () => 1e9], ['NaN rows', () => NaN]]) {
  for (const id of ids) {
    const lay = dealOf(id, 2, 0, {text: 3}, {...measure, textRows: rows})
    check(`${id}: text with ${name} keeps 2..${120} rows and stays in the page`,
      lay.boxes.every((b) => b.h >= 2 && b.h < 2000) && inPage(lay) && Object.keys(lay.unplaced).length === 0)
  }
}

/* Task 5: the shared renderer and the type switch */
const sty = L.typeStyles('site')
check('site body leading is a whole number of units', Number.isInteger(sty.body.leadingUnits) && sty.body.leadingUnits >= 1)
check('every site style leads in whole units', Object.values(sty).every((t) => Number.isInteger(t.leadingUnits)))
check("typeStyles('own') without a list gives plain placeholders", Object.keys(L.typeStyles('own')).join() === 'display,headline,deck,body,caption')
const ownSet = {...sty, body: {...sty.body, family: 'Own Face', sizePx: 13}}
check("typeStyles('own', list) returns the list", L.typeStyles('own', ownSet).body.family === 'Own Face')

const rl = dealOf('mobile', 11, 0)
const mob = L.LATTICES.mobile
const htmlOf = (o = {}, lay = rl, lat = mob) => L.renderLayout(lay, lat, {types: sty, ...o})
const doc = (h) => new JSDOM(`<body>${h}</body>`).window.document
const px = (el, k) => parseFloat(el.style[k])
{
  const d = doc(htmlOf({guides: false}))
  const els = [...d.querySelectorAll('[data-box]')]
  check('one element per box', els.length === rl.boxes.length, `${els.length}/${rl.boxes.length}`)
  check('boxes sit at unit values times unitPx', els.every((el, i) => {
    const b = rl.boxes[Number(el.dataset.box)]
    return px(el, 'left') === b.x * 10 && px(el, 'top') === b.y * 10 && px(el, 'width') === b.w * 10 && px(el, 'height') === b.h * 10
  }))
  check('guides false emits no guide elements', d.querySelectorAll('[data-guide]').length === 0)
}
{
  const d = doc(htmlOf({guides: true}))
  const g = [...d.querySelectorAll('[data-guide]')]
  check('one guide line per distinct position', g.length === L.guideLines(mob).length, `${g.length}`)
  check('a start-and-end position renders one line at 100px', g.filter((e) => px(e, 'left') === 100).length === 1)
  check('a right edge is drawn at 79px for unit 8', g.some((e) => px(e, 'left') === 79 && e.dataset.guide === 'end'))
}
for (const opts of [{}, {guides: true, baseline: true, vals: true}, {mirror: true, flip: true}]) {
  const h = htmlOf(opts)
  check(`no transparency in the markup (${Object.keys(opts).join('+') || 'default'})`, !/opacity|rgba|alpha|transparent|hsla/i.test(h))
}
{
  const before = JSON.stringify(rl)
  const plain = htmlOf({guides: true})
  const flipped = htmlOf({guides: true, mirror: true, flip: true})
  const strip = (h) => h.replace(/^<div[^>]*data-view[^>]*>/, '')
  check('mirror and flip change only the wrapper', plain !== flipped && strip(plain) === strip(flipped) && /scale/.test(flipped.match(/^<div[^>]*>/)[0]))
  check('rendering never changes the stored layout', JSON.stringify(rl) === before)
}
{
  const vals = doc(htmlOf({vals: true}))
  check('vals replaces text with flat bars', vals.querySelectorAll('[data-box] [data-fit]').length === 0 && vals.querySelectorAll('[data-bar]').length > 0)
}
{
  const withCap = {...rl, boxes: rl.boxes.map((b, i) => (i === 1 ? {...b, caption: {rows: 3}} : b))}
  const d = doc(htmlOf({}, withCap))
  const el = d.querySelector('[data-box="1"]')
  const cap = [...el.querySelectorAll('[data-fit]')].find((e) => /caption/i.test(e.textContent))
  check('a caption starts a full unit below its picture and stays inside its rows', px(cap, 'top') >= withCap.boxes[1].h * 10 + 10 && px(cap, 'top') + px(cap, 'height') <= (withCap.boxes[1].h + 3) * 10)
}
{
  const flags = {...rl, mirror: true, flip: true}
  check('a layout carrying mirror and flip renders as the view options do', htmlOf({}, flags) === htmlOf({mirror: true, flip: true}) && JSON.stringify(rl).includes('mirror') === false)
  const rt = L.parseLayout(L.serializeLayout(flags))
  check('mirror and flip survive saving', rt.mirror === true && rt.flip === true)
  check('parseLayout refuses non-boolean flags', (() => { try { L.parseLayout(JSON.stringify({...flags, mirror: 'yes'})); return false } catch { return true } })())
}
{
  const d = doc(htmlOf({}))
  const bad = [...d.querySelectorAll('[data-kind="text"] [data-fit]')].filter((e) => {
    const b = rl.boxes[Number(e.closest('[data-box]').dataset.box)]
    return px(e, 'height') !== Math.floor(b.h / sty.body.leadingUnits) * sty.body.leadingUnits * 10
  })
  check('text is cut at a whole line, so no line is cut in half', d.querySelectorAll('[data-kind="text"] [data-fit]').length > 0 && bad.length === 0, `${bad.length} wrong`)
}
{
  const hs = {...rl, boxes: [{kind: 'head', x: 0, y: 0, w: 58, h: 12, layer: 0, cols: 2, rows: 6}]}
  const hd = doc(htmlOf({}, hs)).querySelector('[data-kind="head"] [data-fit]')
  check('a header is set at the size its box carries (0.78 of the leading)', !!hd && hd.style.cssText.includes('font-size: 47px') && hd.style.cssText.includes('line-height: 60px'), hd && hd.style.cssText.slice(0, 160))
  const a = L.placeholderText(5, 400), b2 = L.placeholderText(5, 400), c = L.placeholderText(6, 400)
  check('placeholder text is seeded: same seed same words, another seed other words', a === b2 && a !== c && a.length >= 400 && !/Placeholder/.test(a))
  check('text boxes get different words', (() => { const t = [...doc(htmlOf()).querySelectorAll('[data-kind="text"] [data-fit]')].map((e) => e.textContent.slice(0, 40)); return t.length < 2 || new Set(t).size === t.length })())
}
{
  const two = {...rl, boxes: [{kind: 'text', x: 0, y: 10, w: 28, h: 20, layer: 3, cols: 2, tcols: 2}]}
  const e = doc(htmlOf({}, two)).querySelector('[data-kind="text"] [data-fit]')
  check('a text box with 2 columns renders in 2 columns, gap 2 units, filled column by column', /column-count:\s*2/.test(e.style.cssText) && /column-gap:\s*20px/.test(e.style.cssText) && /column-fill:\s*auto/.test(e.style.cssText), e.style.cssText.slice(0, 200))
}
check('an off box is marked', doc(htmlOf({}, {...rl, boxes: rl.boxes.map((b, i) => (i === 1 ? {...b, off: true} : b))})).querySelectorAll('[data-off]').length === 1)

/* Task 6: save format and the privacy guard */
{
  const lay = dealOf('mobile', 31, 0.3)
  const round = L.parseLayout(L.serializeLayout(lay))
  check('a saved layout round-trips unchanged (the full box list, not the seed)', same(round, lay))
  const thrown = (f) => { try { f(); return false } catch { return true } }
  check('parseLayout refuses another version', thrown(() => L.parseLayout('{"v":2}')))
  check('parseLayout refuses missing fields', thrown(() => L.parseLayout(JSON.stringify({v: 1, latticeId: 'mobile'}))))
  check('parseLayout refuses text that is not JSON', thrown(() => L.parseLayout('not json')))
  const dirty = (v) => ({...lay, boxes: [{...lay.boxes[0], caption: {rows: 2, text: v}}]})
  for (const v of ['image-abc123-800x600-jpg', 'file-9f8e7d6c5b4a-pdf', 'rooms/acme/hero-1.jpg', 'https://cdn.sanity.io/images/x/y/abc-10x10.png']) {
    check(`assertNoAssetRefs throws for ${v}`, thrown(() => L.assertNoAssetRefs(dirty(v))))
  }
  check('assertNoAssetRefs passes for dealt layouts', !thrown(() => { for (const id of ids) for (let s = 1; s <= 50; s++) L.assertNoAssetRefs(dealOf(id, s, 0.6)) }))
  check('parseLayout refuses an unknown box kind', thrown(() => L.parseLayout(JSON.stringify({...lay, boxes: [{...lay.boxes[0], kind: '<img onerror=x>'}]}))))
  check('parseLayout refuses a bad column count', thrown(() => L.parseLayout(JSON.stringify({...lay, boxes: [{...lay.boxes[0], tcols: 'two'}]}))))
  check('parseLayout refuses a non-numeric caption or tiles', thrown(() => L.parseLayout(JSON.stringify({...lay, boxes: [{...lay.boxes[0], caption: {rows: '<b>'}}]}))) && thrown(() => L.parseLayout(JSON.stringify({...lay, boxes: [{...lay.boxes[0], tiles: 'x'}]}))))
  check('serializeLayout refuses an asset ref', thrown(() => L.serializeLayout(dirty('image-abc123-800x600-jpg'))))
}

/* Task 7: the Layouts tool's state */
{
  const s0 = L.initialState()
  const step = (s, kind, delta) => L.reduce(s, {type: 'step', kind, delta})
  check('stepping Header below 0 stays 0', step(step(s0, 'head', -1), 'head', -1).inventory.head === 0 && step(s0, 'head', -5).inventory.head === 0)
  check('Sketches step by 4', step(L.reduce(s0, {type: 'step', kind: 'sketches', delta: 0}), 'sketches', 1).inventory.sketches === 4 &&
    step(step(s0, 'sketches', 1), 'sketches', 1).inventory.sketches === 8 && step(step(s0, 'sketches', 1), 'sketches', -1).inventory.sketches === 0)
  check('other kinds step by 1', step(s0, 'image', 1).inventory.image === s0.inventory.image + 1)
  check('counts stop at 60', step({...s0, inventory: {...s0.inventory, image: 60}}, 'image', 1).inventory.image === 60)
  const wall = L.dealWall({...s0, inventory: {head: 1, text: 2, image: 3, video: 0, sketches: 0}}, measure, 100, 6)
  const s1 = L.reduce(s0, {type: 'deal', wall})
  check('deal carries the new wall and selects the first', s1.wall.length === 6 && s1.selected === 0)
  check('setLattice clears the wall', L.reduce(s1, {type: 'setLattice', id: 'six'}).wall.length === 0 && L.reduce(s1, {type: 'setLattice', id: 'six'}).lattice === 'six')
  const s2 = L.reduce(s1, {type: 'select', index: 2})
  const s3 = L.reduce(s2, {type: 'keep'})
  const t3 = L.reduce(s3, {type: 'toggle', key: 'mirror'})
  check('toggle mirror leaves wall, selected and kept alone', t3.view.mirror === true && t3.wall === s3.wall && t3.selected === s3.selected && t3.kept === s3.kept)
  check('toggle flips the view key back', L.reduce(t3, {type: 'toggle', key: 'mirror'}).view.mirror === false)
  check('keep appends a copy of the selected layout', s3.kept.length === 1 && same(s3.kept[0], s3.wall[2]) && s3.kept[0] !== s3.wall[2])
  const sk = L.reduce(L.reduce(s1, {type: 'keep', id: 'doc1'}), {type: 'keep', id: 'doc2'})
  check('keep records the saved document id', same(sk.keptIds, ['doc1', 'doc2']) && L.reduce(sk, {type: 'unkeep', index: 0}).keptIds.join() === 'doc2')
  const lk = L.reduce(s0, {type: 'loadKept', layouts: [wall[0], wall[1]], ids: ['a', 'b']})
  check('loadKept fills the kept strip with ids, replacing what was there', lk.kept.length === 2 && same(lk.keptIds, ['a', 'b']) && L.reduce(lk, {type: 'loadKept', layouts: [wall[2]], ids: ['c']}).kept.length === 1)
  const mir = L.reduce(L.reduce(s1, {type: 'toggle', key: 'mirror'}), {type: 'keep'})
  check('keeping a mirrored view keeps it mirrored; the wall layout stays as dealt', mir.kept[0].mirror === true && !mir.kept[0].flip && mir.wall[0].mirror === undefined)
  const both = L.reduce(L.reduce(L.reduce(s1, {type: 'toggle', key: 'mirror'}), {type: 'toggle', key: 'flip'}), {type: 'keep'})
  check('mirror and flip both ride along', both.kept[0].mirror === true && both.kept[0].flip === true)
  check('withView adds only the flags that are on', same(L.withView(wall[0], {mirror: false, flip: false}), wall[0]) && L.withView(wall[0], {mirror: false, flip: true}).flip === true)
  check('unkeep removes it', L.reduce(s3, {type: 'unkeep', index: 0}).kept.length === 0)
  check('keep with an empty wall does nothing', L.reduce(s0, {type: 'keep'}).kept.length === 0)
  const z = L.dealWall({...s0, inventory: {head: 0, text: 0, image: 0, video: 0, sketches: 0}}, measure, 5, 8)
  check('the all-zero inventory deals a wall of empty layouts', z.length === 8 && z.every((l) => l.boxes.length === 0))
  check('dealWall is deterministic and the layouts differ in seed', same(L.dealWall(s0, measure, 9, 4), L.dealWall(s0, measure, 9, 4)) && new Set(L.dealWall(s0, measure, 9, 4).map((l) => l.seed)).size === 4)
}

/* Plan 2, Task 1: hand-edit rules */
{
  const six = L.LATTICES.six, mob = L.LATTICES.mobile
  const empty = (lat, boxes) => ({...L.deal({lattice: lat, inventory: {}, seed: 1, loose: 0, amount: 'some', measure}), boxes})
  const img = (x, y, w, h, extra = {}) => ({kind: 'image', x, y, w, h, layer: 0, cols: 1, ...extra})
  const txt = (x, y, w, h) => ({kind: 'text', x, y, w, h, layer: 0, cols: 2})
  const ovl = (a, b) => hit(foot(a), foot(b))
  const mv = (lay, lat, i, dx, dy, free = false) => L.moveBox(lay, lat, i, dx, dy, {free})
  const rs = (lay, lat, i, edge, d, free = false) => L.resizeBox(lay, lat, i, edge, d, {free})

  const m0 = empty(mob, [img(0, 10, 18, 18, {layer: 1, cols: 1})])
  const m1 = mv(m0, mob, 0, 2.4, 11).boxes[0]
  check('move snaps: x on a lattice line, y on a row line, size kept', (mob.starts.includes(m1.x) || mob.ends.includes(m1.x + m1.w)) && m1.y === 30 && m1.w === 18 && m1.h === 18, `${m1.x},${m1.y}`)
  const s0 = empty(six, [img(20, 12, 18, 18), img(0, 40, 8, 8)])
  const r = rs(s0, six, 0, 'right', 6).boxes[0]
  check('resize right snaps only the right edge', r.x === 20 && r.w === 28, `${r.x},${r.w}`)
  const rl2 = rs(s0, six, 0, 'left', -7).boxes[0]
  check('resize left snaps only the left edge and keeps the right edge', rl2.x === 10 && rl2.x + rl2.w === 38, `${rl2.x},${rl2.w}`)
  const rt = rs(s0, six, 0, 'top', 4).boxes[0], rb = rs(s0, six, 0, 'bottom', 5).boxes[0]
  check('resize top keeps the bottom; bottom keeps the top (whole units on Six)', rt.y === 16 && rt.y + rt.h === 30 && rb.y === 12 && rb.h === 23, `${rt.y},${rt.h} ${rb.y},${rb.h}`)

  const t0 = empty(six, [txt(0, 12, 28, 10)])
  const tr = rs(t0, six, 0, 'right', -20).boxes[0]
  check('text never gets narrower than 8 units', tr.w >= 8, `${tr.w}`)
  const t1 = empty(six, [txt(0, 12, 18, 10), txt(30, 12, 18, 10)])
  const tm = mv(t1, six, 1, -25, 0).boxes
  check('text stops at the edge: no overlap and it moved toward the other', !ovl(tm[0], tm[1]) && tm[1].x < 30 && tm[1].x >= 18, `${tm[1].x}`)
  const h1 = {...empty(six, []), boxes: [{kind: 'head', x: 0, y: 0, w: 58, h: 4, layer: 0, cols: 1}, img(0, 12, 18, 18)]}
  const hd = mv(h1, six, 0, 0, 20).boxes[0]
  const up = mv(h1, six, 1, 0, -100).boxes[1]
  check('a header stays in the strip and a body box stays out of it', hd.y + hd.h <= h1.headerUnits && up.y >= h1.headerUnits, `${hd.y},${up.y}`)

  const p1 = empty(six, [img(0, 12, 18, 18), img(30, 12, 18, 18)])
  const po = mv(p1, six, 1, -25, 0)
  check('a picture may overlap a picture and is marked off', ovl(po.boxes[0], po.boxes[1]) && po.boxes[1].off === true)
  const pb = mv(po, six, 1, 30 - po.boxes[1].x, 0)
  check('dragging it back clears off', !ovl(pb.boxes[0], pb.boxes[1]) && pb.boxes[1].off === undefined, JSON.stringify(pb.boxes[1]))
  const pt = empty(six, [txt(0, 12, 18, 10), img(30, 12, 18, 18)])
  const pm = mv(pt, six, 1, -25, 0).boxes
  check('a picture may be dragged onto text, and is marked off', ovl(pm[0], pm[1]) && pm[1].off === true && pm[0].off === undefined, JSON.stringify(pm))
  const tt = empty(six, [txt(0, 12, 18, 10), txt(30, 12, 18, 10)])
  const ttm = mv(tt, six, 1, -25, 0).boxes
  check('text dragged at text stops at its edge', !ovl(ttm[0], ttm[1]) && ttm[1].x < 30, JSON.stringify(ttm[1]))

  const f1 = mv(p1, six, 1, 2.4, 0, true).boxes[1], f2 = mv(p1, six, 1, 2.4, 0, false).boxes[1]
  check('free lands on whole units and marks an off-lattice box off', f1.x === 32 && f1.off === true, `${f1.x} ${f1.off}`)
  check('snapped lands on the line and has no off', f2.x === 30 && f2.off === undefined)
  const back = mv({...p1, boxes: [p1.boxes[0], f1]}, six, 1, -2, 0, false).boxes[1]
  check('re-snapping a free box clears off', back.x === 30 && back.off === undefined, `${back.x} ${back.off}`)

  let allOn = true
  for (const id of ids) for (let sd = 1; sd <= 40; sd++) { const lay = dealOf(id, sd, 0); lay.boxes.forEach((b, i) => { if (L.isOff(lay, L.LATTICES[id], i)) allOn = false }) }
  check('isOff is false for every box of a freshly dealt loose-0 layout', allOn)
  const nsq = empty(mob, [img(0, 10, 18, 8, {layer: 1})])
  check('isOff: a Mobile image that is not square', L.isOff(nsq, mob, 0))
  check('isOff: an edge off the lattice lines', L.isOff(empty(six, [img(3, 12, 18, 18)]), six, 0))
  check('isOff: a picture over another picture\'s caption rows', L.isOff(empty(six, [img(0, 12, 18, 18, {caption: {rows: 3}}), img(0, 31, 18, 18)]), six, 1))

  const before = JSON.stringify(p1)
  mv(p1, six, 1, -25, 3); rs(p1, six, 1, 'right', 4)
  check('editing does not mutate the layout it was given', JSON.stringify(p1) === before)
  let bad = 0
  for (const d of [NaN, Infinity, -Infinity, -1e9, 1e9]) for (const lay of [p1, m0, t1]) {
    const lat = lay === m0 ? mob : six
    for (const out of [mv(lay, lat, 0, d, d), mv(lay, lat, 0, d, 0, true), rs(lay, lat, 0, 'right', d), rs(lay, lat, 0, 'bottom', d, true)]) {
      if (/NaN|null/.test(JSON.stringify(out)) || out.boxes.some((b) => b.x < 0 || b.x + b.w > 58 || b.y < 0)) bad++
    }
  }
  check('NaN, Infinity and huge deltas give no NaN and stay in the page', bad === 0, `${bad}`)
  check('NaN delta returns the layout unchanged', same(mv(p1, six, 1, NaN, 0), p1))
  const down = mv(p1, six, 0, 0, 200)
  check('the page grows when a box is dragged down, never below header + 58', down.heightUnits >= down.boxes[0].y + down.boxes[0].h && mv(p1, six, 0, 0, 0).heightUnits >= p1.headerUnits + 58)
}

/* Plan 2, Task 2: edits in the tool state */
{
  const s0 = L.initialState()
  const wall = L.dealWall({...s0, inventory: {head: 1, text: 2, image: 3, video: 0, sketches: 0}}, measure, 300, 4)
  const s1 = L.reduce(s0, {type: 'deal', wall})
  const edited = {...wall[0], boxes: wall[0].boxes.map((b, i) => (i === 1 ? {...b, x: b.x + 1} : b))}
  const s2 = L.reduce(s1, {type: 'setEdit', index: 0, layout: edited})
  check('setEdit: currentLayout is the edit and the wall entry is unchanged', L.currentLayout(s2) === edited && s2.wall[0] === wall[0])
  check('resetEdit restores the wall layout', L.currentLayout(L.reduce(s2, {type: 'resetEdit', index: 0})) === wall[0])
  check('an edit only shows for its own index', L.currentLayout(L.reduce(s2, {type: 'select', index: 1})) === wall[1])
  check('deal and setLattice clear edits', Object.keys(L.reduce(s2, {type: 'deal', wall}).edits).length === 0 && Object.keys(L.reduce(s2, {type: 'setLattice', id: 'six'}).edits).length === 0)
  const k = L.reduce(s2, {type: 'keep'})
  check('keep saves the edited layout, as a copy', same(k.kept[0], edited) && k.kept[0] !== edited)
  const t = L.reduce(s2, {type: 'toggleFree'})
  check('toggleFree flips free and touches nothing else', t.free === true && t.wall === s2.wall && t.edits === s2.edits && t.kept === s2.kept && L.reduce(t, {type: 'toggleFree'}).free === false)
  check('toggling a view key leaves edits alone', L.reduce(s2, {type: 'toggle', key: 'mirror'}).edits === s2.edits)
  const rt = L.parseLayout(L.serializeLayout(k.kept[0]))
  check('a kept edited layout round-trips, off flags included', same(rt, k.kept[0]))
  const withOff = {...edited, boxes: edited.boxes.map((b, i) => (i === 1 ? {...b, off: true} : b))}
  check('off flags survive saving', L.parseLayout(L.serializeLayout(withOff)).boxes[1].off === true)
}

/* diagonal scaling */
{
  const six = L.LATTICES.six, mob = L.LATTICES.mobile
  const empty = (lat, boxes) => ({...L.deal({lattice: lat, inventory: {}, seed: 1, loose: 0, amount: 'some', measure}), boxes})
  const img = (x, y, w, h, extra = {}) => ({kind: 'image', x, y, w, h, layer: 0, cols: 1, ...extra})
  const rc = (lay, lat, i, c, dx, dy, free = false) => L.resizeCorner(lay, lat, i, c, dx, dy, {free})
  const ovl = (a, b) => hit(foot(a), foot(b))
  const s0 = empty(six, [img(20, 12, 18, 18)])
  const br = rc(s0, six, 0, 'br', 8, 8).boxes[0]
  check('a picture scales from the opposite corner and keeps its shape', br.x === 20 && br.y === 12 && br.w === br.h && six.ends.includes(br.x + br.w) && br.w > 18, JSON.stringify(br))
  const low = empty(six, [img(20, 40, 18, 18)])
  const tl = rc(low, six, 0, 'tl', -8, -8).boxes[0]
  check('top-left scaling keeps the bottom-right corner fixed', tl.x + tl.w === 38 && tl.y + tl.h === 58 && tl.w === tl.h && tl.w > 18, JSON.stringify(tl))
  const shrink = rc(s0, six, 0, 'br', -5, -5).boxes[0]
  check('it can shrink', shrink.w < 18 && shrink.w === shrink.h, JSON.stringify(shrink))
  const wide = empty(six, [img(20, 12, 28, 14)])
  const wr = rc(wide, six, 0, 'br', 0, 0, true).boxes[0]
  const ws = rc(wide, six, 0, 'br', 10, 0, true).boxes[0]
  check('a 2:1 picture keeps 2:1', wr.w === 28 && ws.w === 38 && ws.h === 19, `${ws.w}x${ws.h}`)
  const m0 = empty(mob, [img(0, 10, 18, 18, {layer: 1})])
  const mr = rc(m0, mob, 0, 'br', 25, 25).boxes[0]
  check('on Mobile a scaled picture stays square and on the rows', mr.w === mr.h && mr.off === undefined && mr.w > 18, JSON.stringify(mr))
  const t0 = empty(six, [{kind: 'text', x: 0, y: 12, w: 28, h: 10, layer: 0, cols: 2}])
  const tr = rc(t0, six, 0, 'br', -20, 6).boxes[0]
  check('text corners move the two edges independently, text stays 8 wide', tr.w >= 8 && tr.h !== 10, JSON.stringify(tr))
  const blk = empty(six, [img(0, 12, 18, 18), {kind: 'text', x: 30, y: 12, w: 18, h: 18, layer: 0, cols: 2}])
  const bb = rc(blk, six, 0, 'br', 40, 40).boxes
  check('a picture corner may grow over text, and the picture is marked off', ovl(bb[0], bb[1]) && bb[0].off === true, JSON.stringify(bb))
  const tblk = empty(six, [{kind: 'text', x: 0, y: 12, w: 18, h: 18, layer: 0, cols: 2}, {kind: 'text', x: 30, y: 12, w: 18, h: 18, layer: 0, cols: 2}])
  const tb = rc(tblk, six, 0, 'br', 40, 40).boxes
  check('a text corner drag stops at text', !ovl(tb[0], tb[1]), JSON.stringify(tb))
  check('non-finite corner drags change nothing', same(rc(s0, six, 0, 'br', NaN, 3), s0) && same(rc(s0, six, 0, 'br', 3, Infinity), s0))
  const before = JSON.stringify(s0)
  rc(s0, six, 0, 'tr', 5, -5)
  check('corner scaling does not mutate its input', JSON.stringify(s0) === before)
}

/* review fixes: hand-edit rules on Mobile */
{
  const mob = L.LATTICES.mobile
  let moved = 0, changedByJitter = 0, offAfterSnap = 0, edgeOff = 0
  for (let sd = 1; sd <= 40; sd++) {
    const lay = dealOf('mobile', sd, 0)
    lay.boxes.forEach((b, i) => {
      if (b.kind === 'head') return
      const j = L.moveBox(lay, mob, i, 0.1, 0.1, {free: false}).boxes[i]
      if (JSON.stringify(j) !== JSON.stringify(b)) changedByJitter++
      for (const [dx, dy] of [[3, 0], [-7, 0], [0, 12]]) {
        const out = L.moveBox(lay, mob, i, dx, dy, {free: false}).boxes[i]
        if (out.x !== b.x || out.y !== b.y) {
          moved++
          if (!mob.starts.includes(out.x) || !mob.ends.includes(out.x + out.w)) edgeOff++
          if (out.off && !lay.boxes.some((o, k) => k !== i && (out.kind === 'image' || out.kind === 'video' || out.kind === 'sketches') && hit(foot(out), foot(o)))) offAfterSnap++
        }
      }
    })
  }
  check('a jitter move of 0.1 unit changes nothing on Mobile (layer, cols, off kept)', changedByJitter === 0, `${changedByJitter}`)
  check('snapped Mobile moves keep both edges on lattice lines', moved > 20 && edgeOff === 0, `${moved} moves, ${edgeOff} off the lines`)
  check('a snapped Mobile move is not marked off unless it is a picture over another box', offAfterSnap === 0, `${offAfterSnap}`)
  const sk = dealOf('mobile', 3, 0, {sketches: 8})
  check('a sketches box resizes like a picture (a set fills whatever box it has)', !same(L.resizeBox(sk, mob, 0, 'right', -10, {free: false}), sk))
  const hd = dealOf('mobile', 3, 0, {head: 1})
  const hh = L.resizeBox(hd, mob, 0, 'bottom', -1, {free: false}).boxes[0]
  check('a Mobile header can change height', hh.h === hd.boxes[0].h - 1, `${hd.boxes[0].h} -> ${hh.h}`)
  const t1 = Date.now()
  const huge = L.moveBox(dealOf('six', 2, 0), L.LATTICES.six, 1, 1e9, 1e9, {free: false})
  const hugeR = L.resizeBox(dealOf('mobile', 2, 0), mob, 1, 'bottom', 1e9, {free: false})
  check('huge drags are quick and keep the page sane', Date.now() - t1 < 1500 && huge.heightUnits < 2000 && hugeR.heightUnits < 2000, `${Date.now() - t1}ms`)
}

/* Lock and reroll */
{
  const s0 = {...L.initialState(), inventory: {head: 1, text: 2, image: 4, video: 1, sketches: 0}}
  const wall = L.dealWall(s0, measure, 700, 3)
  let st = L.reduce(s0, {type: 'deal', wall})
  const cur0 = L.currentLayout(st)
  const pick = [cur0.boxes.findIndex((b) => b.kind === 'image'), cur0.boxes.findIndex((b) => b.kind === 'text'), 0]
  for (const i of pick) st = L.reduce(st, {type: 'toggleLock', box: i})
  const locked = L.currentLayout(st)
  check('toggleLock marks the box on an edit and leaves the dealt wall alone', pick.every((i) => locked.boxes[i].locked === true) && !st.wall[0].boxes.some((b) => b.locked))
  check('toggleLock again releases it', L.currentLayout(L.reduce(st, {type: 'toggleLock', box: pick[0]})).boxes[pick[0]].locked === undefined)
  let ok = true, exact = true, clean = true, moved = false
  for (let sd = 1; sd <= 30; sd++) {
    const r = L.rerollLayout(st, measure, 9000 + sd)
    const held = locked.boxes.filter((b) => b.locked)
    for (const h of held) if (!r.boxes.some((b) => b.kind === h.kind && b.x === h.x && b.y === h.y && b.w === h.w && b.h === h.h && b.locked)) ok = false
    const count = (k) => r.boxes.filter((b) => b.kind === k).length
    for (const k of ['head', 'text', 'image', 'video']) if (count(k) !== s0.inventory[k]) exact = false
    for (const a of r.boxes) for (const b of r.boxes) if (a !== b && (a.kind === 'text' || a.kind === 'head') && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clean = false
    if (r.boxes.some((b, i) => !b.locked && (b.x !== locked.boxes[i]?.x || b.y !== locked.boxes[i]?.y))) moved = true
  }
  check('a reroll holds every locked box exactly where it was', ok)
  check('a reroll keeps the counts exact', exact)
  check('nothing dealt around locked boxes overlaps text or a header', clean)
  check('the unlocked boxes do change', moved)
  const a = L.rerollLayout(st, measure, 5), b = L.rerollLayout(st, measure, 5)
  check('a reroll is seeded: the same seed gives the same layout', same(a, b))
  const none = L.rerollLayout(L.reduce(st, {type: 'toggleLock', box: pick[0]}), measure, 5)
  check('with nothing locked a reroll still deals the whole inventory', none.boxes.length === L.currentLayout(st).boxes.length)
}

/* Add and remove boxes */
{
  const s0 = {...L.initialState(), inventory: {head: 1, text: 2, image: 4, video: 1, sketches: 0}}
  const base = L.dealWall(s0, measure, 800, 1)[0]
  const gone = L.removeBox(base, base.boxes.findIndex((b) => b.kind === 'image'))
  check('removeBox drops one box and the inventory count with it', gone.boxes.length === base.boxes.length - 1 && gone.inventory.image === base.inventory.image - 1 && base.boxes.length === L.removeBox(base, 99).boxes.length)
  let keeps = true, grew = true, clean = true
  for (const kind of ['image', 'text', 'video']) for (let sd = 1; sd <= 20; sd++) {
    const r = L.addPiece(base, kind, measure, 'some', 3000 + sd)
    if (!r) { grew = false; continue }
    for (const b of base.boxes) if (!r.boxes.some((o) => o.kind === b.kind && o.x === b.x && o.y === b.y && o.w === b.w && o.h === b.h)) keeps = false
    if (r.boxes.length !== base.boxes.length + 1 || r.inventory[kind] !== base.inventory[kind] + 1) grew = false
    for (const a of r.boxes) for (const b of r.boxes) if (a !== b && (a.kind === 'text' || a.kind === 'head') && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clean = false
  }
  check('addPiece leaves every existing box exactly where it was', keeps)
  check('addPiece adds one box and counts it', grew)
  check('an added piece never overlaps text or a header', clean)
  /* a sketches box can be added: one only, 6 tiles, in a set of its own choosing (grid) so posts may fill it */
  let sketchOk = 0, sketchTried = 0, sketchKeeps = true, sketchSet = true
  for (let sd = 1; sd <= 20; sd++) {
    const r = L.addPiece(base, 'sketches', measure, 'some', 4000 + sd)
    sketchTried++
    if (!r) continue
    const added = r.boxes.filter((b) => b.kind === 'sketches')
    if (added.length === 1 && added[0].tiles === 6 && r.inventory.sketches === 6) sketchOk++
    if (added[0]?.set !== 'grid') sketchSet = false
    for (const b of base.boxes) if (!r.boxes.some((o) => o.kind === b.kind && o.x === b.x && o.y === b.y && o.w === b.w && o.h === b.h)) sketchKeeps = false
  }
  check('addPiece can add one sketches box of 6 tiles', sketchOk > 0 && sketchOk >= sketchTried - 4, `${sketchOk}/${sketchTried}`)
  check('the added sketches box has set grid', sketchSet)
  check('adding a sketches box leaves every other box where it was', sketchKeeps)
  const withSk = L.addPiece(base, 'sketches', measure, 'some', 4001)
  check('a second sketches box is refused', !withSk || L.addPiece(withSk, 'sketches', measure, 'some', 4002) === undefined)
  const crowded = L.addPiece({...base, headerUnits: base.headerUnits}, 'head', measure, 'some', 1)
  check('a header that would grow the strip is refused', crowded === undefined || crowded.headerUnits <= base.headerUnits)
}

/* Reopening a kept layout */
{
  const s0 = L.initialState()
  const wall = L.dealWall(s0, measure, 900, 3)
  const m = {...wall[0], mirror: true}
  let st = {...L.reduce(s0, {type: 'deal', wall}), kept: [m, wall[1]], keptIds: ['a', 'b']}
  st = L.reduce(st, {type: 'openKept', index: 0})
  check('openKept adds the kept layout to the wall and selects it', st.wall.length === 4 && st.selected === 3 && st.openedFrom[3] === 0)
  check('its mirror becomes the view and leaves the layout, so Keep puts it back', st.view.mirror === true && st.wall[3].mirror === undefined && L.withView(L.currentLayout(st), st.view).mirror === true)
  check('the kept original is untouched', st.kept[0] === m)
  const ed = L.reduce(st, {type: 'setEdit', index: 3, layout: {...st.wall[3], heightUnits: 99}})
  const rep = L.reduce(ed, {type: 'replaceKept', index: 0})
  check('replaceKept overwrites that kept layout with the edited one, same slot and id', rep.kept[0].heightUnits === 99 && rep.kept.length === 2 && rep.keptIds[0] === 'a' && rep.kept[1] === wall[1])
  check('removing an earlier kept layout re-points the opened one', L.reduce(rep, {type: 'unkeep', index: 0}).openedFrom[3] === undefined && L.reduce(rep, {type: 'unkeep', index: 1}).openedFrom[3] === 0)
  check('dealing again forgets what was opened', Object.keys(L.reduce(st, {type: 'deal', wall}).openedFrom).length === 0)
  const other = L.reduce({...st, lattice: 'six'}, {type: 'openKept', index: 0})
  check('opening a kept layout from another lattice switches to it and starts a fresh wall', other.lattice === 'mobile' && other.wall.length === 1 && other.selected === 0)
}

/* Own type styles */
{
  const base = L.OWN_PLACEHOLDER.body
  const c = L.cleanTypeStyle({family: "Foo\";}<script>", sizePx: 9999, leadingUnits: 2.6, weight: 5, caps: 'yes', trackingEm: -5}, base)
  check('a style is clamped and its family cannot end the attribute or the rule', c.sizePx === 200 && c.leadingUnits === 3 && c.weight === 100 && c.caps === base.caps && c.trackingEm === -0.2 && !/[;{}<>"]/.test(c.family) && c.family.startsWith('Foo'))
  check('a blank or missing field falls back to the base', L.cleanTypeStyle({family: '  ', sizePx: ''}, base).family === base.family && L.cleanTypeStyle(null, base).sizePx === base.sizePx && L.cleanTypeStyle({sizePx: 'abc'}, base).sizePx === base.sizePx)
  const all = L.cleanOwnStyles({body: {sizePx: 11, family: 'Test Sans'}})
  check('a partial saved list is made whole', all.body.sizePx === 11 && all.body.family === 'Test Sans' && all.display.sizePx === L.OWN_PLACEHOLDER.display.sizePx && all.caption.leadingUnits === 1)
  check('junk saved values give the placeholder list', JSON.stringify(L.cleanOwnStyles('x')) === JSON.stringify(L.OWN_PLACEHOLDER) && JSON.stringify(L.cleanOwnStyles(null)) === JSON.stringify(L.OWN_PLACEHOLDER))
  const html = L.renderLayout(L.dealWall(L.initialState(), measure, 5, 1)[0], L.LATTICES.mobile, {types: L.typeStyles('own', all)})
  check('own styles reach the rendered page', /Test Sans/.test(html))
}

/* Lattices Chris builds */
{
  const spec = {id: 'mine1', name: 'Five and three', unitPx: 10, widthUnits: 58, headerUnits: 10, layers: [{count: 5, colUnits: 10, gapUnits: 2}, {count: 3, colUnits: 18, gapUnits: 2}, {count: 4, colUnits: 0, gapUnits: 2, tracks: [8, 20, 12, 12]}]}
  const bad = (f) => { try { f(); return false } catch (e) { return String(e.message) } }
  check('a good spec is accepted and built', !bad(() => L.cleanLatticeSpec(spec)) && L.buildLattice(L.cleanLatticeSpec(spec)).starts.includes(40) )
  check('a layer that does not fill the width is refused, saying how wide it is', /58/.test(bad(() => L.cleanLatticeSpec({...spec, layers: [{count: 5, colUnits: 9, gapUnits: 2}]})) || ''))
  check('tracks that do not fill the width are refused', !!bad(() => L.cleanLatticeSpec({...spec, layers: [{count: 2, colUnits: 1, gapUnits: 2, tracks: [20, 20]}]})))
  check('no name, no layers, a wild unit are refused', !!bad(() => L.cleanLatticeSpec({...spec, name: ' '})) && !!bad(() => L.cleanLatticeSpec({...spec, layers: []})) && !!bad(() => L.cleanLatticeSpec({...spec, unitPx: 400})) && !!bad(() => L.cleanLatticeSpec(null)))
  check('typed numbers as strings are accepted, odd ids are not', !bad(() => L.cleanLatticeSpec({...spec, unitPx: '10'})) && !!bad(() => L.cleanLatticeSpec({...spec, id: 'a b<'})))
  const lat = L.buildLattice(L.cleanLatticeSpec(spec))
  check('every column edge of every layer is a guide', [0, 12, 24, 36, 48].every((x) => lat.starts.includes(x)) && lat.starts.includes(20) && lat.starts.includes(40))
  let ok = true, fits = true, clean = true
  for (let sd = 1; sd <= 25; sd++) {
    const lay = L.deal({lattice: lat, inventory: {head: 1, text: 2, image: 4, video: 1, sketches: 0}, seed: sd, loose: 0, amount: 'some', measure})
    if (!lay.latticeDef || lay.latticeId !== 'mine1') ok = false
    for (const b of lay.boxes) if (b.kind !== 'head' && (!lat.starts.includes(b.x) || !lat.ends.includes(b.x + b.w) || b.x + b.w > 58)) fits = false
    for (const a of lay.boxes) for (const b of lay.boxes) if (a !== b && (a.kind === 'text' || a.kind === 'head') && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clean = false
  }
  check('a layout dealt on it carries a copy of the lattice', ok)
  check('every dealt box sits on its guides', fits)
  check('no text overlaps on it', clean)
  const lay = L.deal({lattice: lat, inventory: {head: 1, text: 1, image: 2, video: 0, sketches: 0}, seed: 3, loose: 0, amount: 'some', measure})
  const back = L.parseLayout(L.serializeLayout(lay))
  check('such a layout survives save and load', back.latticeDef.name === 'Five and three' && back.boxes.length === lay.boxes.length)
  check('a layout naming an unknown lattice without a copy is refused', !!bad(() => L.parseLayout(JSON.stringify({...lay, latticeDef: undefined}))) && !!bad(() => L.parseLayout(JSON.stringify({...lay, latticeId: 'other'}))))
  check('built-in layouts need no copy', !bad(() => L.parseLayout(L.serializeLayout(L.dealWall(L.initialState(), measure, 1, 1)[0]))))
  let st = L.reduce(L.initialState(), {type: 'setCustom', lattices: [lat]})
  check('setCustom registers it and setLattice can pick it', L.latticeOf(st, 'mine1') === lat && L.reduce(st, {type: 'setLattice', id: 'mine1'}).lattice === 'mine1' && L.reduce(st, {type: 'setLattice', id: 'nope'}).lattice === 'mobile')
  st = L.reduce(st, {type: 'setLattice', id: 'mine1'})
  st = L.reduce(st, {type: 'deal', wall: L.dealWall(st, measure, 40, 3)})
  check('deleting the lattice under the wall resets to Mobile with an empty wall', (() => { const r = L.reduce(st, {type: 'setCustom', lattices: []}); return r.lattice === 'mobile' && r.wall.length === 0 })())
  const edited = L.buildLattice(L.cleanLatticeSpec({...spec, name: 'Renamed', layers: [{count: 2, colUnits: 28, gapUnits: 2}]}))
  check('changing the lattice under the wall clears the wall', L.reduce(st, {type: 'setCustom', lattices: [edited]}).wall.length === 0 && L.reduce(st, {type: 'setCustom', lattices: [lat]}).wall.length === 3)
  const fresh = L.reduce({...L.initialState(), kept: [lay], keptIds: ['k']}, {type: 'openKept', index: 0})
  check('opening a kept layout on a lattice not loaded registers its copy', fresh.lattice === 'mine1' && !!fresh.custom.mine1 && fresh.wall.length === 1)
  const rr = L.rerollLayout(fresh, measure, 7)
  check('reroll and add work on a custom lattice', rr.latticeId === 'mine1' && L.addPiece(rr, 'image', measure, 'some', 2).boxes.length === rr.boxes.length + 1)
}

/* Picture shapes */
{
  const bands = {rule: 0, other: 0, n: 0}
  const shapes = new Set()
  for (const id of ['six', 'rail']) for (let sd = 1; sd <= 120; sd++) {
    const lay = dealOf(id, sd, 0, {head: 1, text: 0, image: 6, video: 0, sketches: 0})
    for (const b of lay.boxes) if (b.kind === 'image') {
      const r = b.h / b.w
      bands.n++
      if (Math.abs(r - 1.25) < 0.08 || Math.abs(r - 0.8) < 0.08) bands.rule++; else bands.other++
      shapes.add(Math.round(r * 10))
    }
  }
  check('on Six and Tufte most pictures are 4:5 or 5:4', bands.rule / bands.n > 0.55 && bands.rule / bands.n < 0.8, `${(bands.rule / bands.n).toFixed(2)}`)
  check('and a good share break the rule, in several shapes', bands.other / bands.n > 0.2 && shapes.size >= 6, `${(bands.other / bands.n).toFixed(2)} other, ${shapes.size} shapes`)
  const mob = new Set()
  let portrait = 0, landscape = 0
  for (let sd = 1; sd <= 120; sd++) for (const b of dealOf('mobile', sd, 0, {head: 1, text: 0, image: 6, video: 0, sketches: 0}).boxes) if (b.kind === 'image') { mob.add(Math.round((b.h / b.w) * 10)); if (b.h > b.w) portrait++; if (b.h < b.w) landscape++ }
  check('on Mobile pictures are portrait, landscape and square blocks', portrait > 20 && landscape > 20 && mob.size >= 3, `${portrait} portrait ${landscape} landscape ${mob.size} shapes`)
  let offImg = 0
  for (let sd = 1; sd <= 120; sd++) { const lay = dealOf('mobile', sd, 0, {head: 1, text: 0, image: 6, video: 0, sketches: 0}); lay.boxes.forEach((b, i) => { if (L.isOff(lay, L.LATTICES.mobile, i)) offImg++ }) }
  check('Mobile picture blocks sit on the row grid (never off)', offImg === 0, `${offImg}`)
}

/* Frames */
{
  const phone = L.buildLattice(L.cleanLatticeSpec({id: 'phone1', name: 'Phone', unitPx: 10, widthUnits: 26, headerUnits: 10, layers: [{count: 2, colUnits: 12, gapUnits: 2}]}))
  const s0 = {...L.initialState(), inventory: {head: 1, text: 2, image: 4, video: 0, sketches: 0}}
  let st = L.reduce(s0, {type: 'deal', wall: L.dealWall(s0, measure, 77, 2)})
  const f = L.dealFrame(st, phone, measure, 5)
  check('a frame is the same pieces dealt on the narrower lattice', f.latticeId === 'phone1' && ['head', 'text', 'image'].every((k) => f.boxes.filter((b) => b.kind === k).length === L.mainLayout(st).boxes.filter((b) => b.kind === k).length) && f.boxes.every((b) => b.x + b.w <= 26))
  st = L.reduce(st, {type: 'addFrame', layout: f})
  check('adding a frame selects it and the pane shows it', st.frame === 1 && L.currentLayout(st) === f && st.frames[0].length === 1)
  const edited = {...f, heightUnits: f.heightUnits + 5}
  st = L.reduce(st, {type: 'setEdit', index: 0, layout: edited})
  check('editing while a frame is open edits that frame, not the layout', L.currentLayout(st) === edited && st.edits[0] === undefined && st.frames[0][0] === edited)
  const locked = L.reduce(st, {type: 'toggleLock', box: 1})
  check('locking while a frame is open locks in the frame', locked.frames[0][0].boxes[1].locked === true && !L.mainLayout(locked).boxes[1].locked)
  check('Keep saves the layout with its frames', (() => { const k = L.reduce(st, {type: 'keep', id: 'x'}).kept[0]; return k.frames.length === 1 && k.frames[0].heightUnits === edited.heightUnits && !k.frames[0].frames })())
  check('a layout with frames survives save and load, frames and their lattices included', (() => { const k = L.reduce(st, {type: 'keep'}).kept[0]; const back = L.parseLayout(L.serializeLayout(k)); return back.frames.length === 1 && back.frames[0].latticeDef.name === 'Phone' })())
  check('a frame that holds frames is refused', (() => { const k = L.reduce(st, {type: 'keep'}).kept[0]; k.frames[0].frames = [k.frames[0]]; try { L.parseLayout(JSON.stringify(k)); return false } catch { return true } })())
  check('setFrame 0 returns to the layout; out of range does nothing', L.currentLayout(L.reduce(st, {type: 'setFrame', frame: 0})) === L.mainLayout(st) && L.reduce(st, {type: 'setFrame', frame: 3}).frame === 1)
  check('selecting another layout returns to its frame 0', L.reduce(st, {type: 'select', index: 1}).frame === 0)
  check('removeFrame drops it and returns to the layout', (() => { const r = L.reduce(st, {type: 'removeFrame'}); return r.frame === 0 && r.frames[0].length === 0 })())
  check('dealing again forgets frames', Object.keys(L.reduce(st, {type: 'deal', wall: st.wall}).frames).length === 0)
  const reopened = L.reduce({...L.initialState(), kept: [L.reduce(st, {type: 'keep'}).kept[0]], keptIds: ['k']}, {type: 'openKept', index: 0})
  check('reopening a kept layout brings its frames back and registers their lattices', reopened.frames[0].length === 1 && !!reopened.custom.phone1 && reopened.wall[0].frames === undefined)
  const rr = L.rerollLayout(st, measure, 3)
  check('reroll in a frame stays on the frame lattice', rr.latticeId === 'phone1' && rr.boxes.every((b) => b.x + b.w <= 26))
}

/* Sane sizes */
{
  let tall = 0, huge = 0, n = 0
  for (const id of ['mobile', 'six', 'rail']) for (const amount of ['little', 'some', 'lots']) for (const inventory of [{head: 1, text: 2, image: 4, video: 0, sketches: 0}, {head: 2, text: 4, image: 8, video: 2, sketches: 4}, {head: 0, text: 0, image: 12, video: 0, sketches: 0}]) for (let sd = 1; sd <= 40; sd++) {
    const lay = dealOf(id, sd, 0, inventory, measure, amount)
    for (const b of lay.boxes) if (b.kind === 'image' || b.kind === 'video') { n++; if (b.kind === 'image' && b.h / b.w > 1.6) tall++; if (b.h > 60) huge++ }
  }
  check('at loose 0 no picture is taller than 3:2 portrait or over 60 units, whatever the counts', tall === 0 && huge === 0 && n > 1000, `${tall} tall, ${huge} huge of ${n}`)
}

/* Rooms: the Room lattice and CSS export */
{
  const room = L.LATTICES.room
  check('the Room lattice is the room page columns on 58 units: 16, 16 and 22', room.layers[0].tracks.join() === '16,16,22' && [0, 18, 36].every((x) => room.starts.includes(x)) && room.ends.includes(58))
  let ok = true
  for (let sd = 1; sd <= 30; sd++) {
    const lay = L.deal({lattice: room, inventory: {head: 1, text: 3, image: 6, video: 1, sketches: 0}, seed: sd, loose: 0, amount: 'some', measure})
    if (lay.boxes.length !== 11 || lay.boxes.some((b) => b.x + b.w > 58)) ok = false
    if (!L.parseLayout(L.serializeLayout(lay))) ok = false
  }
  check('a Room layout deals the room pieces, fits, and survives save and load', ok)
  const lay = L.deal({lattice: room, inventory: {head: 1, text: 2, image: 3, video: 1, sketches: 0}, seed: 4, loose: 0, amount: 'some', measure})
  const css = L.layoutToCss(lay, (l) => L.LATTICES[l.latticeId])
  check('the CSS grid has one column per unit and a rule per box', /repeat\(58, minmax\(0, 1fr\)\)/.test(css) && (css.match(/grid-column:/g) || []).length === lay.boxes.length)
  const b0 = lay.boxes[1]
  check('a box is placed by whole units, one-based', css.includes(`.lay-b2 { grid-column: ${b0.x + 1} / ${b0.x + b0.w + 1}; grid-row: ${b0.y + 1} / ${b0.y + b0.h + 1}; }`))
  const narrow = L.buildLattice(L.cleanLatticeSpec({id: 'ph', name: 'Phone', unitPx: 10, widthUnits: 26, headerUnits: 10, layers: [{count: 2, colUnits: 12, gapUnits: 2}]}))
  const fr = L.deal({lattice: narrow, inventory: lay.inventory, seed: 2, loose: 0, amount: 'some', measure})
  const css2 = L.layoutToCss({...lay, frames: [fr]}, (l) => (l.latticeDef ? L.buildLattice(l.latticeDef) : L.LATTICES[l.latticeId]))
  check('a frame becomes a max-width media query below the wider width, with its own grid', /@media \(max-width: 579px\)/.test(css2) && /repeat\(26, minmax\(0, 1fr\)\)/.test(css2))
  check('no transparency in the export', !/rgba|opacity|transparent/.test(css2))
}


/* Blog posts: the Post lattice */
{
  const post = L.LATTICES.post
  check('the Post lattice is the 52rem article on 52 units with 1, 2 and 3 columns', post.widthUnits === 52 && [0, 27, 18, 36].every((x) => post.starts.includes(x)) && post.ends.includes(52))
  let ok = true
  for (let sd = 1; sd <= 30; sd++) {
    const lay = L.deal({lattice: post, inventory: {head: 1, text: 4, image: 5, video: 0, sketches: 0}, seed: sd, loose: 0, amount: 'some', measure})
    if (lay.boxes.some((b) => b.x < 0 || b.x + b.w > 52)) ok = false
  }
  check('a Post layout deals text and pictures inside the article width', ok)
}

/* Blog posts: a layout as a post body */
{
  const lay = L.deal({lattice: L.LATTICES.post, inventory: {head: 1, text: 4, image: 5, video: 0, sketches: 0}, seed: 3, loose: 0, amount: 'some', measure})
  const body = L.layoutToPostBody(lay)
  const keys = new Set(body.map((b) => b._key))
  check('a layout becomes one post block per piece (head skipped), with unique keys', body.filter((b) => b._type !== 'boxBreak').length === lay.boxes.filter((b) => ['text', 'image', 'video'].includes(b.kind)).length && keys.size === body.length)
  check('the post body holds placeholders only', !/image-|cdn\.sanity|blob:|asset/.test(JSON.stringify(body)))
}

/* Blog posts: a post placed on its layout */
{
  const lay = L.deal({lattice: L.LATTICES.post, inventory: {head: 1, text: 4, image: 5, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some', measure})
  const blk = (t, style = 'normal') => ({_type: 'block', _key: t, style, children: [{_type: 'span', text: t}]})
  const img = (k) => ({_type: 'image', _key: k})
  const pieces = L.postPieces([blk('a'), blk('b', 'h2'), blk('c'), img('i1'), img('i2'), blk('d'), {_type: 'gridSection', _key: 'g'}])
  check('a run of text is one piece, each picture is one, a block is one', pieces.length === 5 && pieces[0].items.length === 3 && pieces[3].items[0]._key === 'd' && pieces[4].kind === 'blocks')
  const split = L.postPieces([blk('a'), {_type: 'boxBreak', _key: 'x'}, blk('b')])
  check('a Next box line splits two runs of text', split.length === 2 && split[1].items[0]._key === 'b')
  const body = L.layoutToPostBody(lay)
  const {cells, rest, units} = L.postCells(lay, body)
  const boxes = lay.boxes.filter((b) => b.kind !== 'head')
  check('a draft made from a layout fills every box, in reading order, with nothing left over', units === 52 && cells.length === boxes.length && rest.length === 0)
  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x)
  const kindsMatch = sorted.every((b, i) => (b.kind === 'text') === (cells[i].piece.items[0]._type === 'block'))
  check('text lands in text boxes and pictures in picture boxes', kindsMatch, JSON.stringify(sorted.map((b) => b.kind)))
  check('placement is a grid area per box', /^grid-column:\d+\/span \d+;grid-row:1\/span \d+$/.test(cells[0].style), cells[0].style)
  const mlay = {...lay, mirror: true, flip: true}
  const mir = L.postCells(mlay, L.layoutToPostBody(mlay))
  const mboxes = L.placedBoxes(mlay).boxes
  check('a mirrored and flipped layout places boxes as seen, text still in text boxes', mir.cells.length === cells.length && mir.cells.some((c, i) => c.style !== cells[i].style) && mboxes.every((b, i) => (b.kind === 'text') === (mir.cells[i].piece.items[0]._type === 'block')))
  const sk = L.deal({lattice: L.LATTICES.six, inventory: {head: 1, text: 2, image: 3, video: 1, sketches: 1}, seed: 2, loose: 0, amount: 'some', measure})
  const skc = L.postCells(sk, L.layoutToPostBody(sk))
  check('sketches and heads take no box in a post', skc.rest.length === 0 && skc.cells.length === sk.boxes.filter((b) => ['text', 'image', 'video'].includes(b.kind)).length)
  const extra = L.postCells(lay, [...body, {_type: 'boxBreak', _key: 'br'}, blk('more')])
  check('extra text is shared into the text boxes, not left below', extra.rest.length === 0 && extra.cells.flatMap((c) => c.piece.items.map((i) => i._key)).includes('more'))
  check('a broken layout field is an ordinary post', L.parsePostLayout('nope') === null && L.parsePostLayout(undefined) === null && L.parsePostLayout(L.serializeLayout(lay)) !== null)
}

/* Blog posts: text shared across a run of text boxes by area, with no Next box lines */
{
  const T = (w, h, x = 0, y = 0) => ({id: `t${x}-${y}`, kind: 'text', x, y, w, h})
  const lay = {latticeId: 'post', heightUnits: 40, mirror: false, flip: false, boxes: [T(52, 10, 0, 0), T(52, 30, 0, 10)]}
  const para = (k, n, style = 'normal', extra = {}) => ({_type: 'block', _key: k, style, ...extra, children: [{_type: 'span', text: 'x'.repeat(n)}]})
  const body = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => para(k, 300))
  const c = L.postCells(lay, body)
  const sizes = c.cells.map((x) => x.piece.items.length)
  check('one run of text is shared across a run of text boxes, by area', c.cells.length === 2 && sizes[0] === 2 && sizes[1] === 6 && c.rest.length === 0, JSON.stringify(sizes))
  check('reading order is kept', c.cells.flatMap((x) => x.piece.items.map((i) => i._key)).join('') === 'abcdefgh')
  const hd = [para('a', 300), para('b', 300), para('H', 20, 'h2'), ...['c', 'd', 'e', 'f', 'g'].map((k) => para(k, 300))]
  const hc = L.postCells(lay, hd).cells
  check('a box never ends on a heading', hc.every((x) => x.piece.items.at(-1).style === 'normal'), JSON.stringify(hc.map((x) => x.piece.items.map((i) => i._key).join(''))))
  const li = [para('a', 300), ...['1', '2', '3', '4', '5', '6', '7'].map((k) => para(k, 300, 'normal', {listItem: 'bullet'}))]
  const lc = L.postCells(lay, li).cells
  check('a list is never split across boxes', lc.length === 2 && lc[0].piece.items.map((i) => i._key).join('') === 'a', JSON.stringify(lc.map((x) => x.piece.items.map((i) => i._key).join(''))))
  const forced = [para('a', 300), {_type: 'boxBreak', _key: 'x'}, ...['b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => para(k, 300))]
  const fc = L.postCells(lay, forced).cells
  check('a Next box line still decides where a box ends', fc[0].piece.items.map((i) => i._key).join('') === 'a' && fc[1].piece.items.length === 7)
  const three = {...lay, boxes: [T(52, 10, 0, 0), T(26, 10, 0, 10), T(26, 10, 26, 10), {id: 'i', kind: 'image', x: 0, y: 20, w: 52, h: 20}]}
  const short = L.postCells(three, [para('a', 300), para('b', 300), {_type: 'image', _key: 'pic'}])
  check('too little text: the spare text box stays empty and the picture still lands in its picture box', short.cells.some((x) => x.piece.items[0]._key === 'pic' && /^grid-column:1\/span 52;grid-row:\d+\/span 20$/.test(x.style)) && short.rest.length === 0, JSON.stringify(short.cells.map((x) => [x.piece.items[0]._key, x.style])))
}

/* Blog posts: the layout adapts to the amount of text - boxes are as tall as their text, the rest closes up or moves down, gaps stay */
{
  const box = (kind, x, y, w, h) => ({id: `${kind}${x}-${y}`, kind, x, y, w, h})
  const para = (n) => ({_type: 'block', _key: 'p' + n, style: 'normal', children: [{_type: 'span', text: 'word '.repeat(n)}]})
  const img = (k) => ({_type: 'image', _key: k})
  const rowOf = (c) => { const m = /grid-row:(\d+)\/span (\d+)/.exec(c.style); return {y: +m[1] - 1, h: +m[2]} }
  // A tall text box above a picture, then another picture: the designed gap between them is 4 units.
  const lay = {latticeId: 'post', heightUnits: 80, mirror: false, flip: false, boxes: [box('text', 0, 0, 30, 40), box('image', 0, 44, 30, 20), box('image', 34, 0, 18, 30)]}
  const little = L.postCells(lay, [para(8), img('a'), img('b')]).cells
  const [t, p2, p1] = little.map(rowOf) // reading order: the text, the picture beside it, the picture below it
  check('less text: the text box is shorter than drawn and the picture below closes up, keeping GAP_SCALE of its 4-unit gap', t.h < 40 && p1.y === t.y + t.h + 4 * L.GAP_SCALE && p1.h === 20, JSON.stringify(little.map(rowOf)))
  check('a picture keeps its size and a box with nothing above it keeps its place', p2.y === 0 && p2.h === 30)
  const marked = (n) => ({_type: 'block', _key: 'm', style: 'normal', children: [{_type: 'span', text: 'word '.repeat(n) + '\u200B\u200C\u200D\uFEFF'.repeat(300)}]})
  check('click-to-edit markers in the preview build are not counted as text', L.textRows({kind: 'prose', items: [marked(8)]}, 30, 52) === L.textRows({kind: 'prose', items: [para(8)]}, 30, 52))
  /* lines are counted by wrapping word by word: long words waste the end of a line */
  const textOf = (t) => ({_type: 'block', _key: 'w', style: 'h3', children: [{_type: 'span', text: t}]}) // a heading: wrapped without hyphenation
  check('wrappedLines: words that fit share a line, one that does not starts the next', L.wrappedLines('aa bb cc', 5) === 2 && L.wrappedLines('aa bb', 5) === 1 && L.wrappedLines('', 5) === 1)
  check('wrappedLines: a word longer than the line takes lines of its own', L.wrappedLines('a ' + 'x'.repeat(12), 5) === 4)
  check('wrappedLines: with hyphenation a long word is split at the end of a line, as the page does (hyphens: auto)', L.wrappedLines('aa dignissimos bb', 12, true) === 2 && L.wrappedLines('aa dignissimos bb', 12, false) === 3)
  check('wrappedLines: short words are never split', L.wrappedLines('aaa bbbb', 6, true) === 2)
  /* measured on the preview site: this paragraph sets in 8 lines in a 28-of-58 box (533px, Gothic A1 18px, hyphens auto) */
  const lorem = "lorem ipsum dolor sit amet consectetur adipiscing elit in dolor laborum eiusmod enim ex voluptate et blanditiis distinctio praesentium placeat dignissimos cillum voluptas velit amet quibusdam sit blanditiis dolores consequat eum voluptas cupiditate sint aute repellendus mollitia dignissimos maxime lorem exercitation eum do deserunt dolore quis quos rerum fuga omnis temporibus non et quo facere incididunt provident in quo odio libero quis id dolore atque et reprehenderit possimus illum est"
  check('a paragraph the page sets in 8 lines is estimated at 8 (8 lines + a line of slack, x 3 baselines = 13.5 units: 14 rows)', L.textRows({kind: 'prose', items: [{_type: 'block', _key: 'l', style: 'normal', children: [{_type: 'span', text: lorem}]}]}, 28, 58) === 14, String(L.textRows({kind: 'prose', items: [{_type: 'block', _key: 'l', style: 'normal', children: [{_type: 'span', text: lorem}]}]}, 28, 58)))
  const longWords = 'reprehenderit dignissimos consectetur '.repeat(14).trim()
  const shortWords = ('ab cd ef gh ij kl mn '.repeat(40)).slice(0, longWords.length).trim()
  check('long words make more lines than short words of the same length', L.wrappedLines(longWords, 30) > L.wrappedLines(shortWords, 30))
  const lots = L.postCells(lay, [para(1500), img('a'), img('b')]).cells.map(rowOf)
  check('more text: the box is taller than drawn and the picture below moves down, keeping its scaled gap', lots[0].h > 40 && lots[2].y === lots[0].h + 4 * L.GAP_SCALE, JSON.stringify(lots))
  const empty = L.postCells(lay, [img('a'), img('b')]).cells.map(rowOf)
  check('a text box with no text is not drawn and leaves no hole: the picture below moves up, keeping its 4-unit gap from where the box was', empty.length === 2 && empty[1].y === 4 * L.GAP_SCALE, JSON.stringify(empty))
  const beside = {...lay, boxes: [box('text', 0, 0, 30, 40), box('image', 34, 0, 18, 30), box('image', 34, 34, 18, 20)]}
  const bc = L.postCells(beside, [para(8), img('a'), img('b')]).cells.map(rowOf)
  check('boxes in other columns are not moved by a shorter text box', bc[1].y === 0 && bc[2].y === 30 + 4 * L.GAP_SCALE, JSON.stringify(bc))
}

/* Blog posts: pieces go to boxes by kind, so a post can be put on any layout */
{
  const box = (kind, x, y, w, h) => ({id: `${kind}${x}-${y}`, kind, x, y, w, h})
  // Chris's layout: text, picture, picture, picture, tall text, picture (reading order), and a post written for another layout.
  const lay = {latticeId: 'post', heightUnits: 94, mirror: false, flip: false, boxes: [box('text', 0, 0, 28, 38), box('image', 30, 0, 28, 21), box('image', 30, 25, 8, 11), box('image', 0, 40, 18, 14), box('text', 20, 41, 28, 52), box('image', 0, 58, 18, 18)]}
  const blk = (k, style = 'normal') => ({_type: 'block', _key: k, style, markDefs: [], children: [{_type: 'span', _key: k + 's', text: 'word '.repeat(40), marks: []}]})
  const img = (k) => ({_type: 'image', _key: k})
  const body = [blk('p1'), img('i1'), img('i2'), blk('h', 'h2'), blk('p2'), blk('p3'), img('i3'), img('i4'), blk('p4')]
  const {cells, rest} = L.postCells(lay, body)
  const kindAt = (c) => (c.piece.items[0]._type === 'block' ? 'text' : 'image')
  const placed = L.placedBoxes(lay).boxes
  check('every piece lands in a box of its own kind, whatever order the post was written in', cells.length === 6 && cells.every((c, i) => kindAt(c) === placed[i].kind) && rest.length === 0, JSON.stringify(cells.map(kindAt)))
  check('pictures take the picture boxes in order', cells.filter((c) => kindAt(c) === 'image').map((c) => c.piece.items[0]._key).join() === 'i1,i2,i3,i4')
  check('all the text is shared across the text boxes in order, none lost', cells.filter((c) => kindAt(c) === 'text').flatMap((c) => c.piece.items.map((x) => x._key)).join() === 'p1,h,p2,p3,p4')
  const moreMedia = L.postCells(lay, [...body, img('i5')])
  check('a picture past the last picture box flows below', moreMedia.rest.length === 1 && moreMedia.rest[0].items[0]._key === 'i5' && moreMedia.cells.length === 6)
  const fewer = L.postCells(lay, [blk('only'), img('i1')])
  check('missing pictures leave their boxes empty and nothing breaks', fewer.cells.length === 2 && fewer.rest.length === 0)
  const made = L.layoutToPostBody(lay)
  check('a draft made from a layout still fills every box', L.postCells(lay, made).cells.length === 6)
}

/* Pictures in boxes: photos are cropped to fill, logos and marks are shown whole (Chris, 2026-12-02: marks are never cropped) */
{
  check('a photo is cropped to fill its box', L.pictureFit({_type: 'image'}) === 'crop')
  check('a picture with transparency (a logo, a cut-out mockup) is shown whole', L.pictureFit({_type: 'image', hasAlpha: true}) === 'whole')
  check('Whole chosen in Studio is shown whole', L.pictureFit({_type: 'image', boxFit: 'whole'}) === 'whole')
  check('Crop chosen in Studio wins over transparency', L.pictureFit({_type: 'image', hasAlpha: true, boxFit: 'crop'}) === 'crop')
}

/* The preview build marks fetched strings for click-to-edit; a post's layout is parsed JSON, so it must be on the never-mark list */
{
  const {readFile} = await import('node:fs/promises')
  const src = await readFile(path.join(root, 'src/lib/sanity.ts'), 'utf8')
  const list = /const NON_TEXT_FIELDS = new Set\(\[([\s\S]*?)\]\)/.exec(src)?.[1] ?? ''
  check('layoutSpec is never marked by the preview build (it is parsed as JSON)', /'layoutSpec'/.test(list))
}

/* Desktop scale (Chris, 2026-12-07: 18px): the estimate and the page's CSS must agree on the frame width and the text size */
{
  const {readFile} = await import('node:fs/promises')
  const css = await readFile(path.join(root, 'src/styles/parts/03-blog.css'), 'utf8')
  const m = /\.layout-post__grid \{[\s\S]*?font-size: calc\(100cqw \* (\d+) \/ (\d+)\)/.exec(css)
  check('the layout text size in CSS is the size the estimate uses (it scales with the grid, as the baseline does)', !!m && +m[1] === L.LAYOUT_TEXT_PX)
  check('the layout width in CSS is the width the estimate uses', !!m && +m[2] === L.LAYOUT_PX)
  check('the layout text is 18px', L.LAYOUT_TEXT_PX === 18)
  check('a post on a layout spans the content frame', /\.blog-article--layout \{\s*max-width: none;/.test(css))
}

/* The baseline (Chris, 2026-12-08: "make this real"): half a lattice unit; a line is 3 baselines, a paragraph's space 4,
   a heading 6 above and none below. The estimate counts the same: 58 units across 1104px, a baseline is 1104/116 px. */
{
  const blk = (k, style = 'normal', extra = {}) => ({_type: 'block', _key: k, style, ...extra, children: [{_type: 'span', text: 'word word'}]})
  const rows = (items) => L.textRows({kind: 'prose', items}, 28, 58)
  check('three one-line paragraphs: 3 lines x 3 + 2 spaces x 4 = 17 baselines, + a line of slack = 20 = 10 rows', rows([blk('a'), blk('b'), blk('c')]) === 10, String(rows([blk('a'), blk('b'), blk('c')])))
  check('paragraph, heading, paragraph: 3 + 6 + 3 + 0 + 3 = 15 baselines, + 3 = 9 rows', rows([blk('a'), blk('h', 'h2'), blk('c')]) === 9, String(rows([blk('a'), blk('h', 'h2'), blk('c')])))
  check('two list items then a paragraph: 3 + 0 + 3 + 4 + 3 = 13 baselines, + 3 = 8 rows', rows([blk('a', 'normal', {listItem: 'bullet'}), blk('b', 'normal', {listItem: 'bullet'}), blk('c')]) === 8, String(rows([blk('a', 'normal', {listItem: 'bullet'}), blk('b', 'normal', {listItem: 'bullet'}), blk('c')])))
  check('the opening paragraph sits on the same baseline as the rest', L.textRows({kind: 'prose', items: [blk('a')]}, 28, 58, true) === rows([blk('a')]))
  const {readFile} = await import('node:fs/promises')
  const css = await readFile(path.join(root, 'src/styles/parts/03-blog.css'), 'utf8')
  check('the page\'s baseline is half a lattice unit', /--b: calc\(100cqw \/ var\(--units\) \/ 2\)/.test(css))
  check('a line of it is a whole number of pixels (WebKit cuts line heights to whole pixels)', /--b: calc\(round\(nearest, 100cqw \* 3 \/ var\(--units\) \/ 2, 1px\) \/ 3\)/.test(css))
}

/* Layout view: mirror and flip are baked into the boxes before the first edit (the view edits boxes as seen) */
{
  const base = L.deal({
    lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
    measure: {textRows: (w, c, a) => ({little: 6, some: 14, lots: 30})[a], headRows: () => 4, captionRows: () => 2},
  })
  const units = L.LATTICES.post.widthUnits
  const mirrored = {...base, mirror: true}
  const before = JSON.stringify(mirrored)
  const baked = L.bakeView(mirrored)
  check('bakeView clears mirror', baked.mirror === undefined && baked.flip === undefined)
  check('bakeView moves every box as seen (mirror)', baked.boxes.every((b, i) => b.x === units - base.boxes[i].x - base.boxes[i].w && b.y === base.boxes[i].y))
  check('the page places a baked layout where it placed the flagged one (mirror)', same(L.placedBoxes(baked).boxes, L.placedBoxes(mirrored).boxes))
  check('bakeView leaves its argument alone', JSON.stringify(mirrored) === before)
  const flipped = {...base, flip: true}
  const bf = L.bakeView(flipped)
  check('bakeView moves every box as seen (flip)', bf.flip === undefined && bf.boxes.every((b, i) => b.y === base.heightUnits - base.boxes[i].y - base.boxes[i].h && b.x === base.boxes[i].x))
  check('the page places a baked layout where it placed the flagged one (flip)', same(L.placedBoxes(bf).boxes, L.placedBoxes(flipped).boxes))
  const both = L.bakeView({...base, mirror: true, flip: true})
  check('mirror and flip together bake too', same(L.placedBoxes(both).boxes, L.placedBoxes({...base, mirror: true, flip: true}).boxes) && both.mirror === undefined && both.flip === undefined)
  check('a layout with neither flag is returned equal', same(L.bakeView(base), base))
}

/* Layout view: each cell says which of the layout's boxes it is, so an edit in the view reaches the right box */
{
  const lay = L.deal({
    lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
    measure: {textRows: () => 14, headRows: () => 4, captionRows: () => 2},
  })
  const mk = (k, t) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: [{_type: 'span', _key: k + 's', text: t, marks: []}]})
  const body = [mk('a', 'one one one'), {_type: 'image', _key: 'i1'}, mk('b', 'two two two'), {_type: 'image', _key: 'i2'}]
  const flagged = {...lay, mirror: true}
  for (const [name, l] of [['plain', lay], ['mirrored', flagged]]) {
    const {cells} = L.postCells(l, body)
    const units = L.LATTICES.post.widthUnits
    const ok = cells.every((c) => {
      const b = l.boxes[c.index]
      const x = l.mirror ? units - b.x - b.w : b.x
      return b && c.style.startsWith(`grid-column:${x + 1}/span ${b.w};`)
    })
    check(`every cell names its box (${name})`, cells.length > 0 && ok)
  }
}

/* Layout view: adding and deleting boxes */
{
  const base = L.deal({
    lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
    measure: {textRows: () => 14, headRows: () => 4, captionRows: () => 2},
  })
  const measure = {textRows: () => 14, headRows: () => 4, captionRows: () => 2}
  const snap = JSON.stringify(base)
  const textIdx = base.boxes.findIndex((b) => b.kind === 'text')
  const gone = L.deleteBox(base, textIdx)
  check('deleteBox removes that box and no other', gone.boxes.length === base.boxes.length - 1 && same(gone.boxes, base.boxes.filter((_, i) => i !== textIdx)))
  check('deleteBox lowers that kind\'s count', gone.inventory.text === base.inventory.text - 1 && gone.inventory.image === base.inventory.image)
  check('deleteBox leaves its argument alone', JSON.stringify(base) === snap)
  check('deleteBox of a box that is not there changes nothing', same(L.deleteBox(base, 99), base) && same(L.deleteBox(base, -1), base))
  check('deleteBox on a mirrored layout bakes the view first', L.deleteBox({...base, mirror: true}, textIdx).mirror === undefined)
  for (const kind of ['text', 'image']) {
    const more = L.addBoxAt(base, kind, measure, 1234)
    check(`addBoxAt adds one ${kind} box`, !!more && more.boxes.length === base.boxes.length + 1 && more.inventory[kind] === base.inventory[kind] + 1)
    check(`addBoxAt (${kind}) keeps the boxes that were there`, !!more && base.boxes.every((b) => more.boxes.some((m) => same(m, b))))
    check(`addBoxAt (${kind}) leaves its argument alone`, JSON.stringify(base) === snap)
  }
  const mm = L.addBoxAt({...base, mirror: true}, 'image', measure, 99)
  check('addBoxAt on a mirrored layout bakes the view first', !!mm && mm.mirror === undefined)
}

/* Layout view: box ids and pins in the saved format */
{
  const base = L.deal({
    lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
    measure: {textRows: () => 14, headRows: () => 4, captionRows: () => 2},
  })
  const throws = (l) => { try { L.parseLayout(JSON.stringify(l)); return false } catch { return true } }
  const withIds = L.ensureIds(base)
  const ids = withIds.boxes.map((b) => b.id)
  check('ensureIds gives every box its own id', ids.every((x) => typeof x === 'string') && new Set(ids).size === ids.length)
  check('ensureIds leaves its argument alone', base.boxes.every((b) => b.id === undefined))
  const half = {...base, boxes: base.boxes.map((b, i) => (i === 0 ? {...b, id: 'keep'} : b))}
  const again = L.ensureIds(half)
  check('ensureIds keeps an id a box already has and still makes the rest distinct', again.boxes[0].id === 'keep' && new Set(again.boxes.map((b) => b.id)).size === again.boxes.length)
  check('ensureIds on a layout that has them all is the same layout', same(L.ensureIds(withIds), withIds))
  const pinned = L.pinItem(withIds, 'p3', ids[2])
  const round = L.parseLayout(L.serializeLayout(pinned))
  check('a layout with ids and pins is saved and read back whole', same(round.pins, {p3: ids[2]}) && same(round.boxes.map((b) => b.id), ids))
  check('pinItem replaces an earlier pin of the same item', same(L.pinItem(pinned, 'p3', ids[3]).pins, {p3: ids[3]}))
  check('pinItem leaves its argument alone', withIds.pins === undefined)
  check('unpinItem removes that pin only', same(L.unpinItem(L.pinItem(pinned, 'p4', ids[1]), 'p3').pins, {p4: ids[1]}))
  check('unpinItem of the last pin leaves no pins field', L.unpinItem(pinned, 'p3').pins === undefined)
  check('a layout read back with no pins has none', L.parseLayout(L.serializeLayout(base)).pins === undefined)
  check('pins that are not an object are refused', throws({...withIds, pins: ['p3']}) && throws({...withIds, pins: 'p3'}))
  check('a pin to something that is not a string id is refused', throws({...withIds, pins: {p3: 4}}) && throws({...withIds, pins: {p3: 'has space'}}))
  check('a box id that fails the pattern is refused', throws({...withIds, boxes: withIds.boxes.map((b, i) => (i === 0 ? {...b, id: 'No Good!'} : b))}))
  check('two boxes with one id are refused', throws({...withIds, boxes: withIds.boxes.map((b) => ({...b, id: 'same'}))}))
  check('a pin that looks like an asset is refused (key)', throws({...withIds, pins: {'image-abc123-100x100-jpg': ids[0]}}))
  check('a box id that looks like an asset is refused', throws({...withIds, boxes: withIds.boxes.map((b, i) => (i === 0 ? {...b, id: 'image-abc123'} : b))}))
  check('too many pins are refused', throws({...withIds, pins: Object.fromEntries(Array.from({length: 201}, (_, i) => ['k' + i, ids[0]]))}))

  const blk = (key, style = 'normal', extra = {}) => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text: key, marks: []}], ...extra})
  const li = (key) => blk(key, 'normal', {listItem: 'bullet', level: 1})
  const body = [blk('a'), blk('h', 'h2'), blk('b'), {_type: 'image', _key: 'i1'}, li('l1'), li('l2'), li('l3'), blk('c')]
  check('dragUnit: a paragraph is its own unit', L.dragUnit(body, 'a') === 'a' && L.dragUnit(body, 'c') === 'c')
  check('dragUnit: a heading and the paragraph after it are one unit, the heading\'s', L.dragUnit(body, 'h') === 'h' && L.dragUnit(body, 'b') === 'h')
  check('dragUnit: a list is one unit, its first item', L.dragUnit(body, 'l1') === 'l1' && L.dragUnit(body, 'l2') === 'l1' && L.dragUnit(body, 'l3') === 'l1')
  check('dragUnit: a picture is its own unit', L.dragUnit(body, 'i1') === 'i1')
  check('dragUnit: an unknown key is returned as it came', L.dragUnit(body, 'nope') === 'nope')
  check('dragUnit: a paragraph after a list is not part of it', L.dragUnit(body, 'c') === 'c')
}

/* Posts on a layout: pinned content (the Layout view's content moves) */
{
  const template = L.deal({
    lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
    measure: {textRows: () => 14, headRows: () => 4, captionRows: () => 2},
  })
  const bx = (kind, id, x, y, w, h) => ({kind, id, x, y, w, h, layer: 0, cols: 1})
  const lay = {...template, boxes: [bx('image', 'm1', 0, 6, 16, 12), bx('image', 'm2', 0, 20, 16, 12), bx('image', 'm3', 0, 34, 16, 12), bx('text', 't1', 18, 6, 34, 14), bx('text', 't2', 18, 22, 34, 14)], heightUnits: 60}
  const blk = (key, style = 'normal', extra = {}) => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text: `Words of ${key} that run on for a while so each block weighs about the same as the rest.`, marks: []}], ...extra})
  const img = (key) => ({_type: 'image', _key: key})
  const body = [blk('p1'), blk('p2'), img('i1'), blk('p3'), img('i2'), blk('p4'), blk('p5'), img('i3'), blk('p6')]
  const pin = (l, pins) => ({...l, pins})
  /* where each body item landed: key -> box id, and for text which blocks each box holds */
  const where = (l, b) => {
    const {cells, rest} = L.postCells(l, b)
    const at = {}, held = {}
    for (const c of cells) {
      held[l.boxes[c.index].id] = c.piece.items.map((i) => i._key)
      for (const i of c.piece.items) at[i._key] = l.boxes[c.index].id
    }
    return {at, held, rest: rest.flatMap((p) => p.items.map((i) => i._key))}
  }
  const free = where(lay, body)
  check('with no pins, pictures fill the picture boxes in order', free.at.i1 === 'm1' && free.at.i2 === 'm2' && free.at.i3 === 'm3')
  check('with no pins, text is shared between the two boxes in writing order', free.held.t1[0] === 'p1' && free.held.t2.length > 0 && free.held.t1.concat(free.held.t2).join() === 'p1,p2,p3,p4,p5,p6')

  const a = where(pin(lay, {i3: 'm1'}), body)
  check('a pinned picture takes its box', a.at.i3 === 'm1')
  check('the other pictures fill the boxes left, in order', a.at.i1 === 'm2' && a.at.i2 === 'm3')
  const b = where(pin(lay, {i1: 'm2', i2: 'm1'}), body)
  check('a swap: both pictures sit where they were pinned', b.at.i1 === 'm2' && b.at.i2 === 'm1' && b.at.i3 === 'm3')

  const c = where(pin(lay, {p5: 't2'}), body)
  check('a pinned paragraph begins its box', c.held.t2[0] === 'p5' && c.held.t1.join() === 'p1,p2,p3,p4')
  check('which is not where it fell without the pin', free.held.t2[0] !== 'p5')
  check('pinTakes says so', L.pinTakes(pin(lay, {p5: 't2'}), body, 'p5') === true)

  const d = where(pin(lay, {p4: 't1'}), body)
  check('a pin that would leave earlier writing without a box is ignored', same(d, free))
  check('and pinTakes says it did not take', L.pinTakes(pin(lay, {p4: 't1'}), body, 'p4') === false)

  const e = pin(lay, {p5: 't1', p2: 't2'})
  const ew = where(e, body)
  check('pins out of writing order: the earlier-written one takes', ew.held.t2[0] === 'p2' && ew.held.t1.join() === 'p1')
  check('and the later-written one does not', L.pinTakes(e, body, 'p2') === true && L.pinTakes(e, body, 'p5') === false)

  check('a pin to a box that is not there changes nothing', same(where(pin(lay, {p4: 'zz', i1: 'nope'}), body), free))
  check('a pin of an item that is not in the post changes nothing', same(where(pin(lay, {gone: 't2', gone2: 'm3'}), body), free))
  check('a pin to a box of the other kind changes nothing', same(where(pin(lay, {i1: 't1', p4: 'm2'}), body), free))
  check('a pinned item removed from the post leaves the placement as if never pinned', same(where(pin(lay, {p4: 't2'}), body.filter((x) => x._key !== 'p4')), where(lay, body.filter((x) => x._key !== 'p4'))))

  const headed = [blk('p1'), blk('p2'), blk('h', 'h2'), blk('p3'), blk('p4'), blk('p5')]
  const hw = where(pin(lay, {h: 't2'}), headed)
  check('a pinned heading brings the paragraph after it', hw.held.t2.slice(0, 2).join() === 'h,p3' && hw.held.t1.join() === 'p1,p2')
  check('pinning the paragraph after a heading would strand the heading, so it does not take', L.pinTakes(pin(lay, {p3: 't2'}), headed, 'p3') === false && same(where(pin(lay, {p3: 't2'}), headed), where(lay, headed)))
  const listed = [blk('p1'), blk('l1', 'normal', {listItem: 'bullet'}), blk('l2', 'normal', {listItem: 'bullet'}), blk('l3', 'normal', {listItem: 'bullet'}), blk('p2'), blk('p3')]
  check('a pin inside a list would split it, so it does not take', L.pinTakes(pin(lay, {l2: 't2'}), listed, 'l2') === false)

  const broken = [blk('p1'), blk('p2'), {_type: 'boxBreak', _key: 'nb'}, blk('p3'), blk('p4'), blk('p5'), blk('p6')]
  check('a Next box line still ends a box next to a pin', where(pin(lay, {p3: 't2'}), broken).held.t2[0] === 'p3' && L.pinTakes(pin(lay, {p3: 't2'}), broken, 'p3') === true)
  check('a pin that would fight a Next box line is ignored', same(where(pin(lay, {p5: 't2'}), broken), where(lay, broken)) && L.pinTakes(pin(lay, {p5: 't2'}), broken, 'p5') === false)
  check('pinTakes of an item with no pin is false', L.pinTakes(lay, body, 'p5') === false)
}

/* Use on post asks before it replaces a layout that has been arranged */
{
  const lay = L.deal({
    lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
    measure: {textRows: () => 14, headRows: () => 4, captionRows: () => 2},
  })
  const spec = (l) => L.serializeLayout(l)
  check('no layout on the post: no need to ask', L.needsConfirm(undefined, lay) === false && L.needsConfirm('', lay) === false)
  check('a layout that cannot be read: no need to ask', L.needsConfirm('not json', lay) === false)
  check('the same boxes: no need to ask', L.needsConfirm(spec(lay), lay) === false)
  check('the same boxes with ids given: no need to ask', L.needsConfirm(spec(L.ensureIds(lay)), lay) === false)
  const ided = L.ensureIds(lay)
  check('a pin: ask', L.needsConfirm(spec(L.pinItem(ided, 'p1', ided.boxes[0].id)), lay) === true)
  check('a box moved: ask', L.needsConfirm(spec({...lay, boxes: lay.boxes.map((b, i) => (i === 0 ? {...b, x: b.x + 1} : b))}), lay) === true)
  check('a box added: ask', L.needsConfirm(spec({...lay, boxes: [...lay.boxes, {...lay.boxes[0], y: lay.boxes[0].y + 50}]}), lay) === true)
  check('a box deleted: ask', L.needsConfirm(spec({...lay, boxes: lay.boxes.slice(1)}), lay) === true)
}

/* Review fixes: pins survive, a drop keeps the pins that took, edits stay inside the lattice */
{
  const template = L.deal({
    lattice: L.LATTICES.post, inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, seed: 5, loose: 0, amount: 'some',
    measure: {textRows: () => 14, headRows: () => 4, captionRows: () => 2},
  })
  const bx = (kind, id, x, y, w, h) => ({kind, id, x, y, w, h, layer: 0, cols: 1})
  const three = {...template, boxes: [bx('text', 't1', 0, 6, 34, 14), bx('text', 't2', 0, 22, 34, 14), bx('text', 't3', 0, 38, 34, 14)], heightUnits: 60}
  const blk = (key) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text: `Words of ${key} that run on for a while so each block weighs about the same as the rest.`, marks: []}]})
  const body = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'].map(blk)
  const have = {...three, pins: {p6: 't2'}}
  check('the fixture: p6 pinned to the second of three boxes takes', L.pinTakes(have, body, 'p6') === true)
  const clash = L.pinItem(have, 'p3', 't3')
  check('an earlier paragraph dropped in a later box than a pin switches that pin off', L.pinTakes(clash, body, 'p6') === false)
  check('pinsKeepTaking refuses that drop', L.pinsKeepTaking(have, clash, body) === false)
  const fine = L.pinItem(have, 'p7', 't3')
  check('pinsKeepTaking allows a drop that leaves every pin taking', L.pinTakes(fine, body, 'p7') === true && L.pinsKeepTaking(have, fine, body) === true)
  check('a pin that did not take before is not held against a drop', L.pinsKeepTaking({...three, pins: {p4: 't1'}}, L.pinItem({...three, pins: {p4: 't1'}}, 'p7', 't3'), body) === true)

  const measure = {textRows: () => 14, headRows: () => 4, captionRows: () => 2}
  const pinned = {...L.ensureIds(template), pins: {p1: 'b1'}, frames: []}
  const more = L.addBoxAt(pinned, 'text', measure, 7)
  check('adding a box keeps the pins', !!more && JSON.stringify(more.pins) === JSON.stringify({p1: 'b1'}))
  check('adding a box keeps the frames', !!more && Array.isArray(more.frames))
  const plain = L.addBoxAt(L.ensureIds(template), 'image', measure, 7)
  check('and adds no pins field to a layout that had none', !!plain && plain.pins === undefined)

  const post = template
  const lat = L.layoutLattice(post)
  const ti = post.boxes.findIndex((b) => b.kind === 'text')
  const grown = L.resizeBox(post, lat, ti, 'right', 40, {free: true})
  const moved = L.moveBox(post, lat, ti, 40, 0, {free: true})
  check('Free resize stays inside the Post lattice\'s 52 units', grown.boxes.every((b) => b.x + b.w <= lat.widthUnits), `${grown.boxes[ti].x + grown.boxes[ti].w}`)
  check('Free move stays inside the Post lattice\'s 52 units', moved.boxes.every((b) => b.x + b.w <= lat.widthUnits), `${moved.boxes[ti].x + moved.boxes[ti].w}`)
  const mob = L.LATTICES.mobile
  check('Mobile still has its 58', mob.widthUnits === 58)
}

check('the squares lattice is called Gerstner', L.LATTICES.mobile.name === 'Gerstner' && L.LATTICES.mobile.id === 'mobile')

if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
