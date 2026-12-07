import type {Box, Layout} from './types'
import {parseLayout} from './spec'
import {LATTICES} from './lattices'

/*
  A post written on a layout. The body is still an ordinary list of blocks;
  here it is cut into pieces the way the layout was dealt: every picture or
  embed is a piece, and a run of paragraphs, headings and lists between them
  is one text piece, up to a "Next box" line (boxBreak). Pieces take the
  layout's boxes in reading order (top to
  bottom, then left to right); head boxes are skipped because the post's own
  title is the head, and sketches have no place in a post. Pieces past the last box flow below the grid as usual.
*/
export interface Piece {kind: 'prose' | 'blocks'; items: any[]}
export interface Cell {piece: Piece; style: string}

const PICTURE = new Set(['image', 'embed'])

export function postPieces(body: unknown): Piece[] {
  if (!Array.isArray(body)) return []
  const out: Piece[] = []
  let text: Piece | null = null
  for (const item of body) {
    if (!item || typeof item !== 'object' || typeof item._type !== 'string') continue
    if (item._type === 'boxBreak') { text = null; continue }
    if (item._type === 'block') {
      if (!text) { text = {kind: 'prose', items: []}; out.push(text) }
      text.items.push(item)
    } else {
      text = null
      out.push({kind: PICTURE.has(item._type) ? 'prose' : 'blocks', items: [item]})
    }
  }
  return out
}

export function parsePostLayout(spec: unknown): Layout | null {
  if (typeof spec !== 'string' || !spec) return null
  try { return parseLayout(spec) } catch { return null }
}

/** The boxes a post fills (text, pictures, video), as seen (mirror and flip applied), in reading order. */
export function placedBoxes(layout: Layout): {boxes: Box[]; units: number} {
  const units = LATTICES[layout.latticeId]?.widthUnits ?? layout.latticeDef?.widthUnits ?? 52
  const boxes = layout.boxes.filter((b) => b.kind === 'text' || b.kind === 'image' || b.kind === 'video').map((b) => ({
    ...b,
    x: layout.mirror ? units - b.x - b.w : b.x,
    y: layout.flip ? layout.heightUnits - b.y - b.h : b.y,
  })).sort((a, b) => a.y - b.y || a.x - b.x)
  return {boxes, units}
}

/** Cells (a piece and the grid placement for its box), the pieces left over, and the grid's width in units. */
export function postCells(layout: Layout, body: unknown): {cells: Cell[]; rest: Piece[]; units: number} {
  const {boxes, units} = placedBoxes(layout)
  const pieces = postPieces(body)
  const top = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
  const cells = boxes.slice(0, pieces.length).map((b, i) => ({
    piece: pieces[i],
    style: `grid-column:${b.x + 1}/span ${b.w};grid-row:${b.y - top + 1}/span ${b.h}`,
  }))
  return {cells, rest: pieces.slice(boxes.length), units}
}
