/*
  THE DESKTOP FRAME'S GRID, seeds and text estimates, ported from the approved
  trial (docs/superpowers/specs/room-decks-trial/index.html).

  A frame is 62 x 35 units: 2-unit margins, the strip at y = 1, a 58 x 28
  field in three module rows (tops 5, 15, 25; 8 high; 2-unit gutters).
  Columns follow the site's lattices: Six, and Rail, whose narrow first track
  only ever hangs in front of what starts in the second.
*/
import type {Layout} from '../deckData.ts';
import type {Region} from './types.ts';

export const M = 2;
export const ROWS = [5, 15, 25];
export const RH = 8;
export const FIELD = {x: 2, y: 5, w: 58, h: 28};

export const LATTICES = {
  six: {cols: [0, 10, 20, 30, 40, 50].map((s) => ({s, w: 8})), groups: [[0], [1], [2], [3], [4], [5]]},
  rail: {cols: [[0, 4], [6, 12], [20, 8], [30, 8], [40, 8], [50, 8]].map(([s, w]) => ({s, w})), groups: [[0, 1], [2], [3], [4], [5]]},
} as const;
export type LatticeName = keyof typeof LATTICES;

export function rect(lattice: LatticeName, g0: number, g1: number, r0: number, r1: number): Region {
  const {cols: c, groups: gs} = LATTICES[lattice];
  const a = gs[g0][0];
  const b = gs[g1][gs[g1].length - 1];
  return {x: M + c[a].s, w: c[b].s + c[b].w - c[a].s, y: ROWS[r0], h: ROWS[r1] + RH - ROWS[r0], g0, g1, r0, r1, rail: lattice === 'rail' && g0 === 0};
}

/** Text inside a region starts after Rail's hanging margin. */
export const bodyX = (R: Region) => (R.rail ? M + 6 : R.x);
export const bodyW = (R: Region) => (R.rail ? R.w - 6 : R.w);

export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return (a >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1e9, 7);

/**
 * A page's seed: the one Chris stored for it (Reshape / Lock), else derived
 * from the update's deal seed and the page key. With no layout saved yet,
 * the update number stands in, so every viewer still sees the same pages.
 */
export function seedFor(layout: Layout | null, update: number, key: string): number {
  const stored = layout?.pages?.[key];
  if (stored != null) return stored;
  const base = layout ? layout.seed : update * 7919 + 1;
  return Math.floor(rng((base * 104729 + hash(key)) >>> 0)() * 1e9);
}

/*
  How much room text needs, in units. Gothic A1 at the body size (0.75u) runs
  about 0.455 em a character; the estimate leans long so text never spills
  (the browser checks in scripts/test-rooms-deck-browser.mjs hold it to that).
*/
export const CHAR_EM = 0.5;
export const cpl = (w: number) => Math.max(1, Math.floor(w / (CHAR_EM * 0.75)));
export const linesOf = (txt: string, w: number) => Math.max(1, Math.ceil(txt.length / cpl(w)));
/** A heading at 2u, 2.5u lines, plus half a unit under it. */
export const headH = (txt: string, w: number) => 2.5 * Math.ceil(txt.length / Math.max(1, Math.floor(w / (0.56 * 2)))) + 0.5;
/** Paragraphs at 1u lines with a unit between. */
export const parasH = (ps: string[], w: number) => (ps.length ? ps.reduce((a, p) => a + linesOf(p, w), 0) + (ps.length - 1) : 0);
/** Paragraphs set in ncol columns of a body width bw. */
export const colsH = (ps: string[], bw: number, ncol: number) => Math.ceil(parasH(ps, (bw - 2 * (ncol - 1)) / ncol) / ncol) + (ncol > 1 ? 1 : 0);
export const ncolFor = (bw: number) => (bw >= 38 ? 2 : 1);
