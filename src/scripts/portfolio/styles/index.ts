/*
  ONE STYLE PER VIEW.

  Chris: "merch should have its own special rule - really each view
  should", and build it "so we can more deeply customize it into some
  unique views". Every view is fed the same rings (see types.ts); this map
  says which style shows them.

  null means the view keeps the placement it has today, inside the masonry
  patch in ../rows.ts. The Merch view is null on purpose: its gather - the
  shirt's own shots hugging it, the rest growing outward - is the one that
  already works ("just needs refinement"), and it moves behind this map
  unchanged. Its refinement is its own round, like Brand Identity's and
  Projects'.
*/
import {rowsStyle} from './rows';
import type {Style} from './types';

export type ViewName = 'all' | 'merch';

const STYLES: Record<ViewName, Style | null> = {
  all: rowsStyle,
  merch: null,
};

export function styleFor(view: ViewName): Style | null {
  return STYLES[view] ?? null;
}
