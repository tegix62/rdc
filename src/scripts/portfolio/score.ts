/*
  THE GATHER'S SCORECARD.

  One judge for every gather layout, used twice: in the browser, where a
  view's style is laid only if it scores better than today's planners
  (Chris: never worse), and in the audit (scripts/audit-gather.mjs), which
  reads the same measures off the page as laid and fails a push that makes
  any opening worse. One function for both, so the browser and the gate
  can't disagree about what "better" means.

  Hard rules are not traded against anything: a layout with a piece outside
  the side (above or beneath the opened piece - Chris: "No above or
  beneath. Just populating the side fully"), below the window, or on top of
  another is out, however full it is.
*/
import type {Kind, Placement, StyleInput, StyleOutput} from './styles/types';

/** The legible floor for a row, in grid columns: planBand's own (wordmarks read small; a shirt needs room). */
export const FLOOR: Record<Kind, number> = {merch: 0.9, other: 0.9, mark: 0.55};

export type Measures = {
  emptyShare: number;
  worstFill: number;
  belowFloor: number;
  orderBroken: number;
  hidden: number;
  outsideSide: number;
  pastWindow: number;
  overlaps: number;
};

type Row = {top: number; h: number; w: number; kinds: Kind[]; rings: number[]};

const rowsOf = (input: StyleInput, placements: Placement[]): Row[] => {
  const byId = new Map(input.pieces.map((p) => [p.id, p]));
  const rows: Row[] = [];
  for (const p of [...placements].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const piece = byId.get(p.id);
    let row = rows.find((r) => Math.abs(r.top - p.y) <= 2);
    if (!row) rows.push((row = {top: p.y, h: 0, w: 0, kinds: [], rings: []}));
    row.h = Math.max(row.h, p.h);
    row.w += p.w;
    if (piece) {
      row.kinds.push(piece.kind);
      row.rings.push(piece.ring);
    }
  }
  return rows;
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function measure(input: StyleInput, output: StyleOutput): Measures {
  const {space, colW, viewportFoot} = input;
  const ps = output.placements;
  // The side ends where the set may end: the piece's foot, or the window's limit if that comes first.
  const sideH = Math.max(0, Math.min(space.foot, viewportFoot) - space.y);
  const sideArea = space.w * sideH;
  const inside = (p: Placement) =>
    p.x >= space.x - 2 && p.x + p.w <= space.x + space.w + 2 && p.y >= space.y - 2 && p.y + p.h <= space.foot + 2;
  // Only what lies in the side fills it.
  const placed = ps.filter(inside).reduce((s, p) => s + p.w * p.h, 0);
  const rows = rowsOf(input, ps);
  const kindRows = (k: Kind) => rows.filter((r) => r.kinds.length && r.kinds.every((x) => x === k)).map((r) => r.h);
  const ringRows = (n: number) => rows.filter((r) => r.rings.includes(n)).map((r) => r.h);

  let orderBroken = 0;
  const ring1 = ringRows(1);
  const ring2 = rows.filter((r) => r.rings.length && r.rings.every((n) => n === 2)).map((r) => r.h);
  if (ring1.length && ring2.length && Math.min(...ring1) < Math.max(...ring2) - 1) orderBroken++;
  const merch = mean(kindRows('merch'));
  const other = mean(kindRows('other'));
  const mark = mean(kindRows('mark'));
  if (merch !== null && other !== null && merch < other - 1) orderBroken++;
  if (other !== null && mark !== null && other < mark - 1) orderBroken++;

  let overlaps = 0;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (w > 2 && h > 2) overlaps++;
    }

  return {
    emptyShare: sideArea > 0 ? Math.max(0, (sideArea - placed) / sideArea) : 0,
    worstFill: rows.length && space.w > 0 ? Math.min(1, Math.min(...rows.map((r) => r.w / space.w))) : 0,
    belowFloor: rows.filter((r) => r.kinds.length && r.h < Math.min(...r.kinds.map((k) => FLOOR[k])) * colW - 1).length,
    orderBroken,
    hidden: output.hidden.length,
    outsideSide: ps.filter((p) => !inside(p)).length,
    pastWindow: ps.filter((p) => p.y + p.h > viewportFoot + 1).length,
    overlaps,
  };
}

/*
  The weights. Empty space is what the side is for, so it counts in full (a
  share, 0 to 1). A short row is the next thing the eye catches - half the
  width missing costs a quarter of a side. A row under the legible floor
  costs a whole side: thumbnails beside a banner were the first thing Chris
  pointed at. Broken order (merch smaller than the rest) costs half. A
  piece held behind "+N" costs a little, so a layout shows everything it
  legibly can before holding any back.
*/
export function total(m: Measures): number {
  return m.emptyShare + 0.5 * (1 - m.worstFill) + m.belowFloor + 0.5 * m.orderBroken + 0.05 * m.hidden;
}

export function hardFailures(m: Measures): string[] {
  return (['outsideSide', 'pastWindow', 'overlaps'] as const).filter((k) => m[k] > 0);
}
