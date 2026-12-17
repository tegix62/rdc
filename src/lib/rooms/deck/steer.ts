/*
  STEERING THE DEALER (spec 2026-12-08, section 3): Deal reseeds every
  unlocked page of an update, Reshape reseeds one page (the pages after it
  re-flow by themselves), Lock keeps a page's seed through Deal. Pure: the
  Rooms tool saves the result as the update's layout_json.
*/
import type {Layout, PhoneLooks} from '../deckData.ts';
import type {HandPage} from './types.ts';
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
  return {seed, pages, locks: [...l.locks], phoneSeed, loose: 1 as const, ...(l.phoneLooks ? {phoneLooks: l.phoneLooks} : {}), ...(l.phoneHalf ? {phoneHalf: l.phoneHalf} : {}), ...(l.hand ? {hand: l.hand} : {})};
}

/** Choose how one block looks on the phone (null: back to what the dealer picks). Shuffle all layouts keeps what is chosen. */
export function setPhoneLook(l: Layout, block: keyof PhoneLooks, look: number | null): Layout {
  const looks: PhoneLooks = {...(l.phoneLooks ?? {})};
  if (look == null) delete looks[block];
  else looks[block] = look;
  const {phoneLooks: _drop, ...rest} = l;
  return Object.keys(looks).length ? {...rest, phoneLooks: looks} : rest;
}

/** Blocks that may sit half width on the phone: the short ones (not the ones with forms or pictures). */
export const HALF_KINDS = ['words', 'note', 'quote', 'next', 'progress', 'files'] as const;

/** Set a block to half width on the phone (or back to full). Two half blocks in a row sit side by side. */
export function setPhoneHalf(l: Layout, id: string, half: boolean): Layout {
  const list = (l.phoneHalf ?? []).filter((x) => x !== id);
  if (half) list.push(id);
  const {phoneHalf: _drop, ...rest} = l;
  return list.length ? {...rest, phoneHalf: list} : rest;
}

export function reshape(l: Layout, key: string, rand: Rand): Layout {
  if (l.locks.includes(key)) return l;
  let s = rand() >>> 0;
  if (s === l.pages[key]) s = (s + 1) >>> 0;
  return {...l, pages: {...l.pages, [key]: s}, locks: [...l.locks], loose: 1 as const};
}

/** Lock pins the page at the seed it is drawn with now; unlock leaves the pin until the next Deal. */
export function toggleLock(l: Layout, key: string, currentSeed: number): Layout {
  if (l.locks.includes(key)) return {...l, pages: {...l.pages}, locks: l.locks.filter((k) => k !== key)};
  return {...l, pages: {...l.pages, [key]: currentSeed}, locks: [...l.locks, key]};
}

// ---- hand-made pages (blocks spec section 4) ----------------------------------------------

/** A key for a new hand page: "h" and base 36, unused in this layout. */
export function newHandKey(l: Layout, rand: Rand): string {
  for (let i = 0; i < 100; i++) {
    const k = `h${(rand() >>> 0).toString(36).slice(0, 7)}`;
    if (!l.hand || !(k in l.hand)) return k;
  }
  throw new Error('No free hand page key.');
}

/** Take a page over: Deal, Reshape and Lock leave it alone from here. */
export const takeOverPage = (l: Layout, key: string, page: HandPage): Layout => ({...l, hand: {...(l.hand ?? {}), [key]: page}});
export const setHandPage = takeOverPage;

/** Give a page back: the dealer draws what it dealt before. */
export function giveBackPage(l: Layout, key: string): Layout {
  const {hand, ...rest} = l;
  const left = Object.fromEntries(Object.entries(hand ?? {}).filter(([k]) => k !== key));
  return Object.keys(left).length ? {...rest, hand: left} : rest;
}

/** A page the dealer deals (key like 2:1): the only kind Reshape and Lock can steer. Hand pages, their continuations and the media row are not. */
export const isDealtKey = (key: string): boolean => /^\d+:\d+$/.test(key);
