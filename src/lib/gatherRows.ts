/*
  The gather's rows at rest, on their own: rows across a width, each piece its
  own shape, every row flush, heights near a target. Moved out of gather.ts
  (unchanged) so the room deck can use them in Node, which needs this file to
  have no runtime imports.
*/
export type GatherBox = {id: string; x: number; y: number; w: number; h: number; fit: 'cover' | 'contain'; anchor: boolean};
export type RowPiece = {id: string; aspect: number; kind?: string; clear?: boolean};

export const aspectOf = (p: {aspect: number}) => (Number.isFinite(p.aspect) && p.aspect > 0 ? p.aspect : 1);

/** Rows across a width, each piece its own shape, every row flush, heights near a target. */
/** maxRows (optional) only skips partitions into more rows; without it the result is as before. */
export function gatherRows(pieces: RowPiece[], x0: number, y0: number, w: number, target: number, pad: number, maxRows = Infinity): GatherBox[] {
  if (!pieces.length) return [];
  const flushH = (row: RowPiece[]) => (w - 2 * pad * row.length) / row.reduce((s, p) => s + aspectOf(p), 0) + 2 * pad;
  let best: {parts: RowPiece[][]; cost: number} | null = null;
  for (let r = 1; r <= Math.min(pieces.length, maxRows); r++) {
    const parts: RowPiece[][] = [];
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
  if (!best) return [];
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

