import {postInventory, postTextChars} from '../../src/lib/layout/postInventory'
import type {Inventory, TextAmount} from '../../src/lib/layout/types'

/* Where the Deal panel starts: the lattice Chris made the default (shared with the Layouts tool) and the post's own counts. */
export const DEFAULT_LATTICE_KEY = 'rdc.layouts.defaultLattice'

/** The stored default if there is such a lattice, else the Post lattice. */
export function startLattice(stored: string | null, available: string[]): string {
  return stored && available.includes(stored) ? stored : 'post'
}

/** The counts and text amount the post itself holds, for the panel's steppers to start from. */
export function startCounts(body: unknown): {inventory: Inventory; amount: TextAmount} {
  const {inventory, amount} = postInventory(body)
  return {inventory, amount}
}

/* Text amount on a post that has words: the length of a box's text is the post's own share, scaled by how far the chosen amount is from the post's own. */
const AMOUNT_SCALE: Record<TextAmount, number> = {little: 0.5, some: 1, lots: 2}

/** Characters of text each of `boxes` text boxes is dealt with: the post's words shared out, then Little/Some/Lots against the post's own amount. */
export function textCharsPerBox(body: unknown, boxes: number, amount: TextAmount): number {
  const own = postInventory(body).amount
  return (postTextChars(body) / Math.max(1, boxes)) * (AMOUNT_SCALE[amount] / AMOUNT_SCALE[own])
}
