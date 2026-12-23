/*
  LOOSE PIECES (Pages builder, part 2). Pure; only Studio uses it.

  A piece dealt loose by Shuffle is a section with a box of its own (ids `l1`, `l2`...). Dragging one moves its box: its left
  edge snaps to a column line of the grid, its top to a whole unit, and what it lands on makes room: it goes down under the
  piece, an Edge to edge row (a box the full width) too. Nothing ever overlaps.
  Dropped on a row with room it joins that row instead (the same editing the builder does for any picture).
*/
import {fitHeights, placedBoxes} from '../layout/postFlow'
import {LATTICES} from '../layout/lattices'
import {moveItem, moveItemToNewRow, MAX_ITEMS} from './edit'
import {boxOf, makeRoom, reconcile} from './shuffle'
export {makeRoom} from './shuffle'
import {TEXT_ITEM} from '../rowText'
import {rowsToLayout} from './toLayout'
import type {Box, Layout} from '../layout/types'

/** Where a piece is drawn, in units: from the page's left column and from the top of its first piece. */
export interface Seen {x: number; y: number; w: number; h: number}
/**
 * A piece picked up to be put anywhere: the page with every section in a box where it is drawn, and the piece, if it stood
 * in a row with others, in a box of its own. `seen`: where each section is drawn; `piece`: the picture taken out of its row;
 * `left`: what stays there (none: the row keeps its box, on a panel or Edge to edge); `tall`: how tall a section is drawn at a width. `latticeId`: the lit grid, whose lines it goes to.
 */
export function letGo(sections: any[], layout: Layout | null, rowKey: string, item: {key: string; seen: Seen; left: {x: number; w: number} | null} | null, latticeId: string, seen: Map<string, Seen>, tall: (sec: any, w: number) => number): {sections: any[]; layout: Layout; key: string} | null {
  const base = {...(layout ?? rowsToLayout(sections, 'six')), latticeId}
  const lat = LATTICES[base.latticeId] ?? LATTICES.six
  const top = base.headerUnits
  let boxes: Box[] = []
  const pins: Record<string, string> = {}
  for (const s of sections) {
    const b = boxOf(base, s._key), at = seen.get(s._key)
    if (!b || !at) return null
    boxes.push({...b, y: top + Math.round(at.y), h: Math.max(1, Math.ceil(at.h - 0.05)), exact: true})
    pins[s._key] = b.id!
  }
  /* two that share a unit after rounding stand one below the other */
  const order = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x)
  const down = new Map<string, number>()
  order.forEach((b, i) => {
    let y = b.y
    for (const a of order.slice(0, i)) { const ay = down.get(a.id!)!; if (a.x < b.x + b.w && b.x < a.x + a.w && ay < y + b.h && y < ay + a.h) y = ay + a.h }
    down.set(b.id!, y)
  })
  boxes = boxes.map((b) => ({...b, y: down.get(b.id!)!}))
  let list = sections, key = rowKey
  if (item) {
    const i = sections.findIndex((s) => s._key === rowKey)
    list = moveItemToNewRow(sections, rowKey, item.key, i + 1)
    if (list === sections) return null
    key = list[i + 1]._key
    /* both on column lines, nearest to where they are drawn */
    const near = (all: number[], v: number) => all.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), all[0])
    const span = (x: number, w: number) => { const l = near(lat.starts, x), r = lat.ends.filter((e) => e > l); return {x: l, w: near(r, x + w) - l} }
    const go = span(item.seen.x, item.seen.w), row = boxes[i]
    let n = 1
    while (boxes.some((b) => b.id === `l${n}`)) n++
    boxes[i] = {...row, ...(item.left && span(item.left.x, item.left.w)), h: 1}
    boxes[i].h = Math.max(1, Math.ceil(tall(list[i], boxes[i].w)))
    boxes.splice(i + 1, 0, {...row, ...go, h: Math.max(1, Math.ceil(tall(list[i + 1], go.w))), y: row.y, id: `l${n}`})
    pins[key] = `l${n}`
  }
  return {sections: list, key, layout: {...base, boxes, pins, inventory: {...base.inventory, image: boxes.length}, heightUnits: Math.max(...boxes.map((b) => b.y + b.h)) + 2}}
}

/** The sections in the order they are read once `key` was dragged: a phone shows them one below the next in this order. The same list when that did not change. */
export function inSight(sections: any[], layout: Layout, key: string): any[] {
  const me = boxOf(layout, key), sec = sections.find((s) => s._key === key)
  if (!me || !sec) return sections
  const rest = sections.filter((s) => s !== sec)
  const at = rest.findIndex((s) => { const b = boxOf(layout, s._key); return !!b && (b.y > me.y || (b.y === me.y && b.x > me.x)) })
  const next = at < 0 ? [...rest, sec] : [...rest.slice(0, at), sec, ...rest.slice(at)]
  return next.every((s, i) => s === sections[i]) ? sections : next
}
/** The layout's boxes in the order of the sections. */
export const boxesInOrder = (layout: Layout, sections: any[]): Layout => ({...layout, boxes: sections.map((s) => boxOf(layout, s._key)!)})

/** A section added between others (`before`: the one it goes above) stands there, and what is below makes room. */
export function putAbove(layout: Layout, key: string, before: string): Layout {
  const me = boxOf(layout, key), next = boxOf(layout, before)
  if (!me || !next) return layout
  const boxes = makeRoom(layout.boxes.map((b) => (b === me ? {...b, y: next.y} : b)), me.id!)
  return {...layout, boxes, heightUnits: Math.max(...boxes.map((b) => b.y + b.h)) + 2}
}


/** Where (in units, as the site fits it) a box with this stored y sits on the page. */
function fittedTop(layout: Layout, boxes: Box[], id: string): number {
  const {boxes: seen} = placedBoxes({...layout, boxes})
  const top = seen.length ? Math.min(...seen.map((b) => b.y)) : 0
  const fitted = fitHeights(seen, (b) => b.h, top)
  const i = seen.findIndex((b) => b.id === id)
  return i < 0 ? 0 : fitted[i].y
}

/**
 * The layout with this section's box moved so the page shows it nearest `at`: its left edge on the nearest column line
 * (x in units), its top at y. `top` says where a layout shows the box, in the unit of `at.y`; without it, units as the page
 * fits them, from the top of the first box. What it lands on makes room; nothing overlaps.
 */
export function moveLoose(layout: Layout, key: string, at: {x: number; y: number}, opts: {free?: boolean; top?: (l: Layout) => number} = {}): Layout {
  const lat = LATTICES[layout.latticeId]
  const W = lat?.widthUnits ?? 58
  const was = boxOf(layout, key)
  if (!was) return layout
  let box = was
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
  const seen = opts.top ?? ((l: Layout) => fittedTop(l, l.boxes, box.id!))
  const last = Math.max(layout.heightUnits, ...layout.boxes.map((b) => b.y + b.h)) + 40
  /* the stored y shown nearest; of those shown at one place, the one that moves the fewest others */
  let best = layout
  let least = Infinity
  for (let y = layout.headerUnits; y <= last; y++) {
    const boxes = makeRoom(layout.boxes.map((b) => (b === was ? {...box, x, y} : b)), box.id!)
    const next = {...layout, boxes, heightUnits: Math.max(layout.heightUnits, ...boxes.map((b) => b.y + b.h + 2))}
    const cost = Math.abs(seen(next) - at.y) * 1000 + boxes.filter((b, i) => b.y !== layout.boxes[i].y).length
    if (cost < least) { least = cost; best = next }
  }
  return best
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
