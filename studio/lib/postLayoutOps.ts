/*
  Pure helpers for the Layout view on a blog post (components/PostLayoutView.tsx),
  kept free of React so scripts/test-layout-core.mjs can check them. They never
  change the layout they are given. See
  docs/superpowers/specs/2026-12-07-post-layout-view-design.md.
*/
import {LATTICES} from '../../src/lib/layout/lattices'
import type {Layout} from '../../src/lib/layout/types'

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
