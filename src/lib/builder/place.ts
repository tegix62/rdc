/*
  THE PAGE AS THE SITE PLACES IT, in the tool (Pages builder, part 2). Pure; only Studio uses it.

  With a saved layout, each section sits in its box. The site spaces boxes with `fitHeights` (postFlow.ts), which keeps
  half of every vertical gap the layout drew; this uses the same function, so the tool and the page agree on where a
  box is. A row is drawn at the size the media row rules give it, centred in its box.
*/
import {fitHeights, placedBoxes} from '../layout/postFlow'
import {LATTICES} from '../layout/lattices'
import {roomAt} from '../measure'
import {isLine} from '../blocks'
import {TOP} from './rows'
import type {RowBox} from './rows'
import type {Layout} from '../layout/types'

export type PlacedRow = RowBox & {loose: boolean; box: {x: number; y: number; w: number; h: number} | null}
/** A box dealt loose by Shuffle (ids `l1`, `l2`...), not one of the page's rows (ids `r1`...). */
export const isLooseId = (id: string | undefined): boolean => !!id && id.startsWith('l')

/**
 * `only`: with it, just those rows are moved, and only sideways (a page with no layout: the rows stay where they are, one
 * below the next, on their columns).
 */
export function placeRows(rows: RowBox[], layout: Layout, width: number, only?: (key: string) => boolean): PlacedRow[] {
  const W = LATTICES[layout.latticeId]?.widthUnits ?? 58
  const room = roomAt(width)
  const unit = room / W
  const left = (width - room) / 2
  const {boxes} = placedBoxes(layout)
  const top = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
  /* a row taller than its box (another window's height ceilings, a picture of another shape) makes the box as tall as the row, as the site's grid rows grow to fit */
  const rowH = new Map(rows.map((r) => [layout.pins?.[r.key], r.h]))
  const fitted = fitHeights(boxes, (b) => Math.max(b.h, Math.ceil((rowH.get(b.id) ?? 0) / unit)), top)
  const byId = new Map(boxes.map((b, i) => [b.id, {b, f: fitted[i]}]))
  return rows.map((r) => {
    const id = layout.pins?.[r.key]
    const hit = id === undefined ? undefined : byId.get(id)
    if (!hit || (only && !only(r.key))) return {...r, loose: false, box: null}
    const {b, f} = hit
    const edge = r.edge
    /* a piece starts on its box's left line (words, a button, a player and the contact form may end before the right one); a panel or a block is centred */
    const dx = edge ? 0 : r.panel === 'none' && r.items.length && (r.kind !== 'block' || isLine(r.type)) ? Math.round(left + b.x * unit) - Math.min(...r.items.map((i) => i.x)) : Math.round(left + (b.x + b.w / 2) * unit - width / 2)
    const y = only ? r.y : Math.round(TOP + f.y * unit)
    return {...r, y, items: r.items.map((it) => ({...it, x: it.x + dx})), loose: isLooseId(id), box: {x: Math.round(left + b.x * unit), y, w: Math.round(b.w * unit), h: Math.round(f.h * unit)}}
  })
}

/** Does this saved layout have any piece loose on it, or was one dragged? A page with none is rows only again. */
export const hasLoose = (layout: Layout | null | undefined): boolean => !!layout && layout.boxes.some((b) => isLooseId(b.id) || b.exact)
