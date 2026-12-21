/*
  Dealing for a post from its own counts (docs/superpowers/specs/2026-12-09-deal-from-a-post-design.md):
  what the post holds, and candidate grids dealt for it.
  Usage: node scripts/test-post-deal.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const outdir = path.join(root, 'node_modules', '.cache', 'post-deal')
await mkdir(outdir, {recursive: true})
const mods = ['lattices', 'deal', 'postFlow', 'spec', 'postInventory', 'dealForPost']
await build({
  stdin: {contents: mods.map((m) => `export * from '${root}/src/lib/layout/${m}.ts';`).join('\n') + `export * from '${root}/studio/lib/postLayoutOps.ts'; export * from '${root}/studio/lib/postDeal.ts'; export * from '${root}/studio/lib/dealDefaults.ts';`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'core.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
}).catch((e) => { console.log('FAIL  bundle - ' + String(e.message).split('\n')[0]); process.exit(1) })
const L = await import(path.join(outdir, 'core.mjs'))

const words = (n) => Array.from({length: n}, (_, i) => `word${i}`).join(' ')
const blk = (key, text, style = 'normal') => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const img = (key) => ({_type: 'image', _key: key, asset: {_type: 'reference', _ref: `image-${key}abc-800x600-jpg`}})
const emb = (key) => ({_type: 'embed', _key: key, url: 'https://example.com/v'})
const paras = (total, k = 8) => Array.from({length: k}, (_, i) => blk('q' + i, words(Math.round(total / k))))
const Z = {head: 0, text: 0, image: 0, video: 0, sketches: 0}

// ---- Task 1: read the post ----
check('an empty body is all zeros', JSON.stringify(L.postInventory([]).inventory) === JSON.stringify(Z) && JSON.stringify(L.postInventory(null).inventory) === JSON.stringify(Z) && L.postInventory([]).words === 0)
{
  const inv = L.postInventory([img('a'), img('b'), img('c'), emb('e'), {_type: 'gridSection', _key: 'g'}]).inventory
  check('pictures and embeds are counted by kind', inv.image === 4 && inv.video === 1, JSON.stringify(inv))
}
check('text boxes follow words', L.postInventory([blk('p', words(100))]).inventory.text === 1 && L.postInventory(paras(300)).inventory.text === 2 && L.postInventory(paras(900)).inventory.text === 4)
check('a boxBreak makes another text box even for few words', L.postInventory([blk('a', words(20)), {_type: 'boxBreak', _key: 'bb'}, blk('b', words(20))]).inventory.text === 2)
check('amount follows words per box', L.postInventory([blk('p', words(60))]).amount === 'little' && L.postInventory([blk('p', words(140))]).amount === 'some' && L.postInventory(paras(300)).amount === 'some' && L.postInventory(paras(900)).amount === 'lots')

// ---- Task 2: deal for a post ----
const measure = {textRows: (w, c, a) => ({little: 6, some: 14, lots: 30})[a], headRows: () => 4, captionRows: () => 2}
const lattice = L.LATTICES.post
const deal4 = (body, extra = {}) => L.dealForPost({body, lattice, measure, baseSeed: 1, ...extra})
const plain = [blk('h1', 'A heading', 'h2'), blk('p1', words(120)), blk('p2', words(120)), img('i1'), img('i2'), blk('p3', words(80))]
{
  const c = deal4(plain)
  check('a plain post deals four candidates and most fit', c.length === 4 && c.filter((x) => x.fits).length >= 3, c.map((x) => x.fits).join(','))
  check('each candidate records the counts it was dealt for', c.every((x) => JSON.stringify(x.layout.forPost) === JSON.stringify(L.postInventory(plain).inventory)))
  check('postFits agrees with the page placement', c.every((x) => x.fits === (L.postCells(x.layout, plain).rest.length === 0)))
}
{
  let fit = 0, landed = 0
  for (let s = 1; s <= 50; s++) {
    const [c] = L.dealForPost({body: plain, lattice, measure, baseSeed: s * 100, count: 1})
    if (c.fits) { fit++; if (L.postCells(c.layout, plain).rest.length === 0) landed++ }
  }
  check('over 50 seeds the pictures and text all land', fit >= 45 && landed === fit, `${fit} fit, ${landed} landed`)
}
check('an empty body deals without throwing', deal4([]).length === 4 && deal4(null).length === 4)
check('a text-only post deals no picture boxes', deal4([blk('p', words(200))]).every((x) => x.layout.boxes.every((b) => b.kind === 'text')))
{
  const first = L.ensureIds(deal4(plain)[0].layout)
  const held = first.boxes.find((b) => b.kind === 'image')
  const again = deal4(plain, {baseSeed: 77, fixed: [held], pins: {i1: held.id, gone: held.id}})
  check('held boxes stay where they are', again.every((x) => x.layout.boxes.some((b) => JSON.stringify(b) === JSON.stringify(held))))
  check('their pins stay, and a pin whose body item is gone is dropped', again.every((x) => JSON.stringify(x.layout.pins) === JSON.stringify({i1: held.id})), JSON.stringify(again[0].layout.pins))
}
{
  const many = deal4(Array.from({length: 40}, (_, i) => img('m' + i)))
  check('more pictures than fit is tagged, not hidden', many.length === 4 && many.every((x) => typeof x.fits === 'boolean'), many.map((x) => x.fits).join(','))
}
{
  const base = deal4(plain)[0].layout
  const round = L.parseLayout(L.serializeLayout(base))
  check('parseLayout keeps forPost', JSON.stringify(round.forPost) === JSON.stringify(base.forPost))
  const bad = (v) => { try { L.parseLayout(JSON.stringify({...base, forPost: v})); return false } catch { return true } }
  check('a bad forPost is refused', bad('x') && bad({head: -1, text: 0, image: 0, video: 0, sketches: 0}) && bad({head: 0, text: 1.5, image: 0, video: 0, sketches: 0}) && bad({head: 0, text: 0, image: 0, video: 0}))
}

// ---- Final review fixes ----
{
  const para = (k) => blk(k, words(75))
  const inter = [para('a'), img('i1'), para('b'), img('i2'), para('c'), img('i3'), para('d')]
  const tail = [para('a'), para('b'), para('c'), para('d'), img('i1'), img('i2'), img('i3')]
  check('Final: pictures between paragraphs do not change the text boxes (as the page places them)', L.postInventory(inter).inventory.text === L.postInventory(tail).inventory.text, `${L.postInventory(inter).inventory.text} vs ${L.postInventory(tail).inventory.text}`)
  check('Final: one long paragraph is one text box, never more than the paragraphs', L.postInventory([blk('p', words(900))]).inventory.text === 1)
  const mS = {textRows: (w, c, a) => ({little: 6, some: 14, lots: 30})[a], headRows: () => 4, captionRows: () => 2}
  const pics = [img('i1'), img('i2'), blk('e', '')]
  const c = L.dealForPost({body: pics, lattice: L.LATTICES.post, measure: mS, baseSeed: 5, count: 2})
  check('Final: pictures plus the editor\'s empty paragraph still fit', c.some((x) => x.fits), c.map((x) => x.fits).join(','))
}

{
  const lots = deal4(Array.from({length: 200}, (_, i) => img('o' + i)))
  check('Final: a post that really overflows is tagged \'doesn\'t fit\' on every candidate', lots.length === 4 && lots.every((x) => x.fits === false), lots.map((x) => x.fits).join(','))
  const base = L.ensureIds(deal4(plain)[0].layout)
  const box = base.boxes.find((b) => b.kind === 'image')
  const orphan = L.pinItem(base, 'deleted-key', box.id)
  const cs = L.dealCandidates(orphan, plain, lattice, measure, 9)
  check('Final: a box whose pinned item left the post is not held', cs.every((x) => !x.layout.boxes.some((b) => JSON.stringify(b) === JSON.stringify(box))), '')
  const live = L.dealCandidates(L.pinItem(base, 'i1', box.id), plain, lattice, measure, 9)
  check('Final: a box whose pinned item is still there is held', live.every((x) => x.layout.boxes.some((b) => JSON.stringify(b) === JSON.stringify(box))))
}

// ---- header image as a virtual first picture ----
{
  const main = {_type: 'image', asset: {_type: 'reference', _ref: 'image-hdrabc-800x600-jpg'}}
  const lay = (boxes) => ({v: 1, latticeId: 'post', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 1, image: 2, video: 0, sketches: 0}, boxes, headerUnits: 6, heightUnits: 60, unplaced: {}})
  const ib = (id, x) => ({kind: 'image', x, y: 6, w: 16, h: 20, layer: 0, cols: 1, id})
  const tb = {kind: 'text', x: 0, y: 30, w: 52, h: 14, layer: 0, cols: 1, id: 't1'}
  const two = lay([ib('b1', 0), ib('b2', 36), tb])
  const textOnly = lay([tb])
  const prose = [blk('p', words(100))]
  const withH = L.withHeader(prose, main, 'The title')
  check('header: withHeader puts one first item keyed header', Array.isArray(withH) && withH.length === 2 && withH[0]._key === 'header' && withH[0]._header === true && withH[0]._type === 'image' && withH[0].alt === 'The title' && withH[0].asset._ref === main.asset._ref)
  check('header: the header counts as a picture', L.postInventory(withH).inventory.image === 1)
  check('header: an image with no asset adds nothing', L.withHeader(prose, {_type: 'image'}) === prose && L.withHeader(prose, null) === prose && L.withHeader(prose, undefined) === prose)
  check('header: a layout with no picture box leaves the body alone', L.withHeader(prose, main, 'T', textOnly) === prose)
  check('header: hasPictureBox', L.hasPictureBox(two) === true && L.hasPictureBox(textOnly) === false)
  const body2 = L.withHeader([img('a')], main, 'T')
  const keyAt = (cells, id) => cells.find((c) => two.boxes[c.index].id === id)?.piece.items[0]?._key
  const placed = L.postCells(two, body2)
  check('header: it takes the first picture box, the body picture the second', keyAt(placed.cells, 'b1') === 'header' && keyAt(placed.cells, 'b2') === 'a')
  const swapped = {...two, pins: {header: 'b2'}}
  const sw = L.postCells(swapped, body2)
  check('header: pinned to the second box it swaps with the body picture', keyAt(sw.cells, 'b2') === 'header' && keyAt(sw.cells, 'b1') === 'a' && L.pinTakes(swapped, body2, 'header') === true)
  let threw = false
  let ghost
  try { ghost = L.postCells({...two, pins: {header: 'b2'}}, [img('a')]) } catch { threw = true }
  check('header: a pin on a header that is gone is ignored without error', !threw && keyAt(ghost.cells, 'b1') === 'a')
  const setLayout = lay([{kind: 'sketches', x: 0, y: 6, w: 52, h: 30, layer: 0, cols: 1, id: 's1', set: 'grid', tiles: 2}, ib('b1', 0)])
  const sets = L.postCells(setLayout, L.withHeader([img('a'), img('b')], main, 'T'))
  const setCell = sets.cells.find((c) => c.piece.kind === 'set')
  check('header: it never joins a set', !!setCell && setCell.piece.items.map((i) => i._key).join() === 'a,b' && sets.cells.some((c) => c.piece.items[0]?._key === 'header'))
}

// ---- the page: header in the grid or as a banner ----
{
  const main = {_type: 'image', asset: {_type: 'reference', _ref: 'image-hdrabc-800x600-jpg'}}
  const lay = (boxes) => ({v: 1, latticeId: 'post', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 1, image: 1, video: 0, sketches: 0}, boxes, headerUnits: 6, heightUnits: 60, unplaced: {}})
  const ib = (id, x) => ({kind: 'image', x, y: 6, w: 16, h: 20, layer: 0, cols: 1, id})
  const one = lay([ib('b1', 0)])
  const two = lay([ib('b1', 0), ib('b2', 36)])
  const txt = lay([{kind: 'text', x: 0, y: 6, w: 52, h: 14, layer: 0, cols: 1}])
  check('page: dealt counting the header (one box, no body picture) it is in the grid', L.headerInGrid(one, [], main) === true)
  check('page: a spare picture box takes the header', L.headerInGrid(two, [img('a')], main) === true)
  check('page: an older layout with a box for each body picture keeps the banner (nothing is pushed below the grid)', L.headerInGrid(one, [img('a')], main) === false && L.withHeader([img('a')], main, 'T', one).length === 1)
  check('page: the banner stays with no layout, a text-only layout, or no header file', L.headerInGrid(null, [], main) === false && L.headerInGrid(txt, [], main) === false && L.headerInGrid(one, [], {_type: 'image'}) === false)
  check('page: a transparent header keeps its hasAlpha, so it is shown whole as in the view', L.pictureFit(L.withHeader([], {...main, hasAlpha: true}, 'T')[0]) === 'whole' && L.pictureFit(L.withHeader([], main, 'T')[0]) === 'crop')
  const q = await (await import('node:fs/promises')).readFile(path.join(root, 'src/lib/queries.ts'), 'utf8')
  check('page: the blog post query gives the header image its hasAlpha', /mainImage\{[^}]*"hasAlpha": asset->metadata\.hasAlpha/.test(q))
}

// ---- deal overrides: counts, amount, Loose, real text ----
{
  const inv = L.postInventory(plain)
  const sha = (v) => createHash('sha1').update(JSON.stringify(v)).digest('hex')
  check('deal: a default deal is unchanged (golden)', sha(deal4(plain).map((c) => c.layout)) === "62893c7fdea80d0b9bbbcf31de79f0b87a6108dd", sha(deal4(plain).map((c) => c.layout)))
  check('deal: explicit defaults equal no overrides', sha(deal4(plain, {inventory: inv.inventory, amount: inv.amount, loose: 0})) === sha(deal4(plain)))
  const o = deal4(plain, {inventory: {head: 0, text: 2, image: 3, video: 0, sketches: 0}})
  check('deal: an inventory override is what is dealt', o.every((c) => JSON.stringify(c.layout.inventory) === JSON.stringify({head: 0, text: 2, image: 3, video: 0, sketches: 0}) && c.layout.boxes.length === 5))
  check('deal: loose is passed to the dealer', deal4(plain, {loose: 0.9}).every((c) => c.layout.loose === 0.9) && deal4(plain).every((c) => c.layout.loose === 0 && !c.layout.boxes.some((b) => b.off)))
  check('deal: amount is passed to the dealer', deal4(plain, {amount: 'lots'}).every((c) => c.layout.amount === 'lots'))
  const base = L.ensureIds(deal4(plain)[0].layout)
  const held = base.boxes.find((b) => b.kind === 'image')
  const pinned = L.pinItem(base, 'i1', held.id)
  const more = L.dealCandidates(pinned, plain, lattice, measure, 9, {inventory: {head: 0, text: 3, image: 3, video: 0, sketches: 0}})
  check('deal: held boxes stay and count against the overridden inventory', more.every((c) => c.layout.boxes.some((b) => JSON.stringify(b) === JSON.stringify(held)) && c.layout.boxes.filter((b) => b.kind === 'image').length === 3))
  check('deal: postTextChars counts visible characters only', L.postTextChars([blk('a', 'abc def'), blk('b', 'ab\u200Bcd'), img('x')]) === 11 && L.postTextChars(null) === 0)
}

// ---- the Deal panel's starting values ----
{
  const c = L.startCounts([...Array.from({length: 8}, (_, i) => blk('a' + i, words(144))), blk('z', words(147))])
  check('panel: starting counts follow the post (1299 words, no pictures)', c.inventory.text === 4 && c.inventory.image === 0 && c.inventory.video === 0 && c.amount === 'lots', JSON.stringify(c))
  const base = L.ensureIds(deal4(plain)[0].layout)
  const box = base.boxes.find((b) => b.kind === 'image')
  check('panel: no boxes are held without pins or locks', L.heldBoxes(null, plain).length === 0 && L.heldBoxes(base, plain).length === 0)
  check('panel: a pinned box is held, a pin whose item left is not', L.heldBoxes(L.pinItem(base, 'i1', box.id), plain).length === 1 && L.heldBoxes(L.pinItem(base, 'gone', box.id), plain).length === 0)
}

// ---- every built-in lattice places and fits a post ----
{
  const main = {_type: 'image', asset: {_type: 'reference', _ref: 'image-hdrabc-800x600-jpg'}}
  const post = L.withHeader([...paras(431, 5), img('p'), img('q'), emb('e')], main, 'T')
  for (const id of ['mobile', 'six', 'rail', 'room', 'post']) {
    const lat = L.LATTICES[id]
    const cands = [1, 2, 3].flatMap((k) => L.dealForPost({body: post, lattice: lat, measure, baseSeed: k * 1000}))
    const ok = cands.filter((c) => c.fits)
    check(`lattice ${id}: some candidate fits the post (3 pictures, 1 video, 431 words)`, ok.length > 0, `${ok.length}/${cands.length}`)
    const placed = ok.map((c) => L.postCells(c.layout, post))
    check(`lattice ${id}: the page grid is the lattice's ${lat.widthUnits} units and every cell is inside it`, placed.every((r) => r.units === lat.widthUnits && r.cells.every((c) => { const m = /grid-column:(\d+)\/span (\d+)/.exec(c.style); return !!m && Number(m[1]) >= 1 && Number(m[1]) + Number(m[2]) - 1 <= lat.widthUnits })))
  }
}

// ---- review fixes ----
{
  const own = L.postInventory(plain).inventory
  const o = deal4(plain, {inventory: {head: 0, text: 1, image: 1, video: 0, sketches: 0}})
  const little = L.textCharsPerBox(plain, 2, 'little'), some = L.textCharsPerBox(plain, 2, L.postInventory(plain).amount), lots = L.textCharsPerBox(plain, 2, 'lots')
  check('fix: Text amount changes the box text length (Little < the post\'s own < Lots), the post\'s own is unchanged', little < some && some < lots && Math.abs(some - L.postTextChars(plain) / 2) < 1e-9, [little, some, lots].join(','))
}

// ---- Shuffle deals what you pick: every box not picked is held, to the unit ----
{
  const body5 = [blk('t1', words(110)), img('a'), img('b'), blk('t2', words(110)), img('c')]
  const base = L.ensureIds(deal4(body5)[0].layout)
  const same = (a, b) => ['x', 'y', 'w', 'h', 'kind', 'id'].every((k) => a[k] === b[k])
  const pickIds = base.boxes.filter((b) => b.kind === 'image').slice(0, 2).map((b) => b.id)
  check('picked: the layout has boxes to pick', pickIds.length === 2 && base.boxes.length >= 4, base.boxes.map((b) => b.kind).join())
  const cs = L.dealCandidates(base, body5, lattice, measure, 7, {picked: pickIds})
  const others = base.boxes.filter((b) => !pickIds.includes(b.id))
  check('picked: every other box is identical in every candidate', cs.length === 4 && cs.every((c) => others.every((o) => c.layout.boxes.some((b) => same(b, o)))))
  check('picked: the post still has a cell for every item', cs.filter((c) => c.fits).every((c) => L.postCells(c.layout, body5).rest.length === 0))
  const all = base.boxes.map((b) => b.id)
  const everything = L.dealCandidates(base, body5, lattice, measure, 7, {picked: all})
  const none = L.dealCandidates(null, body5, lattice, measure, 7)
  check('picked: with every box picked the candidates are those of a call with nothing held', JSON.stringify(everything.map((c) => c.layout.boxes)) === JSON.stringify(none.map((c) => c.layout.boxes)))
  const plainCalls = JSON.stringify(L.dealCandidates(base, body5, lattice, measure, 7).map((c) => c.layout.boxes))
  const sameAgain = JSON.stringify(L.dealCandidates(base, body5, lattice, measure, 7, {}).map((c) => c.layout.boxes))
  check('picked: without it the result is as before', plainCalls === sameAgain)
  // a pin on an unpicked box survives, a pin on a picked box is gone
  const unpicked = others.find((b) => b.kind === 'image') ?? others[0]
  const withPins = {...base, pins: {a: pickIds[0], c: unpicked.id}}
  const kept = L.dealCandidates(withPins, body5, lattice, measure, 7, {picked: pickIds})
  check('picked: a pin on an unpicked box keeps its pin', kept.every((c) => c.layout.pins?.c === unpicked.id))
  check('picked: a pin on a picked box is dropped', kept.every((c) => !c.layout.pins || !('a' in c.layout.pins)))
}

console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
