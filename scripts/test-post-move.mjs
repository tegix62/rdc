/* PAGES: moving a piece of a post, as data (src/lib/builder/postMove.ts). node scripts/test-post-move.mjs */
import {build} from 'esbuild'
const out = await build({stdin: {contents: `export * from './src/lib/builder/postMove'; export {moveLoose} from './src/lib/builder/loose'; export {postCells} from './src/lib/layout/postFlow'; export {readingLayout} from './src/lib/layout/readingLayout'; export {LATTICES} from './src/lib/layout/lattices'; export {serializeLayout, parseLayout} from './src/lib/layout/spec'`, resolveDir: process.cwd(), loader: 'ts'}, bundle: true, format: 'esm', write: false})
const M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
let bad = 0
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'FAIL ', name, ok ? '' : more) }
const words = (k, n) => ({_type: 'block', _key: k, style: 'normal', markDefs: [], children: [{_type: 'span', _key: 's', text: `${k} ` + 'word '.repeat(n), marks: []}]})
const pic = (k) => ({_type: 'image', _key: k, asset: {_ref: `image-${k}-1200x800-jpg`}})
const body = [words('a', 60), words('b', 30), pic('i'), words('c', 90), pic('j'), words('d', 40)]
const holds = (l) => Object.fromEntries(M.postCells(l, body).cells.map((c) => [l.boxes[c.index].id, c.piece.items.map((i) => i._key).join()]))
const clear = (l) => l.boxes.every((p, i) => l.boxes.every((q, j) => i === j || p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y))
/* an older layout: no pins, not in reading order */
const old = {v: 1, latticeId: 'six', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 2, image: 2, video: 0, sketches: 0}, headerUnits: 0, heightUnits: 90, unplaced: {}, boxes: [{kind: 'text', x: 0, y: 0, w: 28, h: 20, layer: 0, cols: 3, id: 'b1'}, {kind: 'image', x: 30, y: 0, w: 28, h: 19, layer: 0, cols: 3, id: 'b2'}, {kind: 'text', x: 0, y: 30, w: 28, h: 20, layer: 0, cols: 3, id: 'b3'}, {kind: 'image', x: 30, y: 30, w: 28, h: 19, layer: 0, cols: 3, id: 'b4'}]}
const t = M.tied(old, M.postCells(old, body).cells)
check('an older layout tied: every box holds just what it held', JSON.stringify(holds(t)) === JSON.stringify(holds(old)), JSON.stringify([holds(old), holds(t)]))
check('and it can be saved and read again', JSON.stringify(M.parseLayout(M.serializeLayout(t)).pins) === JSON.stringify(t.pins))
{ const key = M.postCells(t, body).cells[0].piece.items[0]._key, tops = M.topsOf(M.postCells(t, body).cells, t)
  const m = M.moveLoose(t, key, {x: 30, y: 45}, {top: (l) => tops(l, t.pins[key])})
  check('moved past the others, words stay in their boxes and nothing overlaps', JSON.stringify(Object.entries(holds(m)).sort()) === JSON.stringify(Object.entries(holds(t)).sort()) && clear(m) && m.boxes[0].x === 30 && m.boxes[0].y > 0, JSON.stringify([holds(t), holds(m), m.boxes])) }
let same = true, right = true, ms = 0
for (const g of ['mobile', 'six', 'times', 'tufte']) for (let s = 1; s < 6; s++) {
  const l = M.readingLayout(body, M.LATTICES[g], s), cells = M.postCells(l, body).cells
  if (M.tied(l, cells) !== l) same = false
  const tops = M.topsOf(cells, l)
  for (const c of cells) if (tops(l, l.boxes[c.index].id) !== Number(/grid-row:(\d+)/.exec(c.style)[1]) - 1) right = false
  const c = cells[1], id = l.boxes[c.index].id, t0 = performance.now(); M.moveLoose(l, M.keyOf(c), {x: 12, y: 50}, {top: (x) => tops(x, id)}); ms = Math.max(ms, performance.now() - t0)
}
check('a shuffled post is tied already and is left as it is', same)
check('the place worked out for a box is the place the page draws it', right)
check('one step of a drag is quick', ms < 40, `${ms.toFixed(1)} ms`)
/* picked up, a post looks the same; and a piece can stand at any height beside a taller one, not only its upper half */
{
  const body = [words('a', 900), {_type: 'embed', _key: 'e', code: ''}, words('z', 200)]
  const box = (id, kind, x, y, w, h) => ({id, kind, x, y, w, h, layer: 0, cols: 2, from: 'post'})
  const l = {v: 1, latticeId: 'six', amount: 'some', seed: 1, loose: 0, headerUnits: 0, heightUnits: 80, inventory: {head: 0, text: 2, image: 1, video: 0, sketches: 0}, unplaced: {}, pins: {a: 'b1', e: 'b2', z: 'b3'}, boxes: [box('b1', 'text', 0, 0, 28, 40), box('b2', 'image', 30, 42, 28, 3), box('b3', 'text', 0, 48, 28, 14)]}
  const cells = M.postCells(l, body).cells, on = M.drawnAt(l, cells), before = M.topsOf(cells, l), after = M.topsOf(cells, on)
  check('picked up, every piece is where it was', ['b1', 'b2', 'b3'].every((id) => before(l, id) === after(on, id)))
  const long = on.boxes[0].h, off = []
  for (let y = 0; y < long; y++) { const n = M.moveLoose(on, 'e', {x: 30, y}, {top: (q) => after(q, 'b2')}); if (after(n, 'b2') !== y) off.push(y) }
  check('beside long words a piece can stand at every height', long > 20 && !off.length, `${long}: ${off}`)
}
console.log(bad ? `\n${bad} failed` : '\nall passed'); process.exit(bad ? 1 : 0)
