/*
  Chris's own lattices in Rooms: the settings accept a lattice definition, a bad one is refused in plain words,
  a room deals and draws on it (and on Six after it, nothing left over), and a hand page snaps to its lines.
  Usage: node scripts/test-rooms-custom-lattice.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {DEFAULT_DECK, parseDeck, validateDeck, deckLayerOf} from '../src/lib/rooms/deckData.ts'
import {composeRoom} from '../src/lib/rooms/deck/compose.ts'
import {renderPages} from '../src/lib/rooms/deck/render.ts'
import {LATTICES, sharedFor} from '../src/lib/rooms/deck/grid.ts'
import {deckCtx, deckRoom, sketches, update} from './lib/deck-fixtures.mjs'

const {check, done} = checker()
// 58 wide: 5 columns of 10 with 2-unit gaps is 58; 4 columns of 13 with gaps of 2 is 58
const five = {id: 'five', name: 'Five', unitPx: 10, widthUnits: 58, headerUnits: 10, layers: [{count: 5, colUnits: 10, gapUnits: 2}]}
const wrong = {...five, id: 'wide', widthUnits: 52, layers: [{count: 3, colUnits: 16, gapUnits: 2}]}
const two = {...five, id: 'two', layers: [{count: 2, colUnits: 28, gapUnits: 2}]}

check('a layer of 5 columns is the one the deck deals on', deckLayerOf(five) === 0)
check('a 52 unit lattice is not usable', deckLayerOf(wrong) === null)
check('a lattice with only 2 columns is not usable', deckLayerOf(two) === null)

const ok = JSON.parse(validateDeck(JSON.stringify({lattice: 'custom', latticeDef: five}), {partial: true}))
check('settings with a good lattice are accepted and kept', ok.lattice === 'custom' && ok.latticeDef.id === 'five')
const bad = (j) => { try { validateDeck(JSON.stringify(j), {partial: true}); return '' } catch (e) { return e.message } }
check('a custom grid with no lattice is refused', /needs its lattice/.test(bad({lattice: 'custom'})))
check('a lattice 52 wide is refused in words', /58 units/.test(bad({lattice: 'custom', latticeDef: wrong})))
check('a lattice that does not add up is refused in words', /units wide, not/.test(bad({lattice: 'custom', latticeDef: {...five, layers: [{count: 5, colUnits: 9, gapUnits: 2}]}})))

const parsed = parseDeck(JSON.stringify({lattice: 'six'}), JSON.stringify({lattice: 'custom', latticeDef: five}))
check('an update on a custom lattice reads back whole', parsed.lattice === 'custom' && parsed.latticeDef.id === 'five')
check('an update that goes back to Six drops the lattice', !('latticeDef' in parseDeck(JSON.stringify({lattice: 'custom', latticeDef: five}), JSON.stringify({lattice: 'six'}))))
check('custom with no usable definition reads as Six', parseDeck(JSON.stringify({lattice: 'custom'})).lattice === 'six')

// deal and draw on it
const room = () => deckRoom()
const upd = (settings) => update({number: 1, phase: 'Choosing a direction', words: ['Two directions.'], settings, items: sketches(8)})
const settings = {...DEFAULT_DECK, lattice: 'custom', latticeDef: five}
let html = ''
let pages = []
try {
  pages = composeRoom(room(), [upd(settings)])
  html = renderPages(pages, deckCtx({room: room(), updates: [upd(settings)]}))
} catch (e) { check('a room deals and draws on a custom lattice', false, e.message) }
check('a room deals and draws on a custom lattice', pages.length >= 2 && html.length > 1000)
check('its columns are the five of the lattice', LATTICES.custom.groups.length === 5, String(LATTICES.custom.groups.length))
check('hand pages snap to the lattice, not to Six', sharedFor('custom').id === 'five')
const six = composeRoom(room(), [upd({...DEFAULT_DECK})])
check('and Six is Six again afterwards', JSON.stringify(six.map((p) => p.lay.map((l) => l.R.x))) === JSON.stringify(composeRoom(room(), [upd({...DEFAULT_DECK})]).map((p) => p.lay.map((l) => l.R.x))))

// ---- phone half width
import {parseLayout} from '../src/lib/rooms/deckData.ts'
import {setPhoneHalf, deal} from '../src/lib/rooms/deck/steer.ts'
import {renderPhone} from '../src/lib/rooms/deck/render.ts'
const base = {seed: 5, pages: {}, locks: [], phoneSeed: 3}
check('a layout with half width blocks reads back', JSON.stringify(parseLayout(JSON.stringify({...base, phoneHalf: ['nA', 'nB']})).phoneHalf) === '["nA","nB"]')
check('a bad half width list is dropped, the layout stays', parseLayout(JSON.stringify({...base, phoneHalf: [1, 2]})) !== null && !parseLayout(JSON.stringify({...base, phoneHalf: [1, 2]})).phoneHalf)
check('setPhoneHalf adds and removes', setPhoneHalf(base, 'a', true).phoneHalf[0] === 'a' && !('phoneHalf' in setPhoneHalf(setPhoneHalf(base, 'a', true), 'a', false)))
check('Shuffle all layouts keeps half width', deal(setPhoneHalf(base, 'a', true), () => 0.4).phoneHalf?.[0] === 'a')
const blocks = [{id: 'c', type: 'cover'}, {id: 'nA', type: 'note', heading: 'One', text: 'First.'}, {id: 'nB', type: 'note', heading: 'Two', text: 'Second.'}, {id: 'nC', type: 'note', heading: 'Three', text: 'Third.'}]
const phone = (half) => renderPhone(deckCtx({room: room(), updates: [update({number: 1, phase: 'Choosing a direction', words: ['x'], blocks, layout: {...base, ...(half ? {phoneHalf: half} : {})}})]}))
check('without half width every block is full', !phone(null).includes('half c3'))
check('two half blocks sit side by side', (phone(['nA', 'nB']).match(/class="half c3/g) || []).length === 2)
check('three in a row: two pair, the third stays full', (phone(['nA', 'nB', 'nC']).match(/class="half c3/g) || []).length === 2)
check('one half block alone stays full', !phone(['nA']).includes('half c3'))
done()
