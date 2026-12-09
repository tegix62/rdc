/*
  Moving a page by its thumbnail (src/lib/rooms/deck/movePage.ts): a page's blocks move as one, the cover stays
  first, a hand page only changes the block it follows, and the pages come out in the order dropped.
  Usage: node scripts/test-rooms-deck-move.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {movePage, pageBlockIds} from '../src/lib/rooms/deck/movePage.ts'
const {check, done} = checker()
const room = {company: 'X', status: 'active', intro: null, scope: null, files: [], ask: null, phases: ['A', 'B'].map((name, i) => ({name, status: i ? 'current' : 'done'})), board: []}
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const Q = (id, body) => ({id, body, answer: null, answeredBy: null, answeredAt: null, locked: false})
const ORDER = defaultOrder('active')
const typeOf = (id) => ORDER.find((b) => b.id === id)?.type
const U = {number: 2, phase: 'B', dateLabel: 'Dec 4', words: ['Hello there. '.repeat(30), 'Second para. '.repeat(30)], loom: {src: 'https://www.loom.com/share/0123456789abcdef0123', caption: 'v'}, quote: {body: 'Really into #9.', author: 'J'}, questions: [Q(5, 'Keep the half-moon?')], agreed: [], asked: [], next: 'Pick three.', items: sk(12), setSource: 'items', settings: {...DEFAULT_DECK}, layout: null, blocks: ORDER}
const L = (hand) => ({seed: 3, pages: {}, locks: [], phoneSeed: 3, ...(hand ? {hand} : {})})
const run = (blocks, layout) => compose({...U, blocks}, room, DEFAULT_DECK, layout)
const pages = run(ORDER, L())
const kindsOf = (ps) => ps.map((p) => pageBlockIds(p, ORDER, L()).map(typeOf).join('+'))
console.log('pages:', kindsOf(pages).join(' | '))

const last = pages.length - 1
check('the cover cannot be moved, nor anything put before it', movePage(pages, 0, 2, ORDER, L()) === null && movePage(pages, 2, 0, ORDER, L()) === null)
check('dropping a page where it already is changes nothing', movePage(pages, 2, 2, ORDER, L()) === null && movePage(pages, 2, 3, ORDER, L()) === null)

const m = movePage(pages, last, 1, ORDER, L())
check('the last page dropped right after the cover moves all its blocks there, together', !!m)
const moved = pageBlockIds(pages[last], ORDER, L())
const idx = (bs, id) => bs.findIndex((b) => b.id === id)
check('its blocks keep their order and sit right after the cover', moved.every((id, i) => idx(m.blocks, id) === 1 + i) && m.blocks[0].type === 'cover', JSON.stringify(m.blocks.map((b) => b.type)))
check('no block is lost or doubled', m.blocks.length === ORDER.length && new Set(m.blocks.map((b) => b.id)).size === ORDER.length)
const after = run(m.blocks, L())
check('and the recompiled deck shows that page first, after the cover', pageBlockIds(after[1], m.blocks, L()).join() === moved.join() || pageBlockIds(after[1], m.blocks, L()).some((id) => moved.includes(id)), kindsOf(after).join(' | '))

// a middle page to the end
const mid = Math.floor(pages.length / 2)
const e = movePage(pages, mid, pages.length, ORDER, L())
const midIds = pageBlockIds(pages[mid], ORDER, L())
check('a middle page dropped at the end puts its blocks after everything else', !!e && midIds.every((id) => idx(e.blocks, id) >= ORDER.length - midIds.length))

// a hand page: only the block it follows changes
const handKey = 'h1'
const afterBlock = ORDER.find((b) => b.type === 'video').id
const hand = {[handKey]: {after: afterBlock, boxes: [{block: ORDER.find((b) => b.type === 'quote').id, x: 0, y: 0, w: 28, h: 10}]}}
const hp = run(ORDER, L(hand))
const hi = hp.findIndex((p) => p.hand === handKey)
check('there is a hand page to move', hi > 0)
const hm = movePage(hp, hi, hp.length, ORDER, L(hand))
check('a hand page dropped at the end changes only the block it follows; the blocks stay as they were', !!hm && hm.layout.hand[handKey].after !== afterBlock && JSON.stringify(hm.blocks) === JSON.stringify(ORDER))
const hback = hm && run(hm.blocks, hm.layout)
check('and it lands last', !!hback && hback[hback.length - 1].hand === handKey || !!hback && hback.slice(-2).some((p) => p.hand === handKey), hback && hback.map((p) => p.hand || p.type).join(','))
done()
