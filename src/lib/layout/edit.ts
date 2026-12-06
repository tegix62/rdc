import {layerEdges} from './lattices'
import type {Box, Lattice, Layout} from './types'

/*
  Hand editing: a drag, in lattice units, becomes a new layout. Pure: the
  layout passed in is never changed, and deltas are always taken from the
  layout as it was when the drag began.

  Boxes snap to the lattice lines unless `free`. Text never overlaps text:
  the box stops at the edge. Pictures may overlap pictures and are marked
  `off`, as the dealer marks them.
*/

export type Edge = 'left' | 'right' | 'top' | 'bottom'
export interface EditOpts { free: boolean }

const GAP = 2
const MIN_TEXT_UNITS = 13
const STEPS = 24
const LIMIT = 300 // units; a drag never needs to go further than this
const clamp = (d: number) => Math.max(-LIMIT, Math.min(LIMIT, d))
const isPicture = (b: Box) => b.kind === 'image' || b.kind === 'video'

const foot = (b: Box) => ({x: b.x, y: b.y, w: b.w, h: b.h + (b.caption ? b.caption.rows : 0)})
const hit = (a: Box, b: Box) => {
  const p = foot(a), q = foot(b)
  return p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h
}

/** Row lines of a box's own layer on a squares lattice (Mobile); null elsewhere. */
function rows(lat: Lattice, layer: number, headerUnits: number, upTo: number): {starts: number[]; ends: number[]} | null {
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

function valid(layout: Layout, boxes: Box[], i: number): boolean {
  const b = boxes[i]
  if (![b.x, b.y, b.w, b.h].every(Number.isFinite)) return false
  if (b.x < 0 || b.x + b.w > 58 || b.y < 0 || b.w < 1 || b.h < 1) return false
  if (b.kind === 'head' ? b.y + b.h > layout.headerUnits : b.y < layout.headerUnits) return false
  if (b.kind === 'text' && b.w < MIN_TEXT_UNITS) return false
  const textual = (k: Box) => k.kind === 'text' || k.kind === 'head' || k.kind === 'sketches'
  return !boxes.some((o, j) => j !== i && (textual(o) || textual(b)) && hit(b, o))
}

function isOffBox(layout: Layout, lat: Lattice, boxes: Box[], i: number): boolean {
  const b = boxes[i]
  if (b.kind === 'head') return false
  if (!lat.starts.includes(b.x) || !lat.ends.includes(b.x + b.w)) return true
  if (lat.squareUnits !== null) {
    if (b.kind === 'image' && b.w !== b.h) return true
    const r = rows(lat, b.layer, layout.headerUnits, b.y + b.h + 1)
    if (r && (!r.starts.includes(b.y) || !r.ends.includes(b.y + b.h))) return true
  }
  return isPicture(b) && boxes.some((o, j) => j !== i && isPicture(o) && hit(b, o))
}

export function isOff(layout: Layout, lattice: Lattice, index: number): boolean {
  return isOffBox(layout, lattice, layout.boxes, index)
}

function finish(layout: Layout, lat: Lattice, boxes: Box[], i: number): Layout {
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
  if (isPicture(b)) next.forEach((o, j) => { if (j !== i && isPicture(o) && hit(b, o)) next[j] = {...o, off: true} })
  const bottom = Math.max(layout.headerUnits + (lat.squareUnits ?? 58), ...next.map((k) => foot(k).y + foot(k).h))
  return {...layout, boxes: next, heightUnits: bottom}
}

/** Try the full drag, then shorter and shorter ones, so a blocked box stops at the edge. */
function attempt(layout: Layout, lat: Lattice, i: number, d: number, make: (t: number) => Box | null): Layout {
  if (!Number.isFinite(d)) return layout
  for (let k = 0; k < STEPS; k++) {
    const cand = make(1 - k / STEPS)
    if (!cand) continue
    const boxes = layout.boxes.slice()
    boxes[i] = cand
    if (valid(layout, boxes, i)) return finish(layout, lat, boxes, i)
  }
  return layout
}

/** Left edges where the box, at its own width, has both edges on lines: its own layer first, then any lines, then one edge only. */
function xCandidates(lat: Lattice, b: Box): number[] {
  const inPage = (v: number) => v >= 0 && v + b.w <= 58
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
  return attempt(layout, lattice, index, 1, (t) => {
    const rx = b.x + dx * t, ry = b.y + dy * t
    let x: number | null
    let y: number | null
    if (opts.free) { x = Math.round(rx); y = Math.round(ry) } else {
      x = nearest(rx, xCandidates(lattice, b))
      const r = b.kind === 'head' ? null : rows(lattice, b.layer, layout.headerUnits, Math.max(ry, 0) + 120)
      y = r ? nearest(ry, r.starts) : Math.round(ry)
    }
    return x === null || y === null ? null : {...b, x, y}
  })
}

export function resizeBox(layout: Layout, lattice: Lattice, index: number, edge: Edge, dUnits: number, opts: EditOpts): Layout {
  const b = layout.boxes[index]
  /* a sketches block is a grid of tiles: its size is its tile count, so it moves but does not resize */
  if (!b || b.kind === 'sketches' || !Number.isFinite(dUnits)) return layout
  const dClamped = clamp(dUnits)
  return attempt(layout, lattice, index, dClamped, (t) => {
    const d = dClamped * t
    const r = b.kind === 'head' ? null : rows(lattice, b.layer, layout.headerUnits, b.y + b.h + Math.abs(d) + 1)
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
  if (!b || b.kind === 'sketches' || !Number.isFinite(dxUnits) || !Number.isFinite(dyUnits)) return layout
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
