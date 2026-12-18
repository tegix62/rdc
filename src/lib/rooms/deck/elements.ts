/*
  QUICK ELEMENTS (plan 2026-12-18 board): add a page, or a text box on a page, in one step. Text is a Note block of the
  running order (heading and text, saved and published like any block) that a hand page holds in a box. Pure: returns the
  new running order and layout, or null when nothing fits or a limit is reached.
*/
import type {BlockSpec} from './blocks.ts';
import type {HandPage, Layout, Page} from './types.ts';
import {blockOf, afterFor, pullBlock, takeOver} from './hand.ts';
import type {LatticeName} from './grid.ts';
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

/** A new note block placed right after the anchor in the running order (at the end when there is none). */
function withNote(blocks: BlockSpec[], anchor: string | null): {blocks: BlockSpec[]; id: string} | null {
  if (blocks.length >= MAX_BLOCKS) return null;
  const id = freshId(blocks);
  const at = anchor == null ? blocks.length : blocks.findIndex((b) => b.id === anchor) + 1 || blocks.length;
  return {blocks: [...blocks.slice(0, at), {id, type: 'note', heading: 'New text', text: 'Write here.'}, ...blocks.slice(at)], id};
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

/** An empty text box on this page; a dealt page is taken over first. */
export function addTextTo(page: Page, pages: Page[], blocks: BlockSpec[], layout: Layout, lattice: LatticeName, rand: Rand): Added | null {
  if (page.type !== 'page') return null;
  const anchor = anchorOf(page, blocks, layout);
  const n = withNote(blocks, anchor);
  if (!n) return null;
  let key = page.hand ?? '';
  let h: HandPage | null | undefined = page.hand ? layout.hand?.[page.hand] : null;
  let base = layout;
  if (!h) {
    if (Object.keys(layout.hand ?? {}).length >= MAX_HAND_PAGES) return null;
    h = takeOver(page, blocks, afterFor(pages, page, blocks), lattice, pages[0]?.tiles);
    if (!h) return null;
    key = newHandKey(layout, rand);
    base = takeOverPage(layout, key, h);
  }
  if (h.boxes.length >= 12) return null;
  const next = pullBlock(h, n.blocks, n.id);
  if (next === h) return null;
  return {blocks: n.blocks, layout: setHandPage(base, key, next), noteId: n.id, key};
}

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
