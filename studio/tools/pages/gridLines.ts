/*
  PAGES: the lines of the grid behind the page. Columns come from the site's own lattices (src/lib/layout/lattices.ts):
  every column's start and end gets a line, so a gutter shows as a pair; each position once. The grid spans the imagery
  measure, centred, units scaled to that width. The baseline is the line height of a text section's body text.
*/
import {LATTICES, guideLines, guidePx} from '../../../src/lib/layout/lattices'
import {roomAt} from '../../../src/lib/measure'

export type GridId = 'gerstner' | 'six' | 'tufte'
/** The tool's names for the grids, and the lattice ids behind them. */
export const LATTICE_OF: Record<GridId, string> = {gerstner: 'mobile', six: 'six', tufte: 'rail'}
/** Body text of a text section: 1rem on --lh-prose 1.5, at any width (global.css). */
export const BASELINE_STEP = 24
/** A text section's heading (t-h3 line) above its words, as rows.ts draws it. */
export const TEXT_HEAD = 48

/** x of every column line on a page `width` wide, whole pixels, each position once. */
export function columnLines(grid: GridId, width: number, roomIn?: number): number[] {
  const lat = LATTICES[LATTICE_OF[grid]]
  const room = roomIn ?? roomAt(width)
  const left = Math.round((width - room) / 2)
  const unit = room / lat.widthUnits
  const xs = guideLines(lat).map((g) => left + Math.round(guidePx(g, unit)))
  return [...new Set(xs)].sort((a, b) => a - b)
}

/** Top of the first baseline line (a line's bottom edge is the baseline) reduced into 0..step, from the first baseline y. */
export function baselinePhase(firstBaselineY: number, step = BASELINE_STEP): number {
  return ((Math.round(firstBaselineY) % step) + step) % step
}
