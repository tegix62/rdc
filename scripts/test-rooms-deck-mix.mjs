/*
  Shuffle in a room (spec 2027-01-01-rooms-play-present): every press moves the picture pages and the mood board, a kept
  page keeps its pictures, and a page arranged by hand stays among the others.
*/
import {checker} from './lib/check.mjs'
import {DEFAULT_DECK, validateDeck, validateLayout, parseLayout} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {deal, layoutOf, reshape, toggleLock, takeOverPage, isDealtKey} from '../src/lib/rooms/deck/steer.ts'
import {takeOver, afterFor} from '../src/lib/rooms/deck/hand.ts'
import {phoneOrder} from '../src/lib/rooms/deck/phone.ts'
import {renderPages} from '../src/lib/rooms/deck/render.ts'
import {deckCtx, update2, sketches} from './lib/deck-fixtures.mjs'
const {check, done} = checker({detailOnOk: false})

const room = deckCtx({}).room
const settings = {...DEFAULT_DECK, inside: 'mix'}
const board = Array.from({length: 7}, (_, i) => ({label: `M${i + 1}`, number: i + 1, src: `/b/${i}`, ratio: [1, 1.5, 0.7][i % 3], big: false}))
const upd = (n, over = {}) => ({...update2(), items: sketches(n), settings, blocks: defaultOrder('active'), board: [], ...over})
let c = 1
const rand = () => (c = (Math.imul(c, 1103515245) + 12345) >>> 0)
const draw = (u, l, format) => compose({...u, layout: l}, room, settings, l, {format})
const pics = (pages, t = 's') => pages.filter((p) => new RegExp(`:${t}\\d+$`).test(p.key))
const held = (p) => p.lay.filter((l) => l.kind === 'set').flatMap((l) => p.tiles.slice(l.from, l.from + l.fit.take).map((x) => x.label))
const look = (p) => p && JSON.stringify([held(p), p.ground, p.lay.map((l) => l.fit.spots)])

for (const n of [1, 2, 8, 24, 100, 300]) {
  const ps = draw(upd(n), layoutOf(upd(n)))
  check(`${n} sketches: each once, in number order`, pics(ps).flatMap(held).join() === sketches(n).map((s) => s.number).join())
}
{
  const u = upd(8, {board})
  let l = layoutOf(u)
  const seen = {s: new Set(), b: new Set()}
  for (let i = 0; i < 12; i++) { l = deal(l, rand); const ps = draw(u, l); for (const t of ['s', 'b']) seen[t].add(pics(ps, t).map(look).join('#')) }
  check('12 shuffles: 12 ways for the sketches', seen.s.size === 12, String(seen.s.size))
  check('12 shuffles: the small mood board, hardly twice the same', seen.b.size >= 10, String(seen.b.size))
  check('a shuffled layout is saved and read back whole', JSON.stringify(parseLayout(validateLayout(JSON.stringify(l)))) === JSON.stringify(l))
}
for (const t of ['s', 'b']) {
  const u = upd(14, {board})
  let bad = 0, moved = 0
  for (let k = 0; k < 20; k++) {
    let l = deal(layoutOf(u), rand)
    const ps = pics(draw(u, l), t), p = ps[1]
    l = toggleLock(l, p.key, p.seed)
    parseLayout(validateLayout(JSON.stringify(l))) || bad++
    for (let i = 0; i < 4; i++) {
      l = deal(l, rand)
      const now = pics(draw(u, l), t)
      if (look(now.find((x) => x.key === p.key)) !== look(p)) bad++
      if (look(now[0]) !== look(ps[0])) moved++
    }
  }
  check(`a kept page keeps its pictures and their places through Shuffle (${t})`, bad === 0, String(bad))
  check(`while the page before it moves (${t})`, moved > 50, String(moved))
}
{
  const u = upd(14), l = deal(layoutOf(u), rand), ps = draw(u, l)
  const words = {...u, blocks: [u.blocks[0], ...[1, 2, 3].map((i) => ({id: `x${i}`, type: 'note', own: true, heading: 'New', text: 'Words'})), ...u.blocks.slice(1)]}
  check('pages of words added in front move no picture', pics(draw(words, l)).map(look).join() === pics(ps).map(look).join())
  const p = pics(ps)[1], r = reshape(l, p.key, rand)
  check('Try another moves that page alone', isDealtKey(p.key) && pics(draw(u, r)).every((x, i) => (x.key === p.key) !== (look(x) === look(pics(ps)[i]))))
  // every picture page taken over in turn
  const order = pics(ps).flatMap(held).join()
  for (const q of pics(ps)) {
    if (q.lay[0].fit.take > 12) continue
    const h = takeOver(q, u.blocks, afterFor(ps, q, u.blocks), 'six', ps[0].tiles)
    const l2 = takeOverPage(l, 'h1', h), now = draw(u, JSON.parse(validateLayout(JSON.stringify(l2))) && l2)
    check(`${q.key} by hand: a box for each picture`, h.boxes.length === q.lay[0].fit.take)
    const ord = now.filter((x) => x.lay.some((y) => y.kind === 'set')).flatMap(held).join()
    check(`${q.key} by hand: still in number order, none lost`, ord === order, ord)
    check(`${q.key} by hand: the other pages stay`, pics(now).every((x) => look(x).replace(/"s/, '') === look(pics(ps).find((y) => y.key === x.key))))
    check(`${q.key} by hand: its color stays`, now.find((x) => x.hand)?.ground === q.ground)
  }
}
{
  const u = upd(9, {board}), l = deal(layoutOf(u), rand), a = draw(u, l), b = draw(u, l, 'standard')
  const rows = (p) => p.lay[0].fit.spots.map((q) => `${Math.sign(Math.round(q.x))}${Math.sign(Math.round(q.y))}`).join()
  check('3:2 has the same pictures on the same pages', pics(a).map(held).join('#') === pics(b).map(held).join('#'))
  check('3:2 stays on its page', pics(b).every((p) => p.lay[0].fit.spots.every((q) => q.y + q.h <= p.lay[0].R.h + 1e-6 && q.x + q.w <= 58 + 1e-6)), pics(b).map(rows).join())
}
for (const lattice of ['six', 'rail', 'gerstner', 'room']) {
  const s = {...settings, lattice}, u = {...upd(8), settings: s}
  const ps = pics(compose(u, room, s, layoutOf(u)))
  check(`${lattice}: inside the page`, ps.every((p) => p.lay.every(({R, fit}) => fit.spots.every((q) => q.x + q.w <= (R.rail ? R.w - 6 : R.w) + 1e-6))))
}
{
  const looks = new Set(Array.from({length: 40}, (_, i) => phoneOrder(upd(8), room, settings, {...layoutOf(upd(8)), phoneSeed: i + 1}).find((b) => b.kind === 'set').variant))
  check('a phone shuffles too, never to the small scattered one', looks.size === 3 && !looks.has(1) && !looks.has(4), [...looks].join())
  const ctx = deckCtx({updates: [upd(8)]}), l = {...layoutOf(upd(8))}
  const html = renderPages(Array.from({length: 30}, () => pics(draw(upd(8), deal(l, rand)))).flat(), ctx)
  check('some picture pages are ink or navy', /class="fr loud"/.test(html) && /class="fr loud ink"/.test(html))
}
check('the mix is a setting that saves', JSON.parse(validateDeck('{"inside":"mix"}', {partial: true})).inside === 'mix')
done()
