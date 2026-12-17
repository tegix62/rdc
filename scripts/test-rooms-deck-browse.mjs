/*
  Browse for big sketch sets (plan 2026-12-17-rooms-browse-big-sets-slice-4): the choice "Sets: browse" cuts a set into
  pages of 24 in the dealer, each page its own full page; every other mode is untouched.
  Usage: node --experimental-strip-types scripts/test-rooms-deck-browse.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK, validateDeck} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {BROWSE_PAGE, browseRanges, rangeLabel} from '../src/lib/rooms/deck/browse.ts'
import {composeRoom} from '../src/lib/rooms/deck/compose.ts'
import {renderPages, renderPhone} from '../src/lib/rooms/deck/render.ts'
import {deckCtx, update2, sketches} from './lib/deck-fixtures.mjs'
const {check, done} = checker()

const PH = ['Moodboard & discovery', 'Rough sketches', 'Choosing a direction']
const room = () => ({company: 'Halfmoon Coffee', status: 'active', intro: null, scope: null, files: [], ask: null, phases: PH.map((name, i) => ({name, status: i < 1 ? 'done' : i === 1 ? 'current' : 'upcoming'})), board: []})
const sk = (n) => Array.from({length: n}, (_, i) => ({number: i + 1, kind: 'sketch', caption: null, src: `/f/${i + 1}`, width: [400, 300, 600, 500][i % 4], height: 400}))
const upd = (items, inside) => ({number: 2, phase: 'Rough sketches', dateLabel: 'Dec 4', words: ['Here are my sketches.'], next: 'Pick three.', loom: null, quote: null, setSource: 'items', settings: {...DEFAULT_DECK, inside}, layout: null, items, questions: [], agreed: [], asked: []})
const L = {seed: 5, pages: {}, locks: [], phoneSeed: 5}
const setPages = (items, inside) => compose(upd(items, inside), room(), {...DEFAULT_DECK, inside}, L).filter((p) => p.type === 'page' && p.lay.some((l) => l.kind === 'set'))
const takes = (pages) => pages.flatMap((p) => p.lay.filter((l) => l.kind === 'set').map((l) => l.fit.take))

// no saved running order: the video, then the set's pages, then the rest, as with every other Sets choice
{
  const withVideo = {...upd(sk(50), 'browse'), loom: {url: 'https://www.loom.com/share/x'}, quote: {body: 'Lovely.', author: 'Jordan'}}
  const kindsOf = (inside) => compose({...withVideo, settings: {...DEFAULT_DECK, inside}}, room(), {...DEFAULT_DECK, inside}, L).filter((p) => p.type === 'page').map((p) => p.lay.map((l) => l.kind).join('+'))
  const k = kindsOf('browse')
  const firstSet = k.findIndex((x) => x.includes('set'))
  const video = k.findIndex((x) => x.includes('video'))
  const quote = k.findIndex((x) => x.includes('quote'))
  check('browse without a saved order puts the video before the set pages and the quote after them', video >= 0 && video < firstSet && quote > firstSet + 2, k.join(' | '))
}

check('a browse page holds 24', BROWSE_PAGE === 24)
for (const [n, pages] of [[24, 1], [25, 2], [48, 2], [49, 3], [200, 9]]) {
  const r = browseRanges(sk(n).map((i) => i.number))
  check(`browseRanges of ${n}: ${pages} page(s), every number once in order`, r.length === pages && r.flatMap((x) => x.items).join() === sk(n).map((i) => i.number).join() && r.every((x) => x.items.length <= 24) && r.slice(0, -1).every((x) => x.items.length === 24))
}
const gone = sk(30).filter((i) => ![5, 6, 7].includes(i.number)).map((i) => i.number)
const rg = browseRanges(gone)
check('with retired numbers the range labels use the real first and last number', rangeLabel(rg[0]) === '1 to 27' && rangeLabel(rg[1]) === '28 to 30', rg.map(rangeLabel).join(' | '))
check('browseRanges of nothing is nothing', browseRanges([]).length === 0)

check('validateDeck accepts inside browse', (() => { try { validateDeck(JSON.stringify({inside: 'browse'}), {partial: true}); return true } catch { return false } })())
check('and still refuses an unknown value', (() => { try { validateDeck(JSON.stringify({inside: 'nope'}), {partial: true}); return false } catch { return true } })())

for (const n of [1, 24, 25, 48, 49, 200]) {
  const pages = setPages(sk(n), 'browse')
  const t = takes(pages)
  check(`compose, browse, ${n} sketches: ${Math.ceil(n / 24)} set page(s), at most 24 each, all ${n} once`, pages.length === Math.ceil(n / 24) && t.every((x) => x <= 24 && x > 0) && t.reduce((a, b) => a + b, 0) === n, `${pages.length} pages, takes ${t.join(',')}`)
}
const p200 = setPages(sk(200), 'browse')
check('a browse page has the set alone on it (no other piece shares it)', p200.every((p) => p.lay.length === 1))
check('and its tiles are 6 across and 4 down, readable (8 by 6 units)', p200.every((p) => { const f = p.lay[0].fit; return f.per === 6 && f.tw === 8 && f.th === 6 && f.cap === 24 }), JSON.stringify(p200[0].lay[0].fit).slice(0, 120))
const all = compose(upd(sk(200), 'browse'), room(), {...DEFAULT_DECK, inside: 'browse'}, L)
check('the other pieces keep their own pages around the set (a cover and the progress page are still there)', all.some((p) => p.type !== 'page' || p.lay.every((l) => l.kind !== 'set')) && all.length > p200.length)
const dealt = setPages(sk(36), 'dealt')
check('Sets: dealt still puts 36 sketches on one page', dealt.length === 1)
// ---- Task 2: what is drawn
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./
const u200 = {...update2(), items: sketches(200), settings: {...DEFAULT_DECK, inside: 'browse'}}
const ctx = deckCtx({updates: [u200]})
const desk = renderPages(composeRoom(ctx.room, ctx.updates), ctx)
const secs = [...desk.matchAll(/<section class="fr[^"]*"[^>]*data-browse[^>]*>[\s\S]*?<\/section>/g)].map((m) => m[0])
const attr = (h, k) => (h.match(new RegExp(`${k}="([^"]*)"`)) || [])[1]
check('desktop: 9 browse pages, ranges 1-24 up to 193-200 in order', secs.length === 9 && secs.map((x) => `${attr(x, 'data-from')}-${attr(x, 'data-to')}`).join() === '1-24,25-48,49-72,73-96,97-120,121-144,145-168,169-192,193-200', secs.map((x) => `${attr(x, 'data-from')}-${attr(x, 'data-to')}`).join())
const tilesIn = (h) => [...h.matchAll(/data-tile="([^"]+)"/g)].map((m) => m[1])
check('desktop: every sketch exactly once across the browse pages, at most 24 on a page', secs.every((x) => tilesIn(x).length <= 24) && new Set(secs.flatMap(tilesIn)).size === 200 && secs.flatMap(tilesIn).length === 200)
check('desktop: six columns marked on each browse page', secs.every((x) => attr(x, 'data-cols') === '6'))
check('desktop: the tiles carry the client copy, never an original path', !/original|\/o\//.test(secs.join('')) && secs[0].includes('/for/halfmoon/files/1'))
const phone = renderPhone(ctx)
const pb = [...phone.matchAll(/<div class="pset browse"[^>]*>[\s\S]*?<\/div>/g)].map((m) => m[0])
check('phone: 9 browse pages with the same ranges', pb.length === 9 && pb.map((x) => `${attr(x, 'data-from')}-${attr(x, 'data-to')}`).join() === secs.map((x) => `${attr(x, 'data-from')}-${attr(x, 'data-to')}`).join(), String(pb.length))
check('phone: 3 across, every sketch once', pb.every((x) => /repeat\(3,/.test(x)) && pb.flatMap(tilesIn).length === 200 && new Set(pb.flatMap(tilesIn)).size === 200)
check('phone: a label before each page, "25 to 48" style', /<p class="pl pr">25 to 48<\/p>/.test(phone) && /<p class="pl pr">193 to 200<\/p>/.test(phone))
check('no dot-like character in the browse labels', !DOTS.test(pb.join('') + secs.map((x) => attr(x, 'data-label') || '').join('')))
const dealtDesk = renderPages(composeRoom(ctx.room, deckCtx({updates: [{...u200, settings: {...DEFAULT_DECK, inside: 'dealt'}}]}).updates), ctx)
check('Sets: dealt draws no browse markup at all', !/data-browse/.test(dealtDesk) && !/pset browse/.test(renderPhone(deckCtx({updates: [{...u200, settings: {...DEFAULT_DECK, inside: 'dealt'}}]}))))
done()
