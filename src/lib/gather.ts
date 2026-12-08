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

  // Wide: the opened piece on its side, the rest gathered beside it.
  let aw = W * ANCHOR_SHARE;
  let ah = (aw - 2 * pad) / a + 2 * pad;
  const maxH = viewportH * ANCHOR_MAX_OF_WINDOW;
  if (ah > maxH) {
    ah = maxH;
    aw = Math.min(aw, (ah - 2 * pad) * a + 2 * pad);
  }
  const right = options.side === 'right';
  const anchor: GatherBox = {id: open.id, x: right ? W - aw : 0, y: 0, w: aw, h: ah, fit: 'contain', anchor: true};
  const sideX = right ? 0 : aw;
  const sideW = W - aw;
  const side = others.length
    ? rowsStyle({space: {x: sideX, y: 0, w: sideW, foot: ah}, colW, pad, viewportFoot: ah, ceiling: ah / 2, pieces: others.map((p) => toPiece(p, open)), seed: ''})
    : {placements: [], hidden: []};
  // Pieces the side can't hold legibly carry on in rows under both, in the side's order.
  const held = others.filter((p) => side.hidden.includes(p.id));
  const below = restRows(held, 0, ah, W, Math.min(220, Math.max(110, W / 6)), pad);
  const boxes = [anchor, ...fromPlacements(side.placements), ...below];
  return {height: heightOf(boxes), boxes};
}
