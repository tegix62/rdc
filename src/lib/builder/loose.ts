/*
  LOOSE PIECES (Pages builder, part 2). Pure; only Studio uses it.

  A piece dealt loose by Shuffle is a section with a box of its own (ids `l1`, `l2`...). Dragging one moves its box: its left
  edge snaps to a column line of the grid, its top to a whole unit (two baselines), and it never overlaps another box,
  which also keeps it clear of an Edge to edge row (a box the full width): it is pushed down to the first free spot.
  Dropped on a row with room it joins that row instead (the same editing the builder does for any picture).
*/
import {fitHeights, placedBoxes} from '../layout/postFlow'
import {LATTICES} from '../layout/lattices'
import {moveItem, MAX_ITEMS} from './edit'
import {boxOf, reconcile} from './shuffle'
import {TEXT_ITEM} from '../rowText'
import type {Box, Layout} from '../layout/types'

const GAP = 2
const overlaps = (a: Box, b: {x: number; y: number; w: number; h: number}) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Where (in units, as the site fits it) a box with this stored y sits on the page. */
function fittedTop(layout: Layout, boxes: Box[], id: string): number {
  const {boxes: seen} = placedBoxes({...layout, boxes})
  const top = seen.length ? Math.min(...seen.map((b) => b.y)) : 0
  const fitted = fitHeights(seen, (b) => b.h, top)
  const i = seen.findIndex((b) => b.id === id)
  return i < 0 ? 0 : fitted[i].y
}

/**
 * The layout with this section's box moved so it sits where the page would show it at `at` (x and y in units, y as the
 * page fits it, from the top of the first box): left edge on the nearest column line, never overlapping.
 */
export function moveLoose(layout: Layout, key: string, at: {x: number; y: number}, opts: {free?: boolean} = {}): Layout {
  const lat = LATTICES[layout.latticeId]
  const W = lat?.widthUnits ?? 58
  const was = boxOf(layout, key)
  if (!was) return layout
  let box = was
  const others = layout.boxes.filter((b) => b !== was)
  const starts = (lat?.starts ?? [0]).filter((s) => s + box.w <= W)
  const pool = starts.length ? starts : [Math.max(0, Math.min(W - box.w, Math.round(at.x)))]
  /* Free: any whole unit, ignoring the column lines */
  const x = opts.free ? Math.max(0, Math.min(W - box.w, Math.round(at.x))) : pool.reduce((best, s) => (Math.abs(s - at.x) < Math.abs(best - at.x) ? s : best), pool[0])
  /* its right edge too, where the columns are not all one width */
  if (!opts.free && lat && !lat.ends.includes(x + box.w)) {
    const ends = lat.ends.filter((e) => e > x)
    const end = ends.reduce((a, e) => (Math.abs(e - x - box.w) < Math.abs(a - x - box.w) ? e : a), ends[0])
    if (end) box = {...box, w: end - x, h: Math.max(2, Math.round((box.h * (end - x)) / box.w))}
  }
  /* the stored y whose fitted place is nearest where it was dropped */
  const top = layout.headerUnits
  let y = top
  let best = Infinity
  const last = Math.max(layout.heightUnits, ...layout.boxes.map((b) => b.y + b.h)) + 40
  for (let c = top; c <= last; c++) {
    const probe = layout.boxes.map((b) => (b === was ? {...box, x, y: c} : b))
    const d = Math.abs(fittedTop(layout, probe, box.id!) - at.y)
    if (d < best) { best = d; y = c }
  }
  /* pushed down to the first free spot */
  for (let n = 0; n < 200; n++) {
    const hit = others.filter((o) => overlaps({...box, x, y}, o))
    if (!hit.length) break
    y = Math.max(...hit.map((o) => o.y + o.h)) + GAP
  }
  const moved = {...box, x, y}
  return {...layout, boxes: layout.boxes.map((b) => (b === was ? moved : b)), heightUnits: Math.max(layout.heightUnits, y + box.h + 2)}
}

/** Can this loose section join that row? It must be a single piece (a picture, a clip, words) and the row a media row with room, not Edge to edge. */
export function canJoin(sections: any[], key: string, toRow: string): boolean {
  const sec = sections.find((s) => s?._key === key)
  const row = sections.find((s) => s?._key === toRow)
  if (!sec || !row || key === toRow) return false
  const single = (sec._type === 'mediaRowSection' && (sec.items ?? []).length === 1) || (sec._type === 'textSection' && Array.isArray(sec.body) && sec.body.length > 0)
  return single && row._type === 'mediaRowSection' && row.edgeToEdge !== true && (row.items ?? []).length < MAX_ITEMS
}

/**
 * The loose piece put into a row at `index`: a picture goes back into that row's section (its box is removed and the
 * row's box re-sizes), words join as a text item. The layout is null when nothing is loose any more.
 */
export function joinLoose(sections: any[], layout: Layout, key: string, toRow: string, index: number): {sections: any[]; layout: Layout | null} | null {
  if (!canJoin(sections, key, toRow)) return null
  const sec = sections.find((s) => s._key === key)
  let next: any[]
  if (sec._type === 'mediaRowSection') next = moveItem(sections, key, sec.items[0]._key, toRow, index)
  else {
    const at = sections.findIndex((s) => s._key === toRow)
    const items: any[] = sections[at].items ?? []
    const k = Math.max(0, Math.min(items.length, Math.floor(index)))
    const item = {_type: TEXT_ITEM, _key: `${key}t`, body: sec.body}
    next = sections.filter((s) => s._key !== key).map((s) => (s._key === toRow ? {...s, items: [...items.slice(0, k), item, ...items.slice(k)]} : s))
  }
  if (next === sections) return null
  return {sections: next, layout: reconcile(sections, next, layout, layout.latticeId)}
}
