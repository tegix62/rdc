import {postInventory} from '../../src/lib/layout/postInventory'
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
