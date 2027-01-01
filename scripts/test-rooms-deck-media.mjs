/*
  Media, as many as Chris likes (spec 2027-01-01-rooms-play-present): the first shows every picture no other one holds,
  each of the others its own, where it stands in the order. "Client can pick" off takes Pick away and nothing else.
*/
import {checker} from './lib/check.mjs'
import {holdIn, moveToMedia} from '../studio/tools/rooms/mediaOps.ts'
import {DEFAULT_DECK, validateLayout} from '../src/lib/rooms/deckData.ts'
import {compose, composeRoom, tilesFor, tilesOf} from '../src/lib/rooms/deck/compose.ts'
import {mainSet, parseBlocks, stripCoverTitle, validateBlocks} from '../src/lib/rooms/deck/blocks.ts'
import {deal, layoutOf, toggleLock} from '../src/lib/rooms/deck/steer.ts'
import {afterFor, blockOf, takeOver} from '../src/lib/rooms/deck/hand.ts'
import {pageBlockIds} from '../src/lib/rooms/deck/movePage.ts'
import {renderPhone, renderViewer} from '../src/lib/rooms/deck/render.ts'
import {deckCtx, update2, sketches} from './lib/deck-fixtures.mjs'
const {check, done} = checker({detailOnOk: false})

const order = [{id: 'b1', type: 'cover'}, {id: 'b2', type: 'set'}, {id: 'b3', type: 'note', heading: 'Then', text: 'The color ones.'}, {id: 'b4', type: 'set', items: [5, 6, 9], pick: false}, {id: 'b5', type: 'progress'}]
const settings = {...DEFAULT_DECK, inside: 'mix'}
const u = (blocks = order) => ({...update2(), items: sketches(12), settings, blocks, board: []})
const room = deckCtx({}).room
const held = (p) => p.lay.filter((l) => l.kind === 'set').flatMap((l) => p.tiles.slice(l.from, l.from + l.fit.take).map((t) => t.number))

check('saved and read back', JSON.stringify(parseBlocks(validateBlocks(JSON.stringify(order)))) === JSON.stringify(order))
const refused = (b) => { try { validateBlocks(JSON.stringify(b)); return false } catch { return true } }
check('one Media holds the rest, not two', refused([order[0], order[1], {id: 'x', type: 'set'}]))
check('only whole numbers, each in one Media', refused([{id: 'x', type: 'set', items: ['a']}]) && refused([{id: 'x', type: 'set', items: [1, 2]}, {id: 'y', type: 'set', items: [2]}]))
check('the main one is the one without pictures of its own', mainSet([order[3], order[1]])?.id === 'b2')
check('a new update starts with one Media that can be picked from', JSON.stringify(stripCoverTitle(order).filter((b) => b.type === 'set')) === '[{"id":"b2","type":"set"}]')

let l = layoutOf(u())
let c = 7
const rand = () => (c = (Math.imul(c, 1103515245) + 12345) >>> 0)
let once = true, where = true, kept = true
for (let i = 0; i < 30; i++) {
  l = deal(layoutOf(u()), rand)
  const ps = compose(u(), room, settings, l)
  const of = (id) => ps.filter((p) => pageBlockIds(p, order, l).includes(id))
  once &&= of('b2').flatMap(held).join() === '1,2,3,4,7,8,10,11,12' && of('b4').flatMap(held).join() === '5,6,9'
  const at = (id) => ps.indexOf(of(id)[0])
  where &&= at('b2') < at('b3') && at('b3') < at('b4') && at('b4') < at('b5')
  const p = of('b4')[0], k = deal(toggleLock(l, p.key, p.seed), rand)
  validateLayout(JSON.stringify(k))
  kept &&= JSON.stringify(compose(u(), room, settings, k).find((x) => x.key === p.key)?.lay) === JSON.stringify(p.lay)
}
check('each picture in its own Media, once', once)
check('each Media where it stands in the order', where)
check('its page can be kept', kept)
{
  const ps = compose(u(), room, settings, l), mine = ps.find((p) => pageBlockIds(p, order, l).includes('b4'))
  check('a press on it opens that block', blockOf(mine.lay[0], order).block === 'b4')
  check('it is not arranged by hand as if it were the main one', takeOver(mine, order, afterFor(ps, mine, order), 'six', ps[0].tiles) === null)
}
const ctx = deckCtx({updates: [u()]})
const tiles = tilesFor(u(), room)
check('the large view goes through them all', tiles.map((t) => t.number).join() === sketches(12).map((s) => s.number).join())
check('Pick is off for one Media and on for the other', !renderViewer(tiles, 4, ctx, false).includes('data-pick') && renderViewer(tiles, 0, ctx, false).includes('data-pick='))
const phone = renderPhone(ctx)
check('the phone shows each picture once', sketches(12).every((s) => phone.split(`data-tile="2:${s.number}"`).length === 2))
check('on the phone too, each where it stands', phone.indexOf('data-tile="2:12"') < phone.indexOf('The color ones') && phone.indexOf('The color ones') < phone.indexOf('data-tile="2:5"'))
check('a picture since removed leaves no hole', composeRoom(room, [{...u(), items: sketches(12).filter((s) => s.number !== 6)}]).flatMap(held).length === 11)
check('an empty one draws no page', !compose(u([...order, {id: 'b6', type: 'set', items: []}]), room, settings, l).some((p) => p.key.includes('b6')))
for (const inside of ['dealt', 'large', 'browse']) check(`an update laid out the old way (${inside}) shows them all`, compose({...u(), settings: {...settings, inside}}, room, {...settings, inside, media: 0}, l).flatMap(held).sort((a, b) => a - b).join() === sketches(12).map((s) => s.number).join())
// moving pictures from one Media to another
{
  const ids = (bs) => JSON.stringify(bs.filter((b) => b.type === 'set').map((b) => b.items ?? null))
  check('from the first to another: they join its list', ids(moveToMedia(order, [2, 3], 'b4')) === '[null,[2,3,5,6,9]]')
  check('from another back to the first: they leave its list', ids(moveToMedia(order, [5, 9], 'b2')) === '[null,[6]]')
  check('the rest of the order is untouched', moveToMedia(order, [2], 'b4').map((b) => b.id).join() === order.map((b) => b.id).join())
}
// pictures just uploaded into a Media of a sent update go to what the client has at once
{
  const mine = [...order, {id: 'b9', type: 'set', items: [13]}]
  check('a Media the client has gets them', JSON.stringify(holdIn(order, order, 'b4', [13])[3].items) === '[5,6,9,13]')
  const h = holdIn(order, mine, 'b9', [13])
  check('one not sent yet goes in after the block before it, with them', h.map((b) => b.id).join() === 'b1,b2,b3,b4,b5,b9' && JSON.stringify(h.at(-1).items) === '[13]')
  check('and nothing else waiting is sent along', !h.some((b) => b.text === 'changed') && h.length === order.length + 1)
}
// a second Media placed by hand
{
  const base = {...u(), layout: null}
  const ps = compose(base, room, settings, layoutOf(base))
  const pg = ps.find((p) => p.lay.some((l) => l.block === 'b4'))
  const h = takeOver(pg, order, afterFor(ps, pg, order), 'six', ps[0].tiles, 8, ps[0].sets)
  check('its page can be taken over, a box a picture, counted among its own', !!h && h.boxes.every((b) => b.block === 'b4') && h.boxes.map((b) => b.part.join('-')).join() === '0-1,1-2,2-3', JSON.stringify(h))
  const both = {...h, boxes: [{...h.boxes[0], x: 0, y: 0, w: 20, h: 16}, {block: 'b2', part: [0, 1], x: 24, y: 0, w: 20, h: 16}]}
  const l = {...layoutOf(base), hand: {h1: both}, free: undefined}
  const made = compose({...base, layout: l}, room, settings, l)
  const hp = made.find((p) => p.hand === 'h1')
  check('the hand page holds pictures of both', !!hp && held(hp).sort((a, b) => a - b).join() === '1,5', hp && held(hp).join())
  const all = made.flatMap(held).sort((a, b) => a - b).join()
  check('and every picture is still shown once', all === '1,2,3,4,5,6,7,8,9,10,11,12', all)
}

// an older update whose first Media is the room's mood board
{
  const old = {...u(), setSource: 'board'}, r = {...room, board: [1, 2, 3].map((n) => ({number: n, src: null, caption: null}))}
  check('the room\'s mood board stays in the first Media only', tilesOf(old, r, order[1]).map((t) => t.label).join() === 'M1,M2,M3' && tilesOf(old, r, {id: 'b6', type: 'set', items: []}).length === 0)
  check('and another beside it shows its own pictures, which open large', tilesOf(old, r, order[3]).map((t) => t.number).join() === '5,6,9' && tilesFor(old, r).length === 6)
}
done()
