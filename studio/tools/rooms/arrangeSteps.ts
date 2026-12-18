/*
  Arranging a hand page with buttons: one column or one module row at a time, and one step bigger or smaller. Pure,
  and built on the same moves the drag uses (hand.ts), so snapping, the field edges and the overlap rules are the
  drag's own. With Snap to grid off a step is 1 unit.
*/
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks.ts'
import {LATTICES, type LatticeName} from '../../../src/lib/rooms/deck/grid.ts'
import {moveHandBox, resizeHandCorner} from '../../../src/lib/rooms/deck/hand.ts'
import type {HandPage} from '../../../src/lib/rooms/deck/types.ts'

export type Dir = 'left' | 'right' | 'up' | 'down'

/** Wide's module rows, as hand.ts holds them: tops at 0, 10, 20, each 8 high. */
const ROW_TOPS = [0, 10, 20]
const ROW_ENDS = ROW_TOPS.map((t) => t + 8)
const FIELD_W = 58
const FREE_STEP = 1

const starts = (lattice: LatticeName) => LATTICES[lattice].cols.map((c) => c.s)
const ends = (lattice: LatticeName) => LATTICES[lattice].cols.map((c) => c.s + c.w)
const after = (xs: number[], v: number) => xs.find((x) => x > v)
const before = (xs: number[], v: number) => [...xs].reverse().find((x) => x < v)

export function nudgeBox(h: HandPage, blocks: BlockSpec[], i: number, dir: Dir, lattice: LatticeName): HandPage {
  const b = h.boxes[i]
  if (!b) return h
  const horizontal = dir === 'left' || dir === 'right'
  const forward = dir === 'right' || dir === 'down'
  let to: number | undefined
  if (h.free) to = (horizontal ? b.x : b.y) + (forward ? FREE_STEP : -FREE_STEP)
  else to = horizontal ? (forward ? after(starts(lattice), b.x) : before(starts(lattice), b.x)) : (forward ? after(ROW_TOPS, b.y) : before(ROW_TOPS, b.y))
  if (to == null) return h
  const [dx, dy] = horizontal ? [to - b.x, 0] : [0, to - b.y]
  return moveHandBox(h, blocks, i, dx, dy, lattice)
}

/** One step bigger or smaller, the bottom right corner moving: the next column end and the next row end, or 2 units with Snap off. */
export function sizeBox(h: HandPage, blocks: BlockSpec[], i: number, grow: boolean, lattice: LatticeName): HandPage {
  const b = h.boxes[i]
  if (!b) return h
  const right = b.x + b.w
  const bottom = b.y + b.h
  let toRight: number | undefined
  let toBottom: number | undefined
  if (h.free) {
    toRight = right + (grow ? 2 : -2)
    toBottom = bottom + (grow ? 2 : -2)
  } else if (grow) {
    toRight = after(ends(lattice), right)
    toBottom = after(ROW_ENDS, bottom)
  } else {
    toRight = before(ends(lattice).filter((e) => e > b.x), right)
    toBottom = before(ROW_ENDS.filter((e) => e > b.y), bottom)
  }
  const dx = toRight == null || toRight > FIELD_W ? 0 : toRight - right
  const dy = toBottom == null ? 0 : toBottom - bottom
  if (!dx && !dy) return h
  return resizeHandCorner(h, blocks, i, 'br', dx, dy, lattice)
}

/** Two boxes trade places: each takes the other's spot and size, so nothing new overlaps. Which block is which stays. */
export function swapBoxes(h: HandPage, i: number, j: number): HandPage {
  const a = h.boxes[i], b = h.boxes[j]
  if (!a || !b || i === j) return h
  const boxes = h.boxes.map((x, k) => (k === i ? {...x, x: b.x, y: b.y, w: b.w, h: b.h} : k === j ? {...x, x: a.x, y: a.y, w: a.w, h: a.h} : x))
  return {...h, boxes}
}
