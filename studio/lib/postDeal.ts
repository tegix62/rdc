import {dealForPost, type Candidate} from '../../src/lib/layout/dealForPost'
import {postInventory} from '../../src/lib/layout/postInventory'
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

export const heldBoxes = (layout: Layout | null, body: unknown): Box[] => held(layout, body).fixed

export function dealCandidates(layout: Layout | null, body: unknown, lattice: Lattice, measure: Measure, baseSeed: number, opts: {inventory?: Inventory; amount?: TextAmount; loose?: number} = {}): Candidate[] {
  const {base, fixed} = held(layout, body)
  return dealForPost({body, lattice, measure, baseSeed, fixed, pins: base?.pins, headerFloor: fixed.length ? base?.headerUnits : 0, ...opts})
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A layout dealt for a post says what it was dealt for; null when it was not, or the post still matches. */
export function countsChanged(layout: Layout | null, body: unknown): string | null {
  const was = layout?.forPost
  if (!was) return null
  const now = postInventory(body).inventory
  if (now.image !== was.image) return `The post now has ${plural(now.image, 'picture')}; this layout was dealt for ${was.image}.`
  if (now.video !== was.video) return `The post now has ${plural(now.video, 'video')}; this layout was dealt for ${was.video}.`
  if (now.text !== was.text) return `The post now needs ${plural(now.text, 'text box', 'text boxes')}; this layout was dealt for ${was.text}.`
  return null
}

/** What a deal reads from the post, for the line above the candidates; a header image is named, as it is not in the body. */
export function countsLine(body: unknown): string {
  const {inventory: i, words} = postInventory(body)
  const header = Array.isArray(body) && body.some((b: any) => b?._header === true)
  const pictures = header
    ? i.image > 1 ? `${plural(i.image, 'picture')} (header image, ${i.image - 1} in the body)` : `${plural(i.image, 'picture')} (header image), 0 in the body`
    : plural(i.image, 'picture')
  return [pictures, ...(i.video ? [plural(i.video, 'video')] : []), plural(words, 'word')].join(', ')
}
