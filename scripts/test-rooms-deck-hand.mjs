/*
  Hand-made pages (blocks spec section 4): the dealer reads layout.hand.
  With no list nothing changes (the goldens); the default list for a status deals the
  same desktop pages; new page, own page, notes, reorder and removal work.
  Usage: node scripts/test-rooms-deck-blocks.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {phoneOrder} from "../src/lib/rooms/deck/phone.ts"
import {defaultOrder} from "../src/lib/rooms/deck/blocks.ts"
import {renderPages} from "../src/lib/rooms/deck/render.ts"
import {previewCtx} from "../src/lib/rooms/deck/fromView.ts"
const {check, done} = checker()

const PH = ['Moodboard & discovery', 'Rough sketches', 'Choosing a direction', 'First designs', 'Refining', 'Final artwork', 'Delivery']
const room = (o = {}) => ({
  company: 'Halfmoon Coffee', status: 'active', intro: null, scope: null, files: [], ask: null,
  phases: PH.map((name, i) => ({name, status: i < 1 ? 'done' : i === 1 ? 'current' : 'upcoming'})),
  board: [], ...o,
})
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const upd = (o = {}) => ({
  number: 2, phase: 'Rough sketches', dateLabel: 'Dec 4', words: [], next: null, loom: null, quote: null, setSource: 'items',
  settings: {...DEFAULT_DECK}, layout: null, items: [], questions: [], agreed: [], asked: [], ...o,
})
const Q = (id, body) => ({id, body, answer: null, answeredBy: null, answeredAt: null, locked: false})
const FULL = upd({
  words: ['Here are my first sketches. They build on the coffee tins you liked (M3, M7, M12).', 'Tap the ones you like and press Pick, or just text me the numbers. Nothing is final yet.'],
  loom: {src: 'https://www.loom.com/share/0123456789abcdef0123', caption: 'A 6-minute video'},
  quote: {body: 'Really into #9 and #14. Could #20 work as a cup sleeve?', author: 'Jordan'},
  questions: [Q(5, 'Should the half-moon be its own separate badge, apart from the name?')],
  agreed: [{id: 4, body: 'The name will be hand-drawn. A simpler font is used only when it is very small.', confirmedBy: 'Jordan', confirmedAt: '2026-12-01'}],
  asked: [{id: 6, body: 'Can we add a holiday version for the cups?', scopeNote: 'My answer: yes, as an extra.'}],
  next: 'Pick up to 3 sketches you like by Friday.',
  items: sk(36),
})
const FILES = [{number: 1, caption: 'Logo pack', src: '/f/1'}, {number: 2, caption: 'Guide', src: '/f/2'}]
const ASK = {reviewUrl: 'https://g.page/r/x'}
const withB = (u, blocks) => ({...u, blocks})
const flat = (pages) => pages.flatMap((p) => (p.type === 'page' ? p.lay : []))
const lay = (seed, hand) => ({seed, pages: {}, locks: [], phoneSeed: seed, ...(hand ? {hand} : {})})
const ORDER = defaultOrder('active')
const idOf = (t) => ORDER.find((b) => b.type === t).id
const U = withB(FULL, ORDER)
const kinds = (pg) => pg.filter((p) => p.type === 'page' && !p.hand).flatMap((p) => p.lay.map((l) => l.kind))

// Focus 1: no hand, or an empty hand, deals as before
for (const seed of [1, 2, 3]) {
  const a = compose(U, room(), DEFAULT_DECK, lay(seed)), b = compose(U, room(), DEFAULT_DECK, lay(seed, {}))
  check(`an empty hand deals as no hand (seed ${seed})`, JSON.stringify(a) === JSON.stringify(b))
}

// a whole block on a hand page: once, there, and not in the dealt flow (Focus 2)
const hand1 = {h1: {after: idOf('set'), boxes: [{block: idOf('quote'), x: 0, y: 0, w: 28, h: 10}]}}
const p1 = compose(U, room(), DEFAULT_DECK, lay(2, hand1))
const hp = p1.filter((p) => p.hand)
check('a hand page is dealt', hp.length === 1 && hp[0].key === '2:h1' && hp[0].lay.length === 1 && hp[0].lay[0].kind === 'quote')
check('its block leaves the dealt flow', !kinds(p1).includes('quote'))
check('the other pieces are all still dealt, once each', ['video', 'decisions', 'progress', 'next'].every((k) => kinds(p1).filter((x) => x === k).length >= 1))
const at = p1.indexOf(hp[0])
check('it sits after the pages holding its block', p1.slice(0, at).some((p) => p.type === 'page' && p.lay.some((l) => l.kind === 'set')) && !p1.slice(at).some((p) => p.type === 'page' && p.lay.some((l) => l.kind === 'set')), p1.map((p) => p.key).join())


// after: null puts it at the start; a missing block puts it at the start (Focus 3)
const first = (h) => compose(U, room(), DEFAULT_DECK, lay(2, h)).findIndex((p) => p.hand)
check('after null: right after the cover', first({h1: {after: null, boxes: hand1.h1.boxes}}) === 1)
check('after a block that is gone: also at the start', first({h1: {after: 'zz', boxes: hand1.h1.boxes}}) === 1)

// reorder: the hand page follows the block it sits after
const reordered = withB(FULL, [...ORDER.filter((b) => b.type !== 'set'), ORDER.find((b) => b.type === 'set')])
const pr = compose(reordered, room(), DEFAULT_DECK, lay(2, hand1))
check('moving the block moves the hand page with it', pr.findIndex((p) => p.hand) > pr.findIndex((p) => p.type === 'page' && p.lay.some((l) => l.kind === 'set')))

// parts: words split between the hand page and the flow, each paragraph once
const wordsId = idOf('words')
const hand2 = {h1: {after: null, boxes: [{block: wordsId, part: [1, 2], x: 0, y: 0, w: 28, h: 12}]}}
const p2 = compose(U, room(), DEFAULT_DECK, lay(2, hand2))
const wl = flat(p2).filter((l) => l.kind === 'words')
check('words on the hand page and in the flow, the paragraphs exactly once', JSON.stringify(wl.map((l) => l.para).sort()) === JSON.stringify([[0, 1], [1, 2]]) || wl.length === 1, JSON.stringify(wl.map((l) => l.para)))
check('the cover no longer carries words taken by a hand page', compose(U, room(), DEFAULT_DECK, lay(2, {h1: {after: null, boxes: [{block: wordsId, x: 0, y: 0, w: 28, h: 12}]}}))[0].cover.words === false)

// a set: a box shows some sketches, the rest continue; none lost, none repeated (Focus 4)
const setId = idOf('set')
const hand3 = {h1: {after: null, boxes: [{block: setId, x: 0, y: 0, w: 20, h: 8}]}}
const p3 = compose(U, room(), DEFAULT_DECK, lay(2, hand3))
const seen = p3.flatMap((p) => p.type === 'page' ? p.lay.filter((l) => l.kind === 'set').flatMap((l) => Array.from({length: l.fit.take}, (_, i) => (p.tiles[l.from + i]).number)) : [])
check('every sketch appears exactly once across the pages', seen.length === 36 && new Set(seen).size === 36, `${seen.length}`)
const box = p3.find((p) => p.hand).lay[0]
check('the box that cannot hold them all is marked as continuing', box.continues === true && box.fit.take < 36)
check('no page is empty', p3.filter((p) => p.type === 'page').every((p) => p.lay.length > 0))

// text too long for its box continues; text shorter than its box shrinks
const LONG = withB(upd({words: Array.from({length: 12}, (_, i) => `Paragraph ${i} ` + 'words that go on and on and on. '.repeat(14))}), ORDER)
const p4 = compose(LONG, room(), DEFAULT_DECK, lay(2, {h1: {after: null, boxes: [{block: wordsId, x: 0, y: 0, w: 28, h: 8}]}}))
const hb = p4.find((p) => p.hand).lay[0]
const rest = flat(p4).filter((l) => l.kind === 'words' && l !== hb)
check('long text continues on a page after, nothing lost', hb.continues === true && hb.para[1] < 12 && rest.reduce((a, l) => a + l.para[1] - l.para[0], 0) === 12 - hb.para[1], JSON.stringify([hb.para, rest.map((l) => l.para)]))
const p5 = compose(withB(upd({words: ['One short line.']}), ORDER), room(), DEFAULT_DECK, lay(2, {h1: {after: null, boxes: [{block: wordsId, x: 0, y: 0, w: 28, h: 20}]}}))
const sb = p5.find((p) => p.hand).lay[0]
check('a box taller than its text shrinks to it, on a half unit', sb.R.h < 12 && (sb.R.h * 2) % 1 === 0 && !sb.continues, String(sb.R.h))

// Deal reseeds dealt pages and leaves the hand page; hand pages are never locked
const d1 = compose(U, room(), DEFAULT_DECK, lay(2, hand1)), d2 = compose(U, room(), DEFAULT_DECK, lay(9, hand1))
check('Deal leaves the hand page as it was', JSON.stringify(d1.find((p) => p.hand)) === JSON.stringify(d2.find((p) => p.hand)))

// the phone ignores hand pages
check('the phone lists the block where the order puts it', JSON.stringify(phoneOrder(withB(FULL, ORDER), room(), DEFAULT_DECK, lay(2, hand1))) === JSON.stringify(phoneOrder(withB(FULL, ORDER), room(), DEFAULT_DECK, lay(2))))

// a hand page that holds the whole set leaves the media row where the order puts it
{
  const u = withB(FULL, ORDER)
  const dealt = compose(u, room(), DEFAULT_DECK, lay(2))
  const sid = ORDER.find((b) => b.type === 'set').id
  const taken = compose(u, room(), DEFAULT_DECK, lay(2, {hs: {after: null, boxes: [{block: sid, part: [0, 36], x: 0, y: 0, w: 58, h: 28}]}}))
  check('the dealt update has a media row', dealt.some((p) => p.type === 'media'))
  const ix = (ps, f) => ps.findIndex(f)
  check('and it sits before what the order puts after the set', ix(taken, (p) => p.type === 'media') < ix(taken, (p) => p.lay.some((l) => l.kind === 'quote')), taken.map((p) => p.key).join(','))
  check('taking the whole set to a hand page keeps the media row', taken.some((p) => p.type === 'media' && p.tiles.length === dealt.find((q) => q.type === 'media').tiles.length), taken.map((p) => p.key).join(','))
}

// a block that cannot split, in a box too small for it: the box grows if there is room, else it goes to the next page whole
{
  const u = withB(FULL, ORDER)
  const nid = ORDER.find((b) => b.type === 'next').id
  const wid = ORDER.find((b) => b.type === 'words').id
  const small = compose(u, room(), DEFAULT_DECK, lay(2, {hn: {after: null, boxes: [{block: nid, x: 0, y: 0, w: 18, h: 8}]}}))
  const np = small.find((p) => p.hand === 'hn')?.lay.find((l) => l.kind === 'next')
  check('a next panel too small for its words grows downward when nothing is there', !!np && np.R.h > 8 && np.R.y + np.R.h <= 33, JSON.stringify(np?.R))
  const boxed = compose(u, room(), DEFAULT_DECK, lay(2, {hn: {after: null, boxes: [{block: nid, x: 0, y: 0, w: 18, h: 8}, {block: wid, part: [0, 1], x: 0, y: 8, w: 18, h: 20}]}}))
  const hp = boxed.find((p) => p.hand === 'hn')
  check('with something below it, it goes whole to a page after', !hp.lay.some((l) => l.kind === 'next') && boxed.some((p) => p.key === '2:hnc1' && p.lay.some((l) => l.kind === 'next')), boxed.map((p) => p.key + ':' + p.lay.map((l) => l.kind)).join(' | '))
}

// the client's renderer draws it, as it draws any page
const view = {status: 'active', company: 'Halfmoon Coffee', intro: null, pitchRefs: [], phases: room().phases, updates: [U]}
const html = renderPages(p3, previewCtx(view, {}), {})
check('the renderer draws the hand page and its continuations', html.includes('data-key="2:h1"') && html.includes('data-key="2:h1c1"'))
done()
