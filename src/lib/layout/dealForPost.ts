import {deal} from './deal'
import {postInventory} from './postInventory'
import {postCells} from './postFlow'
import type {Box, Inventory, Lattice, Layout, Measure, TextAmount} from './types'

/*
  Candidate grids for a post, dealt from its own counts
  (docs/superpowers/specs/2026-12-09-deal-from-a-post-design.md). The dealer is not changed and nothing is
  ranked: a candidate is chance, filtered only by the one hard test, postFits.
*/

/** Every picture and every piece of text lands in a box of the layout (none left below the grid), as the page places them. */
export function postFits(layout: Layout, body: unknown): boolean {
  /* a piece with nothing visible (the editor's empty paragraph) needs no box */
  const seen = (p: any) => (p?.items ?? []).some((i: any) => i?._type !== 'block' || (Array.isArray(i.children) && i.children.some((c: any) => typeof c?.text === 'string' && c.text.trim())))
  return postCells(layout, body).rest.every((p) => !seen(p))
}

export type Candidate = {layout: Layout; seed: number; fits: boolean}

export function dealForPost(input: {
  body: unknown; lattice: Lattice; measure: Measure; baseSeed: number
  count?: number; tries?: number
  /** Boxes held where they are; the rest of the post's counts are dealt around them. */
  fixed?: Box[]
  /** Pins of the layout being replaced (body _key -> box id); kept where the box is held and the item still exists. */
  pins?: Record<string, string>
  headerFloor?: number
  /** Counts, text amount and Loose to deal instead of the post's own (the panel's steppers); a candidate records the counts it was dealt for. */
  inventory?: Inventory
  amount?: TextAmount
  loose?: number
}): Candidate[] {
  const {body, lattice, measure, baseSeed} = input
  const count = input.count ?? 4
  const tries = input.tries ?? 12
  const own = postInventory(body)
  const inventory = input.inventory ?? own.inventory
  const amount = input.amount ?? own.amount
  const loose = input.loose ?? 0
  const keys = new Set((Array.isArray(body) ? body : []).flatMap((i: any) => (typeof i?._key === 'string' ? [i._key] : [])))
  const held = new Set((input.fixed ?? []).flatMap((b) => (b.id ? [b.id] : [])))
  const pins = Object.fromEntries(Object.entries(input.pins ?? {}).filter(([k, id]) => keys.has(k) && held.has(id)))
  const out: Candidate[] = []
  for (let slot = 0; slot < count; slot++) {
    let last: Candidate | null = null
    for (let t = 0; t < tries; t++) {
      const seed = baseSeed + slot * tries + t
      const dealt = deal({lattice, inventory, seed, loose, amount, measure, fixed: input.fixed, headerFloor: input.headerFloor})
      const layout: Layout = {...dealt, forPost: {...own.inventory}, ...(Object.keys(pins).length ? {pins} : {})}
      last = {layout, seed, fits: postFits(layout, body)}
      if (last.fits) break
    }
    out.push(last!)
  }
  return out
}
