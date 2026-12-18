/*
  Quick elements: Add page and Add text (src/lib/rooms/deck/elements.ts). The new note is a block of the running order,
  held by a hand page, so it shows in the deck and survives a recompose.
  Usage: node scripts/test-rooms-deck-elements.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {addPageAfter, addTextTo} from '../src/lib/rooms/deck/elements.ts'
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

done()
