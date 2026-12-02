/*
  THE ALL VIEW'S DESKTOP STYLE: THE SIDE, FILLED EDGE TO EDGE.

  Chris set the edges ("No above or beneath. Just populating the side
  fully") and then chose this layout from mockups of every option on the
  live page with real pictures: rows that reach every edge, no boxes drawn.

  WHY BOXES BEND. With the opened piece fixed, its side fixed and every
  piece keeping its exact shape, the shapes almost never add up to the side,
  and the leftover shows as white - the gaps Chris kept pointing at. So a
  piece's box may differ a little from its picture:

    a logo or wordmark   whole, with air around it - never cropped (Chris)
    a transparent mockup whole, with air around it
    anything else        cropped up to about a fifth (Chris: real-life
                         photography may crop, "12%, more if you have to";
                         Studio's focus point steers it)

  Every way of breaking the pieces into up to six rows is tried. Each row
  is stretched to the side's width, the rows' heights follow their natural
  heights scaled so together they are exactly the side's height, and each
  box bends as little as it can within its limits to make that work. The
  way that bends least - a crop costs more than air - and keeps the rows
  most even wins.

  KIND ORDER HOLDS. The opened piece's own shots and merch come first and
  their rows are never shorter than the rest's; logos and wordmarks sit in
  rows of their own, each sub-brand's together, not scattered between
  photographs (Chris, on DumpStat's offshoot brands).

  Pure: plain numbers in, placements out, the same every time.
*/
import {FLOOR} from '../score';
import type {Piece, Placement, StyleInput, StyleOutput} from './types';

const MAX_ROWS = 6;
const ZONES = ['lead', 'work', 'marks'] as const;
type Zone = (typeof ZONES)[number];

type Item = Piece & {a: number; lo: number; hi: number; fit: 'cover' | 'contain'; weight: number; z: Zone};

const aspectOf = (p: Piece) => (Number.isFinite(p.aspect) && p.aspect > 0 ? p.aspect : 1);

export const zoneOf = (p: Piece): Zone => p.zone ?? (p.kind === 'mark' ? 'marks' : p.ring === 1 || p.kind === 'merch' ? 'lead' : 'work');

/** How far a piece's box may bend, and what the bending looks like. */
const limits = (p: Piece): Pick<Item, 'lo' | 'hi' | 'fit' | 'weight'> => {
  const a = aspectOf(p);
  if (p.kind === 'mark') return {lo: Math.min(a, 1) * 0.6, hi: Math.max(a * 2.2, 2.5), fit: 'contain', weight: 1};
  if (p.clear) return {lo: a * 0.7, hi: a * 1.6, fit: 'contain', weight: 1};
  return {lo: a * 0.8, hi: a * 1.25, fit: 'cover', weight: 2};
};

/** Lead, then work, then marks; the opened piece's own shots first; marks by sub-brand, the gather's order otherwise. */
export const ordered = (pieces: Piece[]): Item[] => {
  const items: Item[] = pieces.map((p) => ({...p, a: aspectOf(p), ...limits(p), z: zoneOf(p)}));
  // Fewer than three marks don't make rows of their own: a lone wordmark's row would tower. They sit with the work, still uncropped.
  if (items.filter((it) => it.z === 'marks').length < 3 && items.some((it) => it.z !== 'marks'))
    for (const it of items) if (it.z === 'marks') it.z = 'work';
  const rank = (it: Item) => ZONES.indexOf(it.z);
  return items
    .map((it, i) => ({it, i}))
    .sort(
      (x, y) =>
        rank(x.it) - rank(y.it) ||
        (x.it.z === 'lead' ? x.it.ring - y.it.ring : 0) ||
        (x.it.z === 'marks' ? (x.it.group ?? '￿').localeCompare(y.it.group ?? '￿') : 0) ||
        x.i - y.i,
    )
    .map(({it}) => it);
};

type Laid = {from: number; to: number; h: number; b: number[]};

/*
  Remembered by input: one gather lays out several times (the open, the
  two-frame relayout, pictures arriving), each asking the same question, and
  the answer for a big project is tens of milliseconds. Pure, so safe.
*/
const memo = new Map<string, StyleOutput>();

export function rowsStyle(input: StyleInput): StyleOutput {
  const key = JSON.stringify(input);
  const had = memo.get(key);
  if (had) return had;
  const out = solveRows(input);
  if (memo.size > 50) memo.clear();
  memo.set(key, out);
  return out;
}

function solveRows(input: StyleInput): StyleOutput {
  const {space, pad, colW} = input;
  const W = space.w;
  const H = Math.min(space.foot, input.viewportFoot) - space.y;
  const all = ordered(input.pieces);

  const solve = (items: Item[]): Laid[] | null => {
    const n = items.length;
    let best: {cost: number; rows: Laid[]} | null = null;
    // Running totals, so a row's sums cost nothing however long it is (thousands of rows are judged per gather).
    const pre = (f: (it: Item) => number) => items.reduce((acc, it, i) => (acc.push(acc[i] + f(it)), acc), [0]);
    const sumA = pre((it) => it.a);
    const sumLo = pre((it) => it.lo);
    const sumHi = pre((it) => it.hi);
    const leads = pre((it) => (it.z === 'lead' ? 1 : 0));
    const range = (t: number[], from: number, to: number) => t[to] - t[from];
    const cuts: [number, number][] = [];
    // The lead's rows may be given extra height (natural heights alone can leave merch a few px short of the rest).
    const hasLead = items.some((it) => it.z === 'lead');
    const judge = () => { for (const boost of hasLead ? [1, 1.1, 1.25, 1.4] : [1]) judgeWith(boost) };
    const judgeWith = (boost: number) => {
      const f = cuts.map(([from, to]) => ((W - 2 * pad * (to - from)) / range(sumA, from, to) + 2 * pad) * (range(leads, from, to) > 0 ? boost : 1));
      const k = H / f.reduce((s, x) => s + x, 0);
      let cost = 0;
      const rows: Laid[] = [];
      for (let r = 0; r < cuts.length; r++) {
        const [from, to] = cuts[r];
        const h = f[r] * k;
        let floor = 0;
        for (let i = from; i < to; i++) floor = Math.max(floor, FLOOR[items[i].kind] * colW);
        if (h < floor - 0.5) return;
        const inner = h - 2 * pad;
        const target = (W - 2 * pad * (to - from)) / inner;
        const sum = range(sumA, from, to);
        const lo = range(sumLo, from, to);
        const hi = range(sumHi, from, to);
        const row = items.slice(from, to);
        // As far as the row's boxes can bend toward the side's width. Past what they can give, a row
        // that is too wide would run off the side (not a way at all); one too narrow ends short, and pays.
        const want = Math.min(hi, Math.max(lo, target));
        const gap = (target - want) * inner;
        if (gap < -1) return;
        cost += (30 * Math.max(0, gap)) / W;
        const grow = want >= sum;
        const lam = grow ? (hi > sum ? (want - sum) / (hi - sum) : 0) : sum > lo ? (sum - want) / (sum - lo) : 0;
        const b = row.map((it) => (grow ? it.a + lam * (it.hi - it.a) : it.a - lam * (it.a - it.lo)));
        b.forEach((x, i) => (cost += row[i].weight * Math.abs(Math.log(x / row[i].a))));
        rows.push({from, to, h, b});
      }
      // The opened piece's own shots and merch are never shorter than the rest.
      const leadH = rows.filter((r) => range(leads, r.from, r.to) > 0).map((r) => r.h);
      const restH = rows.filter((r) => range(leads, r.from, r.to) === 0).map((r) => r.h);
      if (leadH.length && restH.length && Math.min(...leadH) < Math.max(...restH) - 1) return;
      const mean = H / rows.length;
      cost += 0.4 * rows.reduce((s, r) => s + Math.log(r.h / mean) ** 2, 0);
      if (!best || cost < best.cost - 1e-9) best = {cost, rows};
    };
    const cut = (from: number) => {
      if (from === n) return judge();
      if (cuts.length === MAX_ROWS) return;
      for (let to = from + 1; to <= n; to++) {
        // Marks keep to rows of their own.
        const row = items.slice(from, to);
        if (row.some((it) => it.z === 'marks') && row.some((it) => it.z !== 'marks')) break;
        cuts.push([from, to]);
        cut(to);
        cuts.pop();
      }
    };
    cut(0);
    return best ? (best as {rows: Laid[]}).rows : null;
  };

  const place = (items: Item[], rows: Laid[]): Placement[] => {
    const out: Placement[] = [];
    let y = space.y;
    for (const row of rows) {
      let x = space.x;
      row.b.forEach((b, i) => {
        const it = items[row.from + i];
        const w = (row.h - 2 * pad) * b + 2 * pad;
        out.push({id: it.id, x, y, w, h: row.h, fit: it.fit});
        x += w;
      });
      y += row.h;
    }
    return out;
  };

  // Held back from the end of the order, the opened piece's own shots last, one at a time until the rest
  // fits. One at a time, not by halving: fewer pieces don't always fit more easily (a lone piece must fill
  // the side's height and comes out too wide), and halving once returned an empty side (final review).
  const dropOrder = [...all.filter((it) => it.ring !== 1).reverse(), ...all.filter((it) => it.ring === 1).reverse()];
  for (let held = 0; held < all.length; held++) {
    const out = new Set(dropOrder.slice(0, held).map((it) => it.id));
    const shown = all.filter((it) => !out.has(it.id));
    const rows = solve(shown);
    if (rows) return {placements: place(shown, rows), hidden: all.filter((it) => out.has(it.id)).map((it) => it.id)};
  }
  return {placements: [], hidden: all.map((it) => it.id)};
}
