/*
  BROWSE (plan 2026-12-17-rooms-browse-big-sets-slice-4): a big sketch set cut into pages of 24, read in number order.
  Chosen per update ("Sets: browse"), never switched on by size. Pure: no database, no DOM.
*/

/** Sketches on one browse page: 6 across and 4 down on a desktop page. */
export const BROWSE_PAGE = 24;

export type BrowseRange = {from: number; to: number; items: number[]};

/** The numbers cut into pages of BROWSE_PAGE, ascending. A range is labelled by its first and last REAL number (a retired number leaves a gap, never a renumbering). */
export function browseRanges(numbers: number[]): BrowseRange[] {
  const sorted = [...numbers].sort((a, b) => a - b);
  const out: BrowseRange[] = [];
  for (let i = 0; i < sorted.length; i += BROWSE_PAGE) {
    const items = sorted.slice(i, i + BROWSE_PAGE);
    out.push({from: items[0], to: items[items.length - 1], items});
  }
  return out;
}

/** "25 to 48" (the room's own words can replace "to" through its labels in the page that draws it). */
export const rangeLabel = (r: Pick<BrowseRange, 'from' | 'to'>) => `${r.from} to ${r.to}`;
