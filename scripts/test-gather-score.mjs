/*
  The gather's scorecard (src/scripts/portfolio/score.ts).

  One function judges every gather layout: in the browser, a view's style
  against today's planners, and in the audit, the page as laid. If it
  misjudges, the wrong layout wins quietly and the audit's "never worse"
  gate passes something worse - so the measures are pinned here on layouts
  small enough to work out by hand.

  Usage: node scripts/test-gather-score.mjs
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

const outdir = path.join(root, 'node_modules', '.cache', 'gather-score')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'score.mjs')
await build({
  entryPoints: [path.join(root, 'src/scripts/portfolio/score.ts')],
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {measure, total, hardFailures} = await import(outfile)

// A side 800 wide and 400 tall, beside a piece whose foot is at 500.
const base = {space: {x: 0, y: 100, w: 800, foot: 500}, colW: 100, pad: 0, viewportFoot: 900, ceiling: 400, seed: 't'}
const piece = (id, kind = 'other', ring = 2) => ({id, aspect: 1, kind, ring})
const run = (pieces, placements, hidden = []) => {
  const input = {...base, pieces}
  const out = {placements, hidden}
  const m = measure(input, out)
  return {m, total: total(m), hard: hardFailures(m)}
}

const full = run([piece('a'), piece('b')], [{id: 'a', x: 0, y: 100, w: 400, h: 400}, {id: 'b', x: 400, y: 100, w: 400, h: 400}])
check('full: no empty space', full.m.emptyShare === 0, String(full.m.emptyShare))
check('full: the row runs the width', full.m.worstFill === 1, String(full.m.worstFill))
check('full: no hard failures', full.hard.length === 0, full.hard.join(','))

const half = run([piece('a')], [{id: 'a', x: 0, y: 100, w: 400, h: 400}])
check('half: half the side empty', half.m.emptyShare === 0.5, String(half.m.emptyShare))
check('half: the row half the width', half.m.worstFill === 0.5, String(half.m.worstFill))

const beneath = run([piece('a')], [{id: 'a', x: 0, y: 520, w: 200, h: 200}])
check('beneath: a piece under the foot is outside the side', beneath.m.outsideSide === 1, String(beneath.m.outsideSide))
check('beneath: and that is a hard failure', beneath.hard.includes('outsideSide'), beneath.hard.join(','))

const overlap = run([piece('a'), piece('b')], [{id: 'a', x: 0, y: 100, w: 200, h: 200}, {id: 'b', x: 190, y: 290, w: 200, h: 200}])
check('overlap: two pieces sharing 10px both ways', overlap.m.overlaps === 1, String(overlap.m.overlaps))
check('overlap: is a hard failure', overlap.hard.includes('overlaps'))

const past = run([piece('a')], [{id: 'a', x: 0, y: 100, w: 200, h: 200}], [])
const pastWindow = measure({...base, viewportFoot: 250, pieces: [piece('a')]}, {placements: [{id: 'a', x: 0, y: 100, w: 200, h: 200}], hidden: []})
check('window: a piece below the window foot counts', pastWindow.pastWindow === 1, String(pastWindow.pastWindow))
check('window: inside it, nothing counts', past.m.pastWindow === 0)

const order = run([piece('s', 'other', 1), piece('r', 'other', 2)], [{id: 's', x: 0, y: 100, w: 80, h: 80}, {id: 'r', x: 0, y: 188, w: 120, h: 120}])
check('order: a ring 1 row shorter than a ring 2 row is broken order', order.m.orderBroken >= 1, String(order.m.orderBroken))

const kinds = run([piece('m', 'merch'), piece('o', 'other')], [{id: 'm', x: 0, y: 100, w: 100, h: 100}, {id: 'o', x: 0, y: 208, w: 150, h: 150}])
check('order: merch smaller than other is broken order', kinds.m.orderBroken >= 1, String(kinds.m.orderBroken))

// The side ends where the set may end: at the window's limit when that comes before the piece's foot.
const cut = measure({...base, viewportFoot: 300, pieces: [piece('a'), piece('b')]}, {placements: [{id: 'a', x: 0, y: 100, w: 400, h: 200}, {id: 'b', x: 400, y: 100, w: 400, h: 200}], hidden: []})
check('window: the side is measured only down to the window limit', cut.emptyShare === 0, String(cut.emptyShare))

const held = run([piece('a'), piece('b')], [{id: 'a', x: 0, y: 100, w: 400, h: 400}], ['b'])
check('hidden: held pieces are counted', held.m.hidden === 1)

const tiny = run([piece('w', 'mark')], [{id: 'w', x: 0, y: 100, w: 100, h: 40}])
check('floor: a wordmark row under 0.55 columns is below the floor', tiny.m.belowFloor === 1, String(tiny.m.belowFloor))

check('total: a full side scores better than a half-empty one', full.total < half.total, `${full.total} vs ${half.total}`)

console.log('')
if (failures) {
  console.log(`${failures} check(s) failed.`)
  process.exit(1)
}
console.log('The scorecard measures as intended.')
