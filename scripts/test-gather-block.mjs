/*
  The Gather block's layout (src/lib/gather.ts).

  Chris wanted the portfolio's gather on any page, "clickable, but also able
  to be set": a block whose pieces rest as a filled grid, and gather around
  whichever one is opened - the one he chose to open with, or the one a
  visitor clicks. The same function is meant for the layout editor (a box
  filled gather-style), so it is pure and tested here without a browser.

  Usage: node scripts/test-gather-block.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const outdir = path.join(root, 'node_modules', '.cache', 'gather-block')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'gather.mjs')
await build({entryPoints: [path.join(root, 'src/lib/gather.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error'})
const {gatherLayout} = await import(outfile)

let n = 0
const pc = (aspect, kind = 'other', extra = {}) => ({id: `p${n++}`, aspect, kind, ...extra})
// Hug a Mug-like: two tees, their own shot, photos, sheets, two marks.
const set = () => {
  n = 0
  return [
    pc(0.9, 'merch'), pc(1, 'merch', {clear: true}), pc(1.3, 'other', {parent: 'p0'}), pc(1.5), pc(0.8), pc(1.2), pc(1),
    pc(0.75), pc(1.4), pc(2.4, 'mark', {group: 'hug'}), pc(2.1, 'mark', {group: 'hug'}), pc(1.1),
  ]
}
const overlaps = (boxes) => {
  let c = 0
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1) c++
    }
  return c
}
const rows = (boxes) => {
  const out = []
  for (const b of [...boxes].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const r = out.find((x) => Math.abs(x.y - b.y) < 1 && Math.abs(x.h - b.h) < 1)
    if (r) r.items.push(b)
    else out.push({y: b.y, h: b.h, items: [b]})
  }
  return out
}
const flushTo = (rs, x0, w) => rs.every((r) => Math.abs(Math.min(...r.items.map((b) => b.x)) - x0) < 1 && Math.abs(Math.max(...r.items.map((b) => b.x + b.w)) - (x0 + w)) < 1.5)
const placedOnce = (pieces, boxes) => pieces.every((p) => boxes.filter((b) => b.id === p.id).length === 1) && boxes.length === pieces.length
const finite = (boxes) => boxes.every((b) => [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0)

// At rest: every piece in flush rows across the block, nothing opened.
{
  const pieces = set()
  const r = gatherLayout(pieces, {width: 1200, phone: false, pad: 4})
  check('rest: every piece placed once', placedOnce(pieces, r.boxes))
  check('rest: nothing opened', r.boxes.every((b) => !b.anchor))
  check('rest: every row reaches both edges', flushTo(rows(r.boxes), 0, 1200), rows(r.boxes).map((x) => Math.round(Math.max(...x.items.map((b) => b.x + b.w)))).join(' '))
  check('rest: nothing overlaps', overlaps(r.boxes) === 0)
  check('rest: the block is as tall as its rows', Math.abs(r.height - Math.max(...r.boxes.map((b) => b.y + b.h))) < 1, String(r.height))
}

// Opened (set, or clicked): the opened piece large on its side, the rest gathered beside it.
{
  const pieces = set()
  const r = gatherLayout(pieces, {width: 1200, phone: false, pad: 4, anchor: 'p0', viewportH: 900})
  const a = r.boxes.find((b) => b.anchor)
  check('opened: the opened piece is the anchor', a && a.id === 'p0')
  check('opened: it takes the left side, about 45% of the width', a && a.x === 0 && Math.abs(a.w - 540) < 60, a && `${Math.round(a.w)}px`)
  check('opened: every piece placed once', placedOnce(pieces, r.boxes))
  check('opened: nothing overlaps', overlaps(r.boxes) === 0)
  check('opened: no piece above the opened one', r.boxes.every((b) => b.y >= -0.5))
  const beside = r.boxes.filter((b) => !b.anchor && b.y < a.y + a.h - 1)
  check('opened: the pieces beside it stay on its side', beside.every((b) => b.x >= a.x + a.w - 0.5))
  check('opened: rows beside it reach both edges of the side', flushTo(rows(beside), a.w, 1200 - a.w))
  const own = r.boxes.find((b) => b.id === 'p2')
  check("opened: the piece's own shot leads (first row of the side)", own && Math.abs(own.y - Math.min(...beside.map((b) => b.y))) < 1, own && `${Math.round(own.y)}`)
  check('opened: marks are never cropped', r.boxes.filter((b) => pieces.find((p) => p.id === b.id).kind === 'mark').every((b) => b.fit === 'contain'))
  check('opened: fits the window (opened piece no taller than 85% of it)', a.h <= 900 * 0.85 + 1, `${Math.round(a.h)}px`)
}

// Opened on the right.
{
  const pieces = set()
  const r = gatherLayout(pieces, {width: 1200, phone: false, pad: 4, anchor: 'p5', side: 'right'})
  const a = r.boxes.find((b) => b.anchor)
  check('right: the opened piece sits on the right edge', a && Math.abs(a.x + a.w - 1200) < 1)
  check('right: the side is on its left', r.boxes.filter((b) => !b.anchor && b.y < a.h - 1).every((b) => b.x + b.w <= a.x + 0.5))
}

// Phone: the opened piece across the screen, the zones under it.
{
  const pieces = set()
  const r = gatherLayout(pieces, {width: 390, phone: true, pad: 4, anchor: 'p0', viewportH: 844})
  const a = r.boxes.find((b) => b.anchor)
  check('phone: the opened piece runs the width', a && a.x === 0 && Math.abs(a.w - 390) < 1)
  check('phone: everything else under it', r.boxes.filter((b) => !b.anchor).every((b) => b.y >= a.h - 0.5))
  check('phone: rows reach both edges', flushTo(rows(r.boxes.filter((b) => !b.anchor)), 0, 390))
  check('phone: every piece placed once, nothing overlaps', placedOnce(pieces, r.boxes) && overlaps(r.boxes) === 0)
  const rest = gatherLayout(set(), {width: 390, phone: true, pad: 4})
  check('phone at rest: rows reach both edges', flushTo(rows(rest.boxes), 0, 390) && placedOnce(set(), rest.boxes))
}

// Small sets and missing shapes.
{
  n = 0
  const one = [pc(1.2)]
  const r1 = gatherLayout(one, {width: 1200, phone: false, pad: 4, anchor: 'p0'})
  check('one piece: it is the anchor and nothing else', r1.boxes.length === 1 && r1.boxes[0].anchor)
  n = 0
  const two = [pc(0.8), pc(1.5)]
  const r2 = gatherLayout(two, {width: 1200, phone: false, pad: 4, anchor: 'p0'})
  check('two pieces: both placed, no overlap', placedOnce(two, r2.boxes) && overlaps(r2.boxes) === 0)
  n = 0
  const odd = [pc(NaN), pc(0), pc(1.2), pc(Infinity)]
  const r3 = gatherLayout(odd, {width: 1200, phone: false, pad: 4, anchor: 'p2'})
  check('no shape: every number finite and positive', finite(r3.boxes) && placedOnce(odd, r3.boxes))
  const r4 = gatherLayout([], {width: 1200, phone: false, pad: 4})
  check('no pieces: an empty block', r4.boxes.length === 0 && r4.height === 0)
  const r5 = gatherLayout(set(), {width: 1200, phone: false, pad: 4, anchor: 'missing'})
  check('an anchor not in the set: the block rests', r5.boxes.every((b) => !b.anchor))
}

// A narrow block (a column on a page): too narrow for a side, so it gathers as on a phone.
{
  const r = gatherLayout(set(), {width: 520, phone: false, pad: 4, anchor: 'p0'})
  const a = r.boxes.find((b) => b.anchor)
  check('narrow: the opened piece takes the width, the rest under it', a && Math.abs(a.w - 520) < 1 && r.boxes.filter((b) => !b.anchor).every((b) => b.y >= a.h - 0.5))
}

// Every row beside the opened piece reaches the side's edge exactly - a few px short read as a gap.
{
  let worst = 0
  let seed = 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let trial = 0; trial < 40; trial++) {
    n = 0
    const pieces = Array.from({length: 6 + Math.floor(rnd() * 14)}, (_, i) => pc(0.6 + rnd() * 1.2, i % 5 === 0 ? 'merch' : i % 7 === 0 ? 'mark' : 'other'))
    const r = gatherLayout(pieces, {width: 1100, phone: false, pad: 4, anchor: 'p0', viewportH: 900})
    const a = r.boxes.find((b) => b.anchor)
    for (const row of rows(r.boxes.filter((b) => !b.anchor && b.y < a.h - 1))) worst = Math.max(worst, 1100 - Math.max(...row.items.map((b) => b.x + b.w)))
  }
  check('rows beside the opened piece end exactly at the edge (40 random sets)', worst < 0.5, `worst ${worst.toFixed(2)}px short`)
}

const again = gatherLayout(set(), {width: 1200, phone: false, pad: 4, anchor: 'p0'})
check('the same input gives the same layout', JSON.stringify(again) === JSON.stringify(gatherLayout(set(), {width: 1200, phone: false, pad: 4, anchor: 'p0'})))

console.log('')
if (failures) {
  console.log(`${failures} check(s) failed.`)
  process.exit(1)
}
console.log('The Gather block lays out as specified.')
