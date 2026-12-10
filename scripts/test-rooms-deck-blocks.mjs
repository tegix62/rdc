/*
  The dealer and the phone order follow a block list (spec 2026-12-08 blocks, section 3).
  With no list nothing changes (the goldens); the default list for a status deals the
  same desktop pages; new page, own page, notes, reorder and removal work.
  Usage: node scripts/test-rooms-deck-blocks.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {phoneOrder} from '../src/lib/rooms/deck/phone.ts'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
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
const L = (seed) => ({seed, pages: {}, locks: [], phoneSeed: seed})
const withB = (u, blocks) => ({...u, blocks})
const kinds = (pages) => pages.map((p) => (p.type === 'page' ? p.lay.map((l) => l.kind).join('+') : p.type)).join('|')
const flat = (pages) => pages.flatMap((p) => (p.type === 'page' ? p.lay : []))

// 1. default list == no list, desktop (closed rooms; the active default puts questions first since 2026-12-09, checked below)
let same = 0, total = 0, firstBad = ''
for (const status of ['closed']) for (const lattice of ['six', 'rail']) for (const s of [1, 2, 3, 5, 8, 12]) for (const v of ['full', 'bare', 'novideo', 'noquote', 'files', 'ask']) {
  let u = FULL
  const r = room({status})
  if (v === 'bare') u = upd({items: sk(12), words: ['Short note.']})
  if (v === 'novideo') u = {...FULL, loom: null}
  if (v === 'noquote') u = {...FULL, quote: null}
  const rr = v === 'files' ? room({status, files: FILES}) : v === 'ask' ? room({status, ask: ASK, files: FILES}) : r
  const st = {...DEFAULT_DECK, lattice}
  const a = JSON.stringify(compose(u, rr, st, L(s)))
  const b = JSON.stringify(compose(withB(u, defaultOrder(status)), rr, st, L(s)))
  total++
  if (a === b) same++
  else if (!firstBad) firstBad = `${status} ${lattice} seed ${s} ${v}: ${kinds(compose(u, rr, st, L(s)))} VS ${kinds(compose(withB(u, defaultOrder(status)), rr, st, L(s)))}`
}
check('default list deals the same pages as no list', same === total, `${same}/${total}, first differing: ${firstBad}`)

// 2. null stays null: blocks: null is the legacy path
check('blocks: null is the legacy path', JSON.stringify(compose(withB(FULL, null), room(), DEFAULT_DECK, L(3))) === JSON.stringify(compose(FULL, room(), DEFAULT_DECK, L(3))))

// 3. phone: default list gives the legacy variants and blocks (media and progress/next positions are the list's now)
const norm = (bs) => bs.filter((b) => b.kind !== 'media').map((b) => b.kind).map((k) => (k === 'progress' ? 'pn' : k === 'next' ? 'pn' : k)).join()
let phoneOk = true, phoneBad = ''
for (const status of ['closed']) for (const s of [1, 2, 3, 4, 5, 6, 7, 8]) {
  const rr = room({status, files: FILES, ask: ASK})
  const a = phoneOrder(FULL, rr, DEFAULT_DECK, L(s)), b = phoneOrder(withB(FULL, defaultOrder(status)), rr, DEFAULT_DECK, L(s))
  const va = Object.fromEntries(a.map((x) => [x.kind, x.variant])), vb = Object.fromEntries(b.map((x) => [x.kind, x.variant]))
  if (norm(a) !== norm(b) || ['cover', 'video', 'set', 'media'].some((k) => va[k] !== vb[k])) { phoneOk = false; phoneBad ||= `${status} seed ${s}: ${norm(a)} vs ${norm(b)}` }
}
check('phone with the default list keeps the legacy blocks and variants', phoneOk, phoneBad)
{
  // the active default: questions right after the cover, desktop and phone (spec 2026-12-09, "For you")
  const pages = compose(withB(FULL, defaultOrder('active')), room(), DEFAULT_DECK, L(1))
  const firstDec = pages.findIndex((p) => p.type === 'page' && p.lay.some((l) => l.kind === 'decisions'))
  const firstVid = pages.findIndex((p) => p.type === 'page' && p.lay.some((l) => l.kind === 'video'))
  const onPage = firstDec === firstVid ? pages[firstDec].lay.map((l) => l.kind) : []
  check('active default deals the questions before the video', firstDec >= 0 && (firstDec < firstVid || onPage.indexOf('decisions') < onPage.indexOf('video')), kinds(pages))
  const ph = phoneOrder(withB(FULL, defaultOrder('active')), room(), DEFAULT_DECK, L(1)).map((b) => b.kind)
  check('phone: questions right after the cover', ph[1] === 'questions', ph.join())
}
const pb = phoneOrder(withB(FULL, defaultOrder('active')), room(), DEFAULT_DECK, L(3))
check('phone: no media row repeating the set, progress before next', !pb.some((b) => b.kind === 'media') && pb.findIndex((b) => b.kind === 'progress') < pb.findIndex((b) => b.kind === 'next'))

check('phone: where-we-are only on the newest update', phoneOrder(withB(FULL, defaultOrder('active')), room(), DEFAULT_DECK, L(3), {last: false}).every((b) => b.kind !== 'progress') && pb.some((b) => b.kind === 'progress'))

// 4. reorder: next before everything else but the cover
const NEXTFIRST = [{id: 'a', type: 'cover'}, {id: 'b', type: 'next'}, {id: 'c', type: 'words'}, {id: 'd', type: 'set'}]
const nf = compose(withB(FULL, NEXTFIRST), room(), DEFAULT_DECK, L(2))
const firstOf = (pages, k) => pages.findIndex((p) => p.type === 'page' && p.lay.some((l) => l.kind === k))
check('next dealt before the set when listed first', firstOf(nf, 'next') >= 0 && firstOf(nf, 'next') <= firstOf(nf, 'set') && firstOf(nf, 'set') >= 0)
check('blocks not listed are not dealt (no video, quote, questions)', !flat(nf).some((l) => ['video', 'quote', 'decisions', 'progress'].includes(l.kind)))

// 5. new page and own page
const NP = [{id: 'a', type: 'cover'}, {id: 'b', type: 'words'}, {id: 'c', type: 'newpage'}, {id: 'd', type: 'video'}, {id: 'e', type: 'quote'}]
for (const s of [1, 2, 3, 4, 5, 6]) {
  const pg = compose(withB(FULL, NP), room(), DEFAULT_DECK, L(s)).filter((p) => p.type === 'page')
  check(`new page: words and video never share a page (seed ${s})`, pg.every((p) => !(p.lay.some((l) => l.kind === 'words') && p.lay.some((l) => l.kind === 'video'))))
}
const OWN = defaultOrder('active').map((b) => (b.type === 'video' ? {...b, own: true} : b))
for (const s of [1, 2, 3, 4, 5, 6]) {
  const pg = compose(withB(FULL, OWN), room(), DEFAULT_DECK, L(s)).filter((p) => p.type === 'page')
  const vp = pg.find((p) => p.lay.some((l) => l.kind === 'video'))
  check(`own page: the video is alone on its page (seed ${s})`, vp && vp.lay.length === 1)
}

// 6. notes
const NOTES = [{id: 'a', type: 'cover'}, {id: 'n1', type: 'note', heading: 'First note', text: 'Alpha words here.\n\nSecond paragraph.'}, {id: 'n2', type: 'note', heading: 'Second note', text: 'Beta words.'}, {id: 'd', type: 'set'}]
const np = compose(withB(FULL, NOTES), room(), DEFAULT_DECK, L(2))
const notes = flat(np).filter((l) => l.kind === 'note')
check('two notes, once each, in order', notes.length === 2 && notes[0].block === 'n1' && notes[1].block === 'n2')
const BIG = [{id: 'a', type: 'cover'}, {id: 'n1', type: 'note', heading: 'Long', text: Array.from({length: 40}, (_, i) => `Paragraph ${i + 1} ` + 'word '.repeat(60)).join('\n\n').slice(0, 2000)}]
const big = compose(withB(upd({items: []}), BIG), room(), DEFAULT_DECK, L(2))
const bigNotes = flat(big).filter((l) => l.kind === 'note')
check('a long note continues on further pieces and covers all its paragraphs', bigNotes.length >= 1 && bigNotes.every((l, i) => !i || l.para[0] === bigNotes[i - 1].para[1]))
check('an empty note adds nothing', !flat(compose(withB(FULL, [{id: 'a', type: 'cover'}, {id: 'n', type: 'note'}]), room(), DEFAULT_DECK, L(2))).some((l) => l.kind === 'note'))

// 7. removing the questions block: questions are not shown; asked and agreed still are
const NOQ = defaultOrder('active').filter((b) => b.type !== 'questions')
const nq = flat(compose(withB(FULL, NOQ), room(), DEFAULT_DECK, L(2))).filter((l) => l.kind === 'decisions')
check('no decisions piece carries the questions group', nq.length >= 1 && nq.every((l) => !l.groups?.includes('questions')))
check('asked and agreed still show', nq.some((l) => l.groups?.includes('asked')) && nq.some((l) => l.groups?.includes('agreed')))
const pnq = phoneOrder(withB(FULL, NOQ), room(), DEFAULT_DECK, L(2)).map((b) => b.kind)
check('phone: no questions block either', !pnq.includes('questions') && pnq.includes('asked') && pnq.includes('agreed'))

// 8. empty content adds nothing
const emptyFiles = compose(withB(FULL, defaultOrder('active')), room({files: []}), DEFAULT_DECK, L(2))
check('an empty files block adds nothing', !flat(emptyFiles).some((l) => l.kind === 'files'))
check('no empty page', compose(withB(FULL, defaultOrder('active')), room(), DEFAULT_DECK, L(2)).filter((p) => p.type === 'page').every((p) => p.lay.length > 0))

// 9. media row only when its block is listed
const noMedia = compose(withB(FULL, defaultOrder('active').filter((b) => b.type !== 'media')), room(), DEFAULT_DECK, L(2))
check('no media block, no media row', !noMedia.some((p) => p.type === 'media'))
check('media block listed, media row dealt', compose(withB(FULL, defaultOrder('active')), room(), DEFAULT_DECK, L(2)).some((p) => p.type === 'media'))

// 10. no words block: the words do not ride on the cover either
const noWords = compose(withB(upd({words: ['Short note.']}), [{id: 'a', type: 'cover'}]), room(), DEFAULT_DECK, L(2))
check('cover carries no words when there is no words block', noWords[0].cover.words === false)

// 11. final review: where the words sit in the order matters, and a heading-only note shows the same everywhere
const SHORT = upd({words: ['Here are my first sketches.'], items: sk(6), next: 'Pick three.'})
const moved = [{id: 'a', type: 'cover'}, {id: 'b', type: 'set'}, {id: 'c', type: 'next'}, {id: 'd', type: 'newpage'}, {id: 'e', type: 'words'}]
for (const seed of [1, 2, 3]) {
  const pg = compose(withB(SHORT, moved), room(), DEFAULT_DECK, L(seed))
  check(`words listed last are dealt last, not on the cover (seed ${seed})`, pg[0].cover.words === false && flat(pg).map((l) => l.kind).at(-1) === 'words', flat(pg).map((l) => l.kind).join())
}
const phoneKinds = phoneOrder(withB(SHORT, moved), room(), DEFAULT_DECK, L(2)).map((b) => b.kind)
check('the phone lists the words where the order puts them', phoneKinds.indexOf('words') > phoneKinds.indexOf('next'), phoneKinds.join())
const headOnly = withB(upd({}), [{id: 'a', type: 'cover'}, {id: 'b', type: 'note', heading: 'Thank you!'}])
check('a note with a heading and no text is left out on desktop and phone alike', !flat(compose(headOnly, room(), DEFAULT_DECK, L(2))).some((l) => l.kind === 'note') && !phoneOrder(headOnly, room(), DEFAULT_DECK, L(2)).some((b) => b.kind === 'note'))
done()
