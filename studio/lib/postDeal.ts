import {dealForPost, type Candidate} from '../../src/lib/layout/dealForPost'
import type {Box, Inventory, Layout, Lattice, Measure, TextAmount} from '../../src/lib/layout/types'
import {bakeView, ensureIds} from './postLayoutOps'

/*
  Dealing for a post in the Layout view (docs/superpowers/specs/2026-12-09-deal-from-a-post-design.md).
  A re-deal holds the boxes the post has settled on (a pin, or locked), exactly where they are, and deals the
  rest of the post's counts around them. Mirror and flip are baked into the held boxes first, so they do not jump.
*/
/** The boxes a re-deal holds exactly where they are: locked ones and ones a still-existing body item is pinned to. */
function held(layout: Layout | null, body: unknown): {base: Layout | null; fixed: Box[]} {
  const base = layout ? ensureIds(bakeView(layout)) : null
  const keys = new Set((Array.isArray(body) ? body : []).flatMap((i: any) => (typeof i?._key === 'string' ? [i._key] : [])))
  const pinned = new Set(Object.entries(base?.pins ?? {}).flatMap(([k, id]) => (keys.has(k) ? [id] : []))) // a pin whose item left the post holds nothing
  return {base, fixed: base ? base.boxes.filter((b) => b.locked || (b.id && pinned.has(b.id))) : []}
}

/** With boxes picked, a deal holds every box that is not picked, exactly where it is (kept boxes and pins are not asked about). */
function heldBut(layout: Layout, picked: string[]): {base: Layout; fixed: Box[]} {
  const base = ensureIds(bakeView(layout))
  const chosen = new Set(picked)
  return {base, fixed: base.boxes.filter((b) => !(b.id && chosen.has(b.id)))}
}

export const heldBoxes = (layout: Layout | null, body: unknown): Box[] => held(layout, body).fixed

/**
 * `picked` (box ids): Shuffle deals only those boxes and holds every other box exactly where it is, whatever it is
 * (a pin on an unpicked box stays, one on a picked box goes). Without it, the boxes that are kept or pinned are held.
 */
export function dealCandidates(layout: Layout | null, body: unknown, lattice: Lattice, measure: Measure, baseSeed: number, opts: {inventory?: Inventory; amount?: TextAmount; loose?: number; picked?: string[]} = {}): Candidate[] {
  const {picked, ...rest} = opts
  const {base, fixed} = layout && picked ? heldBut(layout, picked) : held(layout, body)
  return dealForPost({body, lattice, measure, baseSeed, fixed, pins: base?.pins, headerFloor: fixed.length ? base?.headerUnits : 0, ...rest})
}
