/*
  A PAGE'S ROWS AS BOXES (Pages builder, part 2). Pure; only Studio uses it to write, the site reads what it writes.

  `rowsToLayout(sections, latticeId)` gives the box-list the site already draws (LayoutPost): one box to a section, in
  order, stacked as stackLayout does, except that a media row's box is only as wide as its row (its centred width at the
  lattice's width, rounded out to whole units, or whole grid columns when the section says `snap`) and centred, and
  an Edge to edge row's box is the full width. A row with a Panel takes the full width too, as the panel does.
  Every box is `from: 'pages'`, kind 'image' (a box for a whole section, never for words), and pinned to its section key.
  Sizes are the site's arithmetic at the reference window (src/lib/builder/rows.ts); the site draws each row inside its
  box with the media row rules, so a box a unit too small only grows its grid row.
*/
import {LATTICES} from '../layout/lattices'
import {assertNoAssetRefs} from '../layout/spec'
import {roomAt, REFERENCE} from '../measure'
import {pageRows} from './rows'
import type {Box, Lattice, Layout} from '../layout/types'

const GAP_UNITS = 2

/** Whole grid columns for a box `need` units wide: the narrowest span of column lines at least that wide, nearest the middle. */
export function snapSpan(lat: Lattice, need: number): {x: number; w: number} {
  const mid = lat.widthUnits / 2
  let best: {x: number; w: number} | null = null
  for (const s of lat.starts) {
    for (const e of lat.ends) {
      const w = e - s
      if (w < need || w <= 0) continue
      const off = Math.abs((s + e) / 2 - mid)
      if (!best || w < best.w || (w === best.w && off < Math.abs(best.x + best.w / 2 - mid))) best = {x: s, w}
    }
  }
  return best ?? {x: 0, w: lat.widthUnits}
}

/** Pixels of one lattice unit when the layout spans the imagery measure at the reference window. */
export const unitPxAt = (widthUnits: number): number => roomAt(REFERENCE.width) / widthUnits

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
    const h = Math.max(2, Math.floor(r.h / unit)) /* rounded down: the row's own height then decides the grid row, so rows add up as on the page */
    let x = 0
    let w = W
    if (r.kind === 'pictures' && !r.edge && r.panel === 'none' && r.items.length) {
      const left = Math.min(...r.items.map((i) => i.x))
      const right = Math.max(...r.items.map((i) => i.x + i.w))
      const need = Math.min(W, Math.ceil((right - left) / unit))
      if (sec?.snap === true) ({x, w} = snapSpan(lat, need))
      else { w = Math.min(W, need + (need % 2)); x = (W - w) / 2 }
    } else if (r.kind === 'text') {
      const item = r.items[0]
      const need = Math.min(W, Math.ceil(item.w / unit))
      w = Math.min(W, need + (need % 2)); x = (W - w) / 2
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
