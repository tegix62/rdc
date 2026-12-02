/*
  The gather's styles (src/scripts/portfolio/styles/).

  Each view shows the rings - the opened piece's own shots, then the rest
  of its project - in its own style (Chris: "each view should" have "its
  own special rule"). A style is a pure function of plain numbers, so it is
  tested here without a browser, on sides shaped like the cases the
  December 2026 audit measured.

  Usage: node scripts/test-gather-styles.mjs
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

const outdir = path.join(root, 'node_modules', '.cache', 'gather-styles')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'styles.mjs')
await build({
  stdin: {
    contents: `export {styleFor} from './src/scripts/portfolio/styles/index.ts'; export {rowsStyle} from './src/scripts/portfolio/styles/rows.ts'; export * from './src/scripts/portfolio/score.ts';`,
    resolveDir: root, loader: 'ts',
  },
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {styleFor, rowsStyle, measure, hardFailures} = await import(outfile)

check('the Merch view keeps its own placement this round (no style yet)', styleFor('merch') === null)
check('the All view gathers by the rows style', styleFor('all') === rowsStyle)

/*
  THE ALL VIEW'S ROWS STYLE. A side 806 wide from y 200 to the opened
  piece's foot at 690 - the 1440px band beside a tall piece - with 100px
  columns, 4px tile padding, and a ceiling of 400 (half the piece).
*/
const side = {space: {x: 0, y: 200, w: 806, foot: 690}, colW: 100, pad: 4, viewportFoot: 900, ceiling: 400, seed: 'test'}
let n = 0
const pc = (aspect, kind = 'other', ring = 2) => ({id: `p${n++}`, aspect, kind, ring})
const lay = (pieces, over = {}) => {
  const input = {...side, ...over, pieces}
  const out = rowsStyle(input)
  return {input, out, m: measure(input, out), hard: hardFailures(measure(input, out))}
}

// Chateau Seven: two pieces beside a tall piece. Today's band leaves about 55% of the side empty.
const chateau = lay([pc(0.65), pc(1.4)])
check('Chateau Seven: both pieces shown', chateau.out.hidden.length === 0 && chateau.out.placements.length === 2)
check('Chateau Seven: everything inside the side', chateau.m.outsideSide === 0 && chateau.hard.length === 0, chateau.hard.join(','))
check('Chateau Seven: the pieces grow to fill the side', chateau.m.emptyShare < 0.25, chateau.m.emptyShare.toFixed(3))

// Hug a Mug: eleven pieces, merch then wordmarks then the rest.
const hugAsp = [1, 1.1, 0.9, 1.2, 1.3, 1.5, 1.4, 0.8, 1.2, 1, 0.9]
const hug = lay(hugAsp.map((a, i) => pc(a, i < 4 ? 'merch' : i < 7 ? 'mark' : 'other')))
check('Hug a Mug: no lone short row (every row at least 60% of the width)', hug.m.worstFill >= 0.6, hug.m.worstFill.toFixed(3))
check('Hug a Mug: everything inside the side', hug.hard.length === 0, hug.hard.join(','))

// Review Focus 1: one piece besides the opened one.
const one = lay([pc(0.8)])
const p1 = one.out.placements[0]
check('one piece: top-left of the side', p1 && p1.x === 0 && p1.y === 200, JSON.stringify(p1))
check('one piece: grown to the ceiling', p1 && Math.abs(p1.h - 400) < 0.5, p1 && String(p1.h))

// Review Focus 2: a picture with no width or height.
const shapeless = lay([pc(NaN), pc(1.2)])
check('no shape: treated as square, every number finite', shapeless.out.placements.every((p) => [p.x, p.y, p.w, p.h].every(Number.isFinite)))

// Review Focus 3: a side too shallow for even one legible row of wordmarks.
const shallow = lay(Array.from({length: 9}, () => pc(1.5, 'mark')), {space: {...side.space, foot: 250}})
check('shallow side: nothing outside it', shallow.hard.length === 0, shallow.hard.join(','))
check('shallow side: the pieces that cannot fit are held back', shallow.out.hidden.length > 0, String(shallow.out.hidden.length))
check('shallow side: every piece is either shown or held', shallow.out.hidden.length + shallow.out.placements.length === 9)

// A short, wide piece beside a big project: DumpStat's 28 pieces in a 130px side.
const dsAsp = [0.5, 1, 0.8, 0.7, 1.1, 0.9, 0.7, 0.6, 1.5, 1.4, 1.1, 1.2, 1.5, 1.4, 0.8, 1.5, 0.9, 0.8, 1.1, 0.7, 1.2, 0.8, 1.3, 0.6, 0.8, 0.7, 1, 1.2]
const wide = lay(dsAsp.map((a, i) => pc(a, i < 8 ? 'merch' : i < 18 ? 'mark' : 'other')), {space: {...side.space, foot: 330}})
check('short wide piece: nothing above, beneath or overlapping', wide.hard.length === 0, wide.hard.join(','))
check('short wide piece: every row legible', wide.m.belowFloor === 0, String(wide.m.belowFloor))
console.log(`      (${wide.out.hidden.length} of 28 held behind "+N")`)

// The opened piece's own shots are never smaller than the rest.
const ring = lay([pc(1, 'merch', 1), pc(1.2, 'merch'), pc(0.9, 'merch'), pc(1.1, 'merch'), pc(1.3, 'other'), pc(1, 'other')])
check('ring 1 is never shorter than ring 2', ring.m.orderBroken === 0, String(ring.m.orderBroken))
const ringFirst = ring.out.placements.find((p) => p.id === ring.input.pieces[0].id)
check('ring 1 comes first', ringFirst && ringFirst.y === 200 && ringFirst.x === 0, JSON.stringify(ringFirst))

// Two Point Oh, read off the live page at 1440: a merch piece, a wordmark and six others in an
// 814x524 side. Rows that could only be flush or at the ceiling gave the first two 410px and held
// five of the eight back; the rows have to shrink together to fit.
const tpo = lay(
  [[0.97, 'merch'], [0.78, 'mark'], [0.71, 'other'], [0.8, 'other'], [1.78, 'other'], [1.78, 'other'], [0.8, 'other'], [1, 'other']].map(([a, k]) => pc(a, k)),
  {space: {x: 610, y: 1306, w: 814, foot: 1910}, colW: 101.7, viewportFoot: 1830, ceiling: 410},
)
check('Two Point Oh: all eight shown', tpo.out.hidden.length === 0, `${tpo.out.hidden.length} held`)
check('Two Point Oh: inside the side and the window', tpo.hard.length === 0, tpo.hard.join(','))
check('Two Point Oh: the side mostly filled', tpo.m.emptyShare < 0.3, tpo.m.emptyShare.toFixed(3))

// Same input, same answer - what makes two loads agree.
const again = rowsStyle(hug.input)
check('the same input gives the same output', JSON.stringify(again) === JSON.stringify(hug.out))

console.log('')
if (failures) {
  console.log(`${failures} check(s) failed.`)
  process.exit(1)
}
console.log('The styles behave as specified.')
