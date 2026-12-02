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
    contents: `export {styleFor} from './src/scripts/portfolio/styles/index.ts'; export {rowsStyle} from './src/scripts/portfolio/styles/rows.ts'; export {phoneStyle} from './src/scripts/portfolio/styles/phone.ts'; export * from './src/scripts/portfolio/score.ts';`,
    resolveDir: root, loader: 'ts',
  },
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {styleFor, rowsStyle, phoneStyle, measure, hardFailures} = await import(outfile)

check('the Merch view keeps its own placement this round (no style yet)', styleFor('merch') === null)
check('the All view gathers by the rows style', styleFor('all') === rowsStyle)

/*
  THE ALL VIEW'S DESKTOP STYLE (option A, Chris's pick from the mockups). A
  side 806 wide from y 200 to the opened piece's foot at 690 - the 1440px
  band beside a tall piece - with 100px columns and 4px tile padding. Rows
  reach every edge because boxes may bend: photos crop a little, marks and
  transparent mockups take air, marks are never cropped.
*/
const side = {space: {x: 0, y: 200, w: 806, foot: 690}, colW: 100, pad: 4, viewportFoot: 900, ceiling: 400, seed: 'test'}
let n = 0
const pc = (aspect, kind = 'other', ring = 2, extra = {}) => ({id: `p${n++}`, aspect, kind, ring, ...extra})
const byId = (input) => new Map(input.pieces.map((p) => [p.id, p]))
// How far a box is off its picture's own shape (0 = exact), as the share cropped or added.
const bend = (input, pl) => { const p = byId(input).get(pl.id); const a = Number.isFinite(p.aspect) && p.aspect > 0 ? p.aspect : 1; const b = (pl.w - 2 * input.pad) / (pl.h - 2 * input.pad); return 1 - Math.min(a, b) / Math.max(a, b) }
const rowsOfOut = (out) => { const rows = []; for (const pl of [...out.placements].sort((a, b) => a.y - b.y || a.x - b.x)) { const r = rows.find((x) => Math.abs(x.y - pl.y) < 1); if (r) r.items.push(pl); else rows.push({y: pl.y, items: [pl]}) } return rows }
const lay = (pieces, over = {}) => {
  const input = {...side, ...over, pieces}
  const out = rowsStyle(input)
  return {input, out, m: measure(input, out), hard: hardFailures(measure(input, out))}
}

// Chateau Seven: two pieces beside a tall piece. Today's band leaves about 55% of the side empty.
const chateau = lay([pc(0.65), pc(1.4)])
check('Chateau Seven: both pieces shown', chateau.out.hidden.length === 0 && chateau.out.placements.length === 2)
check('Chateau Seven: everything inside the side', chateau.m.outsideSide === 0 && chateau.hard.length === 0, chateau.hard.join(','))
check('Chateau Seven: the side filled', chateau.m.emptyShare < 0.05, chateau.m.emptyShare.toFixed(3))

// Hug a Mug: eleven pieces, merch then wordmarks then the rest.
const hugAsp = [1, 1.1, 0.9, 1.2, 1.3, 1.5, 1.4, 0.8, 1.2, 1, 0.9]
const hug = lay(hugAsp.map((a, i) => pc(a, i < 4 ? 'merch' : i < 7 ? 'mark' : 'other')))
check('Hug a Mug: every row reaches both edges', hug.m.worstFill > 0.95, hug.m.worstFill.toFixed(3))
check('Hug a Mug: everything inside the side', hug.hard.length === 0, hug.hard.join(','))
check('Hug a Mug: the side filled', hug.m.emptyShare < 0.05, hug.m.emptyShare.toFixed(3))
const hugMap = byId(hug.input)
check('marks are never cropped', hug.out.placements.every((pl) => hugMap.get(pl.id).kind !== 'mark' || pl.fit === 'contain'))
check('no crop past a quarter of a picture', hug.out.placements.every((pl) => pl.fit !== 'cover' || bend(hug.input, pl) <= 0.25), hug.out.placements.filter((pl) => pl.fit === 'cover').map((pl) => bend(hug.input, pl).toFixed(2)).join(' '))
check('marks sit in rows of their own', rowsOfOut(hug.out).every((r) => { const k = r.items.map((pl) => hugMap.get(pl.id).kind === 'mark'); return k.every(Boolean) || !k.some(Boolean) }))
const hugRows = rowsOfOut(hug.out).map((r) => ({h: r.items[0].h, merch: r.items.some((pl) => hugMap.get(pl.id).kind === 'merch')}))
check('merch rows are the tallest', Math.min(...hugRows.filter((r) => r.merch).map((r) => r.h)) >= Math.max(...hugRows.filter((r) => !r.merch).map((r) => r.h)) - 1, JSON.stringify(hugRows.map((r) => Math.round(r.h))))

// Sub-brands: marks with the same group sit side by side, in group order.
const grouped = lay([pc(1, 'merch'), pc(1.1, 'merch'), pc(0.9, 'other'), pc(1.2, 'other'), pc(2, 'mark', 2, {group: 'rime'}), pc(1.8, 'mark', 2, {group: 'doomwoken'}), pc(2.2, 'mark', 2, {group: 'rime'}), pc(1.6, 'mark', 2, {group: 'doomwoken'})])
const gMap = byId(grouped.input)
const markOrder = rowsOfOut(grouped.out).flatMap((r) => r.items).filter((pl) => gMap.get(pl.id).kind === 'mark').map((pl) => gMap.get(pl.id).group)
check('marks grouped by sub-brand', markOrder.join(',') === 'doomwoken,doomwoken,rime,rime', markOrder.join(','))

// Review Focus 1: one piece besides the opened one.
const one = lay([pc(0.8)])
const p1 = one.out.placements[0]
check('one piece: top-left of the side', p1 && p1.x === 0 && p1.y === 200, JSON.stringify(p1))
check('one piece: inside the side', one.hard.length === 0, one.hard.join(','))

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
check('Two Point Oh: the side filled', tpo.m.emptyShare < 0.05, tpo.m.emptyShare.toFixed(3))

/*
  THE PHONE'S ZONES. The piece runs full width with its block under it; the
  pieces under that share about 55% of an 844px screen, so the gathered set
  reads as a small cluster and the rest of the gallery stays in reach (Chris:
  too much presented and "you forget that there are other things you can
  click on"). Lead rows tallest, then work, then marks; every row flush.
*/
const phoneSide = (budget = 464) => ({space: {x: 0, y: 1000, w: 390, foot: 1000 + budget}, colW: 97.5, pad: 4, viewportFoot: 1000 + budget, ceiling: 0, seed: 'phone'})
const layPhone = (pieces) => {
  const input = {...phoneSide(), pieces}
  const out = phoneStyle(input)
  return {input, out, m: measure(input, out), rows: rowsOfOut(out)}
}
const zoneRows = (r, z) => r.rows.filter((row) => row.items.every((pl) => byId(r.input).get(pl.id).zone === z)).map((row) => row.items[0].h)
const dsPhone = layPhone(dsAsp.map((a, i) => pc(a, i < 8 ? 'merch' : i < 18 ? 'mark' : 'other', 2, {zone: i < 8 ? 'lead' : i < 18 ? 'marks' : 'work', group: i >= 8 && i < 18 ? ['rime', 'doomwoken', 'horizon'][i % 3] : undefined})))
check('phone: every piece shown', dsPhone.out.hidden.length === 0 && dsPhone.out.placements.length === 28)
check('phone: the set within about half a screen', dsPhone.m.pastWindow === 0, `ends ${Math.round(Math.max(...dsPhone.out.placements.map((p) => p.y + p.h)) - 1000)}px under the block`)
check('phone: every row reaches both edges', dsPhone.rows.every((row) => Math.abs(row.items.reduce((s, pl) => s + pl.w, 0) - 390) < 1), dsPhone.rows.map((row) => Math.round(row.items.reduce((s, pl) => s + pl.w, 0))).join(' '))
check('phone: lead rows taller than work rows, work taller than marks', Math.min(...zoneRows(dsPhone, 'lead')) >= Math.max(...zoneRows(dsPhone, 'work')) - 1 && Math.min(...zoneRows(dsPhone, 'work')) >= Math.max(...zoneRows(dsPhone, 'marks')) - 1, ['lead', 'work', 'marks'].map((z) => zoneRows(dsPhone, z).map(Math.round).join('+')).join(' | '))
check('phone: never one piece alone in a row', dsPhone.rows.every((row) => row.items.length >= 2))
check('phone: at most 4 lead, 5 work, 6 marks to a row', ['lead', 'work', 'marks'].every((z, i) => dsPhone.rows.filter((row) => byId(dsPhone.input).get(row.items[0].id).zone === z).every((row) => row.items.length <= [4, 5, 6][i])))
const dsMarks = dsPhone.rows.flatMap((row) => row.items).filter((pl) => byId(dsPhone.input).get(pl.id).zone === 'marks').map((pl) => byId(dsPhone.input).get(pl.id).group)
check('phone: marks grouped by sub-brand', dsMarks.join(',') === [...dsMarks].sort().join(','), dsMarks.join(','))
check('phone: marks never cropped', dsPhone.out.placements.every((pl) => byId(dsPhone.input).get(pl.id).kind !== 'mark' || pl.fit === 'contain'))
const adPhone = layPhone([[1.5, 'lead'], [1.3, 'lead'], [1.4, 'lead'], [0.9, 'lead'], [1.4, 'lead'], [1.2, 'work'], [1, 'work'], [0.85, 'work']].map(([a, z]) => pc(a, z === 'lead' ? 'merch' : 'other', 2, {zone: z})))
check('phone, Adelante: rows flush and within the budget', adPhone.rows.every((row) => Math.abs(row.items.reduce((s, pl) => s + pl.w, 0) - 390) < 1) && adPhone.m.pastWindow === 0)
const onePhone = layPhone([pc(1.2, 'other', 2, {zone: 'work'})])
check('phone: a single piece takes the full width', onePhone.out.placements[0] && Math.abs(onePhone.out.placements[0].w - 390) < 1, JSON.stringify(onePhone.out.placements[0]))
const fewMarks = layPhone([pc(1, 'merch', 2, {zone: 'lead'}), pc(1.1, 'merch', 2, {zone: 'lead'}), pc(0.9, 'other', 2, {zone: 'work'}), pc(2, 'mark', 2, {zone: 'marks'}), pc(1.2, 'other', 2, {zone: 'work'})])
check('phone: fewer than three marks join the work rows', fewMarks.rows.some((row) => row.items.some((pl) => byId(fewMarks.input).get(pl.id).kind === 'mark') && row.items.some((pl) => byId(fewMarks.input).get(pl.id).kind === 'other')))
check('phone: the same input gives the same output', JSON.stringify(phoneStyle(dsPhone.input)) === JSON.stringify(dsPhone.out))
// Phone crops stay within the crop rule (photos about a fifth, marks never): a lone piece beside the marks
// was stretched to the full width at a mark row's height, 75% off its shape (final review).
const coverOk = (r) => r.out.placements.every((pl) => pl.fit !== 'cover' || bend(r.input, pl) <= 0.26)
const worstBend = (r) => Math.max(0, ...r.out.placements.filter((pl) => pl.fit === 'cover').map((pl) => bend(r.input, pl))).toFixed(2)
const loneShot = layPhone([pc(0.8, 'merch', 1, {zone: 'lead'}), pc(2, 'mark', 2, {zone: 'marks'}), pc(1.8, 'mark', 2, {zone: 'marks'}), pc(2.2, 'mark', 2, {zone: 'marks'})])
check('phone: a lone own shot beside marks is not stretched', coverOk(loneShot), worstBend(loneShot))
const twoShots = layPhone([pc(0.7, 'merch', 1, {zone: 'lead'}), pc(1.0, 'merch', 1, {zone: 'lead'}), pc(0.9, 'other', 2, {zone: 'work'}), pc(1.1, 'other', 2, {zone: 'work'})])
check('phone: ordinary rows keep crops within about a fifth', coverOk(twoShots) && coverOk(dsPhone) && coverOk(adPhone), [twoShots, dsPhone, adPhone].map(worstBend).join(' '))


// A tall, narrow side beside a big project still shows most of it (halving the hold count once returned nothing).
const narrow = lay(dsAsp.map((a, i) => pc(a, i < 8 ? 'merch' : i < 18 ? 'mark' : 'other')), {space: {x: 0, y: 200, w: 380, foot: 900}})
check('narrow side: most of a big project shown', narrow.out.placements.length >= 20, `${narrow.out.placements.length} of 28 shown`)
// The reviewer's case: 28 pieces, 3 own shots, a 380x700 side.
const rev = lay(Array.from({length: 28}, (_, i) => pc([0.7, 1, 1.4, 1.33, 0.8][i % 5], i % 7 === 0 ? 'merch' : 'other', i < 3 ? 1 : 2)), {space: {x: 0, y: 0, w: 380, foot: 700}, colW: 95, viewportFoot: 2000})
check('narrow side, own shots: most shown', rev.out.placements.length >= 20, `${rev.out.placements.length} of 28 shown`)
// Fast enough to run in a layout pass: the biggest project, a short side and a narrow one.
{
  const t0 = performance.now()
  for (const foot of [330, 500, 890]) lay(dsAsp.map((a, i) => pc(a, i < 8 ? 'merch' : i < 18 ? 'mark' : 'other')), {space: {x: 0, y: 200, w: 806, foot}})
  lay(dsAsp.map((a, i) => pc(a, i < 8 ? 'merch' : i < 18 ? 'mark' : 'other')), {space: {x: 0, y: 200, w: 380, foot: 900}})
  const ms = (performance.now() - t0) / 4
  check('desktop style under 150ms for 28 pieces (Node)', ms < 150, `${ms.toFixed(0)}ms each`)
}

// Same input, same answer - what makes two loads agree.
const again = rowsStyle(hug.input)
check('the same input gives the same output', JSON.stringify(again) === JSON.stringify(hug.out))

console.log('')
if (failures) {
  console.log(`${failures} check(s) failed.`)
  process.exit(1)
}
console.log('The styles behave as specified.')
