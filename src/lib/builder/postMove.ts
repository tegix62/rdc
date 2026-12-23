/*
  MOVING A PIECE OF A BLOG POST (Pages builder). Pure; only Studio uses it. A post's piece is moved by the same code as a
  loose piece of a page (loose.ts); this is only what a post has of its own: which box holds what, and how tall it is.
*/
import {exactly, inReadingOrder, fitHeights, placedBoxes, textRows} from '../layout/postFlow'
import type {Cell} from '../layout/postFlow'
import type {Box, Layout} from '../layout/types'

const MAX_PINS = 200 // spec.ts: past that a box is pinned by its first item, and the rest go with it
/** The key a box's piece is known by: its first item's. */
export const keyOf = (c: Cell): string => String(c.piece.items[0]?._key)

/**
 * The layout with every piece tied to the box it is drawn in, as Shuffle makes it. An older layout shares its words out by
 * the order of its boxes, so a box that moved past another would swap words with it; tied, what is dragged is what moves.
 * Every box must have an id.
 */
export function tied(layout: Layout, cells: Cell[]): Layout {
  if (inReadingOrder(layout) && cells.every((c) => layout.pins?.[keyOf(c)] !== undefined)) return layout
  const held = cells.filter((c) => c.piece.kind !== 'set').map((c) => ({id: layout.boxes[c.index].id!, keys: c.piece.items.flatMap((i) => (typeof i?._key === 'string' ? [i._key as string] : []))}))
  const all = held.reduce((n, h) => n + h.keys.length, 0) <= MAX_PINS
  const pins: Record<string, string> = {}
  for (const h of held) for (const k of all ? h.keys : h.keys.slice(0, 1)) pins[k] = h.id
  return {...layout, pins, boxes: layout.boxes.map((b) => ({...b, from: 'post' as const}))}
}

/** The layout as a drag starts from it: every box where the page draws it, tied to its piece. It looks the same, and a piece can then stand anywhere. */
export function drawnAt(layout: Layout, cells: Cell[]): Layout {
  const {units} = placedBoxes(layout)
  const by = new Map(cells.map((c) => [layout.boxes[c.index].id!, c]))
  return tied(exactly(layout, (b) => { const c = by.get(b.id!); return !c ? 0 : b.kind === 'text' ? textRows(c.piece, b.w, units) : b.h }), cells)
}

/** Where a layout of this post shows a box, in units from the top. Heights are worked out once per width: a drag asks hundreds of times. */
export function topsOf(cells: Cell[], layout: Layout): (l: Layout, id: string) => number {
  const by = new Map(cells.map((c) => [layout.boxes[c.index].id!, c]))
  const known = new Map<string, number>()
  const tall = (b: Box, units: number): number => {
    const c = by.get(b.id!)
    if (!c) return 0
    if (b.kind !== 'text') return b.h
    const k = `${b.id} ${b.w}`
    if (!known.has(k)) known.set(k, textRows(c.piece, b.w, units))
    return known.get(k)!
  }
  return (l, id) => {
    const {boxes, units} = placedBoxes(l)
    const at = boxes.findIndex((b) => b.id === id)
    return at < 0 ? 0 : fitHeights(boxes, (b) => tall(b, units), Math.min(...boxes.map((b) => b.y)))[at].y
  }
}
