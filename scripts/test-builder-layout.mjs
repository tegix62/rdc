/*
  Pages, part 2: the page's rows as boxes for the site's layout drawing, and Shuffle (src/lib/builder/toLayout.ts,
  shuffle.ts). Pure: no browser.
  Usage: node scripts/test-builder-layout.mjs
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
const outdir = path.join(root, 'node_modules', '.cache', 'builder-layout')
await mkdir(outdir, {recursive: true})
await build({
  stdin: {
    contents: `export * from '${root}/src/lib/builder/toLayout.ts'; export * from '${root}/src/lib/builder/edit.ts'; export * from '${root}/src/lib/builder/rows.ts'
export {LATTICES} from '${root}/src/lib/layout/lattices.ts'; export {parseLayout, serializeLayout} from '${root}/src/lib/layout/spec.ts'; export {postCells} from '${root}/src/lib/layout/postFlow.ts'
`,
    resolveDir: root, loader: 'ts',
  },
  outfile: path.join(outdir, 'core.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
}).catch((e) => { console.log('FAIL  bundle - ' + String(e.message).split('\n')[0]); process.exit(1) })
const L = await import(path.join(outdir, 'core.mjs'))

const blk = (key, text) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const asset = (n, w, h) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${n}abc-${w}x${h}-jpg`}})
const pic = (k, w = 800, h = 1000) => ({_type: 'mediaImage', _key: k, image: asset(k, w, h)})
const row = (k, items, extra = {}) => ({_type: 'mediaRowSection', _key: k, items, ...extra})
const fixture = () => [
  {_type: 'textSection', _key: 'tx', body: [blk('p1', 'First words here')]},
  row('narrow', [pic('n1')]),
  row('pair', [pic('a1'), pic('a2')]),
  row('edge', [pic('e1', 1600, 900)], {edgeToEdge: true}),
  row('panel', [pic('p1'), pic('p2'), pic('p3')], {panel: 'light'}),
  {_type: 'statCalloutSection', _key: 'st'},
]

// ---- Task 1: rows as boxes ----
{
  const secs = fixture()
  const lay = L.rowsToLayout(secs, 'six')
  const W = L.LATTICES.six.widthUnits
  check('one box to a section, in order, each pinned to its key', lay.boxes.length === 6 && secs.every((s, i) => lay.pins[s._key] === lay.boxes[i].id) && lay.boxes.every((b, i) => i === 0 || b.y > lay.boxes[i - 1].y))
  check('every box is from pages, a box for a whole section', lay.boxes.every((b) => b.from === 'pages' && b.kind === 'image'))
  check('ids are unique and short', new Set(lay.boxes.map((b) => b.id)).size === 6 && lay.boxes.every((b) => /^[a-z0-9]{1,12}$/.test(b.id)))
  const by = (k) => lay.boxes[secs.findIndex((s) => s._key === k)]
  check('a narrow row is a centred box narrower than the page', by('narrow').w < W && by('narrow').x * 2 + by('narrow').w === W, JSON.stringify(by('narrow')))
  check('an Edge to edge row is the full width', by('edge').x === 0 && by('edge').w === W)
  check('a row on a Panel is the full width (the panel spans the measure)', by('panel').w === W)
  check('every box stays inside the grid and has a height', lay.boxes.every((b) => b.x >= 0 && b.x + b.w <= W && b.h >= 2))
  check('it survives save and read (no asset reference in it)', L.parseLayout(L.serializeLayout(lay)).boxes.length === 6)
  check('a page with nothing on it gives no pins', !('pins' in L.rowsToLayout([], 'six')) && L.rowsToLayout([], 'six').boxes.length === 0)
  /* the site places each section in its own box, by pin */
  const cells = L.postCells(lay, secs)
  check('postCells puts each section in its own box and leaves none below', cells.cells.length === 6 && cells.rest.length === 0 && cells.cells.every((c, i) => c.piece.items[0]._key === secs[lay.boxes.findIndex((b) => b.id === lay.pins[c.piece.items[0]._key])]._key))
}
{
  /* Snap to grid: edges on column lines */
  const lat = L.LATTICES.six
  const lay = L.rowsToLayout([row('s', [pic('s1'), pic('s2')], {snap: true})], 'six')
  const b = lay.boxes[0]
  check('a snapped row takes whole grid columns (edges on column lines)', lat.starts.includes(b.x) && lat.ends.includes(b.x + b.w), JSON.stringify(b))
  const un = L.rowsToLayout([row('s', [pic('s1'), pic('s2')])], 'six').boxes[0]
  check('a snapped box is at least as wide as the unsnapped one', b.w >= un.w)
  for (const id of ['mobile', 'rail']) {
    const l2 = L.LATTICES[id]
    const bb = L.rowsToLayout([row('s', [pic('s1')], {snap: true})], id).boxes[0]
    check(`snap on ${id}: edges on its column lines`, l2.starts.includes(bb.x) && l2.ends.includes(bb.x + bb.w), JSON.stringify(bb))
  }
}

console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
