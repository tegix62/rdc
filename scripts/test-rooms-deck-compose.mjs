/*
  src/lib/rooms/deck/ - the dealer: desktop pages, the phone order and the
  cluster packer. Pure and seeded: what Chris previews is what the client sees.
  Usage: node scripts/test-rooms-deck-compose.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose, composeRoom, tilesFor, wordParts} from '../src/lib/rooms/deck/compose.ts'
import {phoneOrder, phoneSetColumns, chunk15} from '../src/lib/rooms/deck/phone.ts'
import {cluster} from '../src/lib/rooms/deck/cluster.ts'
import {deckLattice} from '../src/lib/rooms/deck/grid.ts'
import {gatherFit} from '../src/lib/rooms/deck/gatherSet.ts'
import {LATTICES as SHARED, trackLayer} from '../src/lib/layout/lattices.ts'
const {check, done} = checker()

const PH = ['Moodboard & discovery', 'Rough sketches', 'Choosing a direction', 'First designs', 'Refining', 'Final artwork', 'Delivery']
const room = (o = {}) => ({
  company: 'Halfmoon Coffee', status: 'active', intro: null, scope: null, files: [], ask: null,
  phases: PH.map((name, i) => ({name, status: i < 1 ? 'done' : i === 1 ? 'current' : 'upcoming'})),
  board: Array.from({length: 12}, (_, i) => ({number: i + 1, title: null, anchor: [3, 7, 12].includes(i + 1), src: `/a/${i + 1}`})),
  ...o,
})
const R0 = room()
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const upd = (o = {}) => ({
  number: 2, phase: 'Rough sketches', dateLabel: 'Dec 4', words: [], next: null, loom: null, quote: null, setSource: 'items',
  settings: {...DEFAULT_DECK}, layout: null, items: [], questions: [], agreed: [], asked: [], ...o,
})
const FULL = upd({
  words: ['Here are my first sketches. They build on the coffee tins you liked (M3, M7, M12).', 'Tap the ones you like and press Pick, or just text me the numbers. Nothing is final yet.'],
  loom: {src: 'https://www.loom.com/share/0123456789abcdef0123', caption: 'A 6-minute video of me walking you through them'},
  quote: {body: 'Really into #9 and #14. Could #20 work as a cup sleeve?', author: 'Jordan'},
  questions: [{id: 5, body: 'Should the half-moon be its own separate badge, apart from the name?', answer: null, answeredBy: null, answeredAt: null, locked: false}],
  agreed: [{id: 4, body: 'The name will be hand-drawn. A simpler font is used only when it is very small.', confirmedBy: 'Jordan', confirmedAt: '2026-12-01'}],
  asked: [{id: 6, body: 'Can we add a holiday version for the cups?', scopeNote: 'My answer: yes, as an extra. It costs $450 and adds 4 days.'}],
  next: 'Pick up to 3 sketches you like by Friday. The week after, I will develop 3 of them further.',
  items: sk(36),
})
const S = {...DEFAULT_DECK}
const L = (seed, pages = {}) => ({seed, pages, locks: [], phoneSeed: seed})
const kinds = (pages) => pages.map((p) => (p.type === 'page' ? p.lay.map((l) => l.kind).join('+') : p.type)).join('|')

// --- determinism and seeds ---------------------------------------------------
check('same input, same pages', JSON.stringify(compose(FULL, R0, S, null)) === JSON.stringify(compose(FULL, R0, S, null)))
const p1 = compose(FULL, R0, S, null)
const key = p1.find((p) => p.type === 'page').key
check('a stored page seed is used', compose(FULL, R0, S, L(1, {[key]: 42})).find((p) => p.key === key)?.seed === 42)
check('a different room seed deals differently', JSON.stringify(compose(FULL, R0, S, L(1))) !== JSON.stringify(compose(FULL, R0, S, L(2))))
const answered = {...FULL, questions: FULL.questions.map((q) => ({...q, answer: 'yes', answeredBy: 'Jordan', answeredAt: 'x'}))}
check('answers never move a page', JSON.stringify(compose(FULL, R0, S, null)) === JSON.stringify(compose(answered, R0, S, null)))

// --- geometry, many deals ----------------------------------------------------
const deals = []
for (const n of [3, 20, 36, 100]) for (const lattice of ['six', 'rail']) for (const inside of ['dealt', 'grid', 'cluster']) for (let s = 1; s <= 12; s++) {
  const u = {...FULL, items: sk(n)}
  deals.push({u, pages: compose(u, R0, {...S, lattice, inside}, L(s))})
}
const allPages = deals.flatMap((d) => d.pages.filter((p) => p.type === 'page'))
const overlap = (a, b) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6
check('no two pieces overlap', allPages.every((p) => p.lay.every((a, i) => p.lay.every((b, j) => i >= j || !overlap(a.R, b.R)))))
check('every piece inside the field', allPages.every((p) => p.lay.every(({R}) => R.x >= 2 && R.x + R.w <= 60 + 1e-6 && R.y >= 5 && R.y + R.h <= 33 + 1e-6)))
const dealt = (pages) => pages.flatMap((p) => (p.type === 'page' ? p.lay.filter((l) => l.kind === 'set').flatMap((l) => p.tiles.slice(l.from, l.from + l.fit.take).map((t) => t.label)) : []))
check('each sketch dealt exactly once, in order', deals.every(({u, pages}) => dealt(pages).join() === u.items.map((i) => String(i.number)).join()))
const ends = deals.flatMap(({u, pages}) => pages.flatMap((p) => (p.type === 'page' ? p.lay.filter((l) => l.kind === 'set' && l.from + l.fit.take === u.items.length) : [])))
check('where a set ends it is not sparse (grid 55%, cluster 45%, or 4 or fewer)', ends.every((l) => l.fit.take <= 4 || l.fit.take / l.fit.cap >= (l.fit.mode === 'grid' ? 0.55 : 0.45)), ends.filter((l) => !(l.fit.take <= 4 || l.fit.take / l.fit.cap >= (l.fit.mode === 'grid' ? 0.55 : 0.45))).map((l) => `${l.fit.mode} ${l.fit.take}/${l.fit.cap}`).slice(0, 5).join(', '))
const AFTER = new Set(['quote', 'decisions', 'progress', 'next'])
check('nothing after the set shares a page it spills from', deals.every(({u, pages}) => pages.every((p) => {
  if (p.type !== 'page') return true
  const s = p.lay.find((l) => l.kind === 'set')
  return !s || s.from + s.fit.take === u.items.length || !p.lay.some((l) => AFTER.has(l.kind))
})))
check('a text piece fits its region', allPages.every((p) => p.lay.every((l) => l.fit.h == null || l.fit.h <= l.R.h + 1e-6)))
check('media page follows the set when the media row is on', deals.every(({pages}) => pages.filter((p) => p.type === 'media').length === 1))
check('no media page when the row is off', !compose(FULL, R0, {...S, media: 0}, null).some((p) => p.type === 'media'))
check('cover first, keys unique', deals.every(({pages}) => pages[0].type === 'cover' && new Set(pages.map((p) => p.key)).size === pages.length))

// --- input classes -------------------------------------------------------------
check('missing width/height -> ratio 1', tilesFor(upd({items: [{number: 1, kind: 'sketch', caption: null, src: '/f/1', width: null, height: null}]}), R0)[0].ratio === 1)
check('text and loom items are not tiles', tilesFor(upd({items: [...sk(2), {number: 9, kind: 'text', caption: 'x', src: null, width: null, height: null}]}), R0).length === 2)
const long = upd({words: Array.from({length: 6}, (_, i) => `Paragraph ${i + 1}. ` + 'A plain sentence about the work that runs on. '.repeat(22))})
const lp = compose(long, R0, S, null)
const parts = wordParts(long)
const wordsPieces = lp.flatMap((p) => (p.type === 'page' ? p.lay.filter((l) => l.kind === 'words') : []))
check('long words split across pages, each part fits', wordsPieces.length >= 2 && wordsPieces.every((l) => l.fit.h <= l.R.h))
check('long words: every part shown once, in order', wordsPieces.map((l) => `${l.para[0]}-${l.para[1]}`).join() === wordsPieces.map((l, i, a) => `${i ? a[i - 1].para[1] : 0}-${l.para[1]}`).join() && wordsPieces.at(-1).para[1] === parts.length)
const huge = upd({words: ['word '.repeat(3000)]})
check('one enormous paragraph is split, never overflows', compose(huge, R0, S, null).every((p) => p.type !== 'page' || p.lay.every((l) => l.fit.h == null || l.fit.h <= l.R.h)))
const shortWords = compose(upd({words: ['Short and sweet.']}), R0, S, null)
check('short words ride on the cover, no duplicate words piece', shortWords[0].cover.words && !kinds(shortWords).includes('words'))
check('bare update deals: cover + progress only', kinds(compose(upd({}), R0, S, null)) === 'cover|progress', kinds(compose(upd({}), R0, S, null)))
check('no phases: no progress piece', kinds(compose(upd({next: 'Soon.'}), room({phases: []}), S, null)) === 'cover|next')
check('board set: labels M<n>, anchors first', tilesFor(upd({setSource: 'board'}), R0).map((t) => t.label).slice(0, 3).join() === 'M3,M7,M12')
check('board set: not pickable source', tilesFor(upd({setSource: 'board'}), R0).every((t) => t.source === 'board'))
check('board set with no board: no set', !kinds(compose(upd({setSource: 'board'}), room({board: []}), S, null)).includes('set'))
const closedRoom = room({status: 'closed', files: [{number: 40, caption: 'Logo pack', src: '/f/40'}, {number: 41, caption: 'Guide', src: '/f/41'}], ask: {reviewUrl: 'https://g.page/r'}})
const cp = compose(upd({items: sk(6), next: 'Thanks.'}), closedRoom, S, null)
const flat = cp.filter((p) => p.type === 'page').flatMap((p) => p.lay.map((l) => l.kind))
check('closed room: files first, ask last', flat[0] === 'files' && flat.at(-1) === 'ask', flat.join())
check('files and ask only on the newest update', !kinds(compose(upd({}), closedRoom, S, null, {last: false})).match(/files|ask/))
const twoUps = composeRoom(closedRoom, [upd({number: 1}), upd({number: 2})])
check('composeRoom: oldest first, files on the last update', twoUps[0].update === 1 && twoUps.filter((p) => p.type === 'page' && p.lay.some((l) => l.kind === 'files')).every((p) => p.update === 2))
const longName = compose(upd({}), room({company: 'Halfmoon Coffee Roasters and Neighbourhood Bakery Cooperative'}), S, L(3))
check('a long company name still fits the cover', longName[0].cover.lines * (longName[0].cover.small ? 2.5 : 6) <= longName[0].cover.T.h + 1e-6)

// --- cluster ----------------------------------------------------------------------
const ct = Array.from({length: 15}, (_, i) => ({ratio: [1, 4 / 3, 3 / 4, 1.5][i % 4]}))
const cl = cluster(ct, 28, 35, 0.6)
check('cluster places every tile', cl.length === 15 && new Set(cl.map((q) => q.i)).size === 15)
check('cluster stays inside the box', cl.every((q) => q.x >= -1e-6 && q.y >= -1e-6 && q.x + q.w <= 28 + 1e-6 && q.y + q.h <= 35 + 1e-6))
check('cluster keeps proportions', cl.every((q) => Math.abs(q.w / q.h - ct[q.i].ratio) < 1e-6))
check('cluster never overlaps', cl.every((a, i) => cl.every((b, j) => i >= j || !overlap(a, b))))
check('cluster of nothing is empty', cluster([], 10, 10, 0.5).length === 0)

// --- phone ------------------------------------------------------------------------
check('phone columns 2/3/4 at 6/30/31', [6, 30, 31].map(phoneSetColumns).join() === '2,3,4')
check('phone order starts cover, video, set', phoneOrder(FULL, R0, S, null).map((b) => b.kind).slice(0, 3).join() === 'cover,video,set')
check('phone: the video always runs full width with its caption beneath, whatever the seed', Array.from({length: 80}, (_, i) => phoneOrder(FULL, R0, S, L(i + 1)).find((b) => b.kind === 'video')).every((b) => b && b.variant === 0))
check('phone order ends with end', phoneOrder(FULL, R0, S, null).at(-1).kind === 'end')
check('phone: progress and next both present', ['progress', 'next'].every((k) => phoneOrder(FULL, R0, S, null).some((b) => b.kind === k)))
check('phone: same seed, same order', JSON.stringify(phoneOrder(FULL, R0, S, L(4))) === JSON.stringify(phoneOrder(FULL, R0, S, L(4))))
check('phone: answers never move it', JSON.stringify(phoneOrder(FULL, R0, S, null)) === JSON.stringify(phoneOrder(answered, R0, S, null)))
check('phone: bare update is cover, progress, end', phoneOrder(upd({}), R0, S, null).map((b) => b.kind).join() === 'cover,progress,end')
check('phone: closed room puts files after the cover', phoneOrder(upd({}), closedRoom, S, null).map((b) => b.kind).slice(0, 2).join() === 'cover,files')
check('chunks of 15', chunk15(Array(100).fill(0)).map((c) => c.length).join() === '15,15,15,15,15,15,10')
// final review: questions past one field split across pages instead of clipping
{
  const qs = Array.from({length: 8}, (_, i) => ({id: i + 1, body: 'Do you want the cups to use the same colours as the sign out front, or something new?', answer: null, answeredBy: null, answeredAt: null, locked: false}))
  const ps = compose(upd({questions: qs, asked: [{id: 20, body: 'Can we add a holiday version?', scopeNote: 'Yes, as an extra.'}]}), R0, DEFAULT_DECK, null)
  const decs = ps.flatMap((p) => p.lay).filter((l) => l.kind === 'decisions')
  check('8 questions: decisions split over pages', decs.length >= 2)
  check('8 questions: every decisions piece fits its region', decs.every((l) => l.para && l.fit.h <= l.R.h))
  const cov = decs.map((l) => l.para).sort((a, b) => a[0] - b[0])
  check('8 questions: the pieces cover every item once, in order', cov[0][0] === 0 && cov.at(-1)[1] === 9 && cov.every((r, i) => i === 0 || r[0] === cov[i - 1][1]))
  const one = compose(upd({questions: qs.slice(0, 1)}), R0, DEFAULT_DECK, null).flatMap((p) => p.lay).filter((l) => l.kind === 'decisions')
  check('one question: one decisions piece', one.length === 1)
}

/* Shared lattices (plan 2026-12-08 shared layout foundation, Task 2) */
{
  const throws = (fn, re) => { try { fn(); return false } catch (e) { return re.test(e.message) } }
  const railLike = (widths) => ({...SHARED.rail, id: 'test', name: 'Test', layers: [{count: widths.length, colUnits: 8, gapUnits: 2, tracks: widths}], ...trackLayer(widths, 2)})
  check('Six from the shared lattice', JSON.stringify(deckLattice(SHARED.six)) === JSON.stringify({cols: [0, 10, 20, 30, 40, 50].map((s) => ({s, w: 8})), groups: [[0], [1], [2], [3], [4], [5]]}))
  check('Times from the shared lattice', JSON.stringify(deckLattice(SHARED.rail)) === JSON.stringify({cols: [[0, 4], [6, 12], [20, 8], [30, 8], [40, 8], [50, 8]].map(([s, w]) => ({s, w})), groups: [[0, 1], [2], [3], [4], [5]]}))
  check('a lattice of several layers is refused plainly', throws(() => deckLattice(SHARED.mobile), /not a room lattice yet/))
  check('a narrow track that is not first is not a hanging margin', JSON.stringify(deckLattice(railLike([8, 8, 4, 12, 8, 8])).groups) === JSON.stringify([[0], [1], [2], [3], [4], [5]]))
}

/* Gather sets (plan 2026-12-08 gather sets, Task 2) */
{
  const shapes = sk(20).map((t) => ({ratio: t.width / t.height}))
  const f = gatherFit(shapes, 38, 18, 0.8)
  const inside = (q, w, h) => q.x >= -1e-6 && q.y >= -1e-6 && q.x + q.w <= w + 1e-6 && q.y + q.h <= h + 1e-6
  const hit = (a, b) => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6
  check('gatherFit takes at least one sketch', !!f && f.take >= 1 && f.spots.length === f.take)
  check('gatherFit keeps every sketch inside its region', f.spots.every((q) => inside(q, 38, 18)))
  check('gatherFit never overlaps two sketches', f.spots.every((a, i) => f.spots.slice(i + 1).every((b) => !hit(a, b))))
  check('gatherFit never crops: each spot keeps its sketch shape', f.spots.every((q) => Math.abs(q.w / q.h / shapes[q.i].ratio - 1) < 0.01))
  const rows = Object.values(Object.groupBy(f.spots, (q) => q.y.toFixed(3)))
  check('gatherFit rows reach both edges', rows.every((r) => Math.min(...r.map((q) => q.x)) < 0.5 && Math.max(...r.map((q) => q.x + q.w)) > 37.5))
  const tall = gatherFit([{ratio: 0.1}], 18, 8, 0.8)
  check('a lone 1:10 sketch fits 18 x 8, centred', !!tall && tall.take === 1 && inside(tall.spots[0], 18, 8))
  check('a lone 10:1 strip is refused where it would be under 4 units tall', gatherFit([{ratio: 10}], 18, 8, 0.8) === null)
  const wide = gatherFit([{ratio: 10}], 18, 8, 0.8, false)
  check('...but taken when the set is alone on a page', !!wide && wide.take === 1 && inside(wide.spots[0], 18, 8))
  check('a region too short for any row is refused', gatherFit([{ratio: 0.1}], 18, 0.5, 0.8) === null)
  // final review: "k fit" is not monotone in k, so the fit must find the largest k, not binary-search it
  const four = sk(4).map((t) => ({ratio: t.width / t.height}))
  check('gatherFit: 4 sketches that fit 58 x 18 are all taken', gatherFit(four, 58, 18, 0.8)?.take === 4, String(gatherFit(four, 58, 18, 0.8)?.take))
  check('gatherFit: 6 sketches at 4:3 that fit one row of 58 x 8 are all taken', gatherFit(Array(6).fill({ratio: 4 / 3}), 58, 8, 0.8)?.take === 6)
  for (const [n, w, h] of [[100, 52, 8], [100, 38, 28], [60, 58, 18], [30, 18, 28]]) {
    const ts = sk(n).map((t) => ({ratio: t.width / t.height}))
    let most = 0
    for (let k = 1; k <= n; k++) if (gatherFit(ts.slice(0, k), w, h, 0.8, false)?.take === k) most = k
    check(`gatherFit takes the most that fit (${n} in ${w} x ${h})`, gatherFit(ts, w, h, 0.8)?.take === most, `${gatherFit(ts, w, h, 0.8)?.take} vs ${most}`)
  }
  {
    const s100 = {...DEFAULT_DECK, inside: 'gather'}
    const t0 = performance.now()
    for (const lattice of ['six', 'rail']) for (let seed = 1; seed <= 3; seed++) compose({...upd({items: sk(100)}), settings: {...s100, lattice}}, R0, {...s100, lattice}, {seed, pages: {}, locks: [], phoneSeed: 1})
    const each = (performance.now() - t0) / 6
    check('gather: a 100-sketch update deals in under 250 ms', each < 250, `${each.toFixed(0)} ms`)
  }
  const settings = {...DEFAULT_DECK, inside: 'gather'}
  const pages = compose({...upd({items: sk(40)}), settings}, R0, settings, {seed: 3, pages: {}, locks: [], phoneSeed: 1})
  const sets = pages.flatMap((p) => p.lay).filter((l) => l.kind === 'set')
  check('gather: every set piece is gathered', sets.length > 0 && sets.every((l) => l.fit.mode === 'gather'), sets.map((l) => l.fit.mode).join())
  const covered = sets.flatMap((l) => Array.from({length: l.fit.take}, (_, i) => l.from + i))
  const odd = sk(100).map((t, i) => (i % 7 === 3 ? {...t, width: 1000, height: 100} : i % 7 === 5 ? {...t, width: 100, height: 1000} : t))
  const oddSets = compose({...upd({items: odd}), settings}, R0, settings, {seed: 3, pages: {}, locks: [], phoneSeed: 1}).flatMap((p) => p.lay).filter((l) => l.kind === 'set')
  const rowHs = oddSets.flatMap((l) => l.fit.spots.map((q) => q.h + 0.8))
  check('gather: every row stays legible (at least 4 units tall)', rowHs.every((h) => h >= 4 - 1e-6), Math.min(...rowHs).toFixed(2))
  check('gather: sketches 0-39 shown once each, in order', covered.join() === Array.from({length: 40}, (_, i) => i).join(), covered.join())
}

// ---- the mood board is its own block (plan 2026-12-09, Task 5) ----
{
  const {defaultOrder} = await import('../src/lib/rooms/deck/blocks.ts')
  const {renderPhone} = await import('../src/lib/rooms/deck/render.ts')
  const {update1, update2, deckRoom, deckCtx} = await import('./lib/deck-fixtures.mjs')
  const board = [{label: 'M3', number: 3, src: '/for/halfmoon/arena/3', ratio: 1, big: true}, {label: '40', number: 40, src: '/for/halfmoon/files/40', ratio: 1.5, big: false}]
  const U = {...update2(), board, blocks: defaultOrder('active')}
  const ps = compose(U, deckRoom(), U.settings, null)
  const setPages = ps.filter((p) => p.lay.some((l) => l.kind === 'set'))
  const labelsOn = (p) => p.lay.filter((l) => l.kind === 'set').flatMap((l) => p.tiles.slice(l.from, l.from + l.fit.take).map((t) => t.label))
  const sketchPages = setPages.filter((p) => labelsOn(p).some((x) => !x.startsWith('M') && x !== '40'))
  const boardPages = setPages.filter((p) => labelsOn(p).includes('M3'))
  check('an update with sketches and a mood board deals both sets', sketchPages.length > 0 && boardPages.length > 0 && !boardPages.some((p) => sketchPages.includes(p)) && boardPages.flatMap(labelsOn).join() === 'M3,40')
  check('the mood board comes after the sketches, as the order says', ps.indexOf(boardPages[0]) > ps.indexOf(sketchPages[sketchPages.length - 1]))
  check('page keys stay unique', new Set(ps.map((p) => p.key)).size === ps.length)
  const old = {...update1(), board: [], blocks: defaultOrder('active')}
  check('old board-sourced update still draws the room board', compose(old, deckRoom(), old.settings, null).some((p) => p.tiles.some((t) => t.label === 'M7')))
  const ctx = deckCtx({updates: [U]})
  const ph = renderPhone(ctx)
  check('phone shows the mood board as its own set', ph.includes('data-tile="2:M3"') && ph.includes('data-tile="2:40"'))
}

// R8: nothing on a computer page is cut off or lost when it is long
{
  const {defaultOrder} = await import('../src/lib/rooms/deck/blocks.ts')
  const {deckRoom, deckCtx} = await import('./lib/deck-fixtures.mjs')
  const {renderPages} = await import('../src/lib/rooms/deck/render.ts')
  const files = Array.from({length: 90}, (_, i) => ({number: i + 1, caption: `Final file ${i + 1}.pdf`, src: `/f/${i + 1}`}))
  const room = deckRoom({files})
  const u = upd({items: sk(4)})
  const ctx = deckCtx({room, updates: [u]})
  const html = renderPages(compose(u, room, u.settings, null), ctx)
  const listed = files.filter((f) => html.split(`>${f.caption}</a>`).length === 2)
  check('a long final-files list shows every file once', listed.length === 90)
  check('"Download all" is offered once', html.split('files.zip').length === 2)
  const parts = compose(u, room, u.settings, null).flatMap((p) => p.lay).filter((l) => l.kind === 'files')
  check('each part of the list fits its box', parts.length > 1 && parts.every((l) => l.fit.h <= l.R.h && 3 + (l.para[1] - l.para[0]) <= l.R.h))

  // arranged by hand: a box too small for the list sends it on, whole, over as many pages as it takes
  const hb = {...u, blocks: defaultOrder('active')}
  const fid = hb.blocks.find((b) => b.type === 'files').id
  const layout = {seed: 1, pages: {}, locks: [], phoneSeed: 1, hand: {h1: {boxes: [{block: fid, x: 0, y: 0, w: 20, h: 6}]}}}
  const hp = compose(hb, room, hb.settings, layout).flatMap((p) => p.lay).filter((l) => l.kind === 'files')
  check('a hand page sends a long list on in parts that fit', hp.length > 1 && hp.every((l) => l.fit.h <= l.R.h) && hp.reduce((a, l) => a + l.para[1] - l.para[0], 0) === 90)

  const intro = Array.from({length: 120}, (_, i) => `Sentence number ${i + 1} of the top note.`).join(' ')
  const noted = deckRoom({intro})
  for (const blocks of [undefined, defaultOrder('active'), [{id: 'cover', type: 'cover'}, {id: 'set', type: 'set'}]]) {
    const w = upd({items: sk(4), blocks})
    const out = renderPages(compose(w, noted, w.settings, null), deckCtx({room: noted, updates: [w]}))
    const n = out.split('Sentence number 120 of').length - 1
    check(`a long top note is still shown (${blocks ? `${blocks.length} blocks` : 'no list'})`, n === 1)
  }
}

done()
