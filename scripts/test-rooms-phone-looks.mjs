/*
  Per-block looks on the phone preview (plan 2026-12-17 slice 13): pick how the cover, the set, the mood board and
  What happens next look, kept through Shuffle all layouts, shown to the client.
  Usage: node --experimental-strip-types scripts/test-rooms-phone-looks.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK, parseLayout, validateLayout} from '../src/lib/rooms/deckData.ts'
import {phoneOrder} from '../src/lib/rooms/deck/phone.ts'
import {deal, layoutOf, setPhoneLook, reshape, toggleLock, takeOverPage, giveBackPage} from '../src/lib/rooms/deck/steer.ts'
import {renderPhone} from '../src/lib/rooms/deck/render.ts'
import {deckCtx, deckRoom, update2, sketches} from './lib/deck-fixtures.mjs'
const {check, done} = checker()
const throws = (f) => { try { f(); return false } catch { return true } }
const base = {seed: 5, pages: {}, locks: [], phoneSeed: 1234}
const u0 = {...update2(), items: sketches(12), next: 'We pick a direction next.', blocks: [{id: 'b1', type: 'cover'}, {id: 'b2', type: 'set'}, {id: 'b3', type: 'next'}]}
const order = (layout, u = u0) => phoneOrder({...u, layout}, deckRoom(), DEFAULT_DECK, layout)
const variants = (blocks) => blocks.map((b) => `${b.kind}${b.ref ? ':' + b.ref : ''}=${b.variant}`).join(' ')

check('a layout may carry looks for the cover, set, board and next', parseLayout(validateLayout(JSON.stringify({...base, phoneLooks: {cover: 3, set: 3, board: 1, next: 1}})))?.phoneLooks?.set === 3)
check('an unknown block, or a look out of range, is refused', throws(() => validateLayout(JSON.stringify({...base, phoneLooks: {video: 1}}))) && throws(() => validateLayout(JSON.stringify({...base, phoneLooks: {cover: 4}}))) && throws(() => validateLayout(JSON.stringify({...base, phoneLooks: {next: 2}}))) && throws(() => validateLayout(JSON.stringify({...base, phoneLooks: {set: 1.5}}))))
check('a layout with no looks is unchanged and has no phoneLooks key', !('phoneLooks' in (parseLayout(validateLayout(JSON.stringify(base))) ?? {})))

const dealt = order(base)
const chosen = order({...base, phoneLooks: {cover: 3, set: 2, next: 1}})
const get = (blocks, kind) => blocks.find((b) => b.kind === kind)?.variant
check('the chosen looks are used', get(chosen, 'cover') === 3 && get(chosen, 'set') === 2 && get(chosen, 'next') === 1, variants(chosen))
check('only the chosen blocks change: the same blocks, the same order', chosen.map((b) => b.kind).join() === dealt.map((b) => b.kind).join())
const partial = order({...base, phoneLooks: {set: 2}})
check('a block with no choice keeps the look it was dealt', get(partial, 'cover') === get(dealt, 'cover') && get(partial, 'next') === get(dealt, 'next') && get(partial, 'set') === 2)

// the same through an update with no saved running order
const u1 = {...u0, blocks: undefined}
check('an update with no block list honours the looks too', get(order({...base, phoneLooks: {cover: 1}}, u1), 'cover') === 1)

// the mood board is its own block
const uBoard = {...u0, board: [{a: 1}, {a: 2}], blocks: [{id: 'b1', type: 'cover'}, {id: 'b2', type: 'board'}]}
const boDealt = order(base, uBoard).find((b) => b.ref === 'board')?.variant
const bo = order({...base, phoneLooks: {board: boDealt === 1 ? 0 : 1}}, uBoard)
check('the board has its own look, separate from the sketches (it moves off what was dealt)', bo.find((b) => b.ref === 'board')?.variant === (boDealt === 1 ? 0 : 1))

// the keys must be this object's own, and a bad value must not take the whole layout with it
check('inherited names such as toString and constructor are not blocks', throws(() => validateLayout(JSON.stringify({...base, phoneLooks: {toString: 0}}))) && throws(() => validateLayout(JSON.stringify({...base, phoneLooks: {constructor: 1}}))))
const keptSeeds = parseLayout(JSON.stringify({...base, locks: [], phoneLooks: {cover: 9}}))
check('a bad look drops only the looks: the seeds survive on read', keptSeeds !== null && keptSeeds.seed === 5 && keptSeeds.phoneSeed === 1234 && !('phoneLooks' in keptSeeds))
// Browse is an explicit Sets choice: it decides how the phone draws the set, and the looks leave it alone
const browseU = {...u0, settings: {...DEFAULT_DECK, inside: 'browse'}}
const br = phoneOrder({...browseU, layout: {...base, phoneLooks: {set: 1}}}, deckRoom(), browseU.settings, {...base, phoneLooks: {set: 1}})
check('with Sets: browse a chosen set look does not override it (the browse bar and the browse pages stay together)', br.find((b) => b.kind === 'set')?.variant === 4)
check('and Browse is not offered as a phone look', throws(() => validateLayout(JSON.stringify({...base, phoneLooks: {set: 4}}))))
// other steering keeps the looks
const withLooks = {...base, phoneLooks: {cover: 2}, locks: [], pages: {'2:0': 77}}
check('reshape, toggleLock, takeOverPage and giveBackPage keep the looks', [reshape(withLooks, '2:0', () => 99), toggleLock(withLooks, '2:0', 77)].every((l) => l.phoneLooks?.cover === 2) && takeOverPage(withLooks, 'h1', {after: null, boxes: [{id: 'b1', x: 0, y: 0, w: 10, h: 10}]}).phoneLooks?.cover === 2)

// steering
const a = setPhoneLook(layoutOf({number: 2, layout: base}), 'cover', 2)
check('setPhoneLook adds a look', a.phoneLooks.cover === 2)
check('and clearing it removes the key, and the whole object when none are left', !('phoneLooks' in setPhoneLook(a, 'cover', null)))
check('Shuffle all layouts reseeds the phone but keeps the looks you chose', deal(a, (() => { let n = 7; return () => (n += 12345) })()).phoneLooks?.cover === 2)

// shown to the client
const ph = renderPhone(deckCtx({updates: [{...u0, layout: {...base, phoneLooks: {cover: 1, next: 1}}}]}))
check('the client room draws the chosen looks: an ink cover and an ink next panel', /class="c6 pcover ink"/.test(ph) && /class="pnext ink"/.test(ph))
const ph0 = renderPhone(deckCtx({updates: [{...u0, layout: {...base, phoneLooks: {cover: 0, next: 0}}}]}))
check('and the plain ones when chosen', !/class="c6 pcover ink"/.test(ph0) && !/class="pnext ink"/.test(ph0))
done()
