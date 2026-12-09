/*
  EDITING A HAND-MADE PAGE (blocks spec section 4). The Layouts tool's rules
  (src/lib/layout/edit.ts) ported to the deck frame's units: a box's position
  snaps to the lattice's columns and the three module rows, an edge snaps
  alone, Free turns snapping off, text never overlaps text, pictures (video,
  sketches) may overlap anything and are marked. Everything here is pure and
  returns a new HandPage; a refused change returns the page it was given.
  Units are the page's own: x from the left margin, y from the top of the field.
*/
import type {HandBox, HandPage, Page, Placed} from './types.ts';
import type {BlockSpec} from './blocks.ts';
import {FIELD, LATTICES, ROWS, RH, type LatticeName} from './grid.ts';

const MIN_TEXT_W = 8;
const MIN_PIC_W = 4;
const MIN_H = 3;

const isPic = (blocks: BlockSpec[], b: HandBox) => {
  const t = blocks.find((x) => x.id === b.block)?.type;
  return t === 'video' || t === 'set';
};
const half = (v: number) => Math.round(v * 2) / 2;
const same = (a: HandBox, b: HandBox) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

function lines(lattice: LatticeName) {
  const cols = LATTICES[lattice].cols;
  return {
    xs: cols.map((c) => c.s), xe: cols.map((c) => c.s + c.w),
    ys: ROWS.map((r) => r - FIELD.y), ye: ROWS.map((r) => r - FIELD.y + RH),
  };
}
const nearest = (v: number, at: number[]) => at.reduce((best, a) => (Math.abs(a - v) < Math.abs(best - v) ? a : best), at[0]);

const overlap = (a: HandBox, b: HandBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Boxes that lie over another box, by index. */
export function overlaps(h: HandPage, blocks: BlockSpec[]): number[] {
  const out = new Set<number>();
  h.boxes.forEach((a, i) => h.boxes.forEach((b, j) => { if (i < j && overlap(a, b)) { out.add(i); out.add(j); } }));
  return [...out].sort((a, b) => a - b);
}

/** Text over text is refused; anything with a picture is allowed. */
const legal = (h: HandPage, blocks: BlockSpec[], i: number) =>
  h.boxes.every((o, j) => j === i || !overlap(h.boxes[i], o) || isPic(blocks, h.boxes[i]) || isPic(blocks, o));

const put = (h: HandPage, blocks: BlockSpec[], i: number, box: HandBox): HandPage => {
  const next = {...h, boxes: h.boxes.map((b, j) => (j === i ? box : b))};
  return legal(next, blocks, i) ? next : h;
};

/** Position: snap the left edge to a column start or the right to a column end, whichever is nearer; likewise rows. Size kept. */
export function moveHandBox(h: HandPage, blocks: BlockSpec[], i: number, dx: number, dy: number, lattice: LatticeName): HandPage {
  const b = h.boxes[i];
  if (!b) return h;
  let x = b.x + dx;
  let y = b.y + dy;
  if (h.free) {
    x = half(x);
    y = half(y);
  } else {
    const L = lines(lattice);
    const snap = (v: number, size: number, starts: number[], ends: number[]) => {
      const a = nearest(v, starts);
      const e = nearest(v + size, ends);
      return Math.abs(a - v) <= Math.abs(e - (v + size)) ? a : e - size;
    };
    x = snap(x, b.w, L.xs, L.xe);
    y = snap(y, b.h, L.ys, L.ye);
  }
  x = Math.max(0, Math.min(FIELD.w - b.w, x));
  y = Math.max(0, Math.min(FIELD.h - b.h, y));
  if (x === b.x && y === b.y) return h;
  return put(h, blocks, i, {...b, x, y});
}

type Edge = 'left' | 'right' | 'top' | 'bottom';
const cornerEdges: Record<string, Edge[]> = {tl: ['left', 'top'], tr: ['right', 'top'], bl: ['left', 'bottom'], br: ['right', 'bottom']};

function resizeBy(h: HandPage, blocks: BlockSpec[], i: number, moves: [Edge, number][], lattice: LatticeName): HandPage {
  const b = h.boxes[i];
  if (!b) return h;
  const L = lines(lattice);
  let l = b.x, r = b.x + b.w, t = b.y, bt = b.y + b.h;
  const at = (v: number, lines: number[]) => (h.free ? half(v) : nearest(v, lines));
  for (const [edge, d] of moves) {
    if (edge === 'left') l = at(b.x + d, L.xs);
    else if (edge === 'right') r = at(b.x + b.w + d, L.xe);
    else if (edge === 'top') t = at(b.y + d, L.ys);
    else bt = at(b.y + b.h + d, L.ye);
  }
  const minW = isPic(blocks, b) ? MIN_PIC_W : MIN_TEXT_W;
  l = Math.max(0, l);
  r = Math.min(FIELD.w, r);
  t = Math.max(0, t);
  bt = Math.min(FIELD.h, bt);
  if (r - l < minW) { if (moves.some(([e]) => e === 'left')) l = r - minW; else r = l + minW; }
  if (bt - t < MIN_H) { if (moves.some(([e]) => e === 'top')) t = bt - MIN_H; else bt = t + MIN_H; }
  if (l < 0 || r > FIELD.w || t < 0 || bt > FIELD.h) return h;
  const box = {...b, x: l, y: t, w: r - l, h: bt - t};
  return same(box, b) ? h : put(h, blocks, i, box);
}

export const resizeHandBox = (h: HandPage, blocks: BlockSpec[], i: number, edge: Edge, d: number, lattice: LatticeName) => resizeBy(h, blocks, i, [[edge, d]], lattice);
export const resizeHandCorner = (h: HandPage, blocks: BlockSpec[], i: number, corner: 'tl' | 'tr' | 'bl' | 'br', dx: number, dy: number, lattice: LatticeName) =>
  resizeBy(h, blocks, i, cornerEdges[corner].map((e): [Edge, number] => [e, e === 'left' || e === 'right' ? dx : dy]), lattice);

export const setFree = (h: HandPage, on: boolean): HandPage => {
  const {free: _f, ...rest} = h;
  return on ? {...rest, free: true} : rest;
};

const SIZE: Record<string, [number, number]> = {video: [28, 16], set: [28, 8]};

/** Put a block (or a part of it) on the page, on the first free module cell that fits; refused if it is already there or nothing is free. */
export function pullBlock(h: HandPage, blocks: BlockSpec[], blockId: string, part?: [number, number], at?: {x: number; y: number}): HandPage {
  const spec = blocks.find((x) => x.id === blockId);
  if (!spec) return h;
  const clash = h.boxes.some((o) => o.block === blockId && (!part || !o.part || (part[0] < o.part[1] && o.part[0] < part[1])));
  if (clash) return h;
  const [w, hh] = SIZE[spec.type] ?? [18, 8];
  const mk = (x: number, y: number): HandBox => ({block: blockId, ...(part ? {part} : {}), x, y, w, h: hh});
  const L = lines('six');
  const spots = at ? [at] : L.ys.flatMap((y) => L.xs.map((x) => ({x, y})));
  for (const s of spots) {
    if (s.x + w > FIELD.w || s.y + hh > FIELD.h) continue;
    const box = mk(s.x, s.y);
    if (!h.boxes.some((o) => overlap(o, box))) return {...h, boxes: [...h.boxes, box]};
  }
  return h;
}

export const pushBlock = (h: HandPage, i: number): HandPage => ({...h, boxes: h.boxes.filter((_, j) => j !== i)});

/** The block a dealt piece came from, and the part of it the piece shows. */
function blockOf(l: Placed, blocks: BlockSpec[]): {block: string; part?: [number, number]} | null {
  const ofType = (t: string) => blocks.find((b) => b.type === t)?.id;
  if (l.kind === 'note') return l.block ? {block: l.block, ...(l.para ? {part: l.para} : {})} : null;
  if (l.kind === 'set') {
    const id = ofType('set');
    return id ? {block: id, part: [l.from ?? 0, (l.from ?? 0) + (l.fit.take ?? 0)]} : null;
  }
  if (l.kind === 'words') {
    const id = ofType('words');
    return id ? {block: id, ...(l.para ? {part: l.para} : {})} : null;
  }
  if (l.kind === 'decisions') {
    const id = ofType(l.groups?.[0] ?? 'questions');
    return id ? {block: id} : null;
  }
  const id = ofType(l.kind);
  return id ? {block: id} : null;
}

const GROUPS = ['questions', 'asked', 'agreed'];
const SMALL_W = 32;

/**
  Take a dealt page over: its pieces become boxes where they sit, so Give back (dropping the hand page) deals the page as it was.
  A piece of several decisions groups becomes one box a group, stacked in its place. `all` is the update's every sketch: the
  sketches on the page are found in it (a hand page may already hold some). Null when the page's sketches are not one run of the set.
*/
export function takeOver(page: Page, blocks: BlockSpec[], after: string | null, _lattice: LatticeName, all?: {key: string}[]): HandPage | null {
  const boxes: HandBox[] = [];
  for (const l of page.lay) {
    const x = l.R.x - FIELD.x, y = l.R.y - FIELD.y;
    if (l.kind === 'decisions') {
      const gs = (l.groups ?? GROUPS).filter((g) => blocks.some((b) => b.type === g));
      const each = Math.max(3, Math.floor((l.R.h / Math.max(1, gs.length)) * 2) / 2);
      // a few questions don't need the page's width: narrower, with the height it costs, so it can sit beside something
      const w = Math.min(l.R.w, SMALL_W);
      const grow = l.R.w / w;
      gs.forEach((g, i) => {
        const h0 = i === gs.length - 1 ? l.R.h - i * each : each;
        boxes.push({block: blocks.find((b) => b.type === g)!.id, x, y: y + i * each * grow, w, h: Math.max(h0, Math.min(Math.ceil(h0 * grow * 2) / 2, FIELD.h - (y + i * each * grow)))});
      });
      continue;
    }
    const o = blockOf(l, blocks);
    if (!o) continue;
    let part = o.part;
    if (l.kind === 'set' && all) {
      const idx = page.tiles.slice(l.from ?? 0, (l.from ?? 0) + (l.fit.take ?? 0)).map((t) => all.findIndex((a) => a.key === t.key));
      if (idx.some((v, i) => v < 0 || (i && v !== idx[i - 1] + 1))) return null;
      if (idx.length) part = [idx[0], idx[idx.length - 1] + 1];
    }
    // a progress list or a "what happens next" is not a page-wide bar: it comes over small (and the box can be dragged larger)
    const small = l.kind === 'progress' ? {w: Math.min(l.R.w, SMALL_W), h: l.R.h} : l.kind === 'next' && l.R.h >= 10 ? {w: Math.min(l.R.w, 28), h: 10} : {w: l.R.w, h: l.R.h};
    boxes.push({block: o.block, ...(part ? {part} : {}), x, y, ...small});
  }
  return {after, boxes};
}

/** The block a hand page for this dealt page goes after: the last block of the page before it, or null after the cover. */
export function afterFor(pages: Page[], page: Page, blocks: BlockSpec[]): string | null {
  const i = pages.indexOf(page);
  const prev = pages[i - 1];
  if (!prev || prev.type === 'cover') return null;
  if (prev.type === 'media') return blocks.find((b) => b.type === 'media')?.id ?? null;
  for (let k = prev.lay.length - 1; k >= 0; k--) {
    const o = blockOf(prev.lay[k], blocks);
    if (o) return o.block;
  }
  return null;
}
