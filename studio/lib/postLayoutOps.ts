/*
  Pure helpers for a blog post on the Pages canvas (tools/pages/PostCanvas.tsx),
  kept free of React so scripts/test-layout-core.mjs can check them. They never
  change the layout they are given. See
  docs/superpowers/specs/2026-12-07-post-layout-view-design.md.
*/
import {LATTICES} from '../../src/lib/layout/lattices'
import type {Layout, Measure} from '../../src/lib/layout/types'
import {addPiece, removeBox} from './layoutsModel'

/**
 * A layout from the Layouts tool may be viewed mirrored or flipped (the boxes stay as dealt).
 * The Layout view edits boxes as seen, so the first edit bakes the view into the boxes and
 * clears the flags; the page places the result exactly where it placed the flagged one
 * (same arithmetic as placedBoxes in src/lib/layout/postFlow.ts).
 */
export function bakeView(layout: Layout): Layout {
  if (!layout.mirror && !layout.flip) return layout
  const units = LATTICES[layout.latticeId]?.widthUnits ?? layout.latticeDef?.widthUnits ?? 52
  const out: Layout = JSON.parse(JSON.stringify(layout))
  out.boxes = out.boxes.map((b) => ({
    ...b,
    x: layout.mirror ? units - b.x - b.w : b.x,
    y: layout.flip ? layout.heightUnits - b.y - b.h : b.y,
  }))
  delete out.mirror
  delete out.flip
  return out
}

/** The layout with one box more, in free space; undefined when there is no room. The view is baked first. */
export function addBoxAt(layout: Layout, kind: 'text' | 'image', measure: Measure, seed: number): Layout | undefined {
  const base = bakeView(layout)
  const out = addPiece(base, kind, measure, base.amount, seed)
  if (!out) return out
  /* the dealer builds a new layout from the boxes alone: what the post kept on it is carried over */
  if (base.pins) out.pins = base.pins
  if (base.frames) out.frames = base.frames
  return out
}

/** The layout without that box (an index into its boxes, as a cell's `index` gives it). The view is baked first. */
export function deleteBox(layout: Layout, index: number): Layout {
  if (index < 0 || index >= layout.boxes.length) return layout
  return removeBox(bakeView(layout), index)
}

/** Every box gets a short id (b1, b2, ...) if it has none; ids it has are kept. A pin names its box by this id. */
export function ensureIds(layout: Layout): Layout {
  if (layout.boxes.every((b) => b.id)) return layout
  const used = new Set(layout.boxes.flatMap((b) => (b.id ? [b.id] : [])))
  let n = 0
  const next = () => { let id: string; do id = `b${++n}`; while (used.has(id)); used.add(id); return id }
  return {...layout, boxes: layout.boxes.map((b) => (b.id ? b : {...b, id: next()}))}
}

/** Keep this body item in that box (replacing any earlier pin of the item). The caller makes sure the box has an id (ensureIds). */
export function pinItem(layout: Layout, key: string, boxId: string): Layout {
  return {...layout, pins: {...layout.pins, [key]: boxId}}
}

/** Let this body item flow again; the last pin gone leaves no pins field. */
export function unpinItem(layout: Layout, key: string): Layout {
  if (!layout.pins || !(key in layout.pins)) return layout
  const {[key]: _gone, ...rest} = layout.pins
  const out: Layout = {...layout, pins: rest}
  if (!Object.keys(rest).length) delete out.pins
  return out
}
