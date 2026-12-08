/*
  THE CLUSTER: a sketch set packed as one object. Centred rows on a lens
  (widest through the middle), each row one height, every piece at its own
  proportions. Ported from the trial.

  The interface offered to the separate cluster work (spec section 3):
  pieces with proportions plus a box in, positions out.
*/
export type Spot = {i: number; x: number; y: number; w: number; h: number};

export function cluster(tiles: {ratio: number}[], W: number, H: number, gap: number): Spot[] {
  if (!tiles.length || W <= 0 || H <= 0) return [];
  let best: {h: number; rows: number[][]} | null = null;
  for (let R = 1; R <= 10; R++) {
    const lens = (k: number) => 1 - 0.28 * Math.pow((k - (R - 1) / 2) / Math.max(1, R / 2), 2);
    let lo = 0.05;
    let hi = H;
    for (let it = 0; it < 28; it++) {
      const h = (lo + hi) / 2;
      const rows: number[][] = [[]];
      let ws = 0;
      let ok = true;
      tiles.forEach((t, i) => {
        if (!ok) return;
        const w = h * t.ratio;
        const row = rows[rows.length - 1];
        if (row.length && ws + gap + w > W * lens(rows.length - 1)) {
          if (rows.length === R) return void (ok = false);
          rows.push([]);
          ws = 0;
        }
        const cur = rows[rows.length - 1];
        ws += (cur.length ? gap : 0) + w;
        cur.push(i);
      });
      // a single piece wider than the box shrinks until it fits
      const widest = Math.max(...rows.map((row) => row.reduce((a, i) => a + h * tiles[i].ratio, 0) + (row.length - 1) * gap));
      if (ok && widest <= W && rows.length * h + (rows.length - 1) * gap <= H) {
        lo = h;
        if (!best || h > best.h) best = {h, rows};
      } else hi = h;
    }
  }
  if (!best) return [];
  const {h, rows} = best;
  const total = rows.length * h + (rows.length - 1) * gap;
  const out: Spot[] = [];
  rows.forEach((row, k) => {
    const rw = row.reduce((a, i) => a + h * tiles[i].ratio, 0) + (row.length - 1) * gap;
    let x = (W - rw) / 2;
    for (const i of row) {
      const w = h * tiles[i].ratio;
      out.push({i, x, y: (H - total) / 2 + k * (h + gap), w, h});
      x += w + gap;
    }
  });
  return out;
}
