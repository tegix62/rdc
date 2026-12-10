/*
  Sets in blog posts (plan 2026-12-10-one-layout-engine-2b-post-sets.md): a sketches box in a post's layout takes a
  run of the post's pictures. Usage: node scripts/test-post-sets.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'post-sets')
await mkdir(outdir, {recursive: true})
await build({
  stdin: {contents: `export * from '${root}/src/lib/layout/postFlow.ts'; export * from '${root}/src/lib/layout/lattices.ts'; export * as setspots from '${root}/src/lib/layout/postSet.ts'`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'flow.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
}).catch(async () => build({
  stdin: {contents: `export * from '${root}/src/lib/layout/postFlow.ts'; export * from '${root}/src/lib/layout/lattices.ts'`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'flow.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
}))
const F = await import(path.join(outdir, 'flow.mjs'))
const lat = F.LATTICES.six
const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')

const box = (kind, x, y, w, h, extra = {}) => ({kind, x, y, w, h, layer: 0, cols: 1, ...extra})
const lay = (boxes, extra = {}) => ({v: 1, latticeId: 'six', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 1, image: 1, video: 0, sketches: 0}, boxes, headerUnits: lat.headerUnits, heightUnits: 60, unplaced: {}, ...extra})
const para = (k, t = 'Some words in a paragraph of the post, long enough to count.') => ({_type: 'block', _key: k, style: 'normal', children: [{_type: 'span', text: t}]})
const img = (k) => ({_type: 'image', _key: k})

const plain = lay([box('text', 0, 10, 20, 20), box('image', 22, 10, 18, 18)])
const mixed = [para('p1'), img('i1'), para('p2'), img('i2')]

/* baseline hashes, recorded from the code before sets existed */
const BASE = {plain: '638b81b0b70dedf3ce521b00971855692a951c3485b5d11967393c658ccfb815', mirror: 'da72a72593c2bfc08ad398dc74f311dc184a559271e2a1061f5085a35df798ff', flip: 'ce0fdc3f6a041dbe91b210febc0d63fdbad3b6a166efcb3f35a56d124c9fe95a'}
check('baseline: a post with no sketches box is unchanged', sha(F.postCells(plain, mixed)) === BASE.plain, sha(F.postCells(plain, mixed)))
check('baseline: mirrored', sha(F.postCells({...plain, mirror: true}, mixed)) === BASE.mirror, sha(F.postCells({...plain, mirror: true}, mixed)))
check('baseline: flipped', sha(F.postCells({...plain, flip: true}, mixed)) === BASE.flip, sha(F.postCells({...plain, flip: true}, mixed)))

const sk = (extra = {}) => box('sketches', 0, 10, 38, 18, {tiles: 4, set: 'gather', ...extra})
const imgs = (n) => Array.from({length: n}, (_, i) => img(`i${i + 1}`))
const asSet = (c) => c.piece.kind === 'set'

{ // (a) a run of 5 into a box of 4
  const r = F.postCells(lay([sk()]), imgs(5))
  const c = r.cells.find(asSet)
  check('a run of pictures fills the sketches box', !!c && c.piece.items.length === 4)
  check('the cell says its mode, width and height', !!c && JSON.stringify(c.set) === JSON.stringify({mode: 'gather', w: 38, h: 18}), JSON.stringify(c?.set))
  check('the fifth picture is left over', r.rest.length === 1 && r.rest[0].items[0]._key === 'i5')
}
{ // (b) one picture is not a set
  const r = F.postCells(lay([sk()]), imgs(1))
  check('one picture makes no set', !r.cells.some(asSet) && r.rest.length === 1)
}
{ // (c) the set takes the run before the picture boxes
  const r = F.postCells(lay([sk(), box('image', 40, 10, 16, 16)]), imgs(2))
  check('a run of two is a set and the picture box stays empty', r.cells.filter(asSet).length === 1 && r.cells.length === 1)
}
{ // (d) pictures with text between are not a run
  const r = F.postCells(lay([sk()]), [img('i1'), para('p1'), img('i2')])
  check('pictures apart make no set', !r.cells.some(asSet))
}
{ // (e) a pinned picture is not swallowed
  const l = lay([sk(), box('image', 40, 10, 16, 16, {id: 'a'})], {pins: {i1: 'a'}})
  const r = F.postCells(l, imgs(3))
  const c = r.cells.find(asSet)
  check('a pinned picture stays out of the set', !!c && c.piece.items.length === 2 && c.piece.items.every((i) => i._key !== 'i1'))
}
{ // (f) mirror and flip move the set cell like the other boxes
  const base = lay([sk({w: 20, x: 2}), box('text', 24, 10, 20, 10)])
  const m = F.postCells({...base, mirror: true}, [...imgs(4), para('p1')])
  const c = m.cells.find(asSet)
  const units = lat.widthUnits
  check('mirror places the set where it places other boxes', !!c && c.style.startsWith(`grid-column:${units - 2 - 20 + 1}/span 20`), c?.style)
}
{ // opt-in: a sketches box with no set is ignored, as before
  const r = F.postCells(lay([sk({set: undefined}), box('image', 40, 10, 16, 16)]), imgs(3))
  check('a sketches box with no set takes nothing and draws nothing', !r.cells.some(asSet) && r.cells.length === 1)
}

/* Task 2: where a set puts each picture */
{
  const S = F.setspots
  const ratios = [1.5, 1, 0.75, 1.33, 1, 1.5]
  const clear = (a, b) => a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6
  for (const mode of ['cluster', 'gather', 'gatherL', 'gatherR']) {
    const r = S?.setSpots(mode, ratios, 38, 28)
    check(`${mode}: all 6 pictures placed`, !!r && r.pct.length === 6)
    check(`${mode}: every spot inside the box`, !!r && r.pct.every((q) => q.x >= -1e-6 && q.y >= -1e-6 && q.x + q.w <= 100 + 1e-6 && q.y + q.h <= 100 + 1e-6))
    check(`${mode}: no two spots overlap`, !!r && r.pct.every((a, i) => r.pct.every((b, j) => i === j || clear(a, b))))
  }
  check('grid is the caller\'s own: null', S?.setSpots('grid', ratios, 38, 28) === null)
  check('a box too small returns null', S?.setSpots('gather', ratios, 3, 2) === null)
  check('gridCols: 2, 2, 3', S?.gridCols(2) === 2 && S?.gridCols(6) === 2 && S?.gridCols(7) === 3)
  check('a bad ratio does not throw', (() => { try { S.setSpots('cluster', [NaN, 0, 1.5], 38, 28); return true } catch { return false } })())
}
done()
