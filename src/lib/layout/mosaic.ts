/*
  THE MOSAIC BLOCK'S LAYOUT (Chris, 18 Dec): the Lands look, packed into one
  screen. The Lands engine (generateWorld in ../world.ts) lays the block's own
  pictures, each sized from its shape; it is run on a few grids and seeds, and
  the one that fills the screen with the least gap and the least stretch is
  kept. Nothing here knows about pages, Studio or the portfolio: give it the
  pictures' shapes and a screen, and it says where each one goes, in pixels.

  Clicked picture: it takes about half the screen and the rest are laid again,
  with the same engine, in the room that is left, so the block never runs
  taller than the screen and never scrolls.

  Pure: the same input always gives the same layout. Checked by
  scripts/test-mosaic.mjs.
*/
import {generateWorld, type WorldPiece} from '../world.ts'

export type MosaicPiece = {id: string; aspect: number}
export type MosaicBox = {id: string; x: number; y: number; w: number; h: number}
export type MosaicOptions = {
  width: number
  height: number
  phone: boolean
  /** gap between pictures, px */
  gap?: number
  /** the smallest a picture may be, as a share of an even split of the screen (Rooms: a sketch must be seen) */
  least?: number
  /** the clicked picture, or nothing at rest */
  open?: string | null
  /** which side the clicked picture takes */
  side?: 'left' | 'right'
}

const SEEDS = 24
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

type Packed = {boxes: MosaicBox[]; cost: number}

/* One region (x, y, w, h): the pieces, packed by the Lands engine to fill it exactly. */
function pack(pieces: MosaicPiece[], x: number, y: number, w: number, h: number, phone: boolean, gap: number, least = 0): Packed {
  if (!pieces.length || w < 8 || h < 8) return {boxes: [], cost: 0}
  if (pieces.length === 1) return {boxes: [{id: pieces[0].id, x, y, w, h}], cost: Math.abs(Math.log(w / h / pieces[0].aspect))}
  const input: WorldPiece[] = pieces.map((p) => ({id: p.id, w: Math.round(p.aspect * 100), h: 100, project: null, least: 1}))
  const best: {cost: number; boxes: MosaicBox[]} = {cost: Infinity, boxes: []}
  // Enough cells that a picture is never a sliver, few enough that each is a real size.
  const lo = phone ? 4 : 6
  const hi = phone ? 9 : Math.max(lo + 1, Math.min(20, Math.round(w / 90)))
  const top = least ? Math.max(lo + 1, Math.min(hi, Math.ceil(Math.sqrt(pieces.length) * 2.5))) : hi
  const seeds = least ? SEEDS * 3 : SEEDS
  for (let cols = lo; cols <= top; cols++) {
    const maxSpan = Math.max(2, Math.round(cols * (phone ? 0.6 : 0.4)))
    for (let k = 0; k < seeds; k++) {
      const out = generateWorld(input, {cols, mode: 'lands', seed: 4187 + k * 7919, shuffled: false, maxSpan, rowsPerCell: 2, focus: null, focusRow: 0, card: null, tune: {simple: true}})
      if (out.placed.length !== pieces.length || !out.rows) continue
      const cell = w / cols
      const rowH = h / out.rows
      // Gap: cells no picture covers. Stretch: how far each box's shape is from its picture's.
      let covered = 0
      let stretch = 0
      for (const q of out.placed) {
        covered += q.cw * q.ch
        const shape = (q.cw * cell) / (q.ch * rowH)
        stretch += Math.abs(Math.log(shape / pieces[q.i].aspect))
      }
      const holes = 1 - covered / (cols * out.rows)
      const even = (cols * out.rows) / pieces.length
      const small = least ? out.placed.reduce((a, q) => a + Math.max(0, least - (q.cw * q.ch) / even), 0) * 20 : 0
      const cost = small + holes * 5 + (stretch / pieces.length) * 2 + Math.abs(Math.log((out.rows * (cell / 2)) / h)) * 0.5
      if (cost < best.cost) {
        best.cost = cost
        best.boxes = out.placed.map((q) => ({
          id: pieces[q.i].id,
          x: x + q.c * cell,
          y: y + q.r * rowH,
          w: q.cw * cell,
          h: q.ch * rowH,
        }))
      }
    }
  }
  const g = gap / 2
  return {cost: best.cost, boxes: best.boxes.map((b) => ({...b, x: b.x + g, y: b.y + g, w: Math.max(1, b.w - gap), h: Math.max(1, b.h - gap)}))}
}

export function mosaicLayout(pieces: MosaicPiece[], o: MosaicOptions): MosaicBox[] {
  const {width, height, phone} = o
  const gap = o.gap ?? (phone ? 4 : 6)
  if (!pieces.length || width < 8 || height < 8) return []
  const open = o.open ? pieces.find((p) => p.id === o.open) : undefined
  if (!open || pieces.length === 1) return pack(pieces, 0, 0, width, height, phone, gap, o.least).boxes
  const rest = pieces.filter((p) => p !== open)
  const side = o.side === 'right' ? 'right' : 'left'
  const g = gap / 2
  const own = (x: number, y: number, w: number, h: number): MosaicBox => ({id: open.id, x: x + g, y: y + g, w: Math.max(1, w - gap), h: Math.max(1, h - gap)})
  if (phone) {
    // A phone screen is tall: the picture across the top, as high as its shape asks (to 55% of the screen), the rest under it.
    const oh = clamp(width / open.aspect, height * 0.3, height * 0.55)
    return [own(0, 0, width, oh), ...pack(rest, 0, oh, width, height - oh, phone, gap).boxes]
  }
  // About half the screen across; its own shape sets its height, up to the whole screen.
  const ow = clamp(Math.min(width * 0.5, height * open.aspect), width * 0.28, width * 0.55)
  const oh = Math.min(height, ow / open.aspect)
  const under = height - oh
  const ox = side === 'left' ? 0 : width - ow
  const rx = side === 'left' ? ow : 0
  if (under < height * 0.22) {
    // Nothing worth filling under it: it takes the column, a little cropped.
    return [own(ox, 0, ow, height), ...pack(rest, rx, 0, width - ow, height, phone, gap).boxes]
  }
  // Under it, the room that is left takes a share of the others, by area.
  const share = clamp(Math.round((rest.length * (ow * under)) / (width * height)), 1, Math.max(1, rest.length - 1))
  return [
    own(ox, 0, ow, oh),
    ...pack(rest.slice(0, share), ox, oh, ow, under, phone, gap).boxes,
    ...pack(rest.slice(share), rx, 0, width - ow, height, phone, gap).boxes,
  ]
}
