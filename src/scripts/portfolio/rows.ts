/*
  ROWS ON THE PORTFOLIO GRID: the row planning for an opened piece's set and
  the rest beside it, and the patch on Isotope's masonry that seats tiles
  from those plans. Moved out of src/pages/portfolio.astro whole; the page
  calls createRows() once, after Isotope is made.

  state.justify  the tiles laid as justified rows beside an opened piece
  state.minCols  rows never go in a stretch narrower than this many columns
*/
import {tileKind} from './constants';
import {hardFailures, measure, total} from './score';
import {styleFor} from './styles/index';
import {phoneStyle} from './styles/phone';
import type {Piece, StyleInput, StyleOutput} from './styles/types';

export function createRows(iso: any, getView: () => string | null) {
  const state = {justify: [] as HTMLElement[], minCols: 2};
  /*
    THE REST IN JUSTIFIED ROWS.

    Chris, on the Adelante set: "could we make these such that they occupy
    and fill a certain space, like this row becomes more neatly organized?
    Would that require some 'fill' style images or could we do it as is?"

    As is. In columns, a wide wordmark, a tall logo sheet and a square logo
    can never end level, so the set's edge is always ragged - short of
    cropping them all to one box, which is the fill he did not want for
    these. So the rest of a project leaves the columns: it is laid out in
    ROWS, every piece in a row the same height and its own shape, the
    height chosen so the row runs flush from one end of the free space to
    the other (the way a photo library lays out a day). Nothing cropped,
    nothing stretched; a wordmark is simply as wide as its shape asks.

    Each row goes in the lowest stretch of two or more columns there is,
    so the rows fill beside the shirt under its shots first, and below it
    only when that is full. A last row with too few pieces to fill the
    width is not blown up to do it: it keeps a natural height and sits
    left. Wordmarks come one after another in the order, so they share
    rows.

    Shipped (Chris: the portfolio changes "live", all of it).
  */
  /*
    A WORDMARK'S BOX IS CAPPED. Chris, on DumpStat: "the wordmarks on this
    one are dominating, whereas other images should be taking up that
    larger space." At one row height a piece's width is its shape, so a
    wordmark three times wider than tall took three photographs' width -
    two of them filled a row. So in the rows no box is wider than 1.5
    times its height; a wider picture is contained in it, whole and
    centred, smaller than its box. The rows stay flush and level, and the
    width the wordmarks gave up goes to the photographs, sketches and
    merch.
  */
  const ROW_BOX_MAX = 1.5;
  const aspectOf = (el: HTMLElement) => {
    const img = el.querySelector('.pf-item__img');
    const w = Number(img?.getAttribute('width'));
    const h = Number(img?.getAttribute('height'));
    return Math.min(ROW_BOX_MAX, w > 0 && h > 0 ? w / h : 1);
  };
  /*
    THE ROWS FIT THE SPACE: GROW TO FILL, SHRINK TO FIT.

    Chris's Hug a Mug screenshot: rows of one fixed height filled half the
    shirt's height and left the rest of the band empty, while DumpStat in a
    wide, short window ran off the bottom. So the row height is chosen per
    gather: the tallest, from 1.8 columns down to 0.6, at which the whole
    of the rest still ends by the foot of the shirt. A small project's
    pieces grow to fill the space beside it - never past 1.8 columns, so
    they stay smaller than the shirt's own shots at two (Chris: the
    closeups "larger than the rest of the tertiary stuff"); at 1.6 Hug a
    Mug opened mid-grid at 1440px filled 55% of the shirt's height - and a big one's
    shrink just enough to fit, to a floor that stays legible. Under a
    full-width shirt (phone) there is no band to fit, and rows are a
    column tall.
  */
  /*
    A SIZE ORDER BY KIND. Chris, on DumpStat on his phone: "logos are
    dominating here where perhaps shirts/merch should be larger". One row
    height for everything made a wordmark - wide, and mostly solid black -
    the loudest thing in the set. So each kind gets its own rows and its
    own height: the project's other merch the tallest, its logos and
    wordmarks the shortest, everything else between. The order already
    runs merch, then wordmarks, then the rest, so the rows follow it.
  */
  const KIND_HEIGHT = [1.4, 0.75, 1];
  /*
    The narrowest stretch a row may go in, in underlying columns - two
    tiles, set per gather (see gather()). A one-tile strip beside a shirt
    opened mid-grid used to take the rows first, being the lowest free
    space, and a row one tile wide holds one piece: measured across 36
    gathers, most of the 52 orphan rows were a column of singles down that
    strip. The shirt's own shots still use it - they are not rows.
  */
  /*
    EVEN ROWS, NOT GREEDY ONES.

    Chris, with a screenshot of DumpStat gathered in the All view: "we
    often get strange lockups like this" - nine wordmarks came out as a
    row of eight and the ninth alone, with the rest of its row empty. The
    rows were filled greedily: take pieces until the row is full, start
    the next with what is left, and whatever is left at the end of a kind
    is a row by itself. Measured across 36 gathers at three window sizes,
    23 had at least one such orphan row, 52 rows in all.

    So two things change. Each row's pieces are chosen by splitting what
    is left of its kind EVENLY for the width it is going into - the split
    whose rows all come out nearest the kind's height, so nine wordmarks
    are one slightly shorter row or two of four and five, never eight and
    one. And a kind too small to make a row of its own - one shirt, one
    wordmark - joins the rows of the kind next to it, at that kind's
    height, rather than sitting alone at its own.
  */
  const simulateRows = (els: HTMLElement[], colYs: number[], colW: number, n: number, pad: number, t0: number) => {
    const ys = colYs.slice();
    const rows: {items: {el: HTMLElement; a: number}[]; x: number; top: number; h: number; cols: [number, number]}[] = [];
    const minCols = Math.max(2, Math.min(n, state.minCols));

    // The lowest free stretch at least minCols wide; the widest of equals.
    /*
      Level, give or take a little. In the All view a stretch whose
      top is within LEVEL of the lowest counts as level with it, and the
      widest such stretch wins - so the row after a short piece's band
      runs across under the piece too, instead of staying in the strip
      beside it and leaving a white L under the piece (the Adelante
      wordmark, its second row 11px lower than the free space under it).
      The Merch view keeps the strict rule its tests hold it to.
    */
    // 40: the Adelante wordmark opened on the right left its second row
    // short of a band under the banner 28px higher; at 16 that band did
    // not count as level, and the white under the banner stayed.
    const LEVEL = getView() ? 1 : 40;
    const lowest = () => {
      let best = {a: 0, b: n - 1, top: Infinity, width: 0};
      for (let a = 0; a + minCols - 1 < n; a++) {
        let top = 0;
        for (let b = a; b < n; b++) {
          top = Math.max(top, ys[b]);
          if (b - a + 1 < minCols) continue;
          const width = (b - a + 1) * colW;
          if (top < best.top - LEVEL || (Math.abs(top - best.top) <= LEVEL && width > best.width)) best = {a, b, top, width};
        }
      }
      if (best.top === Infinity) {
        let top = 0;
        for (const y of ys) top = Math.max(top, y);
        best = {a: 0, b: n - 1, top, width: n * colW};
      }
      return best;
    };

    // Runs of one kind, in order; a run too small for a row of its own
    // joins its neighbour - the next run, or the one before for the last.
    type Run = {kind: number; items: {el: HTMLElement; a: number}[]};
    let runs: Run[] = [];
    for (const el of els) {
      const kind = tileKind(el);
      const a = aspectOf(el);
      const last = runs[runs.length - 1];
      if (last && last.kind === kind) last.items.push({el, a});
      else runs.push({kind, items: [{el, a}]});
    }
    const refWidth = lowest().width;
    /*
      Measured at one column's height, not at this pass's t0. The row
      height is searched for (see planJustified), and a size test that
      moved with it flipped mid-search: at a small t0 a run of two shirts
      counted as too small and joined the rest, so the search landed on
      one short row - measured, Hug a Mug's eight pieces filling 37-41%
      of the shirt's height.
    */
    const natural = (r: Run) => {
      const t = colW * KIND_HEIGHT[r.kind];
      return r.items.reduce((w, it) => w + (t - 2 * pad) * it.a + 2 * pad, 0);
    };
    /*
      On a phone two or more wordmarks have their own row, last. Folded into
      the rows beside them they took that kind's height, came out larger than
      the merch and landed apart.
    */
    const held = n <= 4 ? runs.filter((r) => r.kind === 1 && r.items.length > 1) : [];
    runs = runs.filter((r) => !held.includes(r));
    for (let merged = true; merged && runs.length > 1; ) {
      merged = false;
      for (let i = 0; i < runs.length; i++) {
        if (natural(runs[i]) >= 0.6 * refWidth) continue;
        const into = i < runs.length - 1 ? i + 1 : i - 1;
        const [first, second] = into > i ? [runs[i], runs[into]] : [runs[into], runs[i]];
        // The joined run is the bigger kind's, so its height is that kind's.
        const kind = natural(runs[into]) >= natural(runs[i]) ? runs[into].kind : runs[i].kind;
        const joined: Run = {kind, items: [...first.items, ...second.items]};
        runs = [...runs.slice(0, Math.min(i, into)), joined, ...runs.slice(Math.max(i, into) + 1)];
        merged = true;
        break;
      }
    }

    runs.push(...held);

    /*
      How many of the run's remaining pieces go in this row: the first row
      of the split of all of them, for this width, whose rows come out
      nearest the kind's height - squared distance, summed over the rows.
      The band is 0.75-1.3 of it, so the kinds keep their order: at
      0.6-1.5 a wordmark row stretched and a merch row squeezed met in the
      middle (measured, wordmarks 135px beside merch at 173).

      Squeezing under the band is priced out. A row that would have to
      stretch past it instead stops at 1.3 and sits short of the far edge,
      priced by how much of the width it leaves empty - so on a phone,
      where a row is two tiles wide and five shirts split into nothing
      even, three and two (the two a little short) beats five squeezed to
      half height; and on a desktop, where an even split almost always
      exists, a row with most of its width empty never wins.

      A row only a little short - one that needs at most ROW_GIVE more
      than the cap to reach the edge - goes flush after all. Measured, the
      Merch test's DumpStat opened mid-grid: four wordmarks in a stretch
      four columns wide stopped at 92% of it. Pricing the stretch out
      instead (tried) made the search grow every row, and the wordmarks
      came out 134px beside merch at 173.
    */
    const ROW_MIN = 0.75;
    const ROW_MAX = 1.3;
    const ROW_GIVE = 1.1;
    const firstRowCount = (items: {a: number}[], width: number, t: number) => {
      const m = items.length;
      const costOf = (sumA: number, count: number) => {
        const r = ((width - 2 * pad * count) / sumA + 2 * pad) / t;
        if (r > ROW_MAX) {
          const filled = ((ROW_MAX * t - 2 * pad) * sumA + 2 * pad * count) / width;
          return (ROW_MAX - 1) ** 2 + 3 * (1 - filled) ** 2;
        }
        let c = (r - 1) ** 2;
        if (r < ROW_MIN) c += 4 * (ROW_MIN - r) + 1;
        return c;
      };
      const best = new Array(m + 1).fill(Infinity);
      const take = new Array(m + 1).fill(m);
      best[m] = 0;
      for (let i = m - 1; i >= 0; i--) {
        let sumA = 0;
        for (let j = i + 1; j <= m; j++) {
          sumA += items[j - 1].a;
          const c = costOf(sumA, j - i) + best[j];
          if (c < best[i] - 1e-9) {
            best[i] = c;
            take[i] = j;
          }
        }
      }
      return Math.max(1, take[0]);
    };

    // Where each run's last row went, so its next row stacks under it.
    const lastOf: {a: number; b: number}[] = [];
    runs.forEach((run, ri) => {
      let k = 0;
      while (k < run.items.length) {
        let best = lowest();
        const t = t0 * KIND_HEIGHT[run.kind];
        /*
          A run keeps together: its next row goes straight under its last
          when that is about as high as the lowest free stretch (within a
          row). With two stretches - either side of a shirt opened mid-grid -
          a wordmark row otherwise went to the other side, alone.
        */
        const prev = lastOf[ri];
        if (prev) {
          let top = 0;
          for (let c = prev.a; c <= prev.b; c++) top = Math.max(top, ys[c]);
          // Unless the lowest level stretch takes in the last row's columns
          // and more: the run still keeps together, across the wider band.
          const widens = best.a <= prev.a && best.b >= prev.b && best.b - best.a > prev.b - prev.a;
          if (top <= best.top + t && !(LEVEL > 1 && widens)) best = {a: prev.a, b: prev.b, top, width: (prev.b - prev.a + 1) * colW};
        }
        const rest = run.items.slice(k);
        let count = firstRowCount(rest, best.width, t);
        /*
          Only a run's last row may stop short, like the last line of a
          paragraph. An earlier row that would (more than ROW_GIVE past the
          cap) takes the next piece instead, which brings it flush at a
          little less height. Measured, DumpStat opened mid-grid: which of
          its two wordmark rows came up short moved with the row height
          the search landed on, so a tolerance alone left one at 85%.
        */
        const flushOf = (c: number) =>
          (best.width - 2 * pad * c) / rest.slice(0, c).reduce((s, it) => s + it.a, 0) + 2 * pad;
        while (count < rest.length && flushOf(count) > t * ROW_MAX * ROW_GIVE) count++;
        const items = rest.slice(0, count);
        k += count;
        const sumA = items.reduce((s, it) => s + it.a, 0);
        // Flush: the height at which the row's widths add up to the
        // stretch - unless that blows a short row up past ROW_MAX of its
        // height, and then it keeps that cap and sits left.
        const flush = (best.width - 2 * pad * items.length) / sumA + 2 * pad;
        let h = flush <= t * ROW_MAX * ROW_GIVE ? flush : t * ROW_MAX;
        // A phone's held wordmarks stay under the merch's height, short of the far edge if need be.
        if (held.includes(run)) for (const r of rows) if (r.items.some((it) => tileKind(it.el) === 0)) h = Math.min(h, r.h / 1.35);
        rows.push({items, x: best.a * colW, top: best.top, h, cols: [best.a, best.b]});
        lastOf[ri] = {a: best.a, b: best.b};
        for (let c = best.a; c <= best.b; c++) ys[c] = best.top + h;
      }
    });
    return {rows, bottom: rows.length ? Math.max(...rows.map((r) => r.top + r.h)) : 0, ys};
  };

  /*
    FILL THE BAND, KIND BY KIND (the tidy, preview). Chris, on DumpStat's
    hoodie opened in Brand Identity: "how much negative space there is
    around it and whether we can cleverly sort/group and populate the
    space with the min or max amount of pieces available". Measured: the
    rows beside the 820px hoodie ended 346px short of its foot. One row
    height for every kind, its kinds at fixed ratios to it, could only
    step - one row a kind (280px of a 620px band) or a row more anywhere,
    which overshot - and settled for half.

    So each kind decides its own rows. Every way of breaking each kind
    into one to five rows is tried, every row flush to the band's width,
    and the set whose rows add up nearest the band's height without
    running past the piece's foot wins - rows as even as they come, the
    merch kept the tallest and the wordmarks the shortest, nothing under
    a legible floor or over a cap. A row that would have to swell
    past the cap stops there and sits short, like a paragraph's last line.
    Only for a band that is one clean rectangle beside the piece, its top
    level; anything else - and a project too big to fit at the floor -
    goes on to the planner below, unchanged.
  */
  const planBand = (els: HTMLElement[], m: any, pad: number, least = 1) => {
    const opened = m.__pfOpened as {col: number; span: number; y: number; h: number} | undefined;
    const colW: number = m.columnWidth;
    const n: number = m.cols;
    if (!opened || opened.span >= n) return null;
    // The band: the side of the piece with room, its top the lowest point of its columns (the block above it).
    const left = [0, opened.col - 1];
    const right = [opened.col + opened.span, n - 1];
    const [a, b] = right[1] - right[0] >= left[1] - left[0] ? right : left;
    if (b - a + 1 < 2) return null;
    const tops = m.colYs.slice(a, b + 1);
    const top = Math.max(...tops);
    if (top - Math.min(...tops) > 8) return null;
    const foot = opened.y + opened.h;
    const height = foot - top;
    const width = (b - a + 1) * colW;
    if (height < colW) return null;
    // Runs of a kind, in order; a single piece joins its neighbour's run.
    type Run = {kind: number; items: {el: HTMLElement; a: number}[]};
    const runs: Run[] = [];
    for (const el of els) {
      const kind = tileKind(el);
      const last = runs[runs.length - 1];
      if (last && last.kind === kind) last.items.push({el, a: aspectOf(el)});
      else runs.push({kind, items: [{el, a: aspectOf(el)}]});
    }
    for (let i = 0; i < runs.length; i++)
      if (runs.length > 1 && runs[i].items.length < 2) {
        const into = i < runs.length - 1 ? i + 1 : i - 1;
        if (into > i) runs[into].items.unshift(...runs[i].items);
        else runs[into].items.push(...runs[i].items);
        runs.splice(i, 1);
        i--;
      }
    // Wordmarks read small; a shirt or a photograph needs more room to read at all.
    const floorOf = (kind: number) => colW * (kind === 1 ? 0.55 : 0.9) * least;
    const cap = Math.min(colW * 2.6, opened.h * 0.45);
    const flushH = (items: {a: number}[]) => (width - 2 * pad * items.length) / items.reduce((s, it) => s + it.a, 0) + 2 * pad;
    type Row = {items: {el: HTMLElement; a: number}[]; h: number; flush: number; kind: number};
    type Laid = {rows: Row[]; total: number; uneven: number};
    // Every way of breaking a run into one to five rows, in order: the steps between totals are then a few pixels, not a row.
    const ways = (run: Run): Laid[] => {
      const k = run.items.length;
      const out: Laid[] = [];
      const cut = (from: number, rows: Laid['rows']) => {
        if (from === k) {
          const hs = rows.map((row) => row.h);
          const mean = hs.reduce((x, y) => x + y, 0) / hs.length;
          out.push({rows: rows.slice(), total: hs.reduce((x, y) => x + y, 0), uneven: hs.reduce((s, h) => s + Math.log(h / mean) ** 2, 0)});
          return;
        }
        if (rows.length === 5) return;
        for (let j = from + 1; j <= k; j++) {
          const items = run.items.slice(from, j);
          const flush = flushH(items);
          const h = Math.min(cap, flush);
          // A row too short to read is no way at all.
          if (h < floorOf(run.kind) * 0.9) continue;
          rows.push({items, h, flush, kind: run.kind});
          cut(j, rows);
          rows.pop();
        }
      };
      cut(0, []);
      return out;
    };
    /*
      The runs together. All but the last: totals kept to the nearest 3px,
      the evenest rows for each, nothing past the piece's foot (a hair's
      allowance for rounding).
    */
    const limit = height * 1.005;
    type Sum = {laid: Laid[]; total: number; uneven: number};
    const solve = (list: Run[]): {score: number; laid: Laid[]} | null => {
      let sums = new Map<number, Sum>([[0, {laid: [], total: 0, uneven: 0}]]);
      for (const run of list.slice(0, -1)) {
        const next = new Map<number, Sum>();
        for (const way of ways(run))
          for (const sum of sums.values()) {
            const total = sum.total + way.total;
            if (total > limit) continue;
            const key = Math.round(total / 3);
            const uneven = sum.uneven + way.uneven;
            const had = next.get(key);
            if (!had || uneven < had.uneven) next.set(key, {laid: [...sum.laid, way], total, uneven});
          }
        sums = next;
      }
      /*
        Then the last kind, whose last row may end short, like a paragraph's
        last line, to no less than half its height and never under the
        legible floor - so the rows can meet the foot
        exactly. Judged by what the band is for: the least empty space in it,
        counting the gap under the rows and the room a short row leaves
        beside it (a row at the cap leaves some too); then rows as even as
        they come, the merch kept the tallest and the wordmarks the shortest.
      */
      let best: {score: number; laid: Laid[]} | null = null;
      for (const way of ways(list[list.length - 1]))
        for (const sum of sums.values()) {
          const fixed = sum.total + way.total - way.rows[way.rows.length - 1].h;
          const end = way.rows[way.rows.length - 1];
          const endH = Math.min(end.h, Math.max(floorOf(end.kind), end.h / 2, height - fixed));
          if (fixed + endH > limit) continue;
          const last = {...end, h: endH};
          const laid = [...sum.laid, {...way, rows: [...way.rows.slice(0, -1), last]}];
          const rows = laid.flatMap((l) => l.rows);
          const total = fixed + endH;
          let empty = Math.max(0, height - total);
          for (const row of rows) empty += row.h * (1 - row.h / row.flush);
          let score = empty / height + 0.15 * (sum.uneven + way.uneven);
          const mean = (kind: number) => {
            const hs = rows.filter((row) => row.kind === kind).map((row) => row.h);
            return hs.length ? hs.reduce((x, y) => x + y, 0) / hs.length : null;
          };
          const merch = mean(0);
          const marks = mean(1);
          const other = mean(2);
          if (merch !== null && other !== null && merch < other) score += 0.5 * ((other - merch) / other);
          if (other !== null && marks !== null && other < marks) score += 0.5 * ((marks - other) / marks);
          if (merch !== null && marks !== null && merch < marks) score += 0.5 * ((marks - merch) / marks);
          if (!best || score < best.score) best = {score, laid};
        }
      const found = best as {score: number; laid: Laid[]} | null;
      return found && found.laid.length === list.length ? found : null;
    };
    /*
      A kind too few to fill a row at the cap (two shirts, say) leaves the
      rest of its row empty. So the band is also tried with each such kind
      sharing its row with its neighbour's pieces, and the emptier of the
      two loses.
    */
    const shared = runs.map((run) => ({...run, items: [...run.items]}));
    for (let i = 0; i < shared.length && shared.length > 1; i++)
      if (flushH(shared[i].items) > cap) {
        const into = i < shared.length - 1 ? i + 1 : i - 1;
        if (into > i) shared[into].items.unshift(...shared[i].items);
        else shared[into].items.push(...shared[i].items);
        shared.splice(i, 1);
        i = -1;
      }
    const tries = [solve(runs), shared.length < runs.length ? solve(shared) : null];
    const won = tries.reduce<{score: number; laid: Laid[]} | null>((x, y) => (y && (!x || y.score < x.score) ? y : x), null);
    // Nothing fits under the piece at a legible size: the planner below runs the rows on past it.
    if (!won) return null;
    const rows = won.laid.flatMap((l) => l.rows);
    const total = rows.reduce((s, row) => s + row.h, 0);
    // Not laid yet: planJustified compares it with the other planner's and lays the better.
    return {
      bottom: top + total,
      foot,
      // As data, so it can be scored beside a style (THE ALL VIEW'S STYLES, below).
      placements: () => {
        const out: {el: HTMLElement; x: number; y: number; w: number; h: number}[] = [];
        let y = top;
        for (const row of rows) {
          let x = a * colW;
          for (const it of row.items) {
            const w = (row.h - 2 * pad) * it.a + 2 * pad;
            out.push({el: it.el, x, y, w, h: row.h});
            x += w;
          }
          y += row.h;
        }
        return out;
      },
      apply: () => {
        const out = new Map<HTMLElement, {x: number; y: number}>();
        let y = top;
        for (const row of rows) {
          let x = a * colW;
          for (const it of row.items) {
            const w = (row.h - 2 * pad) * it.a + 2 * pad;
            it.el.style.width = `${w}px`;
            it.el.style.setProperty('--jar', String(it.a));
            out.set(it.el, {x, y});
            x += w;
          }
          y += row.h;
        }
        for (let c = a; c <= b; c++) m.colYs[c] = y;
        return out;
      },
    };
  };

  /*
    THE ALL VIEW'S STYLES (docs/superpowers/specs/2026-12-02-gather-styles-design.md).
    Desktop: the side beside the opened piece filled edge to edge, boxes
    bending a little (styles/rows.ts) - laid only when the scorecard says it
    beats today's planners, so it can never make a gather worse. Phone: the
    zones (styles/phone.ts), which Chris chose over today's phone rows.

    styleInput reads the gather into plain numbers; null where the side is
    not one clean rectangle (the same test planBand makes), and then today's
    planners carry on alone.
  */
  const pieceOf = (el: HTMLElement): Piece => {
    const img = el.querySelector('.pf-item__img');
    const kind = (['merch', 'mark', 'other'] as const)[tileKind(el)];
    return {
      id: el.dataset.piece ?? '',
      aspect: Number(img?.getAttribute('width')) / Number(img?.getAttribute('height')),
      kind,
      ring: el.dataset.ring === '1' ? 1 : 2,
      clear: kind === 'merch' && el.dataset.merch === 'lead',
      group: el.dataset.group || titleGroup(el),
    };
  };
  // A sub-brand's guess when Studio has none: the first word of the piece's own title, the project's name trimmed off.
  const titleGroup = (el: HTMLElement) => {
    const project = (el.querySelector('.pf-item__jump-label')?.textContent ?? '').replace(/[\u200b-\u200f\u2060-\u2064\ufeff]/g, '').trim();
    let t = (el.querySelector('.pf-item__img')?.getAttribute('alt') ?? '').trim();
    for (const w of [project, project.split(/[ ,]+/)[0]]) if (w && t.toLowerCase().startsWith(w.toLowerCase())) t = t.slice(w.length);
    return t.replace(/^[\s\-\u2013\u2014:|]+/, '').split(/\s+/)[0]?.toLowerCase() || undefined;
  };
  const styleInput = (els: HTMLElement[], m: any, pad: number) => {
    const opened = m.__pfOpened as {col: number; span: number; y: number; h: number} | undefined;
    const colW: number = m.columnWidth;
    const n: number = m.cols;
    if (!opened || els.some((el) => !el.dataset.piece)) return null;
    const pieces = els.map(pieceOf);
    if (opened.span >= n) {
      // Phone: the full width under the block, about 55% of the screen for the set.
      const y = Math.max(...m.colYs);
      return {phone: true, a: 0, b: n - 1, input: {space: {x: 0, y, w: n * colW, foot: y + 0.55 * window.innerHeight}, colW, pad, viewportFoot: y + 0.55 * window.innerHeight, ceiling: 0, pieces, seed: ''} as StyleInput};
    }
    const left = [0, opened.col - 1];
    const right = [opened.col + opened.span, n - 1];
    const [a, b] = right[1] - right[0] >= left[1] - left[0] ? right : left;
    if (b - a + 1 < 2) return null;
    const tops = m.colYs.slice(a, b + 1);
    const top = Math.max(...tops);
    if (top - Math.min(...tops) > 8) return null;
    const foot = opened.y + opened.h;
    // A side shorter than a column has no room for a legible row (planBand's own test).
    if (foot - top < colW) return null;
    // The window's limit, never above the piece's own foot.
    const viewportFoot = Math.max(opened.y + window.innerHeight - 160, foot);
    return {phone: false, a, b, input: {space: {x: a * colW, y: top, w: (b - a + 1) * colW, foot}, colW, pad, viewportFoot, ceiling: 0.5 * opened.h, pieces, seed: ''} as StyleInput};
  };
  const seat = (m: any, els: HTMLElement[], si: NonNullable<ReturnType<typeof styleInput>>, o: StyleOutput) => {
    const out = new Map<HTMLElement, {x: number; y: number}>();
    const byId = new Map(els.map((el) => [el.dataset.piece ?? '', el]));
    const pad = si.input.pad;
    for (const p of o.placements) {
      const el = byId.get(p.id);
      if (!el) continue;
      el.style.width = `${p.w}px`;
      // The box's own shape; a crop (cover) or air around the picture (contain).
      el.style.setProperty('--jar', String(Math.max(1, p.w - 2 * pad) / Math.max(1, p.h - 2 * pad)));
      if (p.fit === 'cover') el.classList.add('is-cropped');
      out.set(el, {x: p.x, y: p.y});
    }
    for (const id of o.hidden) {
      const el = byId.get(id);
      if (!el) continue;
      el.classList.add('is-held');
      el.inert = true;
      out.set(el, {x: si.input.space.x, y: si.input.space.y});
    }
    const more = document.querySelector('#pf-grid .pf-item.is-card .pf-card__more');
    if (more) more.textContent = o.hidden.length ? `+${o.hidden.length}` : '';
    const end = Math.max(si.input.space.y, ...o.placements.map((p) => p.y + p.h));
    for (let c = si.a; c <= si.b; c++) m.colYs[c] = end;
    return out;
  };

  const planJustified = (m: any) => {
    const out = new Map<HTMLElement, {x: number; y: number}>();
    const els = state.justify.filter((el) => el.isConnected);
    if (!els.length) return out;
    const colW: number = m.columnWidth;
    const n: number = m.cols;
    const pad = parseFloat(getComputedStyle(els[0]).paddingLeft) || 0;
    // A pass starts clean: marks a style left on an earlier pass of this gather (held, cropped, the count)
    // would otherwise outlive it - an invisible hole in a row after a resize (final review).
    for (const el of els) {
      el.classList.remove('is-held', 'is-cropped');
      el.inert = false;
    }
    document.querySelectorAll('#pf-grid .pf-card__more').forEach((el) => (el.textContent = ''));
    const tidy = !getView() && !!document.getElementById('pf-grid')?.classList.contains('is-tidy');
    const si = tidy ? styleInput(els, m, pad) : null;
    // Phone: the zones (Chris chose them over these rows); held to the scorecard's hard rules all the same.
    if (si?.phone) {
      const zones = phoneStyle(si.input);
      // The phone's budget is a target, not a wall: a big project on a small phone runs a little past it,
      // still as zones, rather than falling back to the long rows Chris turned down.
      if (!hardFailures(measure(si.input, zones)).filter((f) => f !== 'pastWindow').length) return seat(m, els, si, zones);
    }
    // The tidy's planner, where it can fill the band (FILL THE BAND, KIND BY KIND) - laid below if it beats this one.
    // Merch: too many pieces for the floor left the rows ending at two thirds or past the foot; then let them read smaller.
    const band = tidy || getView() ? (planBand(els, m, pad) ?? (getView() ? planBand(els, m, pad, 0.7) : null)) : null;
    const opened = m.__pfOpened as {span: number; y: number; h: number} | undefined;
    let plan = simulateRows(els, m.colYs, colW, n, pad, colW);
    if (opened && opened.span < n) {
      const foot = opened.y + opened.h;
      /*
        Of every row height tried, the plan that ends nearest the shirt's
        foot without passing it - the one that fills the band best - not
        the first from the top that fits. With rows split evenly, a
        smaller height can mean one more row and a fuller band, so the
        bottom is not monotonic in the height and first-fit stopped early.
        If none fits, the one that overshoots least.
      */
      /*
        BUT NOT AT THUMBNAIL SIZE. Chris, opening the Adelante wordmark
        (wide and short): "if you hit a tile that's pretty narrow it can
        look clunky still". The band beside a short piece is shallow, and
        the plan that fit it was all eight pieces in one row 118px high -
        thumbnails beside a banner. Fitting had no floor on size.

        So in the All view a fitting plan counts only if every row is at
        least 70% of its kind's height. Failing that, the rows may run
        on past the piece's foot - under it, where the grid is free again -
        as long as the whole set still fits the window. The Merch view
        keeps its rule (rows beside the shirt; its tests hold it to that).
      */
      // Outside the Merch view only (no view chosen).
      const shared = !getView();
      const scaleOf = (p: {rows: {h: number; items: {el: HTMLElement}[]}[]}) =>
        Math.min(
          ...p.rows.map((r) => r.h / (colW * Math.max(...r.items.map((it) => KIND_HEIGHT[tileKind(it.el)])))),
        );
      // The set starts level with the piece; it may run to the window's foot.
      const windowFoot = opened.y + window.innerHeight - 160;
      let fits = null;
      let least = null;
      let fitsSized = null;
      let overSized = null;
      for (let t = colW * 1.8; t >= colW * 0.6 - 0.5; t -= colW * 0.05) {
        const p = simulateRows(els, m.colYs, colW, n, pad, t);
        // 0.7, measured from both sides: at 0.75 a DumpStat wordmark row
        // at 72% was turned down for a plan that left two shirts alone in
        // a row; at 0.65 the Adelante wordmark's row of eight at 66% - the
        // thumbnails Chris pointed at - was let through again.
        const sized = shared && p.rows.length > 0 && scaleOf(p) >= 0.7;
        if (p.bottom <= foot + 1) {
          if (!fits || p.bottom > fits.bottom + 1) fits = p;
          if (sized && (!fitsSized || p.bottom > fitsSized.bottom + 1)) fitsSized = p;
        } else {
          if (!least || p.bottom < least.bottom) least = p;
          if (sized && p.bottom <= windowFoot && (!overSized || p.bottom < overSized.bottom)) overSized = p;
        }
      }
      plan = shared ? (fitsSized ?? overSized ?? fits ?? least ?? plan) : (fits ?? least ?? plan);
    }
    /*
      The band planner's rows, unless this planner's end nearer the piece's
      foot - running past it counted three times over - so the tidy can
      only ever fill the band better than before, never worse.
    */
    const bandWins = !!band && (() => {
      const miss = (bottom: number) => (bottom <= band.foot ? band.foot - bottom : 3 * (bottom - band.foot));
      return miss(band.bottom) <= miss(plan.bottom);
    })();
    // Desktop: the All view's style against what today's planners would lay - laid only if it scores better.
    const style = si && !si.phone ? styleFor('all') : null;
    if (si && style) {
      const today = (bandWins ? band!.placements() : plan.rows.flatMap((row) => {
        let x = row.x;
        return row.items.map((r) => { const w = (row.h - 2 * pad) * r.a + 2 * pad; const p = {el: r.el, x, y: row.top, w, h: row.h}; x += w; return p });
      })).map((p) => ({id: p.el.dataset.piece ?? '', x: p.x, y: p.y, w: p.w, h: p.h}));
      const mine = style(si.input);
      const scoreOf = (o: StyleOutput) => { const mm = measure(si.input, o); return {total: total(mm), hard: hardFailures(mm).length} };
      const a = scoreOf(mine);
      const b = scoreOf({placements: today, hidden: []});
      // Never a gather of nothing but the block and "+N": then today's planners lay it.
      if (mine.placements.length && !a.hard && (b.hard || a.total < b.total - 1e-6)) return seat(m, els, si, mine);
    }
    if (bandWins) return band!.apply();
    for (const row of plan.rows) {
      let x = row.x;
      for (const r of row.items) {
        const w = (row.h - 2 * pad) * r.a + 2 * pad;
        r.el.style.width = `${w}px`;
        // The box's shape, which a capped wordmark is contained in.
        r.el.style.setProperty('--jar', String(r.a));
        out.set(r.el, {x, y: row.top});
        x += w;
      }
    }
    for (let c = 0; c < n; c++) m.colYs[c] = plan.ys[c];
    return out;
  };

  const masonry: any = (iso as any).modes?.masonry;
  if (masonry && typeof masonry._getItemLayoutPosition === 'function') {
    const original = masonry._getItemLayoutPosition.bind(masonry);
    masonry._getItemLayoutPosition = function (item: any) {
      /*
        A SHELF, SO A GATHERED SET IS ACTUALLY A BLOCK.

        Chris: "on desktop, the layout can get a little messy on the
        grouping/gathering."

        Measured at 1440px, gathering a ten-piece project: the set came
        out in a 1424x819 box - the entire width of the grid - only 57%
        of which was the set, with eleven tiles from other projects
        woven through it taking 40% of the area. The DOM reorder does
        put the family contiguous; masonry then undoes it, because it
        places each item in whichever column is currently shortest and
        the columns are ragged by the time the run begins. Ten
        consecutive items land at ten different heights, and the tails
        of tall tiles placed earlier hang down between them.

        `clear: both` for masonry, in other words. An item flagged this
        way levels every column to the tallest before it is placed, so
        the run after it starts on a flat line and packs tight. gather()
        flags the first tile of the set and the first tile after it, so
        the set gets a shelf of its own with nothing else on it.

        It costs a band of whitespace where the columns were ragged -
        at most one tile's height. That is the trade: a visible seam
        above the set, in exchange for the set reading as one thing.
      */
      if (item?.element?.__pfClear) {
        // A new run: whatever the last one knew about its block is stale.
        this.__pfCardTop = undefined;
        this.__pfMarks = undefined;
        this.__pfJust = undefined;
        let floor = 0;
        for (const y of this.colYs) floor = Math.max(floor, y);
        for (let i = 0; i < this.colYs.length; i++) this.colYs[i] = floor;
      }

      const role = item?.element?.__pfRole;
      const preferred = item?.element?.__pfCol;
      if (typeof preferred !== 'number' && role !== 'near' && role !== 'minor') return original(item);

      item.getSize();
      /*
        SUB-PIXEL WIDTHS MUST NOT BUY A WHOLE EXTRA COLUMN.

        This was Math.ceil(width / column), and widths are percentages that
        the browser resolves to fractions of a pixel: an opened merch tile
        four columns wide measured 760.003px against 190px columns, and ceil
        turned 4.00002 into FIVE. The fifth column was then marked as
        occupied to the bottom of the tile with nothing in it - Chris's
        screenshot: an empty column running down beside the opened shirt,
        "mostly on the right side for most things", because the ten-column
        merch grid produces fractions almost every time.

        Masonry's own span calculation already forgives this - it rounds
        when the remainder is under a pixel and only rounds up past that -
        and this copies its rule exactly, so the tile it is pinning and the
        tiles it is not are measured the same way.
      */
      const ratio = item.size.outerWidth / this.columnWidth;
      const remainder = item.size.outerWidth % this.columnWidth;
      const colSpan = Math.max(
        1,
        Math.min(remainder && remainder < 1 ? Math.round(ratio) : Math.ceil(ratio), this.cols),
      );
      const topOf = (c: number) => {
        let y = 0;
        for (let i = 0; i < colSpan; i++) y = Math.max(y, this.colYs[c + i]);
        return y;
      };
      const place = (c: number, y: number) => {
        for (let i = 0; i < colSpan; i++) this.colYs[c + i] = y + item.size.outerHeight;
        return {x: this.columnWidth * c, y};
      };

      /*
        THE MERCH GATHER IS A TARGET, NOT A FEED.

        Chris, with a screenshot of the More Kilos tee opened: its one
        parented shot sat at the far left and the half-size rest of the
        project took the whole right side. "I'd like the variant
        mockups/photography (the ones parented to the main mockup) to hug
        the main mockup, and then anything else related to the ultimate
        parent (the case study) to be smaller and on the outside. Think
        three different sizes of tile."

        Masonry cannot say that. Its one rule is "the shortest column",
        which has no idea that a shot belongs against its shirt. So inside
        a merch gather each tile is placed by what it IS:

          opened  centred, so there is room to hug it on both sides (it
                  arrives here through the preferred-column path below,
                  with gather() setting that column to the centre)
          near    the shirt's own shots: within the columns touching it
                  - its own and the two-column strip either side
          minor   the rest of the case study: anywhere

        Both by ONE rule, the cost described at the loop below: inside the
        shirt's height before underneath it, and nearest the middle
        left-to-right. The shots are placed first, so they take the
        nearest spots and hug it; the rest fill outward along the row.

        Chris, on a first version that sent the rest to the outer edges:
        "I would rather Gather populate from the middle out, rather than
        going for long rows across the screen. More a cluster-like look."
        Lowest-point-first spreads every row the full width of the grid
        before it starts the next - rows, by construction. Nearest-first
        grows a roughly round cluster outward from the shirt instead, and
        leaves the grid's far edges empty until the set is big enough to
        need them.

        Every tile still sits ON whatever is already in its columns, so
        nothing overlaps; the whitespace this leaves is around the outside
        of the cluster, which is the shape asked for.
      */
      // The rest, in justified rows - planned once per pass, at the first
      // of them, against the columns as the shots left them.
      if (role === 'minor' && state.justify.includes(item.element)) {
        if (!this.__pfJust) this.__pfJust = planJustified(this);
        const spot = this.__pfJust.get(item.element);
        if (spot) {
          item.getSize();
          return {x: spot.x, y: spot.y};
        }
      }

      if (role === 'near' || role === 'minor') {
        const opened = this.__pfOpened as {col: number; span: number; y: number; h: number; top: number} | undefined;
        // The opened shirt's centre, in pixels: what everything grows from.
        const ox = opened ? (opened.col + opened.span / 2) * this.columnWidth : (this.cols / 2) * this.columnWidth;
        const lo = 0;
        const hi = this.cols - colSpan;
        /*
          The shirt's own shots PREFER the columns touching it - its own
          span and a tile's width either side - but are no longer confined
          to them. Confined, a shirt at the grid's left edge had one strip
          of two columns beside it, under the project's block, and its
          second shot went below the shirt and out of the window while
          three columns on the right stood empty: Chris's "some images are
          falling out of view". Now the strip is a tier inside the band:
          touching the shirt, then anywhere else in its height, then below.
        */
        const inStrip = (c: number) =>
          !opened || (c >= opened.col - colSpan && c <= opened.col + opened.span);
        /*
          THE SHIRT'S HEIGHT FIRST, THE MIDDLE FIRST WITHIN IT.

          Chris, on the nearest-as-the-crow-flies version: "a lot of
          elements are appearing at the bottom. I'm actually okay with
          shrinking elements a certain degree more if it means they can
          fit the viewport as a row (but filling out the middle is
          priority)". Straight-line distance made a spot just under the
          shirt nearer than the outer columns beside it, so pieces went
          below the fold while the edges of the screen stood empty.

          So the opened shirt's height is a band, and a spot inside it
          beats ANY spot below it - outright, see the cost. Inside the band,
          nearest to the shirt LEFT-TO-RIGHT wins, so the middle fills
          first and the set reaches outward along the row; a small charge
          for height keeps each column filling from the top. Only when the
          band is full does anything go underneath, and then still nearest
          the middle.

          Shrinking was not needed for this: at 1440px the band beside a
          shirt holds roughly twenty-four half tiles, more than the biggest
          project has, so smaller tiles would only have cost legibility.
        */
        // From the top of the project's block when there is one: the
        // pieces fill beside the block and the shirt together.
        const bandTop = opened ? opened.top : 0;
        const bandBottom = opened ? opened.y + opened.h : Infinity;
        let best = lo;
        let bestY = Infinity;
        let bestD = Infinity;
        for (let c = lo; c <= hi; c++) {
          const y = topOf(c);
          const overflow = Math.max(0, y + item.size.outerHeight - bandBottom);
          const dx = Math.abs((c + colSpan / 2) * this.columnWidth - ox);
          /*
            In the band beats out of it, absolutely - not as a trade. The
            first version charged overflow at three times the horizontal
            distance, and at 1440px an outer column sits ~650px from the
            shirt while a small piece just under it overflows by ~150px:
            450 < 650, so 'below' still won, and the test measured five
            pieces under the shirt with both outer columns empty. A fixed
            1e6 for leaving the band makes it a tier: every in-band spot
            outranks every spot below, and distance only orders within a
            tier.
          */
          /*
            BELOW THE BAND, PACK - DO NOT CENTRE. Chris, on a phone: "a long
            descending line of the mockup alternate shots, and lots of
            negative space". A phone's shirt spans the screen, so every
            piece is below it, and "nearest the shirt's centre" put each
            half-width shot in the MIDDLE two of four columns - which
            blocks both halves, so the next went under it, and the next:
            one column down the middle with a quarter of empty screen
            either side. Below the band a spot off the piece's own
            alignment (a two-column tile starting on an odd column) pays
            more than any distance can win back, so shots pair up 2-up and
            the rest packs 4-up.
          */
          const misaligned = colSpan > 1 && c % colSpan !== 0 ? 2 * this.columnWidth : 0;
          // Under a shirt that spans the grid there is no middle to grow
          // from: pack left to right, so a widened last row closes up.
          const across = opened && opened.span >= this.cols ? c : dx;
          /*
            WORDMARKS STACK. Chris: "sorting by type. So wordmarks of a
            parent brand will generally stick together." They already come
            one after another; left to "nearest free spot" each went to a
            different column. Beside the shirt (desktop) every wordmark
            after the first now pays for its distance from the nearest one
            already placed - nothing when it would touch it - so they build
            one block, stacking down a column like a specimen sheet and
            stepping sideways where the column is full. (Pinning them to the
            first one's column left a stray each time it filled: measured,
            3 of 6 gathers.) Under a full-width shirt (phone) they pack left
            to right as they come, which makes rows - nothing to add there.
          */
          const marks = this.__pfMarks as {x: number; y: number; w: number; h: number}[] | undefined;
          let cohesion = 0;
          if (item.element.__pfKind === 'mark' && marks?.length && !(opened && opened.span >= this.cols)) {
            // Distance from this spot to the nearest wordmark already down:
            // nothing when it would touch one, more the further it strays.
            const bx = c * this.columnWidth;
            const bw = colSpan * this.columnWidth;
            const bh = item.size.outerHeight;
            let near = Infinity;
            for (const m of marks) {
              const gx = Math.max(0, m.x - (bx + bw), bx - (m.x + m.w));
              const gy = Math.max(0, m.y - (y + bh), y - (m.y + m.h));
              near = Math.min(near, gx + gy);
            }
            // Six times the weight of distance from the shirt: keeping the
            // block together matters more than its sitting a column nearer
            // the middle (at three, DumpStat opened mid-grid at 1920px still
            // left one apart).
            cohesion = near * 6;
          }
          const d = overflow > 1
            ? 1e6 + overflow * 3 + misaligned + across + cohesion
            : (role === 'near' && !inStrip(c) ? 1e5 : 0) + dx + cohesion + 0.15 * Math.max(0, y - bandTop);
          if (d < bestD - 1 || (Math.abs(d - bestD) <= 1 && y < bestY)) {
            best = c;
            bestY = y;
            bestD = d;
          }
        }
        if (item.element.__pfKind === 'mark') {
          this.__pfMarks = [
            ...(this.__pfMarks ?? []),
            {x: best * this.columnWidth, y: bestY, w: colSpan * this.columnWidth, h: item.size.outerHeight},
          ];
        }
        return place(best, bestY);
      }

      // Clamped so a tile in the last column spans the final pair rather
      // than running off the right-hand edge.
      const col = Math.max(0, Math.min(preferred, this.cols - colSpan));
      // Remembered for the shots and the rest that follow it in this pass.
      const at = topOf(col);
      // The project's block sits on the shelf first, and the shirt beside
      // it (desktop) or under it (phone); the band the rest fills runs from
      // the block's top to the shirt's foot.
      if (role === 'card') this.__pfCardTop = at;
      if (role === 'opened') {
        this.__pfOpened = {col, span: colSpan, y: at, h: item.size.outerHeight, top: this.__pfCardTop ?? at};
        this.__pfCardTop = undefined;
      }
      return place(col, at);
    };
  } else {
    // Not fatal: without it the grid behaves as it did before, which jumps.
    console.warn('[portfolio] masonry layout mode not found; expanded tiles will re-pack freely');
  }

  return state;
}
