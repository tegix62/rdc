/*
  THE GATHER, AS A LAYOUT ANYONE CAN USE.

  The portfolio's gather - a piece opened large, its project's other pieces
  filling the space beside it edge to edge - made into one pure function.
  Chris wanted it on any page through the page builder, "clickable, but also
  able to be set", and in the layout editor his other sessions are building
  (a box filled gather-style). So it knows nothing about pages, Studio or the
  portfolio: give it a width and the pieces' shapes, and whichever piece is
  open, and it says where each one goes.

  At rest (nothing open): the pieces in rows that reach both edges, each
  piece its own shape.
  Opened, wide enough for a side: the opened piece takes about 45% of the
  width on its side (no taller than 85% of the window), and the rest fill the
  side beside it with the portfolio's desktop style - rows to every edge,
  photos cropped a little, marks whole with air, merch and the opened piece's
  own shots first (src/scripts/portfolio/styles/rows.ts). Any that can't fit
  the side legibly continue in rows under both.
  Opened, narrow (a phone, or a narrow column): the opened piece across the
  width, the phone's zones under it (styles/phone.ts).

  Pure: the same input always gives the same layout.
*/
import {phoneStyle} from '../scripts/portfolio/styles/phone';
import {rowsStyle} from '../scripts/portfolio/styles/rows';
import type {Piece, Placement} from '../scripts/portfolio/styles/types';

export type GatherPiece = {
  id: string;
  /** width / height of its picture */
  aspect: number;
  kind: 'merch' | 'mark' | 'other';
  /** a transparent mockup: may take air around it */
  clear?: boolean;
  /** sub-brand: marks of one group sit together */
  group?: string;
  /** the piece it hangs off, if any: the opened piece's own shots lead */
  parent?: string;
};

export type GatherBox = {id: string; x: number; y: number; w: number; h: number; fit: 'cover' | 'contain'; anchor: boolean};

export type GatherOptions = {
  width: number;
  /** a phone-sized screen: the opened piece runs the width and the zones go under it */
  phone: boolean;
  /** each tile's padding, px (part of its box) */
  pad?: number;
  /** the window's height, for keeping the opened piece on screen */
  viewportH?: number;
  /** the opened piece's id, or nothing for the block at rest */
  anchor?: string | null;
  /** which side the opened piece takes when there is room for a side */
  side?: 'left' | 'right';
};

export type GatherLayout = {height: number; boxes: GatherBox[]};

const ANCHOR_SHARE = 0.45;
/** The most of the width the opened piece takes when a small set can't otherwise fill its side. */
const ANCHOR_SHARE_MAX = 0.6;
const ANCHOR_MAX_OF_WINDOW = 0.85;
const PHONE_ANCHOR_MAX_OF_WINDOW = 0.7;
const COLUMNS = 14;
const NO_BUDGET = 1e6;

const aspectOf = (p: {aspect: number}) => (Number.isFinite(p.aspect) && p.aspect > 0 ? p.aspect : 1);

/** Rows across a width, each piece its own shape, every row flush, heights near a target. */
function restRows(pieces: GatherPiece[], x0: number, y0: number, w: number, target: number, pad: number): GatherBox[] {
  if (!pieces.length) return [];
  const flushH = (row: GatherPiece[]) => (w - 2 * pad * row.length) / row.reduce((s, p) => s + aspectOf(p), 0) + 2 * pad;
  let best: {parts: GatherPiece[][]; cost: number} | null = null;
  for (let r = 1; r <= pieces.length; r++) {
    const parts: GatherPiece[][] = [];
    let i = 0;
    for (let k = 0; k < r; k++) {
      const take = Math.round((pieces.length - i) / (r - k));
      parts.push(pieces.slice(i, i + take));
      i += take;
    }
    if (parts.some((p) => !p.length)) continue;
    const cost = parts.reduce((s, p) => s + Math.abs(Math.log(flushH(p) / target)), 0) / parts.length + (pieces.length > 1 && parts.some((p) => p.length < 2) ? 0.3 : 0);
    if (!best || cost < best.cost) best = {parts, cost};
  }
  const out: GatherBox[] = [];
  let y = y0;
  for (const row of best!.parts) {
    const h = flushH(row);
    let x = x0;
    for (const p of row) {
      const bw = (h - 2 * pad) * aspectOf(p) + 2 * pad;
      out.push({id: p.id, x, y, w: bw, h, fit: p.kind === 'mark' || p.clear ? 'contain' : 'cover', anchor: false});
      x += bw;
    }
    y += h;
  }
  return out;
}

const toPiece = (p: GatherPiece, open: GatherPiece | null): Piece => ({
  id: p.id,
  aspect: aspectOf(p),
  kind: p.kind,
  clear: p.clear,
  group: p.group,
  ring: open && (p.parent === open.id || (open.parent && (p.id === open.parent || p.parent === open.parent))) ? 1 : 2,
});

const fromPlacements = (ps: Placement[]): GatherBox[] => ps.map((p) => ({id: p.id, x: p.x, y: p.y, w: p.w, h: p.h, fit: p.fit ?? 'cover', anchor: false}));

const heightOf = (boxes: GatherBox[]) => (boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) : 0);

/** How far a photo may be cropped to close a gap; past this the row keeps its gap rather than lose the picture. */
const FILL_MAX_CROP = 0.3;
/** How much air a whole-picture box (a mark, a clear mockup) may take: up to this many times its own width. */
const FILL_MAX_AIR = 2.5;

/**
 * Rows beside the opened piece that stop short of the side's edges are
 * widened to reach them: the style's bend limits can leave a row a few px
 * (sometimes much more) short, which reads as a gap. Height stays, so
 * nothing below moves. Marks and clear mockups take the extra width first
 * (as air), photos crop a little more, never past FILL_MAX_CROP.
 * A row is left alone where something else sits in the gap (a column).
 */
function fillRows(boxes: GatherBox[], aspects: Map<string, number>, pad: number, x0: number, x1: number): GatherBox[] {
  const rows: GatherBox[][] = [];
  for (const b of [...boxes].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const r = rows.find((row) => Math.abs(row[0].y - b.y) < 0.5 && Math.abs(row[0].h - b.h) < 0.5);
    if (r) r.push(b);
    else rows.push([b]);
  }
  const out = new Map<string, GatherBox>();
  for (const row of rows) {
    const start = row[0].x;
    const end = row[row.length - 1].x + row[row.length - 1].w;
    const contiguous = row.every((b, i) => i === 0 || Math.abs(b.x - (row[i - 1].x + row[i - 1].w)) < 1);
    const free = (from: number, to: number) =>
      !boxes.some((o) => !row.includes(o) && o.x < to - 0.5 && o.x + o.w > from + 0.5 && o.y < row[0].y + row[0].h - 0.5 && o.y + o.h > row[0].y + 0.5);
    const growLeft = start > x0 + 0.5 && free(x0, start);
    const growRight = end < x1 - 0.5 && free(end, x1);
    if (!contiguous || (!growLeft && !growRight)) {
      for (const b of row) out.set(b.id, b);
      continue;
    }
    // Each box's widest: a photo until it would crop FILL_MAX_CROP, a whole picture until FILL_MAX_AIR of air.
    const inner = row[0].h - 2 * pad;
    const widths = row.map((b) => b.w);
    const most = row.map((b) => {
      const a = aspects.get(b.id) ?? 1;
      const natural = inner * a + 2 * pad;
      return Math.max(b.w, b.fit === 'contain' ? natural * FILL_MAX_AIR : inner * (a / (1 - FILL_MAX_CROP)) + 2 * pad);
    });
    let need = (growRight ? x1 : end) - (growLeft ? x0 : start) - (end - start);
    // Whole pictures first, then photos; each group shares the need by width.
    for (const group of [row.map((b) => b.fit === 'contain'), row.map((b) => b.fit !== 'contain')]) {
      for (let pass = 0; pass < row.length && need > 0.01; pass++) {
        const open = row.map((_, i) => group[i] && most[i] - widths[i] > 0.01);
        const total = widths.reduce((s, w, i) => s + (open[i] ? w : 0), 0);
        if (!total) break;
        let given = 0;
        widths.forEach((w, i) => {
          if (!open[i]) return;
          const add = Math.min(need * (w / total), most[i] - w);
          widths[i] += add;
          given += add;
        });
        need -= given;
      }
    }
    const grown = widths.reduce((s, w) => s + w, 0);
    // What can't be closed stays as a gap at the side's far edge.
    let x = growLeft ? (growRight ? x0 : end - grown) : start;
    row.forEach((b, i) => {
      out.set(b.id, {...b, x, w: widths[i]});
      x += widths[i];
    });
  }
  return boxes.map((b) => out.get(b.id) ?? b);
}

/** Width the side's rows leave empty, summed over its rows. */
function sideGap(boxes: GatherBox[], sideW: number): number {
  const rows = new Map<string, number>();
  for (const b of boxes) {
    const key = `${Math.round(b.y)}:${Math.round(b.h)}`;
    rows.set(key, (rows.get(key) ?? 0) + b.w);
  }
  let gap = 0;
  for (const used of rows.values()) gap += Math.max(0, sideW - used);
  return gap;
}

export function gatherLayout(pieces: GatherPiece[], options: GatherOptions): GatherLayout {
  const W = options.width;
  const pad = options.pad ?? 0;
  const colW = W / COLUMNS;
  const viewportH = options.viewportH ?? 900;
  const open = options.anchor ? pieces.find((p) => p.id === options.anchor) ?? null : null;
  const narrow = options.phone || W * (1 - ANCHOR_SHARE) < 4 * colW + 200;

  // At rest.
  if (!open) {
    if (narrow) {
      const zones = phoneStyle({space: {x: 0, y: 0, w: W, foot: NO_BUDGET}, colW, pad, viewportFoot: NO_BUDGET, ceiling: 0, pieces: pieces.map((p) => toPiece(p, null)), seed: ''});
      const boxes = fromPlacements(zones.placements);
      return {height: heightOf(boxes), boxes};
    }
    const boxes = restRows(pieces, 0, 0, W, Math.min(260, Math.max(120, W / 5)), pad);
    return {height: heightOf(boxes), boxes};
  }

  const others = pieces.filter((p) => p !== open);
  const a = aspectOf(open);

  // Narrow: the opened piece across the width, the zones under it.
  if (narrow) {
    const h = Math.min((W - 2 * pad) / a + 2 * pad, viewportH * PHONE_ANCHOR_MAX_OF_WINDOW);
    const anchor: GatherBox = {id: open.id, x: 0, y: 0, w: W, h, fit: 'contain', anchor: true};
    const zones = others.length
      ? phoneStyle({space: {x: 0, y: h, w: W, foot: h + NO_BUDGET}, colW, pad, viewportFoot: h + NO_BUDGET, ceiling: 0, pieces: others.map((p) => toPiece(p, open)), seed: ''})
      : {placements: [], hidden: []};
    const boxes = [anchor, ...fromPlacements(zones.placements)];
    return {height: heightOf(boxes), boxes};
  }

  // Wide: the opened piece on its side, the rest gathered beside it. A set
  // too small to fill the side (a wide opened piece is short, so its side is
  // a long strip) would leave rows ending in gaps; then the opened piece takes
  // a little more of the width, up to ANCHOR_SHARE_MAX, until they close.
  const right = options.side === 'right';
  const aspects = new Map(others.map((p) => [p.id, aspectOf(p)]));
  const maxH = viewportH * ANCHOR_MAX_OF_WINDOW;
  let best: {boxes: GatherBox[]; gap: number} | null = null;
  for (let share = ANCHOR_SHARE; share <= ANCHOR_SHARE_MAX + 1e-9; share += 0.05) {
    let aw = W * share;
    let ah = (aw - 2 * pad) / a + 2 * pad;
    if (ah > maxH) {
      ah = maxH;
      aw = Math.min(aw, (ah - 2 * pad) * a + 2 * pad);
    }
    const anchor: GatherBox = {id: open.id, x: right ? W - aw : 0, y: 0, w: aw, h: ah, fit: 'contain', anchor: true};
    const sideX = right ? 0 : aw;
    const sideW = W - aw;
    const side = others.length
      ? rowsStyle({space: {x: sideX, y: 0, w: sideW, foot: ah}, colW, pad, viewportFoot: ah, ceiling: ah / 2, pieces: others.map((p) => toPiece(p, open)), seed: ''})
      : {placements: [], hidden: []};
    const beside = fillRows(fromPlacements(side.placements), aspects, pad, sideX, sideX + sideW);
    // Pieces the side can't hold legibly carry on in rows under both, in the side's order.
    const held = others.filter((p) => side.hidden.includes(p.id));
    const below = restRows(held, 0, ah, W, Math.min(220, Math.max(110, W / 6)), pad);
    const gap = sideGap(beside, sideW);
    if (!best || gap < best.gap - 0.5) best = {boxes: [anchor, ...beside, ...below], gap};
    // Held pieces mean the side is already full; a taller opened piece only when it closes a gap.
    if (gap < 0.5 || held.length || aw < W * share - 0.5) break;
  }
  const boxes = best!.boxes;
  return {height: heightOf(boxes), boxes};
}
