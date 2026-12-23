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
    contents: `export * from '${root}/src/lib/builder/toLayout.ts'; export * from '${root}/src/lib/builder/shuffle.ts'; export * from '${root}/src/lib/builder/loose.ts'; export * from '${root}/src/lib/builder/place.ts'; export * from '${root}/src/lib/builder/edit.ts'; export * from '${root}/src/lib/builder/rows.ts'
export {roomAt} from '${root}/src/lib/measure.ts'; export {SQUARE, lineAt, lineShifts, squareAt} from '${root}/src/lib/layout/tops.ts'; export {LATTICES, spansOf} from '${root}/src/lib/layout/lattices.ts'; export {parseLayout, serializeLayout} from '${root}/src/lib/layout/spec.ts'; export {postCells} from '${root}/src/lib/layout/postFlow.ts'
`,
    resolveDir: root, loader: 'ts',
  },
  outfile: path.join(outdir, 'core.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
}).catch((e) => { console.log('FAIL  bundle - ' + String(e.message).split('\n')[0]); process.exit(1) })
const L = await import(path.join(outdir, 'core.mjs'))

const measure = {textRows: () => 8, headRows: () => 4, captionRows: () => 2}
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
  check('a narrow row is a box narrower than the page', by('narrow').w < W, JSON.stringify(by('narrow')))
  for (const id of ['mobile', 'six', 'rail', 'times', 'tufte']) {
    const g = L.LATTICES[id]
    const on = (b) => g.starts.includes(b.x) && g.ends.includes(b.x + b.w)
    check(`${id}: every box runs from column line to column line`, L.rowsToLayout(secs, id).boxes.every(on), JSON.stringify(L.rowsToLayout(secs, id).boxes.map((b) => [b.x, b.w])))
    let off = 0, short = 0
    for (let seed = 1; seed <= 40; seed++) {
      const all = secs.flatMap((s) => (s.items ? s.items.map((i) => ({rowKey: s._key, itemKey: i._key})) : [{rowKey: s._key}]))
      const r = L.shufflePicked(secs, null, seed % 2 ? all : [{rowKey: 'narrow', itemKey: 'n1'}, {rowKey: 'tx'}], id, seed, measure)
      off += r.layout.boxes.filter((b) => !on(b)).length
      for (const width of [1104, 1440, 1900]) {
        const u = L.roomAt(width) / 58
        const flat = L.pageRows(r.sections, width, {width, height: 800}, (k) => Math.floor(L.boxOf(r.layout, k).w * u))
        for (const p of L.placeRows(flat, r.layout, width)) {
          if (p.kind !== 'pictures' || p.edge || p.panel !== 'none') continue
          const x0 = Math.min(...p.items.map((i) => i.x)), x1 = Math.max(...p.items.map((i) => i.x + i.w))
          if (Math.abs(x0 - p.box.x) > 1 || Math.abs(x1 - p.box.x - p.box.w) > 2) short++
        }
      }
    }
    check(`${id}: after 40 Shuffles every box is still on the lines, and every picture row reaches both its sides`, off === 0 && short === 0, `${off} off, ${short} short`)
  }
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
  /* The middle four of Six for a picture nearly five columns wide, all six at Full width, gridSpan where there is no middle */
  {
    const at = (need, id = 'six') => { const b = L.rowSpan(L.LATTICES[id], need); return [b.x, b.w].join() }
    check('rowSpan: five columns wide goes to the middle four, a full row to all six', at(47.4) === '10,38' && at(45) === '10,38' && at(58) === '0,58', [at(47.4), at(45), at(58)].join(' '))
    check('rowSpan: never less than 0.7 of what it was', [12, 18, 23, 28, 33, 38, 45, 50].every((n) => ['mobile', 'six', 'rail', 'times', 'tufte'].every((id) => L.rowSpan(L.LATTICES[id], n).w >= Math.min(n * 0.7, L.gridSpan(L.LATTICES[id], n).w))))
  }
  /* Rows sit on column lines; Full width takes them all */
  const lat = L.LATTICES.six
  const lay = L.rowsToLayout([row('s', [pic('s1'), pic('s2')], {wide: true})], 'six')
  const b = lay.boxes[0]
  check('a Full width row takes all the columns', lat.starts.includes(b.x) && lat.ends.includes(b.x + b.w), JSON.stringify(b))
  const un = L.rowsToLayout([row('s', [pic('s1'), pic('s2')])], 'six').boxes[0]
  check('a row not at Full width is on the lines too', lat.starts.includes(un.x) && lat.ends.includes(un.x + un.w))
  for (const id of ['mobile', 'rail']) {
    const l2 = L.LATTICES[id]
    const bb = L.rowsToLayout([row('s', [pic('s1')], {wide: true})], id).boxes[0]
    check(`Full width on ${id}: edges on its column lines`, l2.starts.includes(bb.x) && l2.ends.includes(bb.x + bb.w), JSON.stringify(bb))
  }
}

// ---- Task 2: Shuffle ----
const parse = (spec) => { try { return L.parseLayout(spec) } catch { return null } }
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const sameBox = (a, b) => a && b && ['kind', 'x', 'y', 'w', 'h', 'id'].every((k) => a[k] === b[k])
/* the rows close up where a picked piece left, so an unpicked row may move up or down; it keeps everything else */
const sameRow = (a, b) => a && b && ['kind', 'x', 'w', 'h', 'id'].every((k) => a[k] === b[k])
const keyOf = (lay, key) => L.boxOf(lay, key)
{
  const secs = fixture()
  const before = L.rowsToLayout(secs, 'six')
  const r = L.shufflePicked(secs, null, [{rowKey: 'narrow'}, {rowKey: 'tx'}], 'six', 7, measure)
  const unit = (k) => keyOf(r.layout, k)
  check('Shuffle deals the picks and keeps the sections as they were', JSON.stringify(r.sections) === JSON.stringify(secs))
  const kept = secs.filter((s) => !['narrow', 'tx'].includes(s._key))
  check('every unpicked row keeps its box (only its height on the page may change) and its order', kept.every((s) => sameRow(keyOf(before, s._key), unit(s._key))) && kept.every((s, i) => i === 0 || unit(kept[i - 1]._key).y < unit(s._key).y))
  check('the picks are dealt loose, and every section has one box', r.layout.boxes.length === 6 && secs.every((s) => unit(s._key)) && r.dealt.length === 2)
  check('nothing overlaps', r.layout.boxes.every((a, i) => r.layout.boxes.every((b, j) => i === j || !overlap(a, b))))
  const edge = unit('edge')
  check('nothing is dealt across an Edge to edge row (no shared rows of units)', ['narrow', 'tx'].every((k) => { const b = unit(k); return b.y >= edge.y + edge.h || b.y + b.h <= edge.y }))
  check('the layout reads back and every box is inside the grid', L.parseLayout(L.serializeLayout(r.layout)).boxes.length === 6 && r.layout.boxes.every((b) => b.x >= 0 && b.x + b.w <= 58 && b.y >= 0))
  const r2 = L.shufflePicked(secs, null, [{rowKey: 'narrow'}, {rowKey: 'tx'}], 'six', 7, measure)
  check('the same seed deals the same', JSON.stringify(r.layout) === JSON.stringify(r2.layout))
  const r3 = L.shufflePicked(secs, r.layout, [{rowKey: 'narrow'}, {rowKey: 'tx'}], 'six', 99, measure)
  check('shuffling again with a new seed holds the unpicked and deals the picks again', secs.filter((s) => !['narrow', 'tx'].includes(s._key)).every((s) => sameRow(unit(s._key), keyOf(r3.layout, s._key))))
  const cells = L.postCells(r.layout, secs)
  check('the site puts each section in its own box (none left below)', cells.rest.length === 0 && cells.cells.length === 6)
  const none = L.shufflePicked(secs, null, [{rowKey: 'edge'}], 'six', 3, measure)
  check('an Edge to edge row picked is held, not dealt', none.dealt.length === 0 && sameBox(keyOf(none.layout, 'edge'), keyOf(before, 'edge')))
}
{
  /* a picture picked out of a row with two is split out: its own row, right after its old row */
  const secs = fixture()
  const r = L.shufflePicked(secs, null, [{rowKey: 'pair', itemKey: 'a2'}], 'six', 5, measure)
  const i = r.sections.findIndex((s) => s._key === 'pair')
  const out = r.sections[i + 1]
  check('the picture becomes a media row of one right after its row', out._type === 'mediaRowSection' && out.items.length === 1 && out.items[0]._key === 'a2' && r.sections[i].items.length === 1 && r.sections.length === 7)
  check('the pick follows the picture to its new row', r.picked.length === 1 && r.picked[0].rowKey === out._key && r.picked[0].itemKey === 'a2')
  check('the old row keeps its box and the split row is dealt', r.dealt.length === 1 && r.dealt[0] === out._key && r.layout.boxes.length === 7)
  /* a pick inside a row of one is the row itself */
  const one = L.shufflePicked(secs, null, [{rowKey: 'narrow', itemKey: 'n1'}], 'six', 5, measure)
  check('a picture alone in its row deals the row (no split)', one.sections.length === 6 && one.dealt[0] === 'narrow')
}
{
  /* narrow rows leave the sides free: a loose piece is dealt beside them */
  const secs = [row('a', [pic('a1')]), row('b', [pic('b1')]), row('c', [pic('c1')])]
  let beside = 0
  for (let seed = 1; seed <= 30; seed++) {
    const r = L.shufflePicked(secs, null, [{rowKey: 'c'}], 'six', seed, measure)
    const c = keyOf(r.layout, 'c')
    const others = ['a', 'b'].map((k) => keyOf(r.layout, k))
    if (others.some((o) => c.y < o.y + o.h && o.y < c.y + c.h)) beside++
    if (r.layout.boxes.some((a, i) => r.layout.boxes.some((b, j) => i !== j && overlap(a, b)))) { check('no overlap, seed ' + seed, false); break }
  }
  check('beside narrow rows: loose pieces land next to them', beside > 0, `${beside} of 30`)
}
// ---- Task 3: loose pieces ----
{
  const secs = [row('a', [pic('a1')]), row('b', [pic('b1')]), row('c', [pic('c1')]), row('z', [pic('z1', 1600, 900)], {edgeToEdge: true})]
  const lay = L.shufflePicked(secs, null, [{rowKey: 'c'}], 'six', 4, measure).layout
  const lat = L.LATTICES.six
  let ok = true, onCols = true, whole = true, clear = true
  for (let i = 0; i < 40; i++) {
    const at = {x: (i * 7) % 60 - 3, y: (i * 11) % 90}
    const m = L.moveLoose(lay, 'c', at)
    const b = L.boxOf(m, 'c')
    if (!lat.starts.includes(b.x)) onCols = false
    if (!Number.isInteger(b.y)) whole = false
    if (b.x + b.w > 58) ok = false
    if (m.boxes.some((o, j) => m.boxes.some((p, k) => j !== k && overlap(o, p)))) clear = false
  }
  check('a dragged loose piece lands with its left edge on a column line', onCols)
  check('it lands on a whole unit and inside the grid', whole && ok)
  check('it never overlaps anything, so never sits beside or across an Edge to edge row', clear)
  const edge = L.boxOf(lay, 'z')
  const hit = L.moveLoose(lay, 'c', {x: 4, y: edge.y})
  const hb = L.boxOf(hit, 'c')
  const ez = L.boxOf(hit, 'z')
  check('dropped onto an Edge to edge row, one of them stands clear under the other', hb.y >= ez.y + ez.h || ez.y >= hb.y + hb.h)
  const free = L.moveLoose(lay, 'c', {x: 0, y: 2})
  check('the others only ever go down to make room, never sideways', secs.filter((s) => s._key !== 'c').every((s) => { const a = L.boxOf(free, s._key), b = L.boxOf(lay, s._key); return a.x === b.x && a.w === b.w && a.h === b.h && a.y >= b.y }))
  const home = L.boxOf(lay, 'c')
  check('it lands where it was put: what stood there made room', L.boxOf(free, 'c').y <= home.y)
}
{
  /* joining a row: Review Focus 3 - out and back leaves the sections exactly as they were */
  const secs = fixture()
  const out = L.shufflePicked(secs, null, [{rowKey: 'pair', itemKey: 'a2'}], 'six', 9, measure)
  check('(setup) one loose piece on the page', L.hasLoose(out.layout))
  const newKey = out.picked[0].rowKey
  check('a loose picture can join a row with room, not an Edge to edge row or a full one', L.canJoin(out.sections, newKey, 'pair') && !L.canJoin(out.sections, newKey, 'edge') && !L.canJoin(out.sections, newKey, newKey))
  const back = L.joinLoose(out.sections, out.layout, newKey, 'pair', 1)
  check('joined back at its place: the sections are exactly as before (same keys, same order)', JSON.stringify(back.sections) === JSON.stringify(secs))
  check('when the last loose piece joins a row the layout is cleared', back.layout === null)
  /* a second loose piece keeps the layout */
  const two = L.shufflePicked(secs, null, [{rowKey: 'pair', itemKey: 'a2'}, {rowKey: 'narrow'}], 'six', 9, measure)
  const nk = two.picked[0].rowKey
  const half = L.joinLoose(two.sections, two.layout, nk, 'pair', 1)
  check('with another loose piece left, the layout stays and loses the box that joined', half.layout && half.layout.boxes.length === two.layout.boxes.length - 1 && half.layout.boxes.every((b) => half.layout.pins && Object.values(half.layout.pins).includes(b.id)))
  const full = [row('f', [pic('f1'), pic('f2'), pic('f3'), pic('f4')]), row('g', [pic('g1')])]
  check('a row with four is full', !L.canJoin(full, 'g', 'f') && L.joinLoose(full, L.rowsToLayout(full, 'six'), 'g', 'f', 0) === null)
  /* words join as a text item */
  const tsecs = [row('p', [pic('p1')]), {_type: 'textSection', _key: 'tt', body: [blk('tb', 'Some words')]}]
  const tl = L.shufflePicked(tsecs, null, [{rowKey: 'tt', itemKey: 'tt'}], 'six', 3, measure)
  const tj = L.joinLoose(tl.sections, tl.layout, 'tt', 'p', 1)
  check('words dropped on a row join it as a text item', tj.sections.length === 1 && tj.sections[0].items.length === 2 && tj.sections[0].items[1]._type === 'mediaTextItem' && tj.sections[0].items[1].body[0]._key === 'tb' && tj.layout === null)
  /* the tool draws each section in its box, spaced as the site spaces it */
  const rowsNow = L.pageRows(two.sections, 1344, {width: 1344, height: 800})
  const placed = L.placeRows(rowsNow, two.layout, 1344)
  check('placeRows gives every section its box and marks loose ones', placed.every((r) => r.box) && placed.filter((r) => r.loose).length === 2)
}
// ---- Shuffle puts loose pieces beside narrow rows (R4-02), never at the end of the page ----
{
  const chateau = () => [
    {_type: 'textSection', _key: 'h', heading: 'Chateau Seven', body: []},
    {_type: 'textSection', _key: 't1', body: [blk('a', 'Two or three paragraphs about the project')]},
    row('r1', [pic('p1')]), row('r2', [pic('p2')]), row('r3', [pic('p3'), pic('p4')]),
    row('r4', [pic('p5', 1200, 800)]), row('r5', [pic('p6', 1600, 900)], {edgeToEdge: true}),
  ]
  const places = new Set()
  let beside = true, above = true, clear = true, closed = true
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const secs = chateau()
    const before = L.rowsToLayout(secs, 'six')
    const r = L.shufflePicked(secs, null, [{rowKey: 'r2'}, {rowKey: 'r3', itemKey: 'p4'}], 'six', seed, measure)
    const edge = L.boxOf(r.layout, 'r5')
    const rows = ['r1', 'r3', 'r4'].map((k) => L.boxOf(r.layout, k))
    for (const k of r.dealt) {
      const b = L.boxOf(r.layout, k)
      places.add(`${k}:${b.x},${b.y}`)
      if (!rows.some((o) => b.y < o.y + o.h && o.y < b.y + b.h && (b.x + b.w <= o.x || o.x + o.w <= b.x))) beside = false
      if (b.y >= edge.y) above = false
    }
    if (r.layout.boxes.some((a, i) => r.layout.boxes.some((c, j) => i !== j && overlap(a, c)))) clear = false
    /* r2's band is gone: r3 starts where r2 did, unless something taller beside r1 pushed it */
    const r1 = L.boxOf(r.layout, 'r1')
    const besideR1 = r.dealt.map((k) => L.boxOf(r.layout, k)).filter((b) => b.y === r1.y)
    const want = r1.y + Math.max(r1.h, ...besideR1.map((b) => b.h)) + 2
    if (L.boxOf(r.layout, 'r3').y !== want) closed = false
  }
  check('each loose piece sits beside a narrow row, level with it (6 seeds)', beside)
  check('no loose piece goes below the Edge to edge row', above)
  check('nothing overlaps', clear)
  check('the rows close up where a picked piece left', closed)
  check('new seeds put the pieces in different places', places.size >= 4, [...places].join(' '))
}

// ---- Task 4: dealt boxes as tall as their pieces; Full width on a page with loose pieces ----
{
  let tall = true, clear = true
  const unit = L.unitPxAt(58)
  for (let seed = 1; seed <= 25; seed++) {
    const secs = fixture()
    const r = L.shufflePicked(secs, null, [{rowKey: 'narrow'}, {rowKey: 'tx'}, {rowKey: 'st'}], 'six', seed, measure)
    for (const k of r.dealt) {
      const b = L.boxOf(r.layout, k)
      const drawn = L.pageRows([secs.find((x) => x._key === k)], 1512, {width: 1512, height: 900}, () => Math.floor(b.w * unit))[0]
      if (b.h * unit < drawn.h - 1) tall = false
    }
    if (r.layout.boxes.some((a, i) => r.layout.boxes.some((b, j) => i !== j && overlap(a, b)))) clear = false
  }
  check('a dealt box is as tall as its piece drawn inside it, so rows never overlap in the tool', tall)
  check('after that nothing overlaps (25 deals, three picks each)', clear)
  /* a picture taken out of a dealt row: what is left keeps to the row's own place, and covers nothing */
  {
    let within = true, free = true, n = 0
    for (const lat of ['six', 'times', 'tufte']) for (let seed = 1; seed <= 15; seed++) {
      const secs = fixture()
      const r = L.shufflePage(secs, lat, seed, measure)
      for (const row of r.sections.filter((x) => x._type === 'mediaRowSection' && x.items?.length > 1)) {
        const after = r.sections.flatMap((x) => (x._key === row._key ? [{...x, items: x.items.slice(1)}, {_type: 'mediaRowSection', _key: 'out', items: [x.items[0]]}] : [x]))
        const l = L.reconcile(r.sections, after, r.layout, lat)
        if (!l) continue
        n++
        const was = L.boxOf(r.layout, row._key), now = L.boxOf(l, row._key)
        if (was.w < 58 && (now.x < was.x || now.x + now.w > was.x + was.w)) within = false
        if (l.boxes.some((a, i) => l.boxes.some((b, j) => i < j && overlap(a, b)))) free = false
      }
    }
    check('a picture taken out of a row: the rest stays within the place it had', within && n > 20, `${n} rows`)
    check('and nothing is covered', free)
  }
  const secs = fixture()
  const r = L.shufflePicked(secs, null, [{rowKey: 'narrow'}], 'six', 3, measure)
  const snapped = secs.map((x) => (x._key === 'pair' ? {...x, wide: true} : x))
  const next = L.reconcile(secs, snapped, r.layout, 'six')
  const b = L.boxOf(next, 'pair')
  check('Full width on a row of a page with a loose piece: its box takes whole columns, the loose piece keeps its columns and size and is not covered', next && L.LATTICES.six.starts.includes(b.x) && L.LATTICES.six.ends.includes(b.x + b.w) && ['x', 'w', 'h', 'id'].every((k) => L.boxOf(next, 'narrow')[k] === L.boxOf(r.layout, 'narrow')[k]) && !overlap(b, L.boxOf(next, 'narrow')))
}
// ---- Shuffle over and over: no hole opens up in the page ----
{
  /* a picture so tall and narrow that it hangs below the row it lands beside, and pushes the next one down */
  const wide = (k) => row(k, [pic(k + '1', 1500, 1000)])
  const secs = [wide('a'), row('tall', [pic('t1', 500, 2000)]), wide('b'), wide('c')]
  for (const id of ['mobile', 'six', 'rail', 'times', 'tufte']) {
    let worst = 0, over = 0
    for (let seed = 1; seed <= 6; seed++) {
      let sections = secs, layout = null, picked = [{rowKey: 'tall'}]
      for (let n = 0; n < 15; n++) {
        const r = L.shufflePicked(sections, layout, picked, id, seed * 100 + n, measure)
        ;({sections, layout, picked} = r)
        const bs = [...layout.boxes].sort((a, b) => a.y - b.y)
        let end = bs[0].y
        for (const b of bs) { worst = Math.max(worst, b.y - end - 2); end = Math.max(end, b.y + b.h) }
        if (bs.some((a, i) => bs.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h))) over++
      }
    }
    check(`${id}: 15 Shuffles in a row, 6 seeds: rows stay 2 units apart and nothing overlaps`, worst <= 0 && over === 0, `widest extra gap ${worst}, overlaps ${over}`)
  }
}
// ---- Part 3: Free ----
{
  const secs = [row('a', [pic('a1')]), row('c', [pic('c1')])]
  const lay = L.shufflePicked(secs, null, [{rowKey: 'c'}], 'six', 4, measure).layout
  const lat = L.LATTICES.six
  const snapped = L.boxOf(L.moveLoose(lay, 'c', {x: 13.4, y: 5}), 'c')
  const free = L.boxOf(L.moveLoose(lay, 'c', {x: 13.4, y: 5}, {free: true}), 'c')
  check('moveLoose snaps to a column line by default', lat.starts.includes(snapped.x), String(snapped.x))
  check('moveLoose with free ignores the column lines (a whole unit)', !lat.starts.includes(free.x) && Number.isInteger(free.x), String(free.x))
}
{ /* words split from their picture (Shuffle) keep no box shaped for it, whatever the row was set to */
  const words = (rowLayout) => L.pageRows([{_type: 'mediaRowSection', _key: 'w', rowLayout, items: [{_type: 'mediaTextItem', _key: 't', body: [{_type: 'block', children: [{text: 'A few words about the work.'}]}]}]}], 1512, {width: 1512, height: 900})[0]
  check('a row of only words is as tall as its words', ['fit', 'fill', 'shape', undefined].every((l) => words(l).h === 24 + L.ROW_TEXT_TOP), ['fit', 'fill', 'shape'].map((l) => words(l).h).join())
}
{ /* tops on the lines (src/lib/layout/tops.ts) */
  const pic = (y) => ({y, first: null}), words = (y, first = 17) => ({y, first})
  const off = (list, at) => list.map((p, i) => ((p.y + at[i] + (p.first ?? 0) - L.lineAt(list)) % 24 + 24) % 24)
  const page = [pic(48), words(521), pic(700), pic(1213), words(1500, 65)]
  const at = L.lineShifts(page)
  check('tops: the first piece stays put, every other lands on a line', at[0] === 0 && off(page, at).every((x) => x === 0), JSON.stringify(at))
  check('tops: only the gaps grow, each by under a line', at.every((s, i) => i === 0 || (s >= at[i - 1] && s - at[i - 1] < 24)))
  const level = [pic(48), pic(300), words(300), pic(777)]
  const lv = L.lineShifts(level)
  check('tops: a picture and words side by side, the picture\'s edge on a line and the words\' first line on the next', off(level, lv).every((x) => x === 0) && level[2].y + lv[2] + 17 - (level[1].y + lv[1]) === 24, JSON.stringify(lv))
  check('tops: words moved down beside a picture move nothing below', lv[3] >= lv[1] && lv[3] - lv[1] < 24, JSON.stringify(lv))
  check('tops: the order the pieces come in changes nothing', JSON.stringify(L.lineShifts([...page].reverse()).reverse()) === JSON.stringify(at))
  check('tops: a page already on the lines is left alone', L.lineShifts([pic(0), pic(240), pic(480.2)]).every((s) => s === 0) && L.lineShifts([]).length === 0)
}
{ /* a row that grows over a loose piece never hides it */
  const secs = [row('a', [pic('a1')]), row('c', [pic('c1')]), row('d', [pic('d1')]), row('e', [pic('e1')], {edgeToEdge: true})]
  let grew = 0, ok = true
  for (let seed = 1; seed <= 40; seed++) {
    const r = L.shufflePicked(secs, null, [{rowKey: 'a'}], 'six', seed, measure)
    for (const wider of ['c', 'd']) {
      const after = r.sections.map((s) => (s._key === wider ? {...s, items: [...s.items, pic('x1'), pic('x2')]} : s))
      const l = L.reconcile(r.sections, after, r.layout, 'six')
      const a = L.boxOf(l, 'a'), others = ['c', 'd', 'e'].map((k) => L.boxOf(l, k))
      if (L.boxOf(l, 'a').y !== L.boxOf(r.layout, 'a').y) grew++
      const apart = (p, q) => p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y
      if (!others.every((o) => apart(a, o)) || !others.every((o, i) => others.every((q, j) => i === j || apart(o, q)))) { ok = false; console.log('  ', seed, wider, JSON.stringify(l.boxes.map((b) => [b.id, b.x, b.y, b.w, b.h]))) }
    }
  }
  check('a row that grew wider hides no loose piece: it steps down under the row', ok && grew > 0, `${grew} stepped down`)
}
{ /* Gerstner's squares: a unit down the page is a line of text */
  const pic = (y) => ({y, first: null}), words = (y, first = 17) => ({y, first}), button = (y) => ({y, first: null, under: true})
  const starts = L.LATTICES.mobile.starts
  const page = [pic(48), pic(48), words(700), button(780), pic(900), words(900), pic(1700), words(2500, 65), pic(3900)]
  const at = L.lineShifts(page, true), from = L.squareAt(page)
  const line = (i, extra = 0) => (page[i].y + at[i] + extra - from) / 24
  const field = (n) => Math.abs(n - Math.round(n)) < 0.01 && starts.includes(Math.round(n) % L.SQUARE)
  check('squares: 58 lines and a gap of two', L.SQUARE === 60)
  check('squares: every picture starts at the top of a field', [0, 1, 4, 6, 8].every((i) => field(line(i))), JSON.stringify(at))
  check('squares: words begin on the first line of a field', field(line(2, 17) - 1) && field(line(7, 65) - 3), JSON.stringify([line(2, 17), line(7, 65)]))
  check('squares: a button stays on the text lines, close under its words', at[3] - at[2] < 24 && Number.isInteger(+line(3).toFixed(3)))
  check('squares: words beside a picture put their first line on the next line', Math.abs(line(5, 17) - line(4) - 1) < 0.01)
  check('squares: nothing moves up, and nothing passes what was above it', page.every((p, i) => i === 0 || at[i] >= 0) && at[8] >= at[7] && at[7] >= at[6])
  check('squares: a page already on them is left alone', L.lineShifts([pic(0), pic(240), pic(60 * 24)], true).every((s) => s === 0) && L.lineShifts([], true).length === 0)
}
{ /* widths: from one set of columns, never a start of one and an end of another */
  const g = L.spansOf(L.LATTICES.mobile)
  check('Gerstner: its widths are runs of 2, 3, 4, 5 or 6 equal columns', g.every(({x, w}) => [28, 18, 13, 10, 8].some((c) => x % (c + 2) === 0 && (w + 2) % (c + 2) === 0)) && !g.some((s) => s.x === 12 && s.x + s.w === 28))
}
{ /* Times and Tufte (lattices.ts) */
  const {times, tufte, rail, six} = L.LATTICES
  check('Times: twelfths, 1-3-2-2-2-2', JSON.stringify([times.starts, times.ends]) === JSON.stringify([[0, 5, 20, 30, 40, 50], [3, 18, 28, 38, 48, 58]]))
  check('Tufte: 38 and 18, on the lines of Six', JSON.stringify([tufte.starts, tufte.ends]) === JSON.stringify([[0, 40], [38, 58]]) && [...tufte.starts].every((x) => six.starts.includes(x)) && [...tufte.ends].every((x) => six.ends.includes(x)))
  check('the first Times (rail) has not moved', JSON.stringify([rail.starts, rail.ends]) === JSON.stringify([[0, 6, 20, 30, 40, 50], [4, 18, 28, 38, 48, 58]]))
  const saved = (id) => { const l = L.shufflePicked([row('a', [pic('a1')]), row('c', [pic('c1')])], null, [{rowKey: 'c'}], id, 3, measure).layout; return L.parseLayout(L.serializeLayout(l)).latticeId }
  check('a layout on either saves and opens', saved('times') === 'times' && saved('tufte') === 'tufte')
  const text = {_type: 'textSection', _key: 't', body: [{_type: 'block', _key: 'tb', children: [{_type: 'span', text: 'Words about the work, enough of them to run to a few lines beside a picture. '.repeat(20)}]}]}
  const at = (secs, seed) => { const r = L.shufflePage(secs, 'tufte', seed * 7919); return (k) => L.boxOf(r.layout, k) }
  const seeds = Array.from({length: 60}, (_, i) => i + 1)
  check('Tufte: words keep the wide column', seeds.every((s) => { const b = at([row('w', [pic('w1', 3000, 2000)]), text, row('u', [pic('u1', 1000, 1500)])], s)('t'); return b.x === 0 && b.w === 38 }))
  check('Tufte: an upright picture stands in the margin, level with its words', seeds.every((s) => { const g = at([text, row('u', [pic('u1', 1000, 1500)])], s); return g('u').x === 40 && g('u').w === 18 && g('u').y === g('t').y }))
  check('Tufte: a small file is not blown up to the wide column', seeds.every((s) => at([row('w', [pic('w1', 500, 333)]), text], s)('w').w === 18))
  const wide = new Set(seeds.map((s) => at([row('w', [pic('w1', 3000, 1600)]), text], s)('w').w))
  check('Tufte: a wide picture takes the margin, the wide column or the whole page', [18, 38, 58].every((w) => wide.has(w)), [...wide].join())
}
{ /* each grid has its own way: told apart without its lines */
  const one = (k, w = 3000, h = 2000) => row(k, [pic(k + '1', w, h)]), many = (k, n) => row(k, Array.from({length: n}, (_, j) => pic(k + j, 3000, 2000)))
  const text = {_type: 'textSection', _key: 't', body: [{_type: 'block', _key: 'tb', children: [{_type: 'span', text: 'Words about the work, enough of them to run to a few lines beside a picture. '.repeat(5)}]}]}
  const secs = [one('a'), text, one('b'), one('c'), many('d', 3), one('e'), many('f', 2)]
  const lay = (id, seed) => L.shufflePage(secs, id, seed * 7919).layout
  const seeds = Array.from({length: 60}, (_, i) => i + 1)
  const lines = (l) => { const m = new Map(); for (const b of l.boxes) m.set(b.y, [...(m.get(b.y) ?? []), b]); return [...m.values()] }
  check('Six: a line of pieces fills the page; a picture on its own is in the middle or right across', seeds.every((s) => lines(lay('six', s)).every((bs) => {
    if (bs.length > 1) return bs[0].x === 0 && bs.at(-1).x + bs.at(-1).w === 58
    return bs[0].id === lay('six', s).pins.t || bs[0].x === 58 - bs[0].x - bs[0].w
  })))
  const show = (l) => l.boxes.map((b) => [b.x, b.y, b.w].join()).join('|')
  check('Shuffle never gives the page it already shows, and shows every new one before any again', ['mobile', 'six', 'times', 'tufte'].every((id) => { const list = []; for (let k = 0; k < 5; k++) { const r = L.freshPage(secs, id, k * 31 + 1, list, list.at(-1) ?? null); if (!r) return false; list.push(r.layout) } return new Set(list.map(show)).size === 5 }))
  check('a page with one arrangement only is left as it is', (() => { const s = [row('a', [pic('a1', 500, 333)])]; const first = L.freshPage(s, 'tufte', 1, [], null).layout; return L.freshPage(s, 'tufte', 9, [first], first) === null })())
  let fronts = 0
  const page = (l) => { const lead = l.boxes.filter((b) => b.x === 20 && b.w === 38), side = l.boxes.filter((b) => b.x + b.w === 18); if (lead.length && side.length) fronts++; return l.boxes.every((b) => lead.includes(b) || side.includes(b) || b.w === 58) && side.every((b) => lead.some((q) => b.y >= q.y && b.y + b.h <= q.y + q.h + 6)) }
  check('Times: a lead on the right, a stack no longer than it on the left, or right across', seeds.every((s) => page(lay('times', s))) && fronts > 50, String(fronts))
  check('Times: words in the stack keep the wider column', seeds.every((s) => { const b = L.boxOf(lay('times', s), 't'); return b.w >= 18 }))
}
{ /* Shuffle with nothing picked: shufflePage */
  const words = (k) => ({_type: 'textSection', _key: k, body: [{_type: 'block', _key: `${k}b`, children: [{_type: 'span', text: 'Words about the work, enough of them to run to a few lines beside a picture. '.repeat(6)}]}]})
  /* wide and upright pictures, as pages have: on Tufte an upright one has only the margin */
  const secs = [row('a', [pic('a1', 3000, 2000)]), words('t'), row('b', [pic('b1'), pic('b2')]), {_type: 'buttonSection', _key: 'go', label: 'Go', link: '/'}, row('c', [pic('c1')]), row('d', [pic('d1', 3000, 2000)]), row('e', [pic('e1')], {edgeToEdge: true})]
  for (const id of ['mobile', 'six', 'rail', 'times', 'tufte']) {
    const spans = new Set(L.spansOf(L.LATTICES[id]).map((s) => `${s.x}:${s.w}`))
    const seen = new Set()
    let beside = 0, ok = true
    for (let seed = 1; seed <= 40; seed++) {
      const r = L.shufflePage(secs, id, seed * 7919)
      const b = r.layout.boxes
      seen.add(b.map((q) => [q.x, q.y, q.w].join()).join('|'))
      if (b.some((q, i) => i && b[i - 1].y === q.y)) beside++
      const clear = b.every((q, i) => b.every((o, j) => j <= i || q.x + q.w + 2 <= o.x || o.x + o.w + 2 <= q.x || q.y + q.h <= o.y || o.y + o.h <= q.y))
      /* Six, Times and Tufte put pieces level with one another in their own way: none ever stands wholly above one written before it */
      const reading = id !== 'mobile' && id !== 'rail' ? b.every((q, i) => b.every((o, j) => j >= i || q.y + q.h > o.y)) : b.every((q, i) => i === 0 || q.y > b[i - 1].y || (q.y === b[i - 1].y && q.x > b[i - 1].x) || b[i - 1].x === q.x)
      if (!(r.sections === secs && b.length === secs.length && b.every((q) => spans.has(`${q.x}:${q.w}`)) && clear && reading)) { ok = false; console.log('  ', id, seed, JSON.stringify({clear, reading, b: b.map((q) => [q.id, q.x, q.y, q.w, q.h])})) }
    }
    check(`shufflePage on ${id}: true widths, in reading order, nothing overlapping, the sections untouched, 40 times`, ok)
    check(`shufflePage on ${id}: it varies, with and without pieces side by side`, seen.size >= ({six: 10, times: 6, tufte: 6}[id] ?? 20) /* each keeps to its own way: fewer of them */ && beside > 5 && (beside < 40 || id === 'times' || id === 'tufte'), `${seen.size} different, ${beside} side by side`)
  }
}
console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
