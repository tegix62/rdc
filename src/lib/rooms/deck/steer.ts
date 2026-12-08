/*
  STEERING THE DEALER (spec 2026-12-08, section 3): Deal reseeds every
  unlocked page of an update, Reshape reseeds one page (the pages after it
  re-flow by themselves), Lock keeps a page's seed through Deal. Pure: the
  Rooms tool saves the result as the update's layout_json.
*/
import type {Layout} from '../deckData.ts';
import {seedFor} from './grid.ts';
import type {DeckUpdate} from './types.ts';

/** A source of whole numbers from 0 to 2^32 - 1 (crypto in the tool, a counter in tests). */
export type Rand = () => number;

/** The update's saved layout, or the one the client already sees for an unsaved update. */
export function layoutOf(u: Pick<DeckUpdate, 'number' | 'layout'>): Layout {
  if (u.layout) return u.layout;
  return {seed: u.number * 7919 + 1, pages: {}, locks: [], phoneSeed: seedFor(null, u.number, `p${u.number}`)};
}

export function deal(l: Layout, rand: Rand): Layout {
  const pages: Record<string, number> = {};
  for (const k of l.locks) if (l.pages[k] != null) pages[k] = l.pages[k];
  // A lock means "keep this look": the update-wide draws (the set's grid or
  // cluster, the colour of What happens next) stay with it.
  const n = l.locks.length ? Number(l.locks[0].split(':')[0]) : NaN;
  if (Number.isInteger(n)) for (const k of [`${n}:mode`, `${n}:nx`]) pages[k] = l.pages[k] ?? seedFor(l, n, k);
  let seed = rand() >>> 0;
  if (seed === l.seed) seed = (seed + 1) >>> 0;
  let phoneSeed = rand() >>> 0 || 1;
  if (phoneSeed === l.phoneSeed) phoneSeed = (phoneSeed + 1) >>> 0 || 1;
  return {seed, pages, locks: [...l.locks], phoneSeed};
}

export function reshape(l: Layout, key: string, rand: Rand): Layout {
  if (l.locks.includes(key)) return l;
  let s = rand() >>> 0;
  if (s === l.pages[key]) s = (s + 1) >>> 0;
  return {...l, pages: {...l.pages, [key]: s}, locks: [...l.locks]};
}

/** Lock pins the page at the seed it is drawn with now; unlock leaves the pin until the next Deal. */
export function toggleLock(l: Layout, key: string, currentSeed: number): Layout {
  if (l.locks.includes(key)) return {...l, pages: {...l.pages}, locks: l.locks.filter((k) => k !== key)};
  return {...l, pages: {...l.pages, [key]: currentSeed}, locks: [...l.locks, key]};
}
