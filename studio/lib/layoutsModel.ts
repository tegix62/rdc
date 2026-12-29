/*
  What is left of the removed Layouts tool that the Pages tool still uses (through postLayoutOps.ts):
  a layout's lattice, taking a box out, and dealing one box in. No React in it, so
  scripts/test-layout-core.mjs can check it.
*/
import {deal} from '../../src/lib/layout/deal'
import {LATTICES, buildLattice} from '../../src/lib/layout/lattices'
import type {Kind, Lattice, Layout, Measure, TextAmount} from '../../src/lib/layout/types'

/** The lattice a layout was dealt on: Chris's own travel inside the layout, the built-in ones by id. */
export const layoutLattice = (l: Layout): Lattice => (l.latticeDef ? buildLattice(l.latticeDef) : LATTICES[l.latticeId])

/** The layout without box `i`; the inventory it records goes down with it. */
export function removeBox(l: Layout, i: number): Layout {
  if (i < 0 || i >= l.boxes.length) return l
  const out: Layout = JSON.parse(JSON.stringify(l))
  const [gone] = out.boxes.splice(i, 1)
  if (gone.kind === 'sketches') out.inventory.sketches = 0
  else out.inventory[gone.kind] = Math.max(0, out.inventory[gone.kind] - 1)
  return out
}

/**
  One more piece, dealt around everything already there (every box is held).
  A header that would push the body down does not fit the strip: undefined.
*/
export function addPiece(l: Layout, kind: Kind, measure: Measure, amount: TextAmount, seed: number): Layout | undefined {
  /* one sketches box a layout (the dealer places one); a new one is 6 tiles, given the plain grid so a post may fill it */
  if (kind === 'sketches' && (l.boxes.some((b) => b.kind === 'sketches') || l.inventory.sketches > 0)) return undefined
  const out = deal({
    lattice: layoutLattice(l), inventory: {...l.inventory, [kind]: kind === 'sketches' ? 6 : l.inventory[kind] + 1}, seed, loose: l.loose, amount,
    measure, fixed: l.boxes, headerFloor: l.headerUnits,
  })
  if (out.headerUnits > l.headerUnits) return undefined
  if (kind === 'sketches') {
    const i = out.boxes.findIndex((b) => b.kind === 'sketches')
    if (i < 0) return undefined
    out.boxes[i] = {...out.boxes[i], set: 'grid'}
  }
  return out
}
