/*
  QUICK ELEMENTS (plan 2026-12-18 board): add a page, or a text box on a page, in one step. Text is a Note block of the
  running order (heading and text, saved and published like any block) that a hand page holds in a box. Pure: returns the
  new running order and layout, or null when nothing fits or a limit is reached.
*/
import {mainSet, type BlockSpec} from './blocks.ts';
import type {HandPage, Page} from './types.ts';
import type {Layout} from '../deckData.ts';
import {blockOf, afterFor, pullBlock, takeOver} from './hand.ts';
import {snapLattice, type LatticeName} from './grid.ts';
import {newHandKey, setHandPage, takeOverPage} from './steer.ts';

type Rand = () => number;
const MAX_HAND_PAGES = 12;
const MAX_BLOCKS = 60;

const freshId = (blocks: BlockSpec[]) => `b${Math.max(0, ...blocks.map((b) => Number(b.id.replace(/\D/g, '')) || 0)) + 1}`;

/** The block a new page goes after: the last block on this page. */
export function anchorOf(page: Page, blocks: BlockSpec[], layout: Layout): string | null {
  const h = page.hand ? layout.hand?.[page.hand] : undefined;
  if (h) return h.boxes.length ? h.boxes[h.boxes.length - 1].block : h.after;
  for (let k = page.lay.length - 1; k >= 0; k--) {
    const o = blockOf(page.lay[k], blocks);
    if (o) return o.block;
  }
  return null;
}

/** What a new text says until something is typed over it. */
export const NEW_NOTE = {heading: 'New text', text: 'Write here.'};

/** A new note block placed right after the anchor in the running order (at the end when there is none). */
function withNote(blocks: BlockSpec[], anchor: string | null): {blocks: BlockSpec[]; id: string} | null {
  if (blocks.length >= MAX_BLOCKS) return null;
  const id = freshId(blocks);
  const at = anchor == null ? blocks.length : blocks.findIndex((b) => b.id === anchor) + 1 || blocks.length;
  return {blocks: [...blocks.slice(0, at), {id, type: 'note', ...NEW_NOTE}, ...blocks.slice(at)], id};
}

export type Added = {blocks: BlockSpec[]; layout: Layout; noteId: string; key: string};

/** A new page after this one, holding one empty text box. */
export function addPageAfter(page: Page, blocks: BlockSpec[], layout: Layout, rand: Rand): Added | null {
  if (Object.keys(layout.hand ?? {}).length >= MAX_HAND_PAGES) return null;
  const anchor = anchorOf(page, blocks, layout);
  const n = withNote(blocks, anchor);
  if (!n) return null;
  const h = pullBlock({after: anchor, boxes: []}, n.blocks, n.id);
  if (!h.boxes.length) return null;
  const key = newHandKey(layout, rand);
  return {blocks: n.blocks, layout: setHandPage(layout, key, h), noteId: n.id, key};
}

export type Rect = {x: number; y: number; w: number; h: number};
const WIDE_TOPS = [0, 10, 20];
const WIDE_ENDS = [8, 18, 28];
const near = (v: number, xs: number[]) => xs.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

/** A drawn-out area (16:9 units, from the field's corner) snapped to the lattice's columns and the module rows; null when it has no size left. */
export function snapRect(r: Rect, lattice: LatticeName): Rect | null {
  const lat = snapLattice(lattice);
  const x1 = near(Math.max(0, r.x), lat.starts);
  const ends = lat.ends.filter((e) => e > x1);
  if (!ends.length) return null;
  const x2 = near(Math.min(58, r.x + r.w), ends);
  const y1 = near(Math.max(0, r.y), WIDE_TOPS);
  const ys = WIDE_ENDS.filter((e) => e > y1);
  if (!ys.length) return null;
  const y2 = near(Math.min(28, r.y + r.h), ys);
  return {x: x1, y: y1, w: x2 - x1, h: y2 - y1};
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export type Kind = 'text' | 'sketches';

/** The first sketches no hand page holds, as many as an area of this size shows; null when every sketch is placed. */
function freePart(layout: Layout, setId: string, count: number, area: number): [number, number] | null {
  const taken = new Set<number>();
  for (const h of Object.values(layout.hand ?? {})) for (const b of h.boxes) if (b.block === setId) for (let i = b.part ? b.part[0] : 0; i < (b.part ? b.part[1] : count); i++) taken.add(i);
  let f = 0;
  while (f < count && taken.has(f)) f++;
  if (f >= count) return null;
  return [f, Math.min(count, f + Math.max(1, Math.floor(area / 60)))];
}

type Put = {kind: Kind; page: Page; pages: Page[]; blocks: BlockSpec[]; layout: Layout; lattice: LatticeName; rand: Rand; rowH?: number; /** a drawn area; none: the first free place */ rect?: Rect; /** a click, not a drawn area: if the cell is partly taken, a narrower one beside the boxes is used */ cell?: boolean; /** how many sketches the update holds */ sketchCount?: number; /** the sketches to show (a set box): none picks the first free ones */ part?: [number, number]}

/** An element on this page: text (a new note) or sketches (a run of the set, a single one being an image). A dealt page is taken over first. */
export function addElement(o: Put): Added | null {
  const {kind, page, pages, layout} = o;
  if (page.type !== 'page') return null;
  const anchor = anchorOf(page, o.blocks, layout);
  let blocks = o.blocks;
  let id: string;
  let part = o.part;
  const area = o.rect ? snapRect(o.rect, o.lattice) : null;
  if (o.rect && !area) return null;
  if (kind === 'text') {
    const n = withNote(blocks, anchor);
    if (!n) return null;
    blocks = n.blocks;
    id = n.id;
  } else {
    const have = mainSet(blocks);
    if (have) id = have.id;
    else {
      if (blocks.length >= MAX_BLOCKS) return null;
      id = freshId(blocks);
      const at = anchor == null ? blocks.length : blocks.findIndex((b) => b.id === anchor) + 1 || blocks.length;
      blocks = [...blocks.slice(0, at), {id, type: 'set'}, ...blocks.slice(at)];
    }
    if (!part) part = freePart(layout, id, o.sketchCount ?? 0, area ? area.w * area.h : 28 * 8) ?? undefined;
    if (!part) return null;
  }
  let key = page.hand ?? '';
  let h: HandPage | null | undefined = page.hand ? layout.hand?.[page.hand] : null;
  let base = layout;
  if (!h) {
    if (Object.keys(layout.hand ?? {}).length >= MAX_HAND_PAGES) return null;
    h = takeOver(page, o.blocks, afterFor(pages, page, o.blocks), o.lattice, pages[0]?.tiles, o.rowH ?? 8, pages[0]?.sets);
    if (!h) return null;
    key = newHandKey(layout, o.rand);
    base = takeOverPage(layout, key, h);
  }
  if (h.boxes.length >= 12) return null;
  let next: HandPage;
  if (area) {
    let put: Rect | null = area;
    if (o.cell && o.rect) {
      // a click lands on the free cell nearest to it (a box two columns wide, one module row tall), not on a gutter or a taken place
      const lat = snapLattice(o.lattice);
      const cx = o.rect.x + o.rect.w / 2, cy = o.rect.y + o.rect.h / 2;
      let best = Infinity;
      put = null;
      for (const y of WIDE_TOPS) for (const x of lat.starts) {
        const ends = lat.ends.filter((e) => e > x + 8 && e <= 58);
        if (!ends.length) continue;
        const r = {x, y, w: near(x + 18, ends) - x, h: 8};
        if (h.boxes.some((b) => overlaps(b, r))) continue;
        const d = Math.hypot(r.x + r.w / 2 - cx, r.y + r.h / 2 - cy);
        if (d < best) { best = d; put = r; }
      }
    } else if (h.boxes.some((b) => overlaps(b, area))) put = null;
    if (!put) return null;
    next = {...h, boxes: [...h.boxes, {block: id, ...(part ? {part} : {}), ...put}]};
  } else {
    next = pullBlock(h, blocks, id, part);
    if (next === h) return null;
  }
  return {blocks, layout: setHandPage(base, key, next), noteId: id, key};
}

/** An empty text box on this page (the first free place). */
export const addTextTo = (page: Page, pages: Page[], blocks: BlockSpec[], layout: Layout, lattice: LatticeName, rand: Rand, rowH = 8): Added | null =>
  addElement({kind: 'text', page, pages, blocks, layout, lattice, rand, rowH});

/**
  The running order and layout with one block taken out, and nothing left pointing at it: a hand page that followed the
  block follows the block before it, a box that held it goes, and a hand page left with no box goes too (it would
  otherwise count toward the limit and sit unseen).
*/
export function withoutBlock(blocks: BlockSpec[], layout: Layout, id: string): {blocks: BlockSpec[]; layout: Layout} {
  const i = blocks.findIndex((b) => b.id === id);
  if (i < 0) return {blocks, layout};
  const prev = i > 0 ? blocks[i - 1].id : null;
  const next = blocks.filter((b) => b.id !== id);
  if (!layout.hand) return {blocks: next, layout};
  const hand: Record<string, HandPage> = {};
  for (const [k, h] of Object.entries(layout.hand)) {
    const boxes = h.boxes.filter((b) => b.block !== id);
    if (!boxes.length) continue;
    hand[k] = {...h, boxes, after: h.after === id ? prev : h.after};
  }
  return {blocks: next, layout: {...layout, hand}};
}
