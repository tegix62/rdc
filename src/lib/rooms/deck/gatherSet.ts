/*
  A sketch set filled the gather's way (spec 2026-12-08-room-decks-blocks-
  design.md §0a): the gather's rows at rest (src/lib/gatherRows.ts), every
  row the full width of the region, every sketch at its own shape, never
  cropped. This fits as many of the set's next sketches as the region holds.
*/
import {gatherRows} from '../../gatherRows.ts';
import type {Spot} from './cluster.ts';

/** The smallest side a gathered sketch may have, in units. */
const MIN_SIDE = 0.5;
/** The shortest a gathered row may be, in units (half a module row): below this the rest go to the next page. */
const MIN_ROW = 4;
const TARGETS = 8;

function lay(tiles: {ratio: number}[], k: number, w: number, h: number, pad: number): {spots: Spot[]; height: number} | null {
  const pieces = tiles.slice(0, k).map((t, i) => ({id: String(i), aspect: t.ratio}));
  let best: {spots: Spot[]; height: number} | null = null;
  for (let s = 0; s < TARGETS; s++) {
    const target = h - (s * (h - h / 6)) / (TARGETS - 1);
    const boxes = gatherRows(pieces, 0, 0, w, target, pad);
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
  let lo = 0;
  let hi = tiles.length;
  let got: {spots: Spot[]; height: number} | null = null;
  while (lo < hi) {
    const k = Math.ceil((lo + hi) / 2);
    const g = lay(tiles, k, w, h, pad);
    if (g) {
      lo = k;
      got = g;
    } else hi = k - 1;
  }
  if (!lo || !got) {
    const r = tiles[0].ratio > 0 && Number.isFinite(tiles[0].ratio) ? tiles[0].ratio : 1;
    const sh = Math.min(h - 2 * pad, (w - 2 * pad) / r);
    const sw = sh * r;
    if (Math.min(sw, sh) < MIN_SIDE || (strict && sh + 2 * pad < MIN_ROW - 1e-9)) return null;
    return {take: 1, spots: [{i: 0, x: (w - sw) / 2, y: pad, w: sw, h: sh}]};
  }
  if (strict && lo === tiles.length && tiles.length > 4 && got.height < 0.55 * h) return null;
  return {take: lo, spots: got.spots};
}
