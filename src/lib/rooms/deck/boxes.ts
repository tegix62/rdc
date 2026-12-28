/*
  A dealt deck page read as layout boxes (src/lib/layout/types.ts Box), in
  field units: x from the left margin, y from the top of the 58 x 28 field.
  This is the format hand-made pages edit with src/lib/layout/edit.ts (spec
  2026-12-08-room-decks-blocks-design.md §0, §4). It reads a page; it never
  changes how pages are dealt or drawn.
*/
import type {Box, Layout} from '../../layout/types.ts';
import type {Page, Placed} from './types.ts';
import {FIELD, LATTICES, type LatticeName} from './grid.ts';

const kindOf = (l: Placed): Box['kind'] => (l.kind === 'set' ? 'sketches' : l.kind === 'video' ? 'video' : 'text');

export function pageBoxes(page: Page, lattice: LatticeName = 'six'): Box[] {
  if (page.type === 'cover') return [];
  const cols = LATTICES[lattice].cols;
  return page.lay.map((l) => {
    const x = l.R.x - FIELD.x;
    const spans = cols.filter((c) => c.s >= x && c.s + c.w <= x + l.R.w).length;
    const box: Box = {kind: kindOf(l), x, y: l.R.y - FIELD.y, w: l.R.w, h: l.R.h, layer: 0, cols: spans};
    if (l.kind === 'set') box.tiles = l.fit.take ?? (l.tiles ?? page.tiles).length;
    return box;
  });
}

export function boxesLayout(page: Page, lattice: LatticeName): Layout {
  return {
    v: 1, latticeId: lattice, seed: page.seed, loose: 0, amount: 'some',
    inventory: {head: 0, text: 0, image: 0, video: 0, sketches: 0},
    boxes: pageBoxes(page, lattice), headerUnits: 0, heightUnits: FIELD.h, unplaced: {},
  };
}
