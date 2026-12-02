/*
  THE ALL VIEW'S STYLE: THE SIDE, FILLED BY RING.

  Chris, with the Merch view's principle in hand - size and distance follow
  a piece's relationship to the opened one - chose rows for the All view,
  and set its edges: "No above or beneath. Just populating the side
  fully." So every piece of the project goes in the side beside the opened
  piece, between the project's block and the piece's foot, and nowhere
  else.

  The rows are today's (planBand in ../rows.ts): each kind - merch,
  wordmarks, the rest - breaks into one to five rows, every piece its own
  shape, each row as tall as it can be while running flush across the side.
  What changes:

  - GROW TO FILL. A small project's pieces grow until the side is full,
    up to a ceiling the caller sets (half the opened piece: a shirt's own
    shot is half a shirt in the Merch view). The old size cap left Chateau
    Seven's two pieces in the top third of the side.
  - RING ORDER. The opened piece's own shots come first in their kind, and
    their row is never shorter than the rest's (the scorecard counts it).
  - NO LONE LAST ROW. A kind's other pieces may be reordered by shape, so
    the rows land near flush; a last row under 60% of the width costs
    extra. Hug a Mug's last row was two pieces in 27% of the width.
  - "+N". When the side can't hold the whole project at a legible size - a
    short, wide piece beside DumpStat's 28 - pieces are held back from the
    end of the order (the opened piece's own shots last), and the caller
    counts them on the block's button. The project page has them all.

  Pure: plain numbers in, placements out, the same every time. The
  candidates are judged by the scorecard (../score.ts), the same judge that
  then compares this style with today's planners.
*/
import {FLOOR, measure, total} from '../score';
import type {Piece, Placement, StyleInput, StyleOutput} from './types';

const ROW_BOX_MAX = 1.5;
const MAX_ROWS = 5;
const SHORT_LAST_ROW = 0.6;

type Item = Piece & {a: number};
type Row = {items: Item[]; h: number};

const aspectOf = (p: Piece) => Math.min(ROW_BOX_MAX, Number.isFinite(p.aspect) && p.aspect > 0 ? p.aspect : 1);

/** Runs of one kind, in order; a single piece joins its neighbour's run (as planBand does). */
const runsOf = (items: Item[]): Item[][] => {
  const runs: Item[][] = [];
  for (const it of items) {
    const last = runs[runs.length - 1];
    if (last && last[0].kind === it.kind) last.push(it);
    else runs.push([it]);
  }
  for (let i = 0; i < runs.length; i++)
    if (runs.length > 1 && runs[i].length < 2) {
      const into = i < runs.length - 1 ? i + 1 : i - 1;
      if (into > i) runs[into].unshift(...runs[i]);
      else runs[into].push(...runs[i]);
      runs.splice(i, 1);
      i--;
    }
  return runs;
};

/** Each run's own shots first, then the rest in the given order of shapes. */
const ordered = (run: Item[], order: 'given' | 'asc' | 'desc'): Item[] => {
  const own = run.filter((it) => it.ring === 1);
  const rest = run.filter((it) => it.ring !== 1);
  if (order !== 'given') rest.sort((x, y) => (order === 'asc' ? x.a - y.a : y.a - x.a) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  return [...own, ...rest];
};

export function rowsStyle(input: StyleInput): StyleOutput {
  const {space, colW, pad, ceiling} = input;
  const W = space.w;
  const H = Math.min(space.foot, input.viewportFoot) - space.y;
  const all: Item[] = input.pieces.map((p) => ({...p, a: aspectOf(p)}));
  const floorOf = (it: Item) => FLOOR[it.kind] * colW;
  const flushH = (items: Item[]) => (W - 2 * pad * items.length) / items.reduce((s, it) => s + it.a, 0) + 2 * pad;

  // Every way of breaking a run into one to five rows, each row flush or at the ceiling, none under the floor.
  const ways = (run: Item[]): Row[][] => {
    const out: Row[][] = [];
    const rows: Row[] = [];
    const cut = (from: number) => {
      if (from === run.length) return void out.push(rows.slice());
      if (rows.length === MAX_ROWS) return;
      for (let j = from + 1; j <= run.length; j++) {
        const items = run.slice(from, j);
        const h = Math.min(ceiling, flushH(items));
        if (h < Math.max(...items.map(floorOf)) - 0.5) continue;
        rows.push({items, h});
        cut(j);
        rows.pop();
      }
    };
    cut(0);
    return out;
  };

  const place = (rows: Row[]): Placement[] => {
    const out: Placement[] = [];
    let y = space.y;
    for (const row of rows) {
      let x = space.x;
      for (const it of row.items) {
        const w = (row.h - 2 * pad) * it.a + 2 * pad;
        out.push({id: it.id, x, y, w, h: row.h});
        x += w;
      }
      y += row.h;
    }
    return out;
  };

  /*
    The runs together: every combination whose rows fit the side's height,
    the totals kept to the nearest 3px with the fullest rows for each (a
    DumpStat-sized project has thousands of ways per kind). Then each
    survivor is scored whole.

    SHRINK TOGETHER TO FIT. Rows that could only be flush or at the
    ceiling stepped: Two Point Oh's merch and wordmark took 410px of a
    524px side and five of its eight pieces were held back. So the rows are
    planned up to three sides tall and then scaled down together until they
    end at the foot - every row a little narrower than flush, none under
    its legible floor - the way today's planner shrinks a big project to
    fit.
  */
  const solve = (shown: Item[], order: 'given' | 'asc' | 'desc'): {rows: Row[]; score: number} | null => {
    const runs = runsOf(shown).map((run) => ordered(run, order));
    let sums = new Map<number, {rows: Row[]; total: number; beside: number}>([[0, {rows: [], total: 0, beside: 0}]]);
    for (const run of runs) {
      const next = new Map<number, {rows: Row[]; total: number; beside: number}>();
      for (const way of ways(run)) {
        const wayH = way.reduce((s, r) => s + r.h, 0);
        const wayBeside = way.reduce((s, r) => s + r.h * (W - place([r]).reduce((t, p) => t + p.w, 0)), 0);
        for (const sum of sums.values()) {
          const t = sum.total + wayH;
          if (t > 3 * H) continue;
          const key = Math.round(t / 3);
          const beside = sum.beside + wayBeside;
          const had = next.get(key);
          if (!had || beside < had.beside) next.set(key, {rows: [...sum.rows, ...way], total: t, beside});
        }
      }
      sums = next;
    }
    let best: {rows: Row[]; score: number} | null = null;
    for (const sum of [...sums.values()].sort((x, y) => y.total - x.total)) {
      if (!sum.rows.length) continue;
      const f = Math.min(1, H / sum.total);
      const rows = sum.rows.map((r) => ({...r, h: r.h * f}));
      if (rows.some((r) => r.h < Math.max(...r.items.map(floorOf)) - 0.5)) continue;
      // The opened piece's own shots are never smaller than the rest: a rule here, not a trade.
      const ownH = rows.filter((r) => r.items.some((it) => it.ring === 1)).map((r) => r.h);
      const restH = rows.filter((r) => r.items.every((it) => it.ring !== 1)).map((r) => r.h);
      if (ownH.length && restH.length && Math.min(...ownH) < Math.max(...restH) - 1) continue;
      const placements = place(rows);
      const last = rows[rows.length - 1];
      const lastFill = placements.filter((p) => last.items.some((it) => it.id === p.id)).reduce((s, p) => s + p.w, 0) / W;
      const score = total(measure(input, {placements, hidden: []})) + (lastFill < SHORT_LAST_ROW ? 0.5 : 0);
      if (!best || score < best.score - 1e-9) best = {rows, score};
    }
    return best;
  };

  // Held back from the end of the order, the opened piece's own shots last.
  const dropOrder = [...all.filter((it) => it.ring !== 1).reverse(), ...all.filter((it) => it.ring === 1).reverse()];
  for (let held = 0; held <= all.length; held++) {
    const out = new Set(dropOrder.slice(0, held).map((it) => it.id));
    const shown = all.filter((it) => !out.has(it.id));
    if (!shown.length) break;
    let best: {rows: Row[]; score: number} | null = null;
    for (const order of ['given', 'asc', 'desc'] as const) {
      const found = solve(shown, order);
      if (found && (!best || found.score < best.score - 1e-9)) best = found;
    }
    if (best) return {placements: place(best.rows), hidden: all.filter((it) => out.has(it.id)).map((it) => it.id)};
  }
  return {placements: [], hidden: all.map((it) => it.id)};
}
