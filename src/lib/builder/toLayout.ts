/*
  A PAGE'S ROWS AS BOXES (Pages builder, part 2). Pure; only Studio uses it to write, the site reads what it writes.

  `rowsToLayout(sections, latticeId)` gives the box-list the site already draws (LayoutPost): one box to a section, in
  order, stacked as stackLayout does, except that a media row's box and the words' box are the columns nearest their own
  width (gridSpan), as near the middle as the columns allow, so every box runs from column line to column line, and
  an Edge to edge row's box is the full width. A row with a Panel takes the full width too, as the panel does.
  Every box is `from: 'pages'`, kind 'image' (a box for a whole section, never for words), and pinned to its section key.
  Sizes are the site's arithmetic at the reference window (src/lib/builder/rows.ts); the site draws each row inside its
  box with the media row rules, so a box a unit too small only grows its grid row.
*/
import {LATTICES, marginOf, spansOf} from '../layout/lattices'
import {assertNoAssetRefs} from '../layout/spec'
import {roomAt, REFERENCE} from '../measure'
import {isLine} from '../blocks'
import {TEXT_MAX, pageRows} from './rows'
import type {Box, Lattice, Layout} from '../layout/types'

const GAP_UNITS = 2

/** Whole grid columns for a box `need` units wide: the narrowest span of column lines at least that wide, nearest the middle. */
export function snapSpan(lat: Lattice, need: number): {x: number; w: number} {
  const mid = lat.widthUnits / 2
  let best: {x: number; w: number} | null = null
  for (const {x, w} of spansOf(lat)) {
    if (w < need) continue
    const off = Math.abs(x + w / 2 - mid)
    if (!best || w < best.w || (w === best.w && off < Math.abs(best.x + best.w / 2 - mid))) best = {x, w}
  }
  return best ?? {x: 0, w: lat.widthUnits}
}

/** Pixels of one lattice unit when the layout spans the imagery measure at the reference window. */
export const unitPxAt = (widthUnits: number): number => roomAt(REFERENCE.width) / widthUnits

/**
 * The columns a piece `need` units wide takes: the widest span of column lines it can fill (a picture may grow by up to
 * a tenth to reach the next line), nearest the middle. Both its edges are then on lines, never just short of one.
 */
export function gridSpan(lat: Lattice, need: number): {x: number; w: number} {
  const mid = lat.widthUnits / 2
  let best: {x: number; w: number; off: number} | null = null
  for (const {x, w} of spansOf(lat)) {
    if (w > need * GROW) continue
    const off = Math.abs(x + w / 2 - mid)
    if (!best || w > best.w || (w === best.w && off < best.off)) best = {x, w, off}
  }
  return best ? {x: best.x, w: best.w} : snapSpan(lat, need)
}
export const GROW = 1.1

/**
 * The columns a row of pictures takes: centred on the page (Chris: "four in the middle"), growing by up to 15% to reach a
 * line. On Six a picture nearly five columns wide takes the middle four; Full width gives it all six. Where the middle
 * would cost it a third of its size (a square picture on Six), or the grid has no middle (Times, Tufte), gridSpan decides.
 */
export function rowSpan(lat: Lattice, need: number): {x: number; w: number} {
  const W = lat.widthUnits
  const mid = spansOf(lat).filter((s) => s.x === W - s.x - s.w && s.w <= need * 1.15)
  const best = mid.reduce<{x: number; w: number} | null>((a, b) => (!a || b.w > a.w ? b : a), null)
  return best && best.w >= need * 0.7 ? best : gridSpan(lat, need)
}

/** The words' columns: on Tufte always its wide one, though the words end before its edge; elsewhere the widest they can fill. */
export const wordsSpan = (lat: Lattice, need: number): {x: number; w: number} => marginOf(lat)?.words ?? gridSpan(lat, need)

/** How wide a section is at the reference window, in units: its row of pictures, or the words' column. Null for one that takes the whole width. */
export function needUnits(sec: any, unit: number): number | null {
  const r = pageRows([sec], REFERENCE.width, REFERENCE)[0]
  if (!r) return null
  if (r.kind === 'text' || isLine(r.type)) return Math.min(TEXT_MAX, roomAt(REFERENCE.width)) / unit
  if (r.kind !== 'pictures' || r.edge || r.panel !== 'none' || !r.items.length) return null
  if (sec.wide === true) return roomAt(REFERENCE.width) / unit
  return (Math.max(...r.items.map((i) => i.x + i.w)) - Math.min(...r.items.map((i) => i.x))) / unit
}

export function rowsToLayout(sections: unknown, latticeId: string): Layout {
  const lat = LATTICES[latticeId] ?? LATTICES.six
  const W = lat.widthUnits
  const unit = unitPxAt(W)
  const list = (Array.isArray(sections) ? sections : []).filter((s: any) => s && typeof s._type === 'string' && s._key)
  const rows = pageRows(list, REFERENCE.width, REFERENCE)
  const boxes: Box[] = []
  const pins: Record<string, string> = {}
  let y = lat.headerUnits
  rows.forEach((r, n) => {
    const sec: any = list.find((s: any) => String(s._key) === r.key)
    let h = Math.max(2, Math.floor(r.h / unit)) /* rounded down: the row's own height then decides the grid row, so rows add up as on the page */
    let x = 0
    let w = W
    /* a button, a player and the contact form are a line of the words' column: the same box, so they stay under the words they follow */
    const need = needUnits(sec, unit)
    if (need !== null) {
      ({x, w} = r.kind === 'pictures' ? rowSpan(lat, need) : wordsSpan(lat, need))
      if (r.kind === 'pictures') h = Math.max(2, Math.floor(pageRows([sec], REFERENCE.width, REFERENCE, () => Math.floor(w * unit))[0].h / unit)) // its height at that width
    }
    const id = `r${n + 1}`
    boxes.push({kind: 'image', x, y, w, h, layer: 0, cols: lat.layers[0]?.count ?? 1, id, from: 'pages'})
    pins[r.key] = id
    y += h + GAP_UNITS
  })
  const layout: Layout = {
    v: 1, latticeId: lat.id, amount: 'some', seed: 0, loose: 0, headerUnits: lat.headerUnits,
    heightUnits: Math.max(y - GAP_UNITS, lat.headerUnits) + 2,
    inventory: {head: 0, text: 0, image: boxes.length, video: 0, sketches: 0},
    boxes, unplaced: {}, ...(boxes.length ? {pins} : {}),
  }
  assertNoAssetRefs(layout)
  return layout
}
