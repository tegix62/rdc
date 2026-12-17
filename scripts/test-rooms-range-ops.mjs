/*
  Editor tools for long sketch sets, the pure part (plan 2026-12-17 slice 12): which numbers a typed range means, and
  the new order after moving or reversing a selection.
  Usage: node --experimental-strip-types scripts/test-rooms-range-ops.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {parseNumbers, moveTo, reverseSelected} from '../studio/tools/rooms/rangeOps.ts'
const {check, done} = checker()
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)

check('"40 to 60" is the whole run', eq(parseNumbers('40 to 60', 1, 200).slice(0, 2), [40, 41]) && parseNumbers('40 to 60', 1, 200).length === 21)
check('a dash and a comma list work too: 5-7, 10, 12 to 13', eq(parseNumbers('5-7, 10, 12 to 13', 1, 200), [5, 6, 7, 10, 12, 13]))
check('a backwards range is read the right way round', eq(parseNumbers('9 to 7', 1, 20), [7, 8, 9]))
check('numbers outside the set are dropped, never invented', eq(parseNumbers('0 to 3, 18 to 25', 1, 20), [1, 2, 3, 18, 19, 20]))
check('words and blanks read as nothing', eq(parseNumbers('abc', 1, 20), []) && eq(parseNumbers('', 1, 20), []))
check('a repeated number appears once', eq(parseNumbers('3, 3, 2 to 4', 1, 20), [2, 3, 4]))

const order = [10, 11, 12, 13, 14, 15]   // item ids in sketch order
check('move to front keeps the selection in its own order', eq(moveTo(order, [13, 11], 'front'), [11, 13, 10, 12, 14, 15]))
check('move to end', eq(moveTo(order, [11, 13], 'end'), [10, 12, 14, 15, 11, 13]))
check('move to position 2: the selection starts there', eq(moveTo(order, [14, 15], 2), [10, 14, 15, 11, 12, 13]))
check('move to a position past the end lands at the end', eq(moveTo(order, [10], 99), [11, 12, 13, 14, 15, 10]))
check('a position below 1 is the front', eq(moveTo(order, [15], 0), [15, 10, 11, 12, 13, 14]))
check('moving nothing changes nothing', eq(moveTo(order, [], 'front'), order))
check('every id appears once after a move', new Set(moveTo(order, [12, 14], 3)).size === 6)
check('reverse the selected only, each keeping its slot', eq(reverseSelected(order, [11, 12, 14]), [10, 14, 12, 13, 11, 15]))
check('reverse of one is the same', eq(reverseSelected(order, [12]), order))
done()
