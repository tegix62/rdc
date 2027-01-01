/*
  EDITING A HAND-MADE PAGE (blocks spec section 4). Moving and resizing are
  the Layouts tool's (src/lib/layout/edit.ts), on the deck's lattice with its
  three module rows; the rest here is the room's own: pulling a block onto a
  page, taking a dealt page over. Everything here is pure and returns a new
  HandPage; a refused change returns the page it was given.
  Units are the page's own: x from the left margin, y from the top of the field.
*/
import type {HandBox, HandPage, Page, Placed} from './types.ts';
import {mainSet, type BlockSpec} from './blocks.ts';
import {FIELD, LATTICES, bodyX, snapLattice, unstretchWith, type LatticeName} from './grid.ts';
import type {Box, Lattice, Layout} from '../../layout/types.ts';
import {moveBox, resizeBox, resizeCorner, type Corner, type Edge, type EditOpts} from '../../layout/edit.ts';

/** Hand boxes live in Wide's units whatever format is on screen: Wide's field is 58 x 28, its rows 8 high at 0, 10 and 20. */
const WIDE_H = 28;
const WIDE_TOPS = [0, 10, 20];
const ROWS = {starts: WIDE_TOPS, ends: WIDE_TOPS.map((t) => t + 8)};
const columnStarts = (lattice: LatticeName) => LATTICES[lattice].cols.map((c) => c.s);

const kindOf = (blocks: BlockSpec[], b: HandBox): Box['kind'] => {
  const t = blocks.find((x) => x.id === b.block)?.type;
  return t === 'video' ? 'video' : t === 'set' ? 'sketches' : 'text';
};

const overlap = (a: HandBox, b: HandBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Boxes that lie over another box, by index. */
export function overlaps(h: HandPage, _blocks: BlockSpec[]): number[] {
  const out = new Set<number>();
  h.boxes.forEach((a, i) => h.boxes.forEach((b, j) => { if (i < j && overlap(a, b)) { out.add(i); out.add(j); } }));
  return [...out].sort((a, b) => a - b);
}

/*
  Moving and resizing are the Layouts tool's own (src/lib/layout/edit.ts), so a box feels the same in a room as in a
  post: the hand page is read as a layout on the room's lattice, with the module rows and the field's bottom as its
  page, and the edited boxes are read back. Only x, y, w and h come back; the block and part stay the hand box's.
*/
function edited(h: HandPage, blocks: BlockSpec[], lattice: LatticeName, edit: (l: Layout, lat: Lattice, o: EditOpts) => Layout): HandPage {
  const lat = snapLattice(lattice);
  const layout: Layout = {
    v: 1, latticeId: lattice, seed: 0, loose: 0, amount: 'some',
    inventory: {head: 0, text: 0, image: 0, video: 0, sketches: 0}, unplaced: {},
    headerUnits: 0, heightUnits: WIDE_H,
    boxes: h.boxes.map((b) => ({kind: kindOf(blocks, b), x: b.x, y: b.y, w: b.w, h: b.h, layer: 0, cols: 1})),
  };
  const out = edit(layout, lat, {free: !!h.free, rows: ROWS, height: WIDE_H});
  if (out === layout) return h;
  const boxes = h.boxes.map((b, i) => {
    const o = out.boxes[i];
    return o.x === b.x && o.y === b.y && o.w === b.w && o.h === b.h ? b : {...b, x: o.x, y: o.y, w: o.w, h: o.h};
  });
  return boxes.every((b, i) => b === h.boxes[i]) ? h : {...h, boxes};
}

export const moveHandBox = (h: HandPage, blocks: BlockSpec[], i: number, dx: number, dy: number, lattice: LatticeName): HandPage =>
  edited(h, blocks, lattice, (l, lat, o) => moveBox(l, lat, i, dx, dy, o));
export const resizeHandBox = (h: HandPage, blocks: BlockSpec[], i: number, edge: Edge, d: number, lattice: LatticeName): HandPage =>
  edited(h, blocks, lattice, (l, lat, o) => resizeBox(l, lat, i, edge, d, o));
export const resizeHandCorner = (h: HandPage, blocks: BlockSpec[], i: number, corner: Corner, dx: number, dy: number, lattice: LatticeName): HandPage =>
  edited(h, blocks, lattice, (l, lat, o) => resizeCorner(l, lat, i, corner, dx, dy, o));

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
  const spots = at ? [at] : WIDE_TOPS.flatMap((y) => columnStarts('six').map((x) => ({x, y})));
  for (const s of spots) {
    if (s.x + w > FIELD.w || s.y + hh > WIDE_H) continue;
    const box = mk(s.x, s.y);
    if (!h.boxes.some((o) => overlap(o, box))) return {...h, boxes: [...h.boxes, box]};
  }
  return h;
}

export const pushBlock = (h: HandPage, i: number): HandPage => ({...h, boxes: h.boxes.filter((_, j) => j !== i)});

/** The block a dealt piece came from, and the part of it the piece shows. */
export function blockOf(l: Placed, blocks: BlockSpec[]): {block: string; part?: [number, number]} | null {
  const ofType = (t: string) => blocks.find((b) => b.type === t)?.id;
  if (l.kind === 'note') return l.block ? {block: l.block, ...(l.para ? {part: l.para} : {})} : null;
  if (l.kind === 'set') {
    if (l.block) return {block: l.block, part: [l.from ?? 0, (l.from ?? 0) + (l.fit.take ?? 0)]};
    const id = mainSet(blocks)?.id;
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
/** The most boxes a page made by hand holds (deckData's checkHand). */
const HAND_BOXES = 12;
const MIN_RUN_H = 3; // the least a box may be tall (the Layouts tool's rule)

/**
  Take a dealt page over: its pieces become boxes where they sit, so Give back (dropping the hand page) deals the page as it was.
  A piece of several decisions groups becomes one box a group, stacked in its place. `all` is the update's every sketch: the
  sketches on the page are found in it (a hand page may already hold some). Null when the page's sketches are not one run of the set.
*/
export function takeOver(page: Page, blocks: BlockSpec[], after: string | null, _lattice: LatticeName, all?: {key: string}[], rowH = 8, /** the pictures of each Media past the first */ sets?: Record<string, {key: string}[]>): HandPage | null {
  const boxes: HandBox[] = [];
  // a page dealt in a frame with taller rows is read back into Wide's units, the ones hand boxes are kept in
  const half = (v: number) => Math.round(v * 2) / 2;
  const lay = rowH === 8 ? page.lay : page.lay.map((l) => { const y = half(unstretchWith(rowH, l.R.y - FIELD.y)); return {...l, R: {...l.R, y: FIELD.y + y, h: half(unstretchWith(rowH, l.R.y - FIELD.y + l.R.h)) - y}}; });
  for (const l of lay) {
    const x = l.R.x - FIELD.x, y = l.R.y - FIELD.y;
    if (l.kind === 'decisions') {
      const gs = (l.groups ?? GROUPS).filter((g) => blocks.some((b) => b.type === g));
      const each = Math.max(3, Math.floor((l.R.h / Math.max(1, gs.length)) * 2) / 2);
      // a few questions don't need the page's width: narrower, same place, same height (the box is cut to its text when drawn)
      const w = Math.min(l.R.w, SMALL_W);
      gs.forEach((g, i) => boxes.push({block: blocks.find((b) => b.type === g)!.id, x, y: y + i * each, w, h: i === gs.length - 1 ? l.R.h - i * each : each}));
      continue;
    }
    const o = blockOf(l, blocks);
    if (!o) continue;
    let part = o.part;
    const among = sets?.[o.block] ?? all; // a box counts among its own Media's pictures
    // the mix, by hand: every picture is a box of its own, where it sits
    if (l.fit.mix && among && l.fit.spots!.length <= HAND_BOXES) {
      const own = l.fit.spots!.map((q) => {
        const i = among.findIndex((a) => a.key === page.tiles[(l.from ?? 0) + q.i].key);
        const r2 = (v: number) => Math.round(v * 2) / 2;
        const top = y + r2(unstretchWith(rowH, q.y)), bx = r2(bodyX(l.R) - FIELD.x + q.x);
        return {i, x: bx, y: top, w: Math.max(1, Math.min(r2(q.w), FIELD.w - bx)), h: Math.max(1, Math.min(r2(unstretchWith(rowH, q.y + q.h)) - r2(unstretchWith(rowH, q.y)), WIDE_H - top))};
      });
      if (own.some((b) => b.i < 0)) return null;
      for (const {i, ...b} of own) boxes.push({block: o.block, part: [i, i + 1], ...b});
      continue;
    }
    if (l.kind === 'set' && among) {
      const idx = page.tiles.slice(l.from ?? 0, (l.from ?? 0) + (l.fit.take ?? 0)).map((t) => among.findIndex((a) => a.key === t.key));
      if (idx.some((v) => v < 0)) return null;
      /* a hand page may have taken a slice from the middle of the set, so what is left is not one run: one box a run, stacked in the piece's place */
      const runs: [number, number][] = [];
      for (const v of idx) {
        const last = runs[runs.length - 1];
        if (last && v === last[1]) last[1] = v + 1;
        else runs.push([v, v + 1]);
      }
      if (runs.length > 1) {
        if (l.R.h < MIN_RUN_H * runs.length) return null; // too short to give each run a box: not taken over (never half a page)
        let top = y;
        runs.forEach((r, k) => {
          const h = k === runs.length - 1 ? y + l.R.h - top : Math.max(MIN_RUN_H, Math.min(l.R.h - MIN_RUN_H * (runs.length - 1 - k) - (top - y), Math.round((l.R.h * (r[1] - r[0])) / idx.length)));
          boxes.push({block: o.block, part: r, x, y: top, w: l.R.w, h});
          top += h;
        });
        continue;
      }
      if (idx.length) part = [idx[0], idx[idx.length - 1] + 1];
    }
    // a progress list or a "what happens next" is not a page-wide bar: it comes over small (and the box can be dragged larger)
    const small = l.kind === 'progress' ? {w: Math.min(l.R.w, SMALL_W), h: l.R.h} : l.kind === 'next' && l.R.h >= 10 ? {w: Math.min(l.R.w, 28), h: 10} : {w: l.R.w, h: l.R.h};
    boxes.push({block: o.block, ...(part ? {part} : {}), x, y, ...small});
  }
  return {after, boxes, ...(page.ground ? {ground: page.ground} : {})};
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
