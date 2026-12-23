/*
  PAGES: the lines of the grid behind the page. Columns come from the site's own lattices (src/lib/layout/lattices.ts):
  every column's start and end gets a line, so a gutter shows as a pair; each position once. The grid spans the imagery
  measure, centred, units scaled to that width. The baseline is the line height of a text section's body text.
*/
import {LATTICES, guideLines, guidePx, layerEdges} from '../../../src/lib/layout/lattices'
import {roomAt} from '../../../src/lib/measure'

export type GridId = 'gerstner' | 'six' | 'times' | 'tufte'
export const GRID_IDS: GridId[] = ['gerstner', 'six', 'times', 'tufte']
/** The tool's names for the grids, and the lattice ids behind them. */
export const LATTICE_OF: Record<GridId, string> = {gerstner: 'mobile', six: 'six', times: 'times', tufte: 'tufte'}
/** The grid a saved layout is on. One saved before Times was corrected is on `rail`. */
export const gridOf = (latticeId: unknown): GridId | undefined => (latticeId === 'rail' ? 'times' : GRID_IDS.find((k) => LATTICE_OF[k] === latticeId))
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

/** The squares of Gerstner's grid as one path, `w` wide and one square and its gap tall: 2, 3, 4, 5 and 6 fields each way, a unit down being a line of text. */
export function squaresPath(w: number): string {
  const lat = LATTICES.mobile
  const u = w / lat.widthUnits
  const px = (n: number, by: number) => Math.round(n * by) + 0.5
  return lat.layers.flatMap((l) => {
    const {starts, ends} = layerEdges(l)
    return starts.flatMap((x, i) => starts.map((y, j) => `M${px(x, u)} ${px(y, BASELINE_STEP)}H${px(ends[i], u) - 1}V${px(ends[j], BASELINE_STEP) - 1}H${px(x, u)}Z`))
  }).join('')
}

/** Top of the first baseline line (a line's bottom edge is the baseline) reduced into 0..step, from the first baseline y. */
export function baselinePhase(firstBaselineY: number, step = BASELINE_STEP): number {
  return ((Math.round(firstBaselineY) % step) + step) % step
}
