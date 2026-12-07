/*
  Pure helpers for the Layout view on a blog post (components/PostLayoutView.tsx),
  kept free of React so scripts/test-layout-core.mjs can check them. They never
  change the layout they are given. See
  docs/superpowers/specs/2026-12-07-post-layout-view-design.md.
*/
import {LATTICES} from '../../src/lib/layout/lattices'
import {pinTakes} from '../../src/lib/layout/postFlow'
import {parseLayout} from '../../src/lib/layout/spec'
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

/**
 * What drags as one piece. A paragraph alone; a heading with the paragraph after it (a box never ends
 * on a heading); a whole list (a box never ends inside one). Returns the _key of the unit's first block,
 * which is the one to pin. A picture, or a key not in the body, is its own unit.
 */
export function dragUnit(body: any[], key: string): string {
  let i = body.findIndex((b) => b?._key === key)
  if (i < 0 || body[i]?._type !== 'block') return key
  while (i > 0 && body[i].listItem && body[i - 1]?._type === 'block' && body[i - 1].listItem) i--
  while (i > 0 && body[i - 1]?._type === 'block' && /^h[1-6]$/.test(body[i - 1].style ?? '')) i--
  return body[i]._key ?? key
}

/**
 * Use on post puts a kept layout on a post. Should it ask first? Yes when the post already has a
 * layout that was arranged in the Layout view: it holds pins, or its boxes are not the ones about to
 * be put there (kind and place, ids ignored). A post with none, or one this cannot read, is not asked about.
 */
export function needsConfirm(existingSpec: string | undefined, next: Layout): boolean {
  if (!existingSpec) return false
  let had: Layout
  try { had = parseLayout(existingSpec) } catch { return false }
  if (had.pins && Object.keys(had.pins).length) return true
  const shape = (l: Layout) => JSON.stringify(l.boxes.map((b) => [b.kind, b.x, b.y, b.w, b.h]))
  return shape(had) !== shape(next)
}

/**
 * A drop is fine only if every pin that was taking before still takes after it. Pins are anchors in the
 * writing, so a new one can switch an older one off (the later-written of two in the wrong order is the one
 * dropped); saving that would quietly undo what was arranged.
 */
export function pinsKeepTaking(before: Layout, after: Layout, body: unknown): boolean {
  return Object.keys(before.pins ?? {}).every((key) => !pinTakes(before, body, key) || pinTakes(after, body, key))
}
