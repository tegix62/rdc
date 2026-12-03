/*
  THE ALL VIEW'S PHONE STYLE: ZONES, AS A SMALL CLUSTER.

  On a phone the opened piece runs the width of the screen and its block
  sits under it; the rest of the project goes under that. Chris chose zones
  here, from mockups on the live page:

    lead   the opened piece's own shots, merch, photography - tallest rows
    work   illustrations, type and brand sheets, social cards - smaller
    marks  logos and wordmarks, whole in boxes shaped like the mark, each
           sub-brand's together - smallest

  And then: "so much being presented that it feels like that is ... all my
  portfolio is, and you forget that there are other things you can click
  on". So the pieces share a budget - the caller passes it as the distance
  from the block's bottom to `viewportFoot`, about 55% of the screen - and
  each zone aims for a row height (110, 80 and 54px). Over budget, all three
  shrink together, so the order holds; rows never run past the target by
  more than a tenth, never hold one piece alone, and take at most 4, 5 or 6.
  Every row is flush to both edges: photos crop a little, marks get air.

  Pure, like every style: plain numbers in, placements out.
*/
import type {Piece, Placement, StyleInput, StyleOutput} from './types';
import {zoneOf} from './rows';

const TARGET = {lead: 110, work: 80, marks: 54};
const MAX_PER_ROW = {lead: 4, work: 5, marks: 6};
const MIN_H = 44;

type Item = Piece & {a: number; fit: 'cover' | 'contain'};

const aspectOf = (p: Piece) => (Number.isFinite(p.aspect) && p.aspect > 0 ? p.aspect : 1);

export function phoneStyle(input: StyleInput): StyleOutput {
  const {space, pad} = input;
  const W = space.w;
  const budget = input.viewportFoot - space.y;
  // A mark's box follows the mark's shape (within reason); everything else its picture's, a wide one capped.
  const items: Item[] = input.pieces.map((p) => ({
    ...p,
    a: p.kind === 'mark' ? Math.max(0.9, Math.min(2.4, aspectOf(p))) : Math.min(1.5, aspectOf(p)),
    fit: p.kind === 'mark' || p.clear ? 'contain' : 'cover',
  }));
  const out: Placement[] = [];
  let y = space.y;
  // How far a box may bend: a photo is cropped by about a fifth at most, a mark or a mockup takes air.
  const bendOf = (it: Item): [number, number] => (it.fit === 'cover' ? [0.8, 1.25] : [0.6, 2.5]);
  const put = (row: Item[], wanted: number) => {
    const sum = row.reduce((s, it) => s + it.a, 0);
    // Stretched together to the width. If the wanted height would bend a box past its limit, the height
    // gives instead (final review: a lone shot was stretched 75% off its shape), so the row stays flush.
    const lo = Math.max(...row.map((it) => bendOf(it)[0]));
    const hi = Math.min(...row.map((it) => bendOf(it)[1]));
    const inner = W - 2 * pad * row.length;
    const kWanted = inner / ((wanted - 2 * pad) * sum);
    const k = Math.min(hi, Math.max(lo, kWanted));
    const h = inner / (k * sum) + 2 * pad;
    let x = space.x;
    for (const it of row) {
      const w = (h - 2 * pad) * it.a * k + 2 * pad;
      out.push({id: it.id, x, y, w, h, fit: it.fit});
      x += w;
    }
    y += h;
  };

  // One piece left: the full width, at its own shape.
  if (items.length === 1) {
    const it = items[0];
    put([it], Math.min(W * 1.25, (W - 2 * pad) / aspectOf(it) + 2 * pad));
    return {placements: out, hidden: []};
  }

  let lead = items.filter((it) => zoneOf(it) === 'lead').sort((a, b) => a.ring - b.ring);
  let work = items.filter((it) => zoneOf(it) === 'work');
  let marks = items.filter((it) => zoneOf(it) === 'marks').sort((a, b) => (a.group ?? '￿').localeCompare(b.group ?? '￿'));
  // Fewer than three marks join the work; a zone of one piece joins its neighbour.
  if (marks.length < 3 && lead.length + work.length) [work, marks] = [[...work, ...marks], []];
  if (lead.length === 1 && work.length) [lead, work] = [[], [...lead, ...work]];
  if (work.length === 1 && lead.length) [lead, work] = [[...lead, ...work], []];
  // A lone piece left beside the marks sits with them, whole (a row of its own would be a full-width strip).
  if (lead.length + work.length === 1 && marks.length) [lead, work, marks] = [[], [], [...lead, ...work, ...marks].map((it) => ({...it, fit: 'contain' as const}))];

  const flushH = (row: Item[]) => (W - 2 * pad * row.length) / row.reduce((s, it) => s + it.a, 0) + 2 * pad;
  // The rows of one zone nearest its target: split as evenly as the count allows, never one alone.
  const split = (list: Item[], target: number, maxPer: number) => {
    let best: {parts: Item[][]; cost: number} | null = null;
    for (let r = 1; r <= Math.max(1, Math.ceil(list.length / 2)); r++) {
      const parts: Item[][] = [];
      let i = 0;
      for (let k = 0; k < r; k++) {
        const take = Math.round((list.length - i) / (r - k));
        parts.push(list.slice(i, i + take));
        i += take;
      }
      if (parts.some((p) => p.length > maxPer || (list.length > 1 && p.length < 2))) continue;
      const cost = parts.reduce((s, p) => s + Math.abs(Math.log(Math.min(flushH(p), target * 1.1) / target)), 0) / parts.length;
      if (!best || cost < best.cost) best = {parts, cost};
    }
    return best ? best.parts : [list];
  };

  const zones = ([['lead', lead], ['work', work], ['marks', marks]] as const).filter(([, l]) => l.length);
  let scale = 1;
  let plan: {parts: Item[][]; target: number}[] = [];
  for (let i = 0; i < 24; i++) {
    plan = zones.map(([z, l]) => ({parts: split(l, TARGET[z] * scale, MAX_PER_ROW[z]), target: TARGET[z] * scale}));
    // What the plan comes to, each zone's rows capped by the zone above (the size order).
    let ceiling = Infinity;
    let total = 0;
    for (const z of plan) {
      const hs = z.parts.map((p) => Math.max(MIN_H, Math.min(flushH(p), z.target * 1.1, ceiling)));
      total += hs.reduce((s, h) => s + h, 0);
      ceiling = Math.min(...hs);
    }
    if (total <= budget) break;
    scale *= 0.92;
  }
  let ceiling = Infinity;
  for (const z of plan) {
    const hs = z.parts.map((p) => Math.max(MIN_H, Math.min(flushH(p), z.target * 1.1, ceiling)));
    z.parts.forEach((p, i) => put(p, hs[i]));
    ceiling = Math.min(...hs);
  }
  return {placements: out, hidden: []};
}
