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
import {wordsOnCover} from '../src/lib/rooms/deck/blocks.ts'
import {deckCtx, deckRoom, update2, sketches} from './lib/deck-fixtures.mjs'
const {check, done} = checker()

const blocks = ['cover', 'words', 'set', 'quote', 'next', 'files'].map((type, i) => ({id: `b${i + 1}`, type}))
const u = {...update2(), items: sketches(8), words: ['Hello there.'], next: 'We pick a direction.', quote: {body: 'Lovely work.', author: 'Jordan'}, blocks}
const base = {seed: 5, pages: {}, locks: [], phoneSeed: 77}
const order = phoneOrder({...u, layout: base}, deckRoom(), DEFAULT_DECK, base)
check('every block on the phone carries the id of its block in the running order', order.filter((b) => b.kind !== 'end').every((b) => typeof b.id === 'string' && blocks.some((x) => x.id === b.id)), JSON.stringify(order.map((b) => [b.kind, b.id])))
check('and they follow the running order (the words ride the cover, so they have no block of their own)', visibleBlockIds(order).join() === 'b1,b3,b4,b5', visibleBlockIds(order).join())
check('the end mark has no id, so it is never a block to move', order.find((b) => b.kind === 'end')?.id === undefined)

const plain = renderPhone(deckCtx({updates: [{...u, layout: base}]}))
check('the client room has no markers (its markup is unchanged)', !/data-bid=/.test(plain))
const tagged = renderPhone({...deckCtx({updates: [{...u, layout: base}]}), tagBlocks: true})
check('the Studio preview marks each block with its id, in a wrapper that takes no space', /<div class="pb" data-bid="b3" style="display:contents">/.test(tagged) && (tagged.match(/data-bid=/g) || []).length === visibleBlockIds(order).length, (tagged.match(/data-bid="[^"]+"/g) || []).join(' '))

// moving
const ids = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']
const types = (bs) => bs.map((b) => b.id).join()
check('move a block before another', types(moveRelative(blocks, 'b5', 'b3', 'before')) === 'b1,b2,b5,b3,b4,b6')
check('move a block after another', types(moveRelative(blocks, 'b3', 'b5', 'after')) === 'b1,b2,b4,b5,b3,b6')
check('moving next to itself changes nothing', types(moveRelative(blocks, 'b3', 'b3', 'after')) === ids.join())
check('an id that is not there changes nothing', types(moveRelative(blocks, 'zz', 'b2', 'before')) === ids.join())
check('the blocks themselves are kept as they were', JSON.stringify(moveRelative(blocks, 'b5', 'b3', 'before').find((b) => b.id === 'b5')) === JSON.stringify(blocks[4]))
// the opening words ride the cover only while nothing but the cover, a video, files or questions comes before them
const active = ['cover', 'questions', 'video', 'words', 'set', 'quote', 'next'].map((type, i) => ({id: `a${i + 1}`, type}))
check('the default order keeps the words on the cover', wordsOnCover(active))
check('moving the sketches up past the questions would pull the words off the cover: they land after the words instead', (() => { const r = moveRelative(active, 'a5', 'a2', 'before'); return wordsOnCover(r) && r.findIndex((b) => b.id === 'a5') > r.findIndex((b) => b.id === 'a4') })(), types(moveRelative(active, 'a5', 'a2', 'before')))
check('dropping a block on the top half of the cover does the same', wordsOnCover(moveRelative(active, 'a6', 'a1', 'after')))
check('a move that keeps the words on the cover is left as asked', types(moveRelative(active, 'a7', 'a5', 'before')) === 'a1,a2,a3,a4,a7,a5,a6')
check('the cover never moves off the top', types(moveRelative(blocks, 'b1', 'b4', 'after')) === ids.join() && types(moveRelative(blocks, 'b4', 'b1', 'before')) === 'b1,b2,b4,b3,b5,b6')
done()
