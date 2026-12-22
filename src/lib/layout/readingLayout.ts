import {LAYOUT_PX, hasWords, inReadingOrder, textRows} from './postFlow'
import {layerEdges} from './lattices'
import {mulberry32} from './rng'
import {assertNoAssetRefs} from './spec'
import {parseEmbed} from '../embed'
import {itemAspect, pageRows} from '../builder/rows'
import {REFERENCE} from '../measure'
import type {Box, Lattice, Layout} from './types'

/*
  A POST IN READING ORDER (Chris, 2026-12-22: the dealer put text out of order, two texts side by side, and rows of
  pictures in ribbons). Pure. The words run down the page in one column, never two side by side. A picture stays with
  its words: beside the paragraph before it (on the right) or after it (on the left), so left to right and top to
  bottom is always the order it was written in, or on a line of its own between them. Pictures and rows keep their
  own shapes. Chance picks only among the places that suit the piece (natureOf): a slim player is a line of the words'
  own column; a wide picture, a video or a row of pictures gets a line at least as wide as the words; an upright picture
  goes beside them; a small file is never blown up. The words' column leaves room for what goes beside it.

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

/** What a piece that is not words asks for. `beside`: how likely it goes beside the words; `most`: the widest it may be, px. */
function natureOf(item: any): {bar: boolean; wide: boolean; many: boolean; beside: number; most: number} {
  const plain = {bar: false, wide: true, many: false, beside: 0, most: Infinity}
  if (item._type === 'embed') {
    const made = playerWidth(item.code)
    return (parseEmbed(item.code)?.height ?? 152) <= 180 ? {...plain, bar: true} : {...plain, wide: false, beside: 0.8, most: made ?? 500}
  }
  const items: any[] = item._type === 'image' ? [item] : item._type === 'mediaRowSection' && item.edgeToEdge !== true ? item.items ?? [] : []
  if (items.length !== 1) return {...plain, many: items.length > 1}
  const ref = String((item._type === 'image' ? item : items[0].image)?.asset?._ref ?? '')
  const size = /-(\d+)x(\d+)-[a-z0-9]+$/.exec(ref)
  const shape = item._type === 'image' ? (size ? Number(size[1]) / Number(size[2]) : 4 / 3) : itemAspect(items[0]) ?? 1
  return {...plain, wide: shape >= 1.3, beside: shape >= 1.3 ? 0.25 : shape < 0.9 ? 0.85 : 0.6, most: size ? Number(size[1]) : Infinity}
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
  const readable = spans.filter((s) => s.w >= 26 * scale && s.w <= 34 * scale) // the site ends a line at 62 characters, about 33 units: a wider column would only be air
  const columns = readable.length ? readable : [spans.reduce((a, b) => (Math.abs(b.w - 30 * scale) < Math.abs(a.w - 30 * scale) ? b : a))]
  /* the words leave room beside them, on the side it goes, for what most suits being there */
  const nature = pieces.map((p) => (p.text ? null : natureOf(p.items[0])))
  const asks = nature.flatMap((t, i) => (t && t.beside >= 0.6 && (pieces[i - 1]?.text || pieces[i + 1]?.text) ? [i] : []))
  const ROOM = 18 * scale
  const roomy = columns.filter((c) => asks.some((i) => (!!pieces[i - 1]?.text && W - c.x - c.w > ROOM) || (!!pieces[i + 1]?.text && c.x > ROOM)))
  /* with nothing to go beside them they are not pushed to the right of an empty page */
  const calm = columns.filter((c) => c.x <= W - c.x - c.w + 2)
  const column = one(asks.length && roomy.length ? roomy : calm.length ? calm : columns)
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
    const {bar, wide, many, beside: likely, most} = nature[i]!
    const max = Math.max(min + 2, Math.min(W, most / unit + (p.items[0]._type === 'embed' ? 4 : 0)))
    const by = pieces[i + 1]?.text ? at[i + 1]! : pieces[i - 1]?.text ? at[i - 1]! : column
    const sides = [i - 1, i + 1].filter((t) => !bar && pieces[t]?.text).map((t) => {
      const s = at[t]!
      const free = spans.filter((c) => c.w >= min && c.w <= max && apart(c, s) && (t < i ? c.x > s.x : c.x < s.x))
      return {t, free: free.filter((c) => tall(i, c) <= tall(t, s) + 8 * scale)} // it may run a little past its words, never far
    }).filter((s) => s.free.length)
    const b = was[i]
    if (b && keeps[i]) {
      const side = words.has(b.y) ? sides.find((s) => (s.t < i) === (b.x > at[s.t]!.x)) : undefined
      if (same) {
        at[i] = {x: b.x, w: b.w}
        if (side && apart(b, at[side.t]!)) beside.set(i, side.t)
        return
      }
      if (bar) { at[i] = {...by}; return }
      at[i] = nearest(side ? side.free : spans.filter((s) => s.w >= min && s.w <= max), b)
      if (side) beside.set(i, side.t)
      return
    }
    if (bar) { at[i] = {...by}; return }
    if (sides.length && rng() < likely) {
      const side = one(sides)
      const big = Math.max(...side.free.map((c) => c.w))
      at[i] = one(side.free.filter((c) => c.w >= big * 0.6))
      beside.set(i, side.t)
      return
    }
    if (p.items[0].edgeToEdge === true) { at[i] = {x: 0, w: W}; return }
    /* a line of its own. No wider than the words, it starts where they start; wider, it shares either edge or runs the
       whole width. What is wide or many is at least as wide as the words; what is upright is no wider than them. */
    const least = Math.min(max, many ? Math.max(by.w, 40 * scale) : wide ? by.w : Math.max(min, ROOM))
    const room = spans.filter((s) => s.w >= Math.min(least, max - 2) && s.w <= (wide ? max : Math.min(max, by.w)))
    const pool = room.length ? room : spans.filter((s) => s.w >= min)
    const fits = pool.filter((s) => tall(i, s) <= TALLEST * scale)
    const lined = fits.filter((s) => s.x === by.x || (s.w > by.w && (s.x + s.w === by.x + by.w || s.w === W)))
    at[i] = lined.length ? one(lined) : fits.length ? one(fits) : pool.reduce((a, s) => (tall(i, s) < tall(i, a) ? s : a))
  })

  /* down the page, a line at a time: words with what is beside them, or one piece */
  const used = new Set(was.flatMap((b) => (b ? [b.id!] : [])))
  let n = 0
  const given = new Set<string>() // words cut in two by a picture were one box: the first part keeps its name
  const id = (i: number) => { const old = was[i]?.id; if (old && !given.has(old)) { given.add(old); return old } do n++; while (used.has(`p${n}`)); return `p${n}` }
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
