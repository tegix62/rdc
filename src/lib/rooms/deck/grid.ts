/*
  THE DESKTOP FRAME'S GRID, seeds and text estimates, ported from the approved
  trial (docs/superpowers/specs/room-decks-trial/index.html).

  A frame is 62 x 35 units: 2-unit margins, the strip at y = 1, a 58 x 28
  field in three module rows (tops 5, 15, 25; 8 high; 2-unit gutters).
  Columns follow the site's lattices: Six, and Rail, whose narrow first track
  only ever hangs in front of what starts in the second.
*/
import {deckLayerOf, type DeckSettings, type Layout} from '../deckData.ts';
import type {Region} from './types.ts';
import type {Lattice} from '../../layout/types.ts';
import {SCREEN_FORMATS, fromDeckFormat} from '../../layout/formats.ts';
import {LATTICES as SHARED, layerEdges, buildLattice} from '../../layout/lattices.ts';

export const M = 2;

/**
  FORMATS: the shapes a page is drawn in. Both are 62 units wide with the same three module rows; Standard (laptops
  at 3:2, tablets, a window that is not full screen) has taller rows, so it holds more of the same pieces. A page is
  dealt for one format at a time: compose() calls setFormat() first, and ROWS, RH, FIELD and FRAME_H follow it.
*/
export type FormatName = 'wide' | 'standard';
export const FORMATS: Record<FormatName, {rh: number; frameH: number}> = {wide: SCREEN_FORMATS[fromDeckFormat('wide')], standard: SCREEN_FORMATS[fromDeckFormat('standard')]};
export let ROWS = [5, 15, 25];
export let RH = 8;
export let FIELD = {x: 2, y: 5, w: 58, h: 28};
export let FRAME_H = 35;
export let FORMAT: FormatName = 'wide';
export function setFormat(name: FormatName = 'wide') {
  const f = FORMATS[name];
  FORMAT = name;
  RH = f.rh;
  ROWS = [5, 5 + RH + 2, 5 + 2 * (RH + 2)];
  FIELD = {x: 2, y: 5, w: 58, h: 3 * RH + 4};
  FRAME_H = f.frameH;
}
/** y and h in Wide's units mapped onto the current format's rows (module rows keep their edges, gutters stay 2). */
export function stretchY(y: number): number {
  return stretchIn(RH, y);
}
/** stretchY for a given row height (8 is Wide) without touching the current format */
export function stretchIn(rh: number, y: number): number {
  if (rh === 8) return y;
  const r = Math.min(2, Math.floor(y / 10)), off = y - 10 * r;
  return r * (rh + 2) + (off <= 8 ? (off * rh) / 8 : rh + (off - 8));
}
/** the other way: a y in a format's own units back to Wide's, so a drag on 3:2 edits the same hand page as on 16:9 */
export function unstretchIn(rh: number, Y: number): number {
  if (rh === 8) return Y;
  const r = Math.max(0, Math.min(2, Math.floor(Y / (rh + 2)))), off = Y - r * (rh + 2);
  return 10 * r + (off <= rh ? (off * 8) / rh : 8 + (off - rh));
}

/**
  The deck's column table, read from a shared lattice (src/lib/layout/): one
  group per column, except that a first track narrower than half the widest
  hangs in front of the second (Rail's margin). Lattices of several layers or
  of squares (Gerstner) deal on one chosen layer (its four column layer); a hand
  page still snaps to every line of every layer.
*/
export function deckLattice(l: Lattice, layer?: number): {cols: {s: number; w: number}[]; groups: number[][]} {
  if (layer === undefined && (l.layers.length !== 1 || l.squareUnits !== null)) throw new Error(`${l.name} is not a room lattice yet`);
  const {starts, ends} = layerEdges(l.layers[layer ?? 0]);
  const cols = starts.map((s, i) => ({s, w: ends[i] - s}));
  const widest = Math.max(...cols.map((c) => c.w));
  const hang = cols.length > 1 && cols[0].w < widest / 2;
  const groups = hang ? [[0, 1], ...cols.slice(2).map((_, i) => [i + 2])] : cols.map((_, i) => [i]);
  return {cols, groups};
}

export const LATTICES = {six: deckLattice(SHARED.six), rail: deckLattice(SHARED.rail), mobile: deckLattice(SHARED.mobile, 2), custom: deckLattice(SHARED.six)};

/* Chris's own lattice (settings.latticeDef) takes the 'custom' place: set before anything reads LATTICES for an update. */
let customShared: Lattice | null = null;
let customKey = '';
export function setDeckLattice(s: Pick<DeckSettings, 'lattice' | 'latticeDef'>): void {
  if (s.lattice !== 'custom' || !s.latticeDef) return;
  const key = JSON.stringify(s.latticeDef);
  if (key === customKey) return;
  const layer = deckLayerOf(s.latticeDef);
  if (layer === null) return;
  customShared = buildLattice(s.latticeDef);
  LATTICES.custom = deckLattice(customShared, layer);
  customKey = key;
}
/** The shared (Layouts tool) lattice behind a deck lattice name: what hand editing snaps to. */
export const sharedFor = (name: LatticeName): Lattice => (name === 'custom' ? customShared ?? SHARED.six : SHARED[name]);
export type LatticeName = keyof typeof LATTICES;

export function rect(lattice: LatticeName, g0: number, g1: number, r0: number, r1: number): Region {
  const {cols: c, groups: gs} = LATTICES[lattice];
  const a = gs[g0][0];
  const b = gs[g1][gs[g1].length - 1];
  return {x: M + c[a].s, w: c[b].s + c[b].w - c[a].s, y: ROWS[r0], h: ROWS[r1] + RH - ROWS[r0], g0, g1, r0, r1, rail: gs[g0].length > 1};
}

/** Text inside a region starts after Rail's hanging margin. */
const HANG = LATTICES.rail.cols[1].s;
export const bodyX = (R: Region) => (R.rail ? M + HANG : R.x);
export const bodyW = (R: Region) => (R.rail ? R.w - HANG : R.w);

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
export const headH = (txt: string, w: number) => 2.5 * Math.ceil(txt.length / Math.max(1, Math.floor(w / (0.56 * 2)))) + 1;
/** Paragraphs at 1u lines with a unit between. */
export const parasH = (ps: string[], w: number) => (ps.length ? ps.reduce((a, p) => a + linesOf(p, w), 0) + (ps.length - 1) : 0);
/** Paragraphs set in ncol columns of a body width bw. */
export const colsH = (ps: string[], bw: number, ncol: number) => Math.ceil(parasH(ps, (bw - 2 * (ncol - 1)) / ncol) / ncol) + (ncol > 1 ? 1 : 0);
export const ncolFor = (bw: number) => (bw >= 38 ? 2 : 1);
