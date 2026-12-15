import {layerEdges} from './lattices.ts'
import type {Box, Lattice, Layout} from './types.ts'

/*
  Hand editing: a drag, in lattice units, becomes a new layout. Pure: the
  layout passed in is never changed, and deltas are always taken from the
  layout as it was when the drag began.

  One set of rules for every page, posts and rooms alike (Chris, 15 Dec 2026: "it should feel the same"):
  boxes snap to the lattice lines unless `free`, in whole units. Text never overlaps text: a blocked drag
  stops at the edge. Pictures (image, video, a set) may overlap anything and are marked `off`. A picture's
  corner keeps its shape. What differs is the page, not the feel: `rows` gives a page's own row lines (a
  room's module rows), `height` a fixed frame's bottom (a room's field).
*/

export type Edge = 'left' | 'right' | 'top' | 'bottom'
export interface EditOpts {
  free: boolean
  rows?: {starts: number[]; ends: number[]} // row lines for every box, in place of the lattice's own
  height?: number                          // a fixed frame: no box goes below it, and the layout's height stays
}

const MIN_TEXT_UNITS = 8
const MIN_PIC_UNITS = 4
const MIN_H = 3
const STEPS = 24
const LIMIT = 300 // units; a drag never needs to go further than this
const clamp = (d: number) => Math.max(-LIMIT, Math.min(LIMIT, d))
const isPicture = (b: Box) => b.kind === 'image' || b.kind === 'video' || b.kind === 'sketches'

const foot = (b: Box) => ({x: b.x, y: b.y, w: b.w, h: b.h + (b.caption ? b.caption.rows : 0)})
const hit = (a: Box, b: Box) => {
  const p = foot(a), q = foot(b)
  return p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
}

/** Row lines of a box's own layer on a squares lattice (Gerstner); null elsewhere. */
function rows(lat: Lattice, layer: number, headerUnits: number, upTo: number, opts?: EditOpts): {starts: number[]; ends: number[]} | null {
  if (opts?.rows) return opts.rows
  const l = lat.layers[layer]
  if (lat.squareUnits === null || !l || l.tracks) return null
  const period = lat.squareUnits + l.gapUnits
  const pitch = l.colUnits + l.gapUnits
  const starts: number[] = []
  const ends: number[] = []
  for (let g = 0; ; g++) {
    const y = headerUnits + Math.floor(g / l.count) * period + (g % l.count) * pitch
    if (y > upTo) break
    starts.push(y)
    ends.push(y + l.colUnits)
  }
  return {starts, ends}
}

const nearest = (v: number, c: number[]): number | null => {
  let best: number | null = null
  for (const x of c) if (best === null || Math.abs(x - v) < Math.abs(best - v)) best = x
  return best
}

function valid(layout: Layout, lat: Lattice, boxes: Box[], i: number, opts: EditOpts): boolean {
  const b = boxes[i]
  if (![b.x, b.y, b.w, b.h].every(Number.isFinite)) return false
  if (b.x < 0 || b.x + b.w > lat.widthUnits || b.y < 0 || b.h < MIN_H) return false
  if (opts.height !== undefined && b.y + b.h > opts.height) return false
  if (b.kind === 'head' ? b.y + b.h > layout.headerUnits : b.y < layout.headerUnits) return false
  if (b.w < (isPicture(b) ? MIN_PIC_UNITS : MIN_TEXT_UNITS)) return false
  return !boxes.some((o, j) => j !== i && !isPicture(o) && !isPicture(b) && hit(b, o))
}

function isOffBox(layout: Layout, lat: Lattice, boxes: Box[], i: number): boolean {
  const b = boxes[i]
  if (b.kind === 'head') return false
  if (!lat.starts.includes(b.x) || !lat.ends.includes(b.x + b.w)) return true
  if (lat.squareUnits !== null) {
    const r = rows(lat, b.layer, layout.headerUnits, b.y + b.h + 1)
    if (r && (!r.starts.includes(b.y) || !r.ends.includes(b.y + b.h))) return true
  }
  return isPicture(b) && boxes.some((o, j) => j !== i && hit(b, o))
}

export function isOff(layout: Layout, lattice: Lattice, index: number): boolean {
  return isOffBox(layout, lattice, layout.boxes, index)
}

function finish(layout: Layout, lat: Lattice, boxes: Box[], i: number, opts: EditOpts): Layout {
  const b = {...boxes[i]}
  /* keep the box's own layer while both edges still sit on it; look elsewhere only when they do not */
  const fits = (li: number) => {
    const e = layerEdges(lat.layers[li])
    const a = e.starts.indexOf(b.x)
    const z = e.ends.indexOf(b.x + b.w)
    return a >= 0 && z >= a ? z - a + 1 : 0
  }
  const own = lat.layers[b.layer] ? fits(b.layer) : 0
  if (own) b.cols = own
  else {
    for (let li = 0; li < lat.layers.length; li++) {
      const c = fits(li)
      if (c) { b.layer = li; b.cols = c; break }
    }
  }
  const next = boxes.slice()
  next[i] = b
  if (isOffBox(layout, lat, next, i)) b.off = true
  else delete b.off
  next.forEach((o, j) => { if (j !== i && isPicture(o) && hit(b, o)) next[j] = {...o, off: true} })
  if (opts.height !== undefined) return {...layout, boxes: next}
  const bottom = Math.max(layout.headerUnits + (lat.squareUnits ?? 58), ...next.map((k) => foot(k).y + foot(k).h))
  return {...layout, boxes: next, heightUnits: bottom}
}

/** Try the full drag, then shorter and shorter ones, so a blocked box stops at the edge. */
function attempt(layout: Layout, lat: Lattice, i: number, d: number, opts: EditOpts, make: (t: number) => Box | null): Layout {
  if (!Number.isFinite(d)) return layout
  for (let k = 0; k < STEPS; k++) {
    const cand = make(1 - k / STEPS)
    if (!cand) continue
    const boxes = layout.boxes.slice()
    boxes[i] = cand
    if (valid(layout, lat, boxes, i, opts)) return finish(layout, lat, boxes, i, opts)
  }
  return layout
}

/** Left edges where the box, at its own width, has both edges on lines: its own layer first, then any lines, then one edge only. */
function xCandidates(lat: Lattice, b: Box): number[] {
  const inPage = (v: number) => v >= 0 && v + b.w <= lat.widthUnits
  const l = lat.layers[b.layer]
  if (l) {
    const e = layerEdges(l)
    const own = e.starts.filter((s) => e.ends.includes(s + b.w) && inPage(s))
    if (own.length) return own
  }
  const both = lat.starts.filter((s) => lat.ends.includes(s + b.w) && inPage(s))
  if (both.length) return both
  return [...lat.starts, ...lat.ends.map((e) => e - b.w)].filter(inPage)
}

export function moveBox(layout: Layout, lattice: Lattice, index: number, dxUnits: number, dyUnits: number, opts: EditOpts): Layout {
  const b = layout.boxes[index]
  if (!b || !Number.isFinite(dxUnits) || !Number.isFinite(dyUnits)) return layout
  const dx = clamp(dxUnits), dy = clamp(dyUnits)
  return attempt(layout, lattice, index, 1, opts, (t) => {
    const rx = b.x + dx * t, ry = b.y + dy * t
    let x: number | null
    let y: number | null
    if (opts.free) { x = Math.round(rx); y = Math.round(ry) } else {
      x = nearest(rx, xCandidates(lattice, b))
      const r = b.kind === 'head' ? null : rows(lattice, b.layer, layout.headerUnits, Math.max(ry, 0) + 120, opts)
      y = r ? nearest(ry, r.starts) : Math.round(ry)
    }
    return x === null || y === null ? null : {...b, x, y}
  })
}

export function resizeBox(layout: Layout, lattice: Lattice, index: number, edge: Edge, dUnits: number, opts: EditOpts): Layout {
  const b = layout.boxes[index]
  if (!b || !Number.isFinite(dUnits)) return layout
  const dClamped = clamp(dUnits)
  return attempt(layout, lattice, index, dClamped, opts, (t) => {
    const d = dClamped * t
    const r = b.kind === 'head' ? null : rows(lattice, b.layer, layout.headerUnits, b.y + b.h + Math.abs(d) + 1, opts)
    if (edge === 'left') {
      const v = opts.free ? Math.round(b.x + d) : nearest(b.x + d, lattice.starts)
      return v === null ? null : {...b, x: v, w: b.x + b.w - v}
    }
    if (edge === 'right') {
      const v = opts.free ? Math.round(b.x + b.w + d) : nearest(b.x + b.w + d, lattice.ends)
      return v === null ? null : {...b, w: v - b.x}
    }
    if (edge === 'top') {
      const v = opts.free ? Math.round(b.y + d) : r ? nearest(b.y + d, r.starts) : Math.round(b.y + d)
      return v === null ? null : {...b, y: v, h: b.y + b.h - v}
    }
    const v = opts.free ? Math.round(b.y + b.h + d) : r ? nearest(b.y + b.h + d, r.ends) : Math.round(b.y + b.h + d)
    return v === null ? null : {...b, h: v - b.y}
  })
}

export type Corner = 'tl' | 'tr' | 'bl' | 'br'

/**
 * Diagonal scaling. A picture scales from the opposite corner and keeps its
 * shape (the larger of the two drags decides the size); anything else moves
 * its two edges independently.
 */
export function resizeCorner(layout: Layout, lattice: Lattice, index: number, corner: Corner, dxUnits: number, dyUnits: number, opts: EditOpts): Layout {
  const b = layout.boxes[index]
  if (!b || !Number.isFinite(dxUnits) || !Number.isFinite(dyUnits)) return layout
  const right = corner === 'tr' || corner === 'br'
  const bottom = corner === 'bl' || corner === 'br'
  const hEdge: Edge = right ? 'right' : 'left'
  const vEdge: Edge = bottom ? 'bottom' : 'top'
  if (!isPicture(b)) {
    return resizeBox(resizeBox(layout, lattice, index, hEdge, dxUnits, opts), lattice, index, vEdge, dyUnits, opts)
  }
  const ratio = b.h / b.w
  const growW = right ? dxUnits : -dxUnits
  const growH = (bottom ? dyUnits : -dyUnits) / ratio
  const grow = Math.abs(growW) >= Math.abs(growH) ? growW : growH
  const stepped = resizeBox(layout, lattice, index, hEdge, right ? grow : -grow, opts)
  const nb = stepped.boxes[index]
  if (nb === b || nb.w === b.w) return nb.x !== b.x || nb.w !== b.w ? stepped : layout
  const wantH = Math.max(1, Math.round(nb.w * ratio))
  const wantEdge = bottom ? b.y + wantH : b.y + b.h - wantH
  const out = resizeBox(stepped, lattice, index, vEdge, bottom ? wantEdge - (b.y + b.h) : wantEdge - b.y, opts)
  return out.boxes[index].h === nb.h && out.boxes[index].y === nb.y ? stepped : out
}
