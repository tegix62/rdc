/*
  Arranging a hand page with buttons (plan 2026-12-17-rooms-phone-layout-slice-2, task 3): one column or row at a time,
  bigger and smaller, over the existing hand-page rules. Pure.
  Usage: node --experimental-strip-types scripts/test-rooms-arrange.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {setFree} from '../src/lib/rooms/deck/hand.ts'
import {nudgeBox, sizeBox, swapBoxes} from '../studio/tools/rooms/arrangeSteps.ts'
const {check, done} = checker()

const ORDER = defaultOrder('active')
const idOf = (t) => ORDER.find((b) => b.type === t).id
const page = (extra = {}) => ({after: null, boxes: [{block: idOf('words'), x: 0, y: 0, w: 8, h: 8}, {block: idOf('set'), x: 20, y: 10, w: 18, h: 8}], ...extra})
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const box = (h, i) => h.boxes[i]

// trading places: each box takes the other's spot and size; what each box is stays
const sw = swapBoxes(page(), ORDER, 0, 1)
check('swap trades the two boxes\' places and sizes and keeps which block is which', box(sw, 0).block === idOf('words') && box(sw, 1).block === idOf('set') && box(sw, 0).x === 20 && box(sw, 0).y === 10 && box(sw, 0).w === 18 && box(sw, 1).x === 0 && box(sw, 1).w === 8, JSON.stringify(sw.boxes))
check('swapping twice is the same page', same(swapBoxes(swapBoxes(page(), ORDER, 0, 1), ORDER, 0, 1), page()))
check('swapping a box with itself, or with one that is not there, changes nothing', same(swapBoxes(page(), ORDER, 0, 0), page()) && same(swapBoxes(page(), ORDER, 0, 5), page()))
// a swap that the edit rules would refuse is refused: text needs 8 units across and pictures 4, and nothing new may overlap
const narrowSet = {after: null, boxes: [{block: idOf('words'), x: 0, y: 0, w: 8, h: 8}, {block: idOf('set'), x: 20, y: 0, w: 4, h: 8}], free: true}
check('a swap that would leave text narrower than 8 units is refused', same(swapBoxes(narrowSet, ORDER, 0, 1), narrowSet))
const stacked = {after: null, boxes: [{block: idOf('words'), x: 0, y: 0, w: 18, h: 8}, {block: idOf('set'), x: 0, y: 0, w: 18, h: 8}, {block: idOf('next'), x: 40, y: 10, w: 18, h: 8}]}
check('a swap that puts text on text is refused (a picture may sit over text, text may not sit on text)', same(swapBoxes(stacked, ORDER, 1, 2), stacked))
const parts = {after: null, boxes: [{block: idOf('words'), part: [0, 3], x: 0, y: 0, w: 18, h: 8}, {block: idOf('words'), part: [3, 6], x: 20, y: 0, w: 18, h: 8}]}
check('two parts of one block never swap (their order is the reading order)', same(swapBoxes(parts, ORDER, 0, 1), parts))
const two = {after: null, boxes: [{block: idOf('set'), part: [0, 1], x: 0, y: 0, w: 18, h: 8}, {block: idOf('set'), part: [1, 2], x: 20, y: 0, w: 28, h: 18}]}
check('two pictures of one Media do trade places', box(swapBoxes(two, ORDER, 0, 1), 0).w === 28 && box(swapBoxes(two, ORDER, 0, 1), 0).part[0] === 0)
check('the page keeps its other fields (free, after)', swapBoxes(page({free: true, after: 'b3'}), ORDER, 0, 1).free === true && swapBoxes(page({free: true, after: 'b3'}), ORDER, 0, 1).after === 'b3')

const right = nudgeBox(page(), ORDER, 0, 'right', 'six')
check('nudge right moves one column (x 0 to 10), the rest of the box and the other box stay', box(right, 0).x === 10 && box(right, 0).y === 0 && box(right, 0).w === 8 && box(right, 0).h === 8 && same(box(right, 1), box(page(), 1)), JSON.stringify(box(right, 0)))
check('nudge left at the left edge changes nothing and does not throw', same(nudgeBox(page(), ORDER, 0, 'left', 'six'), page()))
const down = nudgeBox(page(), ORDER, 0, 'down', 'six')
check('nudge down moves one module row (y 0 to 10)', box(down, 0).y === 10 && box(down, 0).x === 0, JSON.stringify(box(down, 0)))
check('nudge up at the top changes nothing', same(nudgeBox(page(), ORDER, 0, 'up', 'six'), page()))
const free = nudgeBox(setFree(page(), true), ORDER, 0, 'right', 'six')
check('with Snap to grid off, a nudge moves by 1 unit', box(free, 0).x === 1, JSON.stringify(box(free, 0)))

const grown = sizeBox(page(), ORDER, 0, true, 'six')
check('Bigger widens to the next column end and lengthens to the next row end', box(grown, 0).w > 8 && box(grown, 0).h >= 8 && box(grown, 0).x === 0, JSON.stringify(box(grown, 0)))
let h = page()
for (let i = 0; i < 12; i++) h = sizeBox(h, ORDER, 0, false, 'six')
check('Smaller never goes below one column wide and one row high', box(h, 0).w >= 8 && box(h, 0).h >= 8, JSON.stringify(box(h, 0)))
let big = page()
for (let i = 0; i < 12; i++) big = sizeBox(big, ORDER, 0, true, 'six')
check('Bigger stops at the field edge (right edge 58, bottom 28)', box(big, 0).x + box(big, 0).w <= 58 && box(big, 0).y + box(big, 0).h <= 28, JSON.stringify(box(big, 0)))
let sweep = true
try { for (const d of ['left', 'right', 'up', 'down']) for (const lat of ['six', 'rail']) for (const i of [0, 1]) nudgeBox(page(), ORDER, i, d, lat) } catch { sweep = false }
check('no direction, box or grid throws, overlapping boxes included', sweep)
done()
