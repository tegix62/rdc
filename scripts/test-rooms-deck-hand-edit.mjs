/*
  Editing a hand-made page (blocks spec section 4): the Layouts tool's rules
  on the deck frame. Position snaps to the lattice columns and module rows
  (size kept); an edge snaps alone; Free turns snapping off; text never overlaps
  text or sketches; pictures may overlap and are marked.
  Usage: node scripts/test-rooms-deck-hand-edit.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {takeOver, moveHandBox, resizeHandBox, resizeHandCorner, pullBlock, pushBlock, setFree, overlaps, afterFor} from '../src/lib/rooms/deck/hand.ts'
import {LATTICES as LAT} from '../src/lib/layout/lattices.ts'
const {check, done} = checker()

const PH = ['Moodboard & discovery', 'Rough sketches', 'Choosing a direction']
const room = {company: 'Halfmoon Coffee', status: 'active', intro: null, scope: null, files: [], ask: null, phases: PH.map((name, i) => ({name, status: i ? 'upcoming' : 'current'})), board: []}
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const Q = (id, body) => ({id, body, answer: null, answeredBy: null, answeredAt: null, locked: false})
const ORDER = defaultOrder('active')
const U = {
  number: 2, phase: 'Rough sketches', dateLabel: 'Dec 4', next: 'Pick three.', setSource: 'items', settings: {...DEFAULT_DECK}, layout: null, blocks: ORDER,
  words: ['Here are my first sketches. They build on the coffee tins you liked.', 'Tap the ones you like.'],
  loom: {src: 'https://www.loom.com/share/0123456789abcdef0123', caption: 'A video'}, quote: {body: 'Really into #9 and #14.', author: 'Jordan'},
  items: sk(20), questions: [Q(5, 'Should the half-moon be its own badge?')], agreed: [], asked: [],
}
const L = {seed: 3, pages: {}, locks: [], phoneSeed: 3}
const pages = compose(U, room, DEFAULT_DECK, L)
const dealt = pages.filter((p) => p.type === 'page')
const id = (t) => ORDER.find((b) => b.type === t).id

// Take over: the page's pieces become boxes, same places
const pg = dealt.find((p) => p.lay.some((l) => l.kind === 'set'))
const h0 = takeOver(pg, ORDER, null, 'six')
const area = (r) => r.w * r.h
check('every piece becomes boxes on its own region (a joined decisions piece, one box a group, stacked)', h0 && h0.boxes.length >= pg.lay.length && h0.boxes.every((b) => pg.lay.some((l) => b.x === l.R.x - 2 && b.y >= l.R.y - 5 && b.y + b.h <= l.R.y - 5 + l.R.h)))
// small things come over small: a question, a progress list or a "what happens next" is not a page-wide bar
const tall = (r) => r
let pq
for (let seed = 1; seed < 40 && !pq; seed++) pq = compose({...U, words: [], loom: null, quote: null, items: sk(30)}, room, DEFAULT_DECK, {...L, seed}).filter((p) => p.type === 'page').find((p) => p.lay.some((l) => l.kind === 'decisions' && l.R.w > 32))
const pn = dealt.find((p) => p.lay.some((l) => l.kind === 'next' && l.R.w > 28))
const hq = pq && takeOver(pq, ORDER, null, 'six')
check('a page-wide questions piece comes over no wider than 32, taller to make up', !!pq && (hq.boxes.filter((b) => ['questions', 'asked', 'agreed'].includes(ORDER.find((o) => o.id === b.block).type)).every((b) => b.w <= 32 && b.y + b.h <= 28)))
const hn = pn && takeOver(pn, ORDER, null, 'six')
check('a full-page "what happens next" comes over as a small box, not the whole page', !pn || hn.boxes.filter((b) => b.block === id('next')).every((b) => b.w <= 28 && b.h <= 10))
// taking a page over never starts with boxes lying over each other (they show pink)
{
  let bad = ''
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) for (const variant of [U, {...U, words: [], loom: null, quote: null, items: sk(30), asked: [{id: 6, body: 'Holiday version?', scopeNote: 'yes'}], agreed: [{id: 4, body: 'Hand-drawn.', confirmedBy: 'J', confirmedAt: '2026-12-01'}]}]) {
    const base = compose(variant, room, DEFAULT_DECK, {...L, seed})
    for (const p of base.filter((x) => x.type === 'page')) {
      const hp = takeOver(p, ORDER, null, 'six', base[0].tiles)
      if (hp && overlaps(hp, ORDER).length) bad ||= `seed ${seed} page ${p.key}: ${JSON.stringify(hp.boxes.map((b) => [b.x, b.y, b.w, b.h]))}`
    }
  }
  check('a page taken over has no overlapping boxes', !bad, bad)
}
check('each box names its block', h0.boxes.every((b) => ORDER.some((o) => o.id === b.block)) && h0.boxes.find((b) => b.block === id('set')).part[0] === pg.lay.find((l) => l.kind === 'set').from)
check('after is what the caller said', h0.after === null)

// a clean page to edit: a text box left, a picture right
const base = {after: null, boxes: [{block: id('words'), part: [0, 2], x: 0, y: 0, w: 18, h: 8}, {block: id('set'), part: [0, 8], x: 20, y: 0, w: 28, h: 8}]}
const mv = moveHandBox(base, ORDER, 0, 1.4, 11.2, 'six')
check('a drag snaps the position to a column and a module row, size kept', mv.boxes[0].x === 0 && mv.boxes[0].y === 10 && mv.boxes[0].w === 18 && mv.boxes[0].h === 8, JSON.stringify(mv.boxes[0]))
const free = moveHandBox(setFree(base, true), ORDER, 0, 1.4, 3.3, 'six')
check('Free moves by the amount, in whole units (as in the Layouts tool)', free.boxes[0].x === 1 && free.boxes[0].y === 3 && free.free === true, JSON.stringify(free.boxes[0]))
const rs = resizeHandBox(base, ORDER, 1, 'right', -9.2, 'six')
check('an edge snaps alone: the right edge to a column end, the left stays', rs.boxes[1].x === 20 && rs.boxes[1].w === 18, JSON.stringify(rs.boxes[1]))
const rb = resizeHandBox(base, ORDER, 0, 'bottom', 9.5, 'six')
check('the bottom edge snaps to a module row end', rb.boxes[0].y === 0 && [8, 18, 28].includes(rb.boxes[0].h), JSON.stringify(rb.boxes[0]))
const rc = resizeHandCorner(base, ORDER, 0, 'br', 0, 9.5, 'six')
check('a corner moves its two edges', rc.boxes[0].h > 8, JSON.stringify(rc.boxes[0]))

// text never overlaps text or sketches; pictures may overlap and are marked
const txt = {after: null, boxes: [{block: id('words'), part: [0, 2], x: 0, y: 0, w: 18, h: 8}, {block: id('quote'), x: 20, y: 0, w: 18, h: 8}]}
check('text dragged over text stays where it was', JSON.stringify(moveHandBox(txt, ORDER, 0, 20, 0, 'six')) === JSON.stringify(txt))
const onPic = moveHandBox(base, ORDER, 0, 20, 0, 'six')
check('text may go over a picture, and both are marked', onPic.boxes[0].x === 20 && JSON.stringify(overlaps(onPic, ORDER)) === '[0,1]', JSON.stringify(onPic.boxes[0]))
const two = {after: null, boxes: [{block: id('video'), x: 0, y: 0, w: 28, h: 16}, {block: id('set'), x: 30, y: 0, w: 28, h: 16}]}
const lap = moveHandBox(two, ORDER, 1, -26, 0, 'six')
check('a picture may go over a picture', lap.boxes[1].x < 28, JSON.stringify(lap.boxes[1]))
check('and both are marked', JSON.stringify(overlaps(lap, ORDER)) === '[0,1]', JSON.stringify(overlaps(lap, ORDER)))
check('no overlap, nothing marked', overlaps(two, ORDER).length === 0)
check('a box never leaves the field', moveHandBox(base, ORDER, 0, -40, 40, 'six').boxes[0].y + 8 <= 28 && moveHandBox(base, ORDER, 0, -40, 0, 'six').boxes[0].x >= 0)

// pull and push
const pulled = pullBlock(base, ORDER, id('quote'))
check('a block is pulled onto free space', pulled.boxes.length === 3 && pulled.boxes[2].block === id('quote') && !overlaps(pulled, ORDER).length)
check('a block already on the page is refused', JSON.stringify(pullBlock(base, ORDER, id('words'))) === JSON.stringify(base))
check('a part of a block already partly on the page is refused', JSON.stringify(pullBlock(base, ORDER, id('words'), [1, 3])) === JSON.stringify(base))
check('another part of it can be pulled', pullBlock(base, ORDER, id('words'), [2, 3]).boxes.length === 3)
const pushed = pushBlock(pulled, 2)
check('push takes a box off and leaves the rest', JSON.stringify(pushed.boxes) === JSON.stringify(base.boxes))

// the dealer draws what was taken over, and Give back (deleting the hand page) is the dealt page again
const withHand = compose(U, room, DEFAULT_DECK, {...L, hand: {h1: takeOver(pg, ORDER, afterFor(pages, pg, ORDER), 'six')}})
check('a taken-over page is drawn as a hand page with the same pieces', withHand.some((p) => p.hand === 'h1' && p.lay.length === pg.lay.length))
check('giving it back deals the original pages', JSON.stringify(compose(U, room, DEFAULT_DECK, {...L, hand: {}})) === JSON.stringify(pages))

// where it sits: after the last block of the page before
check('afterFor names the last block before the page, or null at the start', afterFor(pages, dealt[0], ORDER) === null || ORDER.some((b) => b.id === afterFor(pages, dealt[0], ORDER)))
// a page whose sketches are not one run (a hand page took a slice from the middle) can still be taken over: one box a run
{
  const U40 = {...U, items: sk(40)}
  const sid = id('set')
  const mid = {h1: {after: null, boxes: [{block: sid, part: [12, 27], x: 0, y: 0, w: 40, h: 28}]}}
  const before = compose(U40, room, DEFAULT_DECK, {...L, hand: mid})
  const rest = before.find((p) => p.type === 'page' && !p.hand && p.lay.some((l) => l.kind === 'set'))
  const all = before[0].tiles
  const over = takeOver(rest, ORDER, afterFor(before, rest, ORDER), 'six', all)
  check('gap: a page of 1-12 and 28-40 can be taken over', over !== null)
  const sets = over ? over.boxes.filter((b) => b.block === sid) : []
  check('gap: one box a run of sketches, in order', sets.length === 2 && JSON.stringify(sets.map((b) => b.part)) === JSON.stringify([[0, 12], [27, 40]]), JSON.stringify(sets.map((b) => b.part)))
  const region = rest.lay.find((l) => l.kind === 'set').R
  check('gap: the boxes stack inside the piece\'s own region, none under 3 tall, none overlapping', sets.every((b) => b.x === region.x - 2 && b.w === region.w && b.h >= 3) && overlaps(over, ORDER).length === 0 && Math.min(...sets.map((b) => b.y)) === region.y - 5 && Math.max(...sets.map((b) => b.y + b.h)) === region.y - 5 + region.h)
  const both = compose(U40, room, DEFAULT_DECK, {...L, hand: {...mid, h2: over}})
  const shown = both.filter((p) => p.type === 'page').flatMap((p) => p.lay.filter((l) => l.kind === 'set').map((l) => l.fit.take))
  check('gap: after taking it over, every sketch is drawn once (none lost, none twice)', shown.reduce((a, b) => a + b, 0) === 40, shown.join('+'))
  check('gap: giving it back deals the pages as they were', JSON.stringify(compose(U40, room, DEFAULT_DECK, {...L, hand: mid})) === JSON.stringify(before))
  const tiny = {...rest, lay: rest.lay.map((l) => (l.kind === 'set' ? {...l, R: {...l.R, h: 5}} : l))}
  check('gap: a region too short for a box a run is not taken over (never half a page)', takeOver(tiny, ORDER, null, 'six', all) === null)
}

// Gerstner: deals as Six, but a hand-made page snaps to every one of its layers (2 to 6 columns)
{
  const gp = compose(U, room, {...DEFAULT_DECK, lattice: 'gerstner'}, L).filter((p) => p.type === 'page')
  const six = compose(U, room, DEFAULT_DECK, L).filter((p) => p.type === 'page')
  check('gerstner deals the same pages as six', JSON.stringify(gp.map((p) => p.lay.map((l) => l.R))) === JSON.stringify(six.map((p) => p.lay.map((l) => l.R))))
  const hg = {after: null, boxes: [{block: id('words'), part: [0, 2], x: 0, y: 0, w: 13, h: 8}, {block: id('set'), part: [0, 8], x: 45, y: 0, w: 8, h: 8}]}
  const starts = new Set()
  for (const dx of [3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25]) { const m = moveHandBox(hg, ORDER, 0, dx, 0, 'gerstner'); if (m !== hg) starts.add(m.boxes[0].x) }
  const g = new Set(LAT.mobile.starts), sixS = new Set(LAT.six.starts)
  check('gerstner moves land on its own column starts, and some are not six\'s', starts.size > 0 && [...starts].every((x) => g.has(x)) && [...starts].some((x) => !sixS.has(x)), [...starts].join(','))
}

// Room: deals as Six, and a hand page snaps to the client room's tracks (16, 16 and 22 wide) as well as its six columns
{
  const rp = compose(U, room, {...DEFAULT_DECK, lattice: 'room'}, L).filter((p) => p.type === 'page')
  const six = compose(U, room, DEFAULT_DECK, L).filter((p) => p.type === 'page')
  check('room deals the same pages as six', JSON.stringify(rp.map((p) => p.lay.map((l) => l.R))) === JSON.stringify(six.map((p) => p.lay.map((l) => l.R))))
  const hr = {after: null, boxes: [{block: id('words'), part: [0, 2], x: 0, y: 0, w: 16, h: 8}, {block: id('set'), part: [0, 8], x: 42, y: 0, w: 16, h: 8}]}
  const seen = new Set()
  for (const dx of [10, 14, 17, 19, 22]) { const m = moveHandBox(hr, ORDER, 0, dx, 0, 'room'); if (m !== hr) seen.add(m.boxes[0].x) }
  check('room moves land on its track starts (0, 18), which six does not have', seen.has(18), [...seen].join(','))
}

done()
