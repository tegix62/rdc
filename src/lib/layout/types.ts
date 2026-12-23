import type {SetMode} from './sets'
import type {ScreenFormat} from './formats'
export type Kind = 'head' | 'text' | 'image' | 'video' | 'sketches'
export interface Inventory { head: number; text: number; image: number; video: number; sketches: number } // sketches = number of tiles
export type TextAmount = 'little' | 'some' | 'lots'
export interface ColumnLayer { count: number; colUnits: number; gapUnits: number; tracks?: number[] } // tracks: unequal widths (Tufte); colUnits is then the usual track
/** A lattice Chris builds: layers of columns across the width, no squares. Saved as data; `buildLattice` makes the working lattice. */
export interface LatticeSpec {
  id: string; name: string; unitPx: number; widthUnits: number; headerUnits: number
  layers: ColumnLayer[]
}
export interface Lattice {
  id: string; name: string; unitPx: number
  def?: LatticeSpec             // set on lattices Chris built; a layout carries a copy so it stays reproducible
  widthUnits: number            // 58
  headerUnits: number           // header strip above the body
  squareUnits: number | null    // body repeats in squares of this height (+ gapUnits) when set
  layers: ColumnLayer[]         // for rail: one layer per track via trackLayer
  starts: number[]; ends: number[]  // every column start and end, in units, ascending, deduped
}
export interface Box {
  kind: Kind; x: number; y: number; w: number; h: number   // units, page-absolute (header strip is y < headerUnits)
  layer: number; cols: number                              // layer index used, columns spanned
  rows?: number; caption?: { rows: number }; tiles?: number
  set?: SetMode                                            // sketches: how the tiles fill the box (absent = the plain grid)
  tcols?: number                                           // text: columns of type inside the box (the lattice columns it spans, when they are wide enough)
  locked?: boolean                                         // held in place while the rest is rerolled
  off?: boolean                                            // deliberately off the lattice (Loose >= 0.6)
  from?: 'pages' | 'post'                                  // 'post': written by readingLayout.ts, a post in reading order, every piece pinned to its box. 'pages': written by the Pages tool: the box holds a whole section of the page (a row, a block, a text section), drawn by Sections, not a picture or a share of words
  exact?: boolean                                          // a page or post a piece was dragged on: every box is where it is drawn, its gaps kept whole (postFlow.ts, fitPagesHeights)
  id?: string                                              // a short name, given when something in a post is pinned to this box (a post's own layout)
}
export interface Layout {
  v: 1; format?: ScreenFormat; latticeId: string; latticeDef?: LatticeSpec; frames?: Layout[]; seed: number; loose: number; amount: TextAmount
  inventory: Inventory; boxes: Box[]; headerUnits: number; heightUnits: number
  unplaced: Partial<Record<Kind, number>>
  mirror?: boolean; flip?: boolean                         // how a kept layout is viewed; the boxes stay as dealt
  forPost?: Inventory                                      // a layout dealt for a post: the counts it was dealt for (the Layout view says when the post's counts have moved)
  pins?: Record<string, string>                            // a post's own layout: body item _key -> box id; content kept in a box while the rest flows. Keys and ids only, never an asset.
}
export interface Measure {   // injected so the dealer is testable in Node; the Studio implements it with real text
  textRows(widthUnits: number, cols: number, amount: TextAmount, seed: number): number
  headRows(widthUnits: number, sizeRows: number): number
  captionRows(widthUnits: number): number
}
