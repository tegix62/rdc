import {LAYOUT_PX, hasWords, inReadingOrder, textRows} from './postFlow'
import {layerEdges} from './lattices'
import {mulberry32} from './rng'
import {assertNoAssetRefs} from './spec'
import {parseEmbed} from '../embed'
import {pageRows} from '../builder/rows'
import {REFERENCE} from '../measure'
import type {Box, Lattice, Layout} from './types'

/*
  A POST IN READING ORDER (Chris, 2026-12-22: the dealer put text out of order, two texts side by side, and rows of
  pictures in ribbons). Pure. The words run down the page in one column, never two side by side. A picture stays with
  its words: beside the paragraph before it (on the right) or after it (on the left), so left to right and top to
  bottom is always the order it was written in, or on a line of its own between them. Pictures and rows keep their
  own shapes. Chance picks only where the words sit, how wide they are, and where each picture goes.

  Every paragraph and picture is pinned to its box, and every box is `from: 'post'` (postCells and fitHeights).
*/
type Span = {x: number; w: number}
type Piece = {text: boolean; items: any[]}

const GAP = 4 // drawn at half (GAP_SCALE): the space of a paragraph
const TALLEST = 46 // units: about a screen
const near = (a: Span, b: Span) => Math.abs(a.x - b.x) + Math.abs(a.x + a.w - b.x - b.w)
const apart = (a: Span, b: Span) => a.x + a.w < b.x || b.x + b.w < a.x // never touching

/** The post cut where a reader would: runs of words (blank paragraphs are not words), and everything else one by one. */
export function readingPieces(body: unknown): Piece[] {
  const out: Piece[] = []
  let open = false
  for (const item of Array.isArray(body) ? body : []) {
    if (!item || typeof item._type !== 'string') continue
    if (item._type === 'boxBreak') { open = false; continue }
    if (item._type !== 'block') { out.push({text: false, items: [item]}); open = false; continue }
    if (!hasWords(item)) continue
    if (!open) out.push({text: true, items: []})
    open = true
    out[out.length - 1].items.push(item)
  }
  return out
}

/** Every run of whole columns, once. */
function spansOf(lat: Lattice): Span[] {
  const seen = new Map<string, Span>()
  for (const l of lat.layers) {
    const {starts, ends} = layerEdges(l)
    starts.forEach((x, i) => ends.slice(i).forEach((e) => seen.set(`${x}:${e}`, {x, w: e - x})))
  }
  return [...seen.values()]
}

/** How tall a piece that is not words is at this width, in units, at its own shape. */
function heightAt(item: any, w: number, unit: number): number {
  const px = w * unit
  const up = (n: number) => Math.max(2, Math.ceil(n / unit))
  if (item._type === 'image') {
    const m = /-(\d+)x(\d+)-[a-z0-9]+$/.exec(item.asset?._ref ?? '')
    return Math.max(2, Math.round(w * (m ? Number(m[2]) / Number(m[1]) : 3 / 4)))
  }
  if (item._type === 'embed') return up(parseEmbed(item.code)?.height ?? 152)
  const row = pageRows([{...item, _key: item._key ?? 'row', edgeToEdge: false}], REFERENCE.width, REFERENCE, () => px)[0]
  return up(row?.h ?? px / 1.5)
}

/** The narrowest a piece may be, in units: a picture in a row never gets less room than a small picture alone. */
const narrowest = (item: any): number => {
  if (item._type === 'image') return 10
  if (item._type === 'embed') return 16
  return item._type === 'mediaRowSection' && item.edgeToEdge !== true ? Math.min(40, 12 * Math.max(1, item.items?.length ?? 1)) : 40
}

/** The width a pasted player was made for, in px (its iframe's own), or null when it says none: the site stretches a player to its box. */
const playerWidth = (code: unknown): number | null => {
  const tag = /<iframe\b[^>]*>/i.exec(typeof code === 'string' ? code : '')?.[0] ?? ''
  const m = /[\s;"']width\s*:\s*(\d+)px/i.exec(tag) ?? /\swidth\s*=\s*["']?(\d+)(?![\d%])/i.exec(tag)
  return m ? Number(m[1]) : null
}

/**
 * The post on this grid. With `from` (a layout this made), boxes in `picked` get a new place and every other box keeps
 * its columns; with nothing picked and `from` on another grid, each box goes to the nearest columns of this one.
 */
export function readingLayout(body: unknown, lat: Lattice, seed: number, from?: Layout | null, picked: ReadonlySet<string> = new Set()): Layout {
  const rng = mulberry32(seed)
  const one = <T,>(list: T[]): T => list[Math.floor(rng() * list.length)]
  const W = lat.widthUnits
  const unit = LAYOUT_PX / W
  const scale = W / 58 // the widths above and below are for a grid of 58
  const spans = spansOf(lat)
  const pieces = readingPieces(body)
  const before = inReadingOrder(from) ? from! : null
  const words = new Set(before?.boxes.filter((b) => b.kind === 'text').map((b) => b.y))
  const was = pieces.map((p) => before?.boxes.find((b) => b.id !== undefined && p.items.some((i) => before.pins?.[i._key] === b.id)))
  const keeps = was.map((b) => !!b && !picked.has(b.id!))
  const same = before?.latticeId === lat.id
  const nearest = (list: Span[], to: Span): Span => list.reduce((a, b) => (near(b, to) < near(a, to) ? b : a))

  /* the words: one column for the whole post; a picked box of words moves on its own */
  const readable = spans.filter((s) => s.w >= 26 * scale && s.w <= 40 * scale)
  const columns = readable.length ? readable : [spans.reduce((a, b) => (Math.abs(b.w - 34 * scale) < Math.abs(a.w - 34 * scale) ? b : a))]
  const column = one(columns)
  const at: (Span | null)[] = pieces.map((p, i) => {
    if (!p.text) return null
    const b = was[i]
    if (b && keeps[i]) return same ? {x: b.x, w: b.w} : nearest(columns, b)
    const others = b ? columns.filter((s) => s.x !== b.x || s.w !== b.w) : []
    return b && picked.size ? one(others.length ? others : columns) : column
  })
  const tall = (i: number, s: Span) => (pieces[i].text ? textRows({kind: 'prose', items: pieces[i].items}, s.w, W) : heightAt(pieces[i].items[0], s.w, unit))

  /* each other piece: beside its words, or on a line of its own */
  const beside = new Map<number, number>() // piece -> the words it is level with
  pieces.forEach((p, i) => {
    if (p.text) return
    const min = narrowest(p.items[0]) * scale
    /* a player is never stretched: about the width it was made for, and never wider than the words */
    const made = p.items[0]._type === 'embed' ? playerWidth(p.items[0].code) : null
    const max = p.items[0]._type !== 'embed' ? W : Math.max(min + 2, Math.min(column.w, made ? made / unit + 4 : column.w))
    const sides = [i - 1, i + 1].filter((t) => pieces[t]?.text).map((t) => {
      const s = at[t]!
      const free = spans.filter((c) => c.w >= min && c.w <= max && apart(c, s) && (t < i ? c.x > s.x : c.x < s.x))
      return {t, free: free.filter((c) => tall(i, c) <= tall(t, s) + 2)}
    }).filter((s) => s.free.length)
    const b = was[i]
    if (b && keeps[i]) {
      const side = words.has(b.y) ? sides.find((s) => (s.t < i) === (b.x > at[s.t]!.x)) : undefined
      if (same) {
        at[i] = {x: b.x, w: b.w}
        if (side && apart(b, at[side.t]!)) beside.set(i, side.t)
        return
      }
      at[i] = nearest(side ? side.free : spans.filter((s) => s.w >= min && s.w <= max), b)
      if (side) beside.set(i, side.t)
      return
    }
    if (sides.length && rng() < 0.6) {
      const side = one(sides)
      const big = Math.max(...side.free.map((c) => c.w))
      at[i] = one(side.free.filter((c) => c.w >= big * 0.6))
      beside.set(i, side.t)
      return
    }
    /* on its own line it shares an edge with the words, or runs the whole width */
    const by = at[i - 1] && pieces[i - 1]?.text ? at[i - 1]! : pieces[i + 1]?.text ? at[i + 1]! : column
    const wide = spans.filter((s) => s.w >= Math.min(max, Math.max(min, 18 * scale)) && s.w <= max)
    const fits = wide.filter((s) => tall(i, s) <= TALLEST * scale)
    const lined = fits.filter((s) => s.x === by.x || s.x + s.w === by.x + by.w || s.w === W)
    at[i] = p.items[0].edgeToEdge === true ? {x: 0, w: W} : lined.length ? one(lined) : fits.length ? one(fits) : wide.reduce((a, s) => (tall(i, s) < tall(i, a) ? s : a))
  })

  /* down the page, a line at a time: words with what is beside them, or one piece */
  const used = new Set(was.flatMap((b) => (b ? [b.id!] : [])))
  let n = 0
  const id = (i: number) => { if (was[i]) return was[i]!.id!; do n++; while (used.has(`p${n}`)); return `p${n}` }
  const boxes: Box[] = []
  const pins: Record<string, string> = {}
  const few = pieces.reduce((t, p) => t + p.items.length, 0) <= 200 // a layout holds 200 pins (spec.ts); past that a box is pinned by its first paragraph
  let y = lat.headerUnits
  const put = (i: number, top: number): number => {
    const s = at[i]!
    const b = was[i]
    const h = !pieces[i].text && b && keeps[i] && same ? b.h : tall(i, s) // a height set by hand stays
    const box: Box = {kind: pieces[i].text ? 'text' : 'image', x: s.x, y: top, w: s.w, h, layer: 0, cols: 1, id: id(i), from: 'post'}
    boxes.push(box)
    for (const item of few ? pieces[i].items : pieces[i].items.slice(0, 1)) if (typeof item._key === 'string') pins[item._key] = box.id!
    return h
  }
  pieces.forEach((p, i) => {
    if (beside.has(i)) return
    const line = p.text ? [i, ...[i - 1, i + 1].filter((k) => beside.get(k) === i)] : [i]
    y += Math.max(...line.map((k) => put(k, y))) + GAP
  })
  const texts = pieces.filter((p) => p.text).length
  const layout: Layout = {
    v: 1, latticeId: lat.id, ...(lat.def ? {latticeDef: lat.def} : {}), amount: 'some', seed, loose: 0, headerUnits: lat.headerUnits, heightUnits: y,
    inventory: {head: 0, text: texts, image: pieces.length - texts, video: 0, sketches: 0}, boxes, unplaced: {}, ...(boxes.length ? {pins} : {}),
  }
  assertNoAssetRefs(layout)
  return layout
}
