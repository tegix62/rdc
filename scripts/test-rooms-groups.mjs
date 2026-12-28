/*
  Groups of pictures and the mosaic (Chris, 28 Dec): each group is pages of its
  own where the running order puts it, its pictures leave the sketch set, a room
  with no group deals as before, and clients' pictures are only ever the ones
  the view already gave.
  Usage: node scripts/test-rooms-groups.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {compose} from '../src/lib/rooms/deck/compose.ts'
import {phoneOrder} from '../src/lib/rooms/deck/phone.ts'
import {takeOver} from '../src/lib/rooms/deck/hand.ts'
import {validateBlocks, parseBlocks, stripNotes} from '../src/lib/rooms/deck/blocks.ts'
import {parseDeck} from '../src/lib/rooms/deckData.ts'
const {check, done} = checker()

const item = (n) => ({id: 100 + n, number: n, kind: 'sketch', caption: null, src: `/f/${n}`, width: n % 3 ? 800 : 500, height: n % 3 ? 600 : 800})
const room = {company: 'Sample', intro: '', status: 'active', board: [], files: [], ask: null, phases: [{name: 'Sketches', status: 'current'}]}
const update = (blocks, n = 12) => ({number: 1, phase: 'Sketches', dateLabel: null, words: [], next: null, loom: null, quote: null, setSource: 'items', settings: parseDeck('{"inside":"large"}'), layout: null, blocks, items: Array.from({length: n}, (_, i) => item(i + 1)), board: [], questions: [], agreed: [], asked: []})
const deal = (u) => compose(u, room, u.settings, u.layout, {last: true})
const shown = (p) => p.lay.filter((l) => l.kind === 'set').flatMap((l) => (l.tiles ?? p.tiles).slice(l.from, l.from + l.fit.take).map((t) => t.number))
const pages = (u) => deal(u).filter((p) => p.type === 'page')

const set = {id: 'b1', type: 'set'}
const one = {id: 'b2', type: 'pictures', items: [112]}
const u = update([set, one])
const ps = pages(u)
const grp = ps.filter((p) => p.key.startsWith('1:gb2'))
check('a group of one is a page of its own, holding that picture', grp.length === 1 && shown(grp[0]).join() === '12')
const big = grp[0].lay[0].fit
check('and it takes the screen', big.tw > 25)
check('the sketch set no longer holds it', ps.filter((p) => !p.key.startsWith('1:g')).flatMap(shown).join() === '1,2,3,4,5,6,7,8,9,10,11')
const two = update([set, {id: 'b2', type: 'pictures', items: [111, 112]}])
check('two share one screen', pages(two).filter((p) => p.key.startsWith('1:g')).map((p) => shown(p).join()).join('|') === '11,12')
check('the group keeps its own order', shown(pages(update([set, {id: 'b2', type: 'pictures', items: [112, 111]}])).find((p) => p.key.startsWith('1:g'))).join() === '12,11')
const first = pages(update([{id: 'b2', type: 'pictures', items: [112]}, set]))
check('a group listed first is dealt first', first[0].key === '1:gb2-0')
const groups = pages(update([set, one, {id: 'b3', type: 'pictures', items: [111]}]))
check('two groups, each in its place', groups.slice(-2).map((p) => shown(p).join()).join('|') === '12|11')
check('a picture that is gone leaves no page', pages(update([set, {id: 'b2', type: 'pictures', items: [999]}])).every((p) => !p.key.startsWith('1:g')))

check('no group: dealt as before', JSON.stringify(deal(update([set]))) === JSON.stringify(deal(update([set, {id: 'b2', type: 'pictures', items: []}]))))

for (const n of [3, 7, 12]) {
  const m = pages(update([{id: 'b2', type: 'pictures', items: Array.from({length: n}, (_, i) => 101 + i), look: 'mosaic'}], n))
  const fit = m[0].lay[0].fit
  check(`a mosaic of ${n} is one screen with every picture`, m.length === 1 && fit.mosaic && fit.spots.length === n && new Set(fit.spots.map((s) => s.i)).size === n)
  check(`its boxes stay on the page (${n})`, fit.spots.every((s) => s.x >= -0.01 && s.y >= -0.01 && s.x + s.w <= m[0].lay[0].R.w + 0.01 && s.y + s.h <= m[0].lay[0].R.h + 0.01))
}
const setMosaic = {...update([set], 8), settings: parseDeck('{"inside":"mosaic"}')}
check('the sketch set can be a mosaic too', pages(setMosaic)[0].lay[0].fit.mosaic === true)

check('the phone has a row for each group', phoneOrder(u, room, u.settings, null).filter((b) => b.ref === 'g:b2').length === 1)

// Arrange by hand: a group page is taken over as boxes of that group, and resizing keeps its pictures
const hand = takeOver(grp[0], u.blocks, 'b2', 'six', deal(u)[0].tiles)
check('a group page can be taken over', hand?.boxes.length === 1 && hand.boxes[0].block === 'b2' && hand.boxes[0].part.join() === '0,1')
const small = {...hand, boxes: [{...hand.boxes[0], w: 30, h: 16}]}
const resized = pages({...u, layout: {v: 1, hand: {'h1': small}, locks: [], seeds: {}}})
const hp = resized.find((p) => p.hand)
check('a resized box holds the group’s picture at that size', !!hp && shown(hp).join() === '12' && hp.lay[0].R.w === 30)
check('and it is not dealt a second time', resized.flatMap(shown).filter((n) => n === 12).length === 1)

const json = validateBlocks(JSON.stringify([set, {...one, look: 'mosaic'}]))
check('a group is saved and read back', JSON.stringify(parseBlocks(json)) === json)
check('an arrangement that is not one is refused', (() => { try { validateBlocks(JSON.stringify([{...one, look: 'pile'}])); return false } catch { return true } })())
check('a setup keeps the group but not the pictures', stripNotes(parseBlocks(json))[1].items === undefined)
done()
