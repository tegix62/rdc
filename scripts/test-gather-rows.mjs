/*
  The gather's rows at rest (src/lib/gatherRows.ts), loaded straight into
  Node so the room deck can use them for sketch sets.
  Usage: node scripts/test-gather-rows.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import {gatherRows} from '../src/lib/gatherRows.ts'
const {check, done} = checker()

const boxes = gatherRows([{id: 'a', aspect: 1}, {id: 'b', aspect: 2}, {id: 'c', aspect: 1}], 0, 0, 400, 100, 0)
const rows = Object.values(Object.groupBy(boxes, (b) => b.y))
check('every row is flush with the width', rows.every((r) => Math.abs(r.reduce((s, b) => s + b.w, 0) - 400) < 1e-6), JSON.stringify(boxes))
check('every box keeps its piece shape', boxes.every((b) => Math.abs(b.w / b.h - ({a: 1, b: 2, c: 1})[b.id]) < 1e-6))
done()
