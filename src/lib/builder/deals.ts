/*
  THE DEALS STRIP's thumbnails (Pages builder, part 2). Pure. A deal is drawn from its boxes: pictures navy, words
  #c3cde8, 60px wide; a page with nothing on it is a light rectangle, never blank.
*/
import {fitHeights, placedBoxes} from '../layout/postFlow'
import {LATTICES} from '../layout/lattices'
import {rowsToLayout} from './toLayout'
import type {Layout} from '../layout/types'

export const NAVY = '#002885'
export const WORDS = '#c3cde8'
export type Mini = {x: number; y: number; w: number; h: number; color: string}

export function dealMini(sections: any[], layout: Layout | null, latticeId: string): {minis: Mini[]; h: number} {
  const lay = layout ?? rowsToLayout(sections, latticeId)
  const W = LATTICES[lay.latticeId]?.widthUnits ?? 58
  const sc = 60 / W
  const {boxes} = placedBoxes(lay)
  const top = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
  const fitted = fitHeights(boxes, (b) => b.h, top)
  const keyOf = new Map(Object.entries(lay.pins ?? {}).map(([k, id]) => [id, k]))
  const minis: Mini[] = boxes.map((b, i) => {
    const sec = sections.find((s) => s?._key === keyOf.get(b.id!))
    return {x: b.x * sc, y: fitted[i].y * sc, w: Math.max(1, b.w * sc), h: Math.max(1, fitted[i].h * sc), color: (sec ? sec._type === 'textSection' || sec._type === 'block' : b.kind === 'text') ? WORDS : NAVY}
  })
  const bottom = Math.max(0, ...minis.map((m) => m.y + m.h))
  return {minis: minis.length ? minis : [{x: 0, y: 0, w: 60, h: 24, color: WORDS}], h: Math.min(120, Math.max(24, Math.round(bottom + 4)))}
}
