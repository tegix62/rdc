/* A piece alone on its page has more than one way to sit once Shuffle or Try another has been used; untouched updates are unchanged. */
import {checker} from './lib/fake-d1.mjs'
import * as C from '../src/lib/rooms/deck/compose.ts'
import * as S from '../src/lib/rooms/deck/steer.ts'
import * as F from './lib/deck-fixtures.mjs'
import {DEFAULT_DECK, parseLayout} from '../src/lib/rooms/deckData.ts'
const {check, done} = checker()
let n = 1
const rand = () => (n = (n * 1103515245 + 12345) >>> 0)
const mk = (type) => ({id: type + n++, type})
const blocks = [mk('cover'), mk('words'), mk('newpage'), mk('video'), mk('newpage'), mk('questions'), mk('newpage'), mk('next')]
const settings = {...DEFAULT_DECK}
const u = {...F.update2(), items: F.sketches(8), settings, blocks, layout: {seed: 5, pages: {}, locks: [], phoneSeed: 5}}
const room = F.deckRoom()
const pages = C.compose(u, room, settings, u.layout, {last: true})
const lone = pages.filter((p) => p.type === 'page' && p.lay.length === 1)
check('the fixture has pieces alone on pages', lone.length >= 3, String(lone.length))
const variants = (key, layout) => { const seen = new Set(); let l = layout; for (let i = 0; i < 24; i++) { l = S.reshape(l, key, rand); const q = C.compose({...u, layout: l}, room, settings, l, {last: true}).find((x) => x.key === key); if (q) seen.add(JSON.stringify(q.lay.map((x) => x.R))) } return seen.size }
const key = lone.find((p) => p.lay[0].kind === 'video')?.key
check('after Try another a video alone on a page has several places to sit', variants(key, u.layout) >= 3, String(variants(key, u.layout)))
const quiet = {...u.layout}
const same = new Set([1, 2, 3, 4].map((s) => JSON.stringify(C.compose({...u, layout: {...quiet, seed: s}}, room, settings, {...quiet, seed: s}, {last: true}).find((x) => x.key === key)?.lay.map((x) => x.R))))
check('an update nobody has shuffled still draws it the one way', same.size === 1)
const dealt = S.deal(u.layout, rand)
check('Shuffle all marks the layout loose, and it survives saving', dealt.loose === 1 && parseLayout(JSON.stringify(dealt))?.loose === 1)
check('Try another marks it too', S.reshape(u.layout, key, rand).loose === 1)

// sketches dropped in must have a place on the page
import {withSketchesBlock} from '../studio/tools/rooms/blocksUi.ts'
const noSet = [mk('cover'), mk('words'), mk('questions'), mk('next')]
const w = withSketchesBlock(noSet)
check('a Sketches block is brought in before the questions when the order has none', w.map((b) => b.type).join() === 'cover,words,set,questions,next')
check('and its id is new', new Set(w.map((b) => b.id)).size === w.length)
check('an order that has one is left alone', withSketchesBlock(w) === w)
check('with no closing pieces it goes last', withSketchesBlock([mk('cover')]).map((b) => b.type).join() === 'cover,set')
// Gather with its first sketch large on a side (Chris, 2026-12-10)
{
  const setBlocks = [mk('cover'), mk('set')]
  const spotsOf = (inside) => { const st = {...DEFAULT_DECK, inside}; const uu = {...F.update2(), items: F.sketches(8), settings: st, blocks: setBlocks, layout: {seed: 5, pages: {}, locks: [], phoneSeed: 5}}
    return C.compose(uu, room, st, uu.layout, {last: true}).flatMap((p) => p.lay).filter((l) => l.kind === 'set').map((l) => l.fit) }
  const rows = spotsOf('gather')[0], left = spotsOf('gatherL')[0], right = spotsOf('gatherR')[0]
  const big = (f) => f.spots.reduce((a, q) => (q.w * q.h > a.w * a.h ? q : a))
  check('gather lead left: the first sketch is the largest and sits at the left edge', left.mode === 'gather' && big(left).i === 0 && left.spots.find((q) => q.i === 0).x < 1, JSON.stringify(left.spots[0]))
  check('gather lead right: the first sketch sits at the right', right.spots.find((q) => q.i === 0).x > left.spots.find((q) => q.i === 0).x + 5)
  check('the lead is larger than any sketch in plain rows', big(left).w * big(left).h > big(rows).w * big(rows).h * 0.9)
  const {phoneOrder} = await import('../src/lib/rooms/deck/phone.ts')
  const ph = (inside) => phoneOrder({...F.update2(), items: F.sketches(8), blocks: setBlocks, settings: {...DEFAULT_DECK, inside}}, room, {...DEFAULT_DECK, inside}, null).find((b) => b.kind === 'set')?.variant
  check('phone: gather rows are variant 2, the opened gather variant 3', ph('gather') === 2 && ph('gatherL') === 3 && ph('gatherR') === 3)
  check('every sketch placed once', new Set(left.spots.map((q) => q.i)).size === left.spots.length)
}

done()
