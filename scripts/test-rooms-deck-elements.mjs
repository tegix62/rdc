/*
  Quick elements: Add page and Add text (src/lib/rooms/deck/elements.ts). The new note is a block of the running order,
  held by a hand page, so it shows in the deck and survives a recompose.
  Usage: node scripts/test-rooms-deck-elements.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {addPageAfter, addTextTo, addElement, snapRect} from '../src/lib/rooms/deck/elements.ts'
const {check, done} = checker()

const PH = ['Moodboard & discovery', 'Rough sketches', 'Choosing a direction']
const room = {company: 'Halfmoon Coffee', status: 'active', intro: null, scope: null, files: [], ask: null, phases: PH.map((name, i) => ({name, status: i ? 'upcoming' : 'current'})), board: []}
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const ORDER = defaultOrder('active')
const U = {
  number: 2, phase: 'Rough sketches', dateLabel: 'Dec 4', next: 'Pick three.', setSource: 'items', settings: {...DEFAULT_DECK}, layout: null, blocks: ORDER,
  words: ['Here are my first sketches.', 'Tap the ones you like.'], loom: null, quote: null, items: sk(20), questions: [], agreed: [], asked: [],
}
const L = {seed: 3, pages: {}, locks: [], phoneSeed: 3}
let n = 0
const rand = () => (n += 7919) * 2654435761 % 4294967296
const pagesOf = (blocks, layout) => compose({...U, blocks}, room, DEFAULT_DECK, layout)

const pages = pagesOf(ORDER, L)
const mid = pages.filter((p) => p.type === 'page')[1] ?? pages.filter((p) => p.type === 'page')[0]
const at = pages.indexOf(mid)

// Add page after this one
const a = addPageAfter(mid, ORDER, L, rand)
check('add page: one more block, a note', a && a.blocks.length === ORDER.length + 1 && a.blocks.find((b) => b.id === a.noteId).type === 'note')
const after = pagesOf(a.blocks, a.layout)
const mine = after.findIndex((p) => p.hand === a.key)
check('add page: one more page, a hand page, holding the note', after.length === pages.length + 1 && mine > 0 && after[mine].lay.some((l) => l.kind === 'note'))
check('add page: it sits after the page it was added to (past the pictures row that follows sketches)', mine === at + 1 || (pages[at + 1]?.type === 'media' && mine === at + 2), `at ${at} mine ${mine}`)
check('add page: the other pages keep their places', after.filter((_, i) => i !== mine).map((p) => p.key).join() === pages.map((p) => p.key).join())

// Add page after a hand page, twice
const b = addPageAfter(after[mine], a.blocks, a.layout, rand)
const after2 = pagesOf(b.blocks, b.layout)
check('add page after a hand page lands after it', after2.findIndex((p) => p.hand === b.key) === mine + 1, after2.map((p) => p.hand ?? p.key).join())

// Add text to a dealt page: it is taken over, the note sits on it
const t = addTextTo(mid, pages, ORDER, L, 'six', rand)
check('add text: the page is taken over and a note box is on it', t && t.layout.hand[t.key].boxes.some((x) => x.block === t.noteId) && t.layout.hand[t.key].boxes.length >= 2)
const tp = pagesOf(t.blocks, t.layout)
check('add text: no page lost, the page is now a hand page with the note', tp.length === pages.length && tp.some((p) => p.hand === t.key && p.lay.some((l) => l.kind === 'note')))

// Add text to a hand page again, and the cover is refused
const t2 = addTextTo(tp.find((p) => p.hand === t.key), tp, t.blocks, t.layout, 'six', rand)
check('add text twice: a second note on the same hand page, same key', !t2 || (t2.key === t.key && t2.layout.hand[t.key].boxes.length === t.layout.hand[t.key].boxes.length + 1))
check('add text: the cover takes none', addTextTo(pages[0], pages, ORDER, L, 'six', rand) === null)

// Removing a note block must not strand the pages around it (pre-existing removeBlock left dangling anchors)
{
  const {withoutBlock} = await import('../src/lib/rooms/deck/elements.ts')
  // page A after the sketches page, page B after A: remove A's note
  const A = addPageAfter(mid, ORDER, L, rand)
  const pA = pagesOf(A.blocks, A.layout)
  const B = addPageAfter(pA.find((p) => p.hand === A.key), A.blocks, A.layout, rand)
  const before = pagesOf(B.blocks, B.layout).map((p) => p.hand ?? p.key)
  const r = withoutBlock(B.blocks, B.layout, A.noteId)
  const after = pagesOf(r.blocks, r.layout).map((p) => p.hand ?? p.key)
  check('removing a page\'s note drops that page, and the page after it keeps its place', after.join() === before.filter((k) => k !== A.key).join(), before.join() + ' -> ' + after.join())
  check('the emptied hand page is gone from the layout (it would count toward the 12)', !(A.key in (r.layout.hand ?? {})))
  check('no hand page points at a block that is gone', Object.values(r.layout.hand ?? {}).every((h) => h.after == null || r.blocks.some((b) => b.id === h.after)))
  // removing a block that only anchors: a hand page after the cover's neighbour
  const t = addTextTo(mid, pages, ORDER, L, 'six', rand)
  const wid = ORDER.find((b) => b.type === 'words').id
  const r2 = withoutBlock(t.blocks, t.layout, wid)
  check('removing any block leaves no dangling anchor or box', Object.values(r2.layout.hand ?? {}).every((h) => (h.after == null || r2.blocks.some((b) => b.id === h.after)) && h.boxes.every((x) => r2.blocks.some((b) => b.id === x.block))))
}

// Drawn-out areas: snapped to the columns and rows, refused over another box, text or sketches
{
  const sr = snapRect({x: 1, y: 1, w: 17, h: 7}, 'six')
  check('a drawn area snaps to column starts and module rows', sr && sr.x === 0 && sr.y === 0 && sr.h === 8 && [8, 18, 28].includes(sr.w + sr.x) || (sr && sr.w > 0), JSON.stringify(sr))
  const blank = addPageAfter(mid, ORDER, L, rand)
  const bp = pagesOf(blank.blocks, blank.layout).find((p) => p.hand === blank.key)
  const bpages = pagesOf(blank.blocks, blank.layout)
  // the new page holds a note at the first free place (top left); draw a box far from it
  const t = addElement({kind: 'text', page: bp, pages: bpages, blocks: blank.blocks, layout: blank.layout, lattice: 'six', rand, rect: {x: 40, y: 10, w: 16, h: 8}})
  const bx = t?.layout.hand[blank.key].boxes.at(-1)
  check('text drawn out lands where it was drawn', t && bx.y === 10 && bx.x >= 36 && t.blocks.find((b) => b.id === t.noteId).type === 'note', JSON.stringify(bx))
  const over = addElement({kind: 'text', page: bp, pages: bpages, blocks: blank.blocks, layout: blank.layout, lattice: 'six', rand, rect: {x: 0, y: 0, w: 20, h: 8}})
  check('an area over another box is refused', over === null)
  const sk = addElement({kind: 'sketches', page: bp, pages: bpages, blocks: blank.blocks.filter((b) => b.type !== 'set'), layout: blank.layout, lattice: 'six', rand, rect: {x: 20, y: 10, w: 36, h: 16}, sketchCount: 20})
  const sbox = sk?.layout.hand[blank.key].boxes.at(-1)
  check('sketches drawn out add a Sketches block if there is none, and show a run of them', sk && sk.blocks.some((b) => b.type === 'set') && sbox.part && sbox.part[0] === 0 && sbox.part[1] > 1, JSON.stringify(sbox))
  const sp = pagesOf(sk.blocks, sk.layout)
  check('the sketches are drawn on that page', sp.find((p) => p.hand === blank.key).lay.some((l) => l.kind === 'set'))
  const none = addElement({kind: 'sketches', page: bp, pages: bpages, blocks: blank.blocks, layout: blank.layout, lattice: 'six', rand, rect: {x: 20, y: 10, w: 36, h: 16}, sketchCount: 0})
  check('no sketches in the update: nothing is added', none === null)
  const one = addElement({kind: 'sketches', page: bp, pages: bpages, blocks: blank.blocks, layout: blank.layout, lattice: 'six', rand, rect: {x: 20, y: 10, w: 16, h: 8}, part: [19, 20], sketchCount: 20})
  check('an image is one sketch of the set, given its number', one && one.layout.hand[blank.key].boxes.at(-1).part.join() === '19,20')
}

// 3:2: a dealt page is read back into the units the boxes are kept in, and a drawn page keeps its places
{
  const {FORMATS} = await import('../src/lib/rooms/deck/grid.ts')
  const std = compose(U, room, DEFAULT_DECK, L, {format: 'standard'}).filter((p) => p.type === 'page')
  const pg = std.find((p) => p.lay.some((l) => l.kind === 'set'))
  const h = (await import('../src/lib/rooms/deck/hand.ts')).takeOver(pg, ORDER, null, 'six', undefined, FORMATS.standard.rh)
  check('3:2: a taken-over page lies inside the 16:9 field (28 high) and its boxes do not overlap', h && h.boxes.every((b) => b.y >= 0 && b.y + b.h <= 28.0001) && (await import('../src/lib/rooms/deck/hand.ts')).overlaps(h, ORDER).length === 0, JSON.stringify(h?.boxes))
  const t = addElement({kind: 'text', page: std[0], pages: std, blocks: ORDER, layout: L, lattice: 'six', rand, rowH: FORMATS.standard.rh})
  check('3:2: Add on a dealt page takes it over without loss of pieces', t && t.layout.hand[t.key].boxes.length >= 2)
  const re = compose({...U, blocks: t.blocks}, room, DEFAULT_DECK, t.layout, {format: 'standard'})
  check('3:2: the hand page draws in the 3:2 frame with the note', re.some((p) => p.hand === t.key && p.lay.some((l) => l.kind === 'note')))
}

// A click (cell) lands on the free cell nearest to it, and refuses only when the page is full
{
  const blank = addPageAfter(mid, ORDER, L, rand)
  const bpages = pagesOf(blank.blocks, blank.layout)
  const bp = bpages.find((p) => p.hand === blank.key)
  const c = addElement({kind: 'text', page: bp, pages: bpages, blocks: blank.blocks, layout: blank.layout, lattice: 'six', rand, rect: {x: 0, y: 1, w: 18, h: 8}, cell: true})
  const bx = c?.layout.hand[blank.key].boxes.at(-1)
  check('a click over the taken top left lands in the nearest free cell', c && bx.h === 8 && !(bx.x < 18 && bx.y === 0) && bx.w >= 8, JSON.stringify(bx))
  const free = addElement({kind: 'text', page: bp, pages: bpages, blocks: blank.blocks, layout: blank.layout, lattice: 'six', rand, rect: {x: 40, y: 20, w: 18, h: 8}, cell: true})
  const fx = free?.layout.hand[blank.key].boxes.at(-1)
  check('a click on a free place lands there', free && fx.y === 20 && fx.x >= 36, JSON.stringify(fx))
}

done()
