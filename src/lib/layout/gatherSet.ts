/*
  A sketch set filled the gather's way (spec 2026-12-08-room-decks-blocks-
  design.md §0a): the gather's rows at rest (src/lib/gatherRows.ts), every
  row the full width of the region, every sketch at its own shape, never
  cropped. This fits as many of the set's next sketches as the region holds.
*/
import {gatherRows} from '../gatherRows.ts';
import type {Spot} from './cluster.ts';

/** The smallest side a gathered sketch may have, in units. */
const MIN_SIDE = 0.5;
/** The shortest a gathered row may be, in units (half a module row): below this the rest go to the next page. */
const MIN_ROW = 4;
const TARGETS = 8;

function lay(tiles: {ratio: number}[], k: number, w: number, h: number, pad: number): {spots: Spot[]; height: number} | null {
  const pieces = tiles.slice(0, k).map((t, i) => ({id: String(i), aspect: t.ratio}));
  const maxRows = Math.floor((h + 1e-9) / MIN_ROW);
  if (!maxRows) return null;
  let best: {spots: Spot[]; height: number} | null = null;
  for (let s = 0; s < TARGETS; s++) {
    const target = h - (s * (h - h / 6)) / (TARGETS - 1);
    const boxes = gatherRows(pieces, 0, 0, w, target, pad, maxRows);
    if (!boxes.length) continue;
    const height = Math.max(...boxes.map((b) => b.y + b.h));
    if (height > h + 1e-9 || boxes.some((b) => b.h < MIN_ROW - 1e-9) || (best && height <= best.height)) continue;
    best = {height, spots: boxes.map((b) => ({i: Number(b.id), x: b.x + pad, y: b.y + pad, w: b.w - 2 * pad, h: b.h - 2 * pad}))};
  }
  return best;
}

/**
  As many of `tiles` (in order) as fit a w x h region with `gap` between
  sketches, no row under MIN_ROW. A region too short for even one full-width
  row takes the first sketch alone, scaled to fit and centred. strict: the last
  region of a set (it takes all that is left) must fill 55% of its height,
  as the other set modes, unless 4 or fewer remain, and a lone scaled sketch
  must still be MIN_ROW tall; the dealer drops strict only for a set alone on
  a page.
*/
export function gatherFit(tiles: {ratio: number}[], w: number, h: number, gap: number, strict = true): {take: number; spots: Spot[]} | null {
  if (!tiles.length || w <= 0 || h <= 0) return null;
  const pad = gap / 2;
  // "k fit" is not monotone in k (a few may make one row too tall where more make a shorter row),
  // so scan down from the most that could fit: rows of at least MIN_ROW, each no wider than w.
  const rows = Math.floor((h + 1e-9) / MIN_ROW);
  let bound = 0;
  for (let sum = 0; bound < tiles.length; bound++) {
    sum += tiles[bound].ratio > 0 && Number.isFinite(tiles[bound].ratio) ? tiles[bound].ratio : 1;
    if (sum > (rows * w) / MIN_ROW) break;
  }
  let lo = 0;
  let got: {spots: Spot[]; height: number} | null = null;
  for (let k = Math.max(1, bound); k >= 1 && !got; k--) {
    const g = lay(tiles, k, w, h, pad);
    if (g) {
      lo = k;
      got = g;
    }
  }
  if (!lo || !got) {
    const r = tiles[0].ratio > 0 && Number.isFinite(tiles[0].ratio) ? tiles[0].ratio : 1;
    const sh = Math.min(h - 2 * pad, (w - 2 * pad) / r);
    const sw = sh * r;
    if (Math.min(sw, sh) < MIN_SIDE || (strict && sh + 2 * pad < MIN_ROW - 1e-9)) return null;
    return {take: 1, spots: [{i: 0, x: (w - sw) / 2, y: (h - sh) / 2, w: sw, h: sh}]};
  }
  if (strict && lo === tiles.length && tiles.length > 4 && got.height < 0.55 * h) return null;
  return {take: lo, spots: got.spots};
}

/**
  The portfolio gather's opened look in a region: the first sketch large on one side (about 45% of the width, no
  taller than the region), the next ones in the gather's rows filling the rest of the width edge to edge. One sketch,
  or a side that cannot hold a row, falls back to the plain rows.
*/
export function gatherLeadFit(tiles: {ratio: number}[], w: number, h: number, gap: number, side: 'left' | 'right', strict = true): {take: number; spots: Spot[]} | null {
  if (tiles.length < 2 || w <= 0 || h <= 0) return gatherFit(tiles, w, h, gap, strict);
  const pad = gap / 2;
  const r0 = tiles[0].ratio > 0 && Number.isFinite(tiles[0].ratio) ? tiles[0].ratio : 1;
  const lw = Math.min(w * 0.45, h * r0);
  const lh = lw / r0;
  const rest = gatherFit(tiles.slice(1), w - lw, h, gap, strict);
  if (!rest) return gatherFit(tiles, w, h, gap, strict);
  const dx = side === 'left' ? lw : 0;
  const lead: Spot = {i: 0, x: (side === 'left' ? 0 : w - lw) + pad, y: pad, w: lw - 2 * pad, h: lh - 2 * pad};
  return {take: 1 + rest.take, spots: [lead, ...rest.spots.map((q) => ({...q, i: q.i + 1, x: q.x + dx}))]};
}

/** The phone's tallest lone sketch, in units of its 28-unit column. */
const PHONE_MAX_H = 36;
/** On the phone a row is never shorter than this, and no sketch narrower than PHONE_MIN_W (6 of 28 units, about 77px), while it can be split. */
const PHONE_MIN_ROW = 4;
const PHONE_MIN_W = 6;

export type PhoneRow = {items: {i: number; ratio: number}[]; width?: number; even?: boolean};

/**
  The gather's rows for the phone column (28 units): its partition, with rows
  that would be too short or hold a sliver split in two, and a lone sketch no
  taller than PHONE_MAX_H (narrower and centred instead). width, when set, is
  the lone sketch's width in units.
*/
export function phoneRows(tiles: {ratio: number}[]): PhoneRow[] {
  const ratio = (i: number) => (tiles[i].ratio > 0 && Number.isFinite(tiles[i].ratio) ? tiles[i].ratio : 1);
  const boxes = gatherRows(tiles.map((t, i) => ({id: String(i), aspect: ratio(i)})), 0, 0, 28, 9, 0);
  const groups: number[][] = [];
  let y = NaN;
  for (const b of boxes) {
    if (b.y !== y) groups.push([]);
    y = b.y;
    groups[groups.length - 1].push(Number(b.id));
  }
  const out: PhoneRow[] = [];
  const place = (ix: number[]) => {
    const sum = ix.reduce((a, i) => a + ratio(i), 0);
    const rh = 28 / sum;
    if (ix.length > 1 && rh < PHONE_MIN_ROW) {
      const mid = Math.ceil(ix.length / 2);
      place(ix.slice(0, mid));
      place(ix.slice(mid));
      return;
    }
    if (ix.length > 1 && ix.some((i) => rh * ratio(i) < PHONE_MIN_W)) {
      // a sliver beside a wide sketch: pairs of equal width instead, so none is squeezed to a thumbnail
      for (let k = 0; k < ix.length; k += 2) out.push({items: ix.slice(k, k + 2).map((i) => ({i, ratio: ratio(i)})), even: true});
      return;
    }
    const row: PhoneRow = {items: ix.map((i) => ({i, ratio: ratio(i)}))};
    if (ix.length === 1 && rh > PHONE_MAX_H) row.width = PHONE_MAX_H * ratio(ix[0]);
    out.push(row);
  };
  for (const g of groups) place(g);
  return out;
}
