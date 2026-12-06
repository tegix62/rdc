import type {Inventory} from './types'

/** Seeded chance (mulberry32): the same seed gives the same sequence, in [0,1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (n: unknown): number => {
  const v = Math.floor(Number(n))
  return Number.isFinite(v) ? Math.min(60, Math.max(0, v)) : 0
}

/** Whole counts, 0..60 each; missing is 0. */
export function normalizeInventory(raw: Partial<Inventory>): Inventory {
  return {head: clamp(raw.head), text: clamp(raw.text), image: clamp(raw.image), video: clamp(raw.video), sketches: clamp(raw.sketches)}
}
