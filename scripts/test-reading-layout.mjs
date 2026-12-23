/*
  A post in reading order (src/lib/layout/readingLayout.ts): on every grid, over many shuffles, the words are never two
  side by side, everything is met in the order it was written, pictures keep their shapes and stay with their words.
  Usage: node scripts/test-reading-layout.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outfile = path.join(root, 'node_modules', '.cache', 'reading-layout.mjs')
await build({stdin: {contents: "export * from './src/lib/layout/readingLayout'; export * from './src/lib/layout/postFlow'; export * from './src/lib/layout/postOrder'; export * from './src/lib/layout/spec'; export {LATTICES} from './src/lib/layout/lattices'", resolveDir: root, loader: 'ts'}, outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error'})
const {moveInPost, removeFromPost, insertInPost, layoutForOrder, readingLayout, readingPieces, postCells, inReadingOrder, headerInGrid, withHeader, serializeLayout, parseLayout, LATTICES} = await import(outfile)
let failures = 0
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`) }

const p = (k, n, style = 'normal') => ({_type: 'block', _key: k, style, children: [{_type: 'span', text: Array(n).fill('words').join(' ')}]})
const pic = (k, w, h) => ({_type: 'image', _key: k, asset: {_ref: `image-${k}-${w}x${h}-jpg`}})
const row = (k, shapes) => ({_type: 'mediaRowSection', _key: k, items: shapes.map(([w, h], i) => ({_type: 'mediaImage', _key: `${k}${i}`, image: {asset: {_ref: `image-${k}${i}-${w}x${h}-jpg`}}}))})
/* the player as Bandcamp gives it: a bar 42px tall */
const BAR = '<iframe style="border: 0; width: 100%; height: 42px;" src="https://bandcamp.com/EmbeddedPlayer/album=3930746620/size=small/" seamless></iframe>'
/* the shape of the post Chris tried: an embed first, blank paragraphs all through it, two rows, blanks at the end */
const mug = [
  {_type: 'embed', _key: 'em', code: BAR}, p('a', 65), p('e1', 0), p('e2', 0), p('b', 40), p('e3', 0), p('c', 75), p('e4', 0), p('d', 45), p('e5', 0), p('f', 16), p('g', 70), p('e6', 0),
  row('r1', []), row('r2', [[800, 1000], [800, 1000], [800, 1000]]), p('e7', 0), p('h', 28), p('e8', 0), p('i', 8), p('e9', 0), p('j', 60), p('k', 35), p('e10', 0), p('e11', 0),
]
const mixed = [p('h1', 3, 'h2'), p('a', 60), pic('wide', 1600, 900), p('b', 90), pic('tall', 600, 900), pic('sq', 800, 800), p('c', 20), row('two', [[1200, 800], [800, 1200]]), p('h2', 3, 'h2'), {_type: 'boxBreak', _key: 'bb'}, p('d', 120), {...row('edge', [[1600, 900]]), edgeToEdge: true}, p('e', 30)]
const posts = {mug, mixed, words: [p('a', 300)], picture: [pic('one', 800, 600)]}

const place = (layout, body) => {
  const {cells, rest} = postCells(layout, body)
  return {rest, list: cells.map((c) => {
    const [x, w, y, h] = /grid-column:(\d+)\/span (\d+);grid-row:(\d+)\/span (\d+)/.exec(c.style).slice(1).map(Number)
    return {x, w, y, h, first: c.piece.items[0], items: c.piece.items, text: c.piece.items[0]._type === 'block', box: layout.boxes[c.index]}
  })}
}
const level = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h
const crosses = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w
const shapeOf = (i) => { const m = /-(\d+)x(\d+)-/.exec(i.asset._ref); return m[1] / m[2] }

const bad = {side: 0, over: 0, order: 0, lost: 0, shape: 0, thin: 0, far: 0, size: 0, spec: 0, wide: 0}
const looks = {}
for (const [name, body] of Object.entries(posts)) for (const id of ['mobile', 'six', 'rail', 'times', 'tufte']) {
  const seen = new Set()
  for (let seed = 1; seed <= 200; seed++) {
    const layout = readingLayout(body, LATTICES[id], seed)
    seen.add(JSON.stringify(layout.boxes.map((b) => [b.x, b.w])))
    const {list, rest} = place(layout, body)
    if (list.some((a, i) => list.some((b, j) => i < j && a.text && b.text && level(a, b)))) bad.side++
    if (list.some((a, i) => list.some((b, j) => i < j && level(a, b) && crosses(a, b)))) bad.over++
    if (list.some((a) => a.x < 1 || a.x + a.w > 59)) bad.wide++
    /* the cells come in the order a phone stacks them, and the order they are read in */
    if (list.flatMap((c) => c.items.map((i) => i._key)).join() !== readingPieces(body).flatMap((q) => q.items.map((i) => i._key)).join()) bad.order++
    if (rest.length || list.length !== layout.boxes.length) bad.lost++
    for (const c of list) {
      if (c.first._type === 'image' && Math.abs(c.w / c.h / shapeOf(c.first) - 1) > 0.08) bad.shape++
      if (c.first._type === 'mediaRowSection' && c.first.items.length && c.w / c.first.items.length < 11) bad.thin++
      if (c.text && (id === 'tufte' ? c.x !== 1 || c.w !== 38 : c.w < 26 || c.w > 34)) bad.size++
    }
    /* what was written next to it is next to it: no more than a gap away */
    list.forEach((c, i) => { const prev = list[i - 1]; if (prev && !level(prev, c) && c.y - Math.max(...list.slice(0, i).map((q) => q.y + q.h)) > 4) bad.far++ })
    try { const back = parseLayout(serializeLayout(layout)); if (JSON.stringify(back.boxes) !== JSON.stringify(layout.boxes)) bad.spec++ } catch { bad.spec++ }
  }
  looks[`${name} ${id}`] = seen.size
}
check('two pieces of text are never side by side', !bad.side, String(bad.side))
check('nothing overlaps, nothing leaves the page', !bad.over && !bad.wide, `${bad.over} ${bad.wide}`)
check('everything is met in the order it was written, on a computer and stacked on a phone', !bad.order, String(bad.order))
check('nothing is left out', !bad.lost, String(bad.lost))
check('a picture keeps its shape', !bad.shape, String(bad.shape))
check('no picture in a row is a ribbon', !bad.thin, String(bad.thin))
check('text is a width that reads', !bad.size, String(bad.size))
check('no hole between one piece and the next', !bad.far, String(bad.far))
check('a layout saves and reads back, with no picture in it', !bad.spec, String(bad.spec))
check('Times: the story runs right of its side column, and pictures stand in it', (() => { let side = 0; for (let k = 1; k <= 50; k++) { const l = readingLayout(posts.mixed, LATTICES.times, k); if (l.boxes.some((b) => b.kind === 'text' && b.x !== 20)) return false; if (l.boxes.some((b) => b.kind !== 'text' && b.x + b.w <= 18)) side++ } return side > 30 })())
check('Shuffle has many looks', ['mug', 'mixed'].every((n) => ['mobile', 'six', 'rail', 'times', 'tufte'].every((g) => looks[`${n} ${g}`] >= (g === 'tufte' ? 2 : 12))), JSON.stringify(looks)) // Tufte has two columns, and words have only one of them

/* players and videos: nothing stretched into a strip */
{
  const player = (style) => [p('a', 80), {_type: 'embed', _key: 'em', code: `<iframe style="border: 0; ${style}" src="https://bandcamp.com/EmbeddedPlayer/album=1"></iframe>`}, p('b', 80)]
  const video = [p('a', 80), {_type: 'mediaRowSection', _key: 'v', items: [{_type: 'mediaVideo', _key: 'v1', url: 'https://vimeo.com/1'}]}, p('b', 80)]
  let strip = 0, square = 0, shape = 0, narrow = 0, small = 0, many = 0, upright = 0, n = 0
  const words = (body, id, seed) => { const {list} = place(readingLayout(body, LATTICES[id], seed), body); return {list, it: list.find((c) => !c.text), text: list.find((c) => c.text)} }
  for (const id of ['mobile', 'six', 'rail', 'times', 'tufte']) for (let seed = 1; seed <= 200; seed++) {
    const at = (body) => { const {list} = place(readingLayout(body, LATTICES[id], seed), body); return [list.find((c) => !c.text), Math.max(...list.filter((c) => c.text).map((c) => c.w))] }
    n++
    for (const h of [42, 120]) { const b = words(player(`width: 100%; height: ${h}px;`), id, seed); if (b.it.x !== b.text.x || b.it.w !== b.text.w) strip++ }
    const level2 = (q) => q.list.some((c) => c.text && level(c, q.it))
    const w = words([p('a', 80), pic('w', 2400, 1200), p('b', 80)], id, seed); if (!level2(w) && w.it.w < w.text.w) narrow++
    const t = words([p('a', 120), pic('t', 1200, 1600), p('b', 120)], id, seed); if (level2(t)) upright++
    const s = words([p('a', 80), pic('s', 420, 420), p('b', 80)], id, seed); if (s.it.w * 1104 / 58 > 421) small++
    const r = words([p('a', 80), row('r', [[800, 1000], [800, 1000], [800, 1000]]), p('b', 80)], id, seed); if (r.it.w < 40) many++
    const [tall] = at(player('width: 350px; height: 470px;'))
    if (tall.w * 1104 / 58 > 350 + 80 || tall.w * 1104 / 58 < 300) square++
    const [v] = at(video)
    if (Math.abs(v.w / v.h / (16 / 9) - 1) > 0.12) shape++
  }
  check('a slim player is a line of the words\' own column', !strip, String(strip))
  check('a wide picture on its own line is at least as wide as the words', !narrow, String(narrow))
  check('an upright picture is usually beside its words', upright / n > 0.7, `${upright}/${n}`)
  check('words with nothing beside them do not sit at the right of an empty page', ['mobile', 'six', 'rail', 'times', 'tufte'].every((id) => Array.from({length: 100}, (_, k) => words([p('a', 200)], id, k + 1).text).every((c) => c.x - 1 <= 58 - (c.x - 1) - c.w + 2)))
  check('a small file is not blown up', !small, String(small))
  check('a row of three is given a wide line', !many, String(many))
  check('a player made for a width gets about that width', !square, String(square))
  check('a video is 16:9', !shape, String(shape))
}

/* a picked box moves, the others keep their columns */
let held = 0, moved = 0
for (let seed = 1; seed <= 100; seed++) {
  const was = readingLayout(mixed, LATTICES.six, seed)
  const id = was.boxes[seed % was.boxes.length].id
  const now = readingLayout(mixed, LATTICES.six, seed + 999, was, new Set([id]))
  const by = (l, i) => { const b = l.boxes.find((q) => q.id === i); return [b.x, b.w, b.h].join() }
  if (was.boxes.every((b) => b.id === id || by(was, b.id) === by(now, b.id))) held++
  if (by(was, id) !== by(now, id)) moved++
}
check('Shuffle on a picked box keeps the columns of every other', held === 100, String(held))
check('and the picked box usually moves', moved > 60, String(moved))

/* another grid keeps the arrangement */
let kept = 0, total = 0
for (let seed = 1; seed <= 100; seed++) {
  const was = readingLayout(mixed, LATTICES.six, seed)
  for (const g of ['mobile', 'rail']) {
    const now = readingLayout(mixed, LATTICES[g], 5, was)
    for (const b of was.boxes) { const c = now.boxes.find((q) => q.id === b.id); total++; if (c && Math.abs(c.x - b.x) + Math.abs(c.x + c.w - b.x - b.w) <= 16) kept++ }
  }
}
check('another grid moves each box only to its nearest columns', kept / total > 0.9, `${kept}/${total}`)

/* writing goes on: a new paragraph joins the one before it, and a header image is the first picture */
{
  const l = readingLayout(mixed, LATTICES.six, 3)
  const longer = mixed.flatMap((i) => (i._key === 'b' ? [i, p('new', 12)] : [i]))
  const {list, rest} = place(l, longer)
  check('a paragraph written later goes with the one before it', !rest.length && list.some((c) => c.items.map((i) => i._key).join() === 'b,new'))
  const head = {asset: {_ref: 'image-head-1200x800-jpg'}}
  const body = withHeader(mixed, head, 'Title')
  const h = readingLayout(body, LATTICES.six, 3)
  check('the header image is in the layout, first', headerInGrid(h, mixed, head) && place(h, body).list[0].first._key === 'header')
  check('a post past 200 paragraphs still saves', (() => { const long = Array.from({length: 260}, (_, i) => p(`q${i}`, 5)); try { parseLayout(serializeLayout(readingLayout(long, LATTICES.six, 1))); return true } catch { return false } })())
  check('an empty post is an empty layout', readingLayout([], LATTICES.six, 1).boxes.length === 0 && !inReadingOrder(readingLayout([], LATTICES.six, 1)))
}
/* the order changed by hand on a phone: any piece to any place, on every grid */
{
  const post = [p('a', 60), p('e', 0), p('b', 40), pic('u', 900, 1200), p('c', 70), p('d', 30), {_type: 'embed', _key: 'em', code: BAR}, p('f', 50), pic('w', 1600, 900), p('g', 20)]
  let bad = 0, side = 0, over = 0, twice = 0, column = 0, n = 0
  for (const id of ['mobile', 'six', 'rail', 'times', 'tufte']) for (let seed = 1; seed <= 12; seed++) {
    const was = readingLayout(post, LATTICES[id], seed)
    for (const k of ['a', 'b', 'u', 'c', 'em', 'w', 'g']) for (const before of ['a', 'b', 'u', 'd', 'f', 'w', null]) {
      const next = moveInPost(post, [k], before)
      if (next === post) continue
      n++
      const l = layoutForOrder(next, LATTICES[id], seed + 50, was, [k])
      const {cells, rest} = postCells(l, next)
      const list = [...cells].sort((x, y) => l.boxes[x.index].y - l.boxes[y.index].y || l.boxes[x.index].x - l.boxes[y.index].x)
      if (rest.length || list.flatMap((c) => c.piece.items.map((i) => i._key)).join() !== next.map((i) => i._key).filter((x) => x !== 'e').join()) bad++
      const hits = (q, r) => q.y < r.y + r.h && r.y < q.y + q.h
      l.boxes.forEach((q, i) => l.boxes.slice(i + 1).forEach((r) => { if (hits(q, r) && q.kind === 'text' && r.kind === 'text') side++; if (hits(q, r) && q.x < r.x + r.w && r.x < q.x + q.w) over++ }))
      if (new Set(l.boxes.map((q) => q.id)).size !== l.boxes.length) twice++
      const x0 = was.boxes.find((q) => q.kind === 'text')
      if (l.boxes.some((q) => q.kind === 'text' && (q.x !== x0.x || q.w !== x0.w))) column++
    }
  }
  check('a piece moved anywhere: the post is met in its new order, words in their one column, nothing over another, every box its own name', n > 1000 && !bad && !side && !over && !twice && !column, JSON.stringify({n, bad, side, over, twice, column}))
  check('a blank paragraph goes with the words before it', moveInPost(post, ['a'], 'u').map((b) => b._key).join() === 'b,a,e,u,c,d,em,f,w,g')
  check('removed: the block and the blank paragraph after it, nothing else', removeFromPost(post, ['a']).map((b) => b._key).join() === 'b,u,c,d,em,f,w,g' && removeFromPost(post, ['zz']) === post)
  check('moved to where it is, or in front of nothing known: the same post', moveInPost(post, ['u'], 'c') === post && moveInPost(post, ['g'], null) === post && moveInPost(post, ['u'], 'zz') === post)
  check('a new block goes in front of the one named, or at the end', insertInPost(post, p('n', 3), 'u')[3]._key === 'n' && insertInPost(post, p('n', 3), null).at(-1)._key === 'n')
}
console.log(failures ? `${failures} FAILED` : 'all passed')
process.exit(failures ? 1 : 0)
