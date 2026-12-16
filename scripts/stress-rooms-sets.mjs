/*
  How the client deck copes with a big sketch set (spec 2026-12-16 rooms UX, section on Browse).
  Composes 12 to 300 sketches in every "inside a set" mode and prints pages and timing.
  Measured 2026-12-16: 36 and 100 sketches both fit ONE desktop page (tiles about 46px wide at
  1440px), 200 fit two pages; compose time is a few ms. The problem is legibility, not speed.
  Usage: node --experimental-strip-types scripts/stress-rooms-sets.mjs
*/
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {phoneOrder, chunk15} from '../src/lib/rooms/deck/phone.ts'
const PH = ['Moodboard', 'Rough sketches', 'Choosing', 'First designs']
const room = () => ({company: 'Halfmoon Coffee', status: 'active', intro: null, scope: null, files: [], ask: null, phases: PH.map((name, i) => ({name, status: i < 1 ? 'done' : i === 1 ? 'current' : 'upcoming'})), board: []})
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const upd = (n, inside) => ({number: 2, phase: 'Rough sketches', dateLabel: 'Dec 4', words: ['Here are my sketches.'], next: null, loom: null, quote: null, setSource: 'items', settings: {...DEFAULT_DECK, inside}, layout: {seed: 7, pages: {}, locks: [], phoneSeed: 7}, items: sk(n), questions: [], agreed: [], asked: []})
for (const inside of ['dealt', 'grid', 'cluster', 'gather']) {
  for (const n of [12, 36, 100, 200, 300]) {
    const t = performance.now()
    let pages, err = ''
    try { pages = compose(upd(n, inside), room(), {...DEFAULT_DECK, inside}, upd(n, inside).layout, {format: 'wide'}) } catch (e) { err = e.message.slice(0, 60) }
    const ms = Math.round(performance.now() - t)
    let ph = ''
    try { const b = phoneOrder(upd(n, inside), room(), {...DEFAULT_DECK, inside}, upd(n, inside).layout); ph = b.length + ' blocks' } catch (e) { ph = 'ERR ' + e.message.slice(0, 40) }
    console.log(inside.padEnd(8), String(n).padStart(3), 'sketches:', err || `${pages.length} pages`, ms + 'ms', '| phone:', ph)
  }
}
console.log('--- per-page detail, dealt')
for (const n of [36, 100, 200]) {
  const u = upd(n, 'dealt')
  const pages = compose(u, room(), {...DEFAULT_DECK, inside: 'dealt'}, u.layout, {format: 'wide'})
  console.log(n, pages.map((p) => p.type === 'page' ? p.lay.map((l) => l.kind + (l.tiles ? ':' + l.tiles.length : l.items ? ':' + l.items.length : '')).join('+') : p.type).join(' | '))
}
