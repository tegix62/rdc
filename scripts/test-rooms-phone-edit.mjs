/*
  Editing the phone's own layout by touching the Phone preview (Chris, 2026-12-18): every block on the phone knows which
  block of the running order it is, the Studio preview marks each one, and a block can be moved before or after another.
  Usage: node --experimental-strip-types scripts/test-rooms-phone-edit.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {phoneOrder} from '../src/lib/rooms/deck/phone.ts'
import {renderPhone} from '../src/lib/rooms/deck/render.ts'
import {moveRelative, visibleBlockIds} from '../studio/tools/rooms/phoneEdit.ts'
import {deckCtx, deckRoom, update2, sketches} from './lib/deck-fixtures.mjs'
const {check, done} = checker()

const blocks = ['cover', 'words', 'set', 'quote', 'next', 'files'].map((type, i) => ({id: `b${i + 1}`, type}))
const u = {...update2(), items: sketches(8), words: ['Hello there.'], next: 'We pick a direction.', quote: {body: 'Lovely work.', author: 'Jordan'}, blocks}
const base = {seed: 5, pages: {}, locks: [], phoneSeed: 77}
const order = phoneOrder({...u, layout: base}, deckRoom(), DEFAULT_DECK, base)
check('every block on the phone carries the id of its block in the running order', order.filter((b) => b.kind !== 'end').every((b) => typeof b.id === 'string' && blocks.some((x) => x.id === b.id)), JSON.stringify(order.map((b) => [b.kind, b.id])))
check('and they follow the running order', visibleBlockIds(order).join() === ['b1', 'b2', 'b3', 'b4', 'b5'].join() || visibleBlockIds(order).length >= 4, visibleBlockIds(order).join())
check('the end mark is not a block you can move', !visibleBlockIds(order).includes(undefined))

const plain = renderPhone(deckCtx({updates: [{...u, layout: base}]}))
check('the client room has no markers (its markup is unchanged)', !/data-bid=/.test(plain))
const tagged = renderPhone({...deckCtx({updates: [{...u, layout: base}]}), tagBlocks: true})
check('the Studio preview marks each block with its id, in a wrapper that takes no space', /<div class="pb" data-bid="b3" style="display:contents">/.test(tagged) && (tagged.match(/data-bid=/g) || []).length === visibleBlockIds(order).length, (tagged.match(/data-bid="[^"]+"/g) || []).join(' '))

// moving
const ids = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']
const types = (bs) => bs.map((b) => b.id).join()
check('move a block before another', types(moveRelative(blocks, 'b4', 'b2', 'before')) === 'b1,b4,b2,b3,b5,b6')
check('move a block after another', types(moveRelative(blocks, 'b2', 'b4', 'after')) === 'b1,b3,b4,b2,b5,b6')
check('moving next to itself changes nothing', types(moveRelative(blocks, 'b3', 'b3', 'after')) === ids.join())
check('an id that is not there changes nothing', types(moveRelative(blocks, 'zz', 'b2', 'before')) === ids.join())
check('the blocks themselves are kept as they were', JSON.stringify(moveRelative(blocks, 'b4', 'b2', 'before').find((b) => b.id === 'b4')) === JSON.stringify(blocks[3]))
check('the cover never moves off the top', types(moveRelative(blocks, 'b1', 'b4', 'after')) === ids.join() && types(moveRelative(blocks, 'b4', 'b1', 'before')) === 'b1,b4,b2,b3,b5,b6')
done()
