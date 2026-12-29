/*
  Dealing for a post from its own counts (docs/superpowers/specs/2026-12-09-deal-from-a-post-design.md):
  what the post holds, and how a layout dealt for it takes it.
  Usage: node scripts/test-post-deal.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {checker} from './lib/check.mjs'
import {dealForPost} from './lib/layout-fixtures.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()
const outdir = path.join(root, 'node_modules', '.cache', 'post-deal')
await mkdir(outdir, {recursive: true})
const mods = ['lattices', 'deal', 'postFlow', 'spec', 'postInventory']
await build({
  stdin: {contents: mods.map((m) => `export * from '${root}/src/lib/layout/${m}.ts';`).join('\n') + `export * from '${root}/studio/lib/postLayoutOps.ts';`, resolveDir: root, loader: 'ts'},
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

// ---- Task 2: layouts dealt for a post ----
const measure = {textRows: (w, c, a) => ({little: 6, some: 14, lots: 30})[a], headRows: () => 4, captionRows: () => 2}
const lattice = L.LATTICES.post
const deal4 = (body) => dealForPost(L, {body, lattice, measure, baseSeed: 1})
const plain = [blk('h1', 'A heading', 'h2'), blk('p1', words(120)), blk('p2', words(120)), img('i1'), img('i2'), blk('p3', words(80))]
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

// ---- the dealer on the post lattice, pinned ----
{
  const sha = (v) => createHash('sha1').update(JSON.stringify(v)).digest('hex')
  check('deal: a default deal is unchanged (golden)', sha(deal4(plain).map((c) => c.layout)) === "62893c7fdea80d0b9bbbcf31de79f0b87a6108dd", sha(deal4(plain).map((c) => c.layout)))
}

// ---- every built-in lattice places and fits a post ----
{
  const main = {_type: 'image', asset: {_type: 'reference', _ref: 'image-hdrabc-800x600-jpg'}}
  const post = L.withHeader([...paras(431, 5), img('p'), img('q'), emb('e')], main, 'T')
  for (const id of ['mobile', 'six', 'rail', 'room', 'post']) {
    const lat = L.LATTICES[id]
    const cands = [1, 2, 3].flatMap((k) => dealForPost(L, {body: post, lattice: lat, measure, baseSeed: k * 1000}))
    const ok = cands.filter((c) => c.fits)
    check(`lattice ${id}: some candidate fits the post (3 pictures, 1 video, 431 words)`, ok.length > 0, `${ok.length}/${cands.length}`)
    const placed = ok.map((c) => L.postCells(c.layout, post))
    check(`lattice ${id}: the page grid is the lattice's ${lat.widthUnits} units and every cell is inside it`, placed.every((r) => r.units === lat.widthUnits && r.cells.every((c) => { const m = /grid-column:(\d+)\/span (\d+)/.exec(c.style); return !!m && Number(m[1]) >= 1 && Number(m[1]) + Number(m[2]) - 1 <= lat.widthUnits })))
  }
}

done()
