/*
  A page with no saved layout drawn as the site draws it (stackLayout, src/lib/layout/pageBody.ts): one box to a piece,
  in order, each the grid's full width, stacked, so the Layout view opens looking like the page.
  Usage: node scripts/test-layout-stack.mjs
*/
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'layout-stack')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'stack.mjs')
await build({
  stdin: {contents: `export * from './src/lib/layout/pageBody.ts'; export * from './src/lib/layout/postFlow.ts'; export * from './src/lib/layout/spec.ts'; export * from './src/lib/layout/lattices.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {sectionsToBody, stackLayout, postCells, postPieces, parsePostLayout, serializeLayout, assertNoAssetRefs, LATTICES} = await import(outfile)

const blk = (k, t, style = 'normal') => ({_type: 'block', _key: k, style, markDefs: [], children: [{_type: 'span', _key: 's', text: t, marks: []}]})
const words = (n) => Array.from({length: n}, (_, i) => `word${i}`).join(' ')
const img = (k, ref) => ({_type: 'mediaImage', _key: k, image: {_type: 'image', asset: {_type: 'reference', _ref: ref}}})
const sections = [
  {_type: 'textSection', _key: 'a', body: [blk('p1', words(60))]},
  {_type: 'mediaRowSection', _key: 'r', items: [img('i1', 'image-a-1600x2000-jpg'), img('i2', 'image-b-1600x2000-jpg')]},
  {_type: 'gridSection', _key: 'm', tiles: []},
]
const body = sectionsToBody(sections)
const lat = LATTICES.six
const gap = lat.layers[0].gapUnits
const L = stackLayout(body, 'six')
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
check('a text section, a media row and a Mosaic block: 3 boxes', L.boxes.length === 3)
check('each the grid\'s full width, from the left', L.boxes.every((b) => b.x === 0 && b.w === lat.widthUnits))
check('top to bottom, below the header strip', L.boxes[0].y === lat.headerUnits && L.boxes.every((b, i) => i === 0 || b.y > L.boxes[i - 1].y))
check('none overlap', L.boxes.every((a, i) => L.boxes.every((b, j) => i === j || !overlap(a, b))))
check('the lattice\'s gap between them', L.boxes.every((b, i) => i === 0 || b.y - (L.boxes[i - 1].y + L.boxes[i - 1].h) === gap))
const twoUp = (lat.widthUnits - gap) / (2 * (4 / 5))
check('the media row is two 4:5 pictures side by side', Math.abs(L.boxes[1].h - twoUp) <= 1, `${L.boxes[1].h} vs ${twoUp.toFixed(1)}`)
check('the Mosaic block is 3:2 of the width', Math.abs(L.boxes[2].h - lat.widthUnits * 2 / 3) <= 1)
const cells = postCells(L, body)
check('every piece has its box, nothing is left over', cells.rest.length === 0 && cells.cells.length === 3)
const pieces = postPieces(body)
check('cell i holds piece i', cells.cells.every((c, i) => c.index === i && c.piece.items[0] === pieces[i].items[0]))
check('seed 0, loose 0, counted from the boxes', L.seed === 0 && L.loose === 0 && L.inventory.text === 1 && L.inventory.image === 2 && L.amount === 'some')

const wide = stackLayout(sectionsToBody([{_type: 'mediaRowSection', _key: 'r', items: [img('i1', 'image-a-1600x2000-jpg'), img('i3', 'image-c-1920x1080-jpg')]}]), 'six')
const want = (lat.widthUnits - gap) / (4 / 5 + 16 / 9)
check('a 4:5 and a 16:9 side by side share one height', Math.abs(wide.boxes[0].h - want) <= 1, `${wide.boxes[0].h} vs ${want.toFixed(1)}`)
const single = stackLayout(sectionsToBody([{_type: 'mediaRowSection', _key: 'r', items: [img('i3', 'image-c-1920x1080-jpg')]}]), 'six')
check('one 16:9 picture is 16:9 of the width', Math.abs(single.boxes[0].h - lat.widthUnits * 9 / 16) <= 1)

const post = [blk('t1', words(40)), blk('t2', words(40)), {_type: 'image', _key: 'im', asset: {_type: 'reference', _ref: 'image-d-1500x1000-jpg'}}, blk('t3', words(20))]
const P = stackLayout(post, 'six')
const pc = postCells(P, post)
const pp = postPieces(post)
check('a post of two paragraphs, a picture, a paragraph: text, image, text', P.boxes.map((b) => b.kind).join() === 'text,image,text')
check('and each piece is in its own box, in order', pc.rest.length === 0 && pc.cells.length === 3 && pc.cells.every((c, i) => c.piece.items[0] === pp[i].items[0] && c.piece.items.length === pp[i].items.length), JSON.stringify(pc.cells.map((c) => c.piece.items.length)))
// a short paragraph before a long one, round a picture: sharing text by area alone would not keep them apart
const lopsided = [blk('s1', 'Short.'), {_type: 'image', _key: 'im2', asset: {_type: 'reference', _ref: 'image-d-1500x1000-jpg'}}, blk('l1', words(400)), blk('l2', words(300))]
const Q = stackLayout(lopsided, 'six')
const qc = postCells(Q, lopsided)
const qp = postPieces(lopsided)
check('a short paragraph and a long one stay in their own boxes', qc.cells.length === 3 && qc.cells.every((c, i) => c.piece.items.length === qp[i].items.length))

const empty = stackLayout([], 'six')
check('an empty body: no boxes, and it still parses', empty.boxes.length === 0 && parsePostLayout(serializeLayout(empty)) !== null)
for (const [name, l] of [['page', L], ['post', P], ['lopsided', Q]]) {
  let ok = true
  try { assertNoAssetRefs(l) } catch { ok = false }
  check(`${name}: no asset reference in the layout`, ok)
}
for (const id of ['mobile', 'rail']) check(`on ${id} too`, stackLayout(body, id).boxes.every((b) => b.w === LATTICES[id].widthUnits))

/* a body that moved on after the layout was saved (Review Focus 3) */
const three = [blk('a1', words(30)), {_type: 'image', _key: 'ia', asset: {_type: 'reference', _ref: 'image-d-1500x1000-jpg'}}, {_type: 'image', _key: 'ib', asset: {_type: 'reference', _ref: 'image-e-1500x1000-jpg'}}]
const saved = stackLayout(three, 'six')
const grown = [...three, {_type: 'image', _key: 'ic', asset: {_type: 'reference', _ref: 'image-f-1500x1000-jpg'}}]
const g = postCells(saved, grown)
check('a block added after the layout was saved is drawn, below the grid, not dropped', g.cells.length === 3 && g.rest.length === 1 && g.rest[0].items[0]._key === 'ic')
const shrunk = three.filter((i) => i._key !== 'ia')
const s = postCells(saved, shrunk)
check('a block removed leaves no empty box drawn', s.cells.length === 2 && s.cells.every((c) => c.piece.items.length > 0))
done()
