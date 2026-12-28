/*
  SHUFFLE (Pages builder, part 2). Pure; only Studio uses it.

  `shufflePicked` takes the pieces Chris picked out of their rows and puts them loose beside the rows that stay, as
  R4-02 shows: the rows close up where a picked piece left, then each picked piece goes, by the seed, into the free
  grid columns beside a narrow row (a piece taller than that row pushes the rows below down). With no free space a
  piece stays where it stood. A picture picked out of a row that holds more than one is first split into a media row
  of its own, right after its old row (edit.ts), and that row is what is placed. A page with no layout starts from
  `rowsToLayout`. The dealer is not used here: it fills columns from their floors down, so it could only deal below the
  rows.

  Edge to edge and Full width rows are breaks: they are held whatever is picked, and nothing goes beside or across them. Each placed
  box is pinned to its section by key, so the site (LayoutPost, through SectionsOrLayout) puts the right piece in it.
*/
import {mulberry32} from '../layout/rng'
import {LATTICES, marginOf, spansOf} from '../layout/lattices'
import {assertNoAssetRefs} from '../layout/spec'
import {MAX_ITEMS, moveItemToNewRow} from './edit'
import {GROW, gridSpan, needUnits, rowsToLayout, unitPxAt} from './toLayout'
import {isLine} from '../blocks'
import {pageRows} from './rows'
import {REFERENCE} from '../measure'
import {hasLoose, isLooseId} from './place'
import {putAbove} from './loose'
import type {Box, Layout, Measure} from '../layout/types'

export type Pick = {rowKey: string; itemKey?: string}

const GAP_UNITS = 2
/* The narrowest space a loose piece is put in: about 180px at the reference window. */
const MIN_UNITS = 8
/* about a screen tall, in units */
const SCREEN_UNITS = 40
/* the contact form is no use narrower than this (px at the reference window) */
const FORM_MIN_PX = 360

const indexOf = (sections: any[], key: string): number => sections.findIndex((s) => s?._key === key)

/** The page's saved layout if Pages wrote it (a box for each section), else null. */
export function pagesLayout(spec: unknown, parse: (s: unknown) => Layout | null): Layout | null {
  const l = parse(spec)
  return l && l.boxes.length > 0 && l.boxes.every((b) => b.from === 'pages') ? l : null
}

/** A section's pieces that make it a break: an Edge to edge row, or one at Full width. */
export const isBreak = (sec: any): boolean => sec?._type === 'mediaRowSection' && (sec.edgeToEdge === true || sec.wide === true)

/**
 * The box of every section, in order: the saved layout's where it has one (a row that changed shape takes its new size
 * where it stood), the rows' own where it has none.
 */
export function boxesFor(sections: any[], layout: Layout | null, latticeId: string, changed: Set<string> = new Set()): Layout {
  const fresh = rowsToLayout(sections, latticeId)
  if (!layout) return fresh
  const W = LATTICES[latticeId]?.widthUnits ?? 58
  const boxes: Box[] = []
  const pins: Record<string, string> = {}
  const idOf = (k: string) => layout.pins?.[k]
  let bottom = Math.max(0, ...layout.boxes.map((b) => b.y + b.h))
  sections.forEach((s, i) => {
    const f = fresh.boxes[i]
    const e = layout.boxes.find((b) => b.id !== undefined && b.id === idOf(s._key))
    let box: Box
    if (!e) { box = {...f, y: bottom + 2}; bottom = box.y + box.h } // a new section goes below everything
    else if (changed.has(s._key) && (isLooseId(e.id) || e.exact) && s._type !== 'mediaRowSection') box = {...e} // words typed in, a button renamed: its box keeps its size, and the page grows if the words need it
    else if (changed.has(s._key)) box = {...f, ...(e.exact && {exact: true}), x: isLooseId(e.id) || e.exact ? Math.max(0, Math.min(e.x, W - f.w)) : f.x, y: e.y} // a row keeps its place in the page (centred, or on its columns); a loose piece keeps where it was put
    else box = {...e}
    boxes.push(box)
  })
  /* a row that grew over a loose piece beside it would hide it: the piece steps down under the row, and what is below makes room */
  sections.forEach((sec, i) => {
    const row = boxes[i]
    const was = layout.boxes.find((b) => b.id !== undefined && b.id === idOf(sec._key))
    if (!was || !changed.has(sec._key) || isLooseId(was.id) || (row.x >= was.x && row.x + row.w <= was.x + was.w)) return
    const end = row.y + row.h
    const hidden = boxes.filter((b) => b !== row && isLooseId(b.id) && b.x < row.x + row.w && row.x < b.x + b.w && b.y < end && row.y < b.y + b.h)
    if (!hidden.length) return
    const top = Math.min(...hidden.map((b) => b.y))
    const low = Math.max(...hidden.map((b) => b.y + b.h))
    const under = boxes.filter((b) => b !== row && !hidden.includes(b) && b.y >= end)
    const next = Math.min(...under.map((b) => b.y))
    const room = end + GAP_UNITS + (low - top) + GAP_UNITS
    if (next < room) for (const b of under) b.y += room - next
    for (const b of hidden) b.y += end + GAP_UNITS - top
  })
  /* ids: keep a box's own, give new boxes the next free one */
  const used = new Set(boxes.flatMap((b, i) => (layout.boxes.some((x) => x.id === b.id) && b.id === idOf(sections[i]._key) ? [b.id!] : [])))
  let n = 0
  boxes.forEach((b, i) => {
    let id = b.id && used.has(b.id) && b.id === idOf(sections[i]._key) ? b.id : ''
    if (!id) { do id = `r${++n}`; while (used.has(id)); used.add(id) }
    b.id = id
    pins[sections[i]._key] = id
  })
  return {...layout, boxes, pins, inventory: {...layout.inventory, image: boxes.length}}
}

export interface ShuffleResult {sections: any[]; layout: Layout; picked: Pick[]; dealt: string[]}

/** The rows the pick holds, after splitting pictures out of rows that hold more than one: the new sections, the keys dealt, and which rows changed. */
function split(sections: any[], picked: Pick[]): {sections: any[]; keys: string[]; changed: Set<string>; picks: Pick[]} {
  let list = sections
  const keys: string[] = []
  const changed = new Set<string>()
  const picks: Pick[] = []
  for (const p of picked) {
    const i = indexOf(list, p.rowKey)
    if (i < 0) continue
    const sec = list[i]
    if (p.itemKey && sec._type === 'mediaRowSection' && (sec.items ?? []).length > 1) {
      const next = moveItemToNewRow(list, p.rowKey, p.itemKey, i + 1)
      if (next === list) continue
      const row = next[i + 1]
      list = next
      changed.add(p.rowKey)
      keys.push(row._key)
      picks.push({rowKey: row._key, itemKey: p.itemKey})
    } else {
      keys.push(p.rowKey)
      picks.push(p)
    }
  }
  return {sections: list, keys: [...new Set(keys)], changed, picks}
}

export function shufflePicked(
  sections: any[], layout: Layout | null, picked: Pick[], latticeId: string, seed: number, measure: Measure,
): ShuffleResult {
  const lat = LATTICES[latticeId] ?? LATTICES.six
  const s = split(sections, picked)
  const secs = s.sections
  const secOf = (k: string) => secs.find((x: any) => x._key === k)
  const dealKeys = s.keys.filter((k) => secOf(k) && !isBreak(secOf(k)))
  const base = boxesFor(secs, layout, latticeId, s.changed)
  const idToKey = new Map(Object.entries(base.pins ?? {}).map(([k, id]) => [id, k]))
  const dealSet = new Set(dealKeys)
  const held = base.boxes.filter((b) => !dealSet.has(idToKey.get(b.id!)!))
  if (!dealKeys.length) return {sections: secs, layout: base, picked: s.picks, dealt: []}
  /* Beside the rows, not under them. The dealer fills each column from its floor down, so with the rows held it could
     only deal below the lowest one (under an Edge to edge row, at the end of the page). Shuffle places the picked pieces
     itself instead, in the free columns beside narrow rows; the dealer is not changed. */
  const W = lat.widthUnits
  const unit = unitPxAt(W)
  const rand = mulberry32(seed >>> 0)
  const boxes: Box[] = held.map((b) => ({...b}))
  const pins: Record<string, string> = {}
  boxes.forEach((b) => { pins[idToKey.get(b.id!)!] = b.id! })
  const keyOf = (b: Box) => Object.keys(pins).find((k) => pins[k] === b.id)
  const used = new Set(boxes.map((b) => b.id))
  let n = 0
  const nextId = () => { let id: string; do id = `l${++n}`; while (used.has(id)); used.add(id); return id }
  const overlapsY = (b: Box, y0: number, y1: number) => b.y < y1 && y0 < b.y + b.h
  /* everything from y down moves by dy */
  const shift = (y: number, dy: number) => { for (const b of boxes) if (b.y >= y) b.y += dy }

  /* 1. Close up: a picked row leaves its band; the rows below move up, unless something else sits in that band. */
  const gone = dealKeys
    .map((k) => base.boxes.find((b) => b.id === base.pins![k]))
    .filter((b): b is Box => !!b && !isLooseId(b.id))
    .sort((a, b) => b.y - a.y)
  for (const b of gone) {
    if (!boxes.some((o) => overlapsY(o, b.y, b.y + b.h + GAP_UNITS))) shift(b.y + b.h, -(b.h + GAP_UNITS))
  }
  /* A picked loose piece that hung below its row had pushed the rows under it down: they come back up. */
  const hung = dealKeys
    .map((k) => base.boxes.find((b) => b.id === base.pins![k]))
    .filter((b): b is Box => !!b && isLooseId(b.id))
    .sort((a, b) => b.y + b.h - a.y - a.h)
  for (const b of hung) {
    const end = b.y + b.h
    const next = Math.min(...boxes.filter((o) => o.y >= end).map((o) => o.y))
    const above = Math.max(...boxes.filter((o) => o.y < end).map((o) => o.y + o.h))
    if (Number.isFinite(next) && Number.isFinite(above) && next - end === GAP_UNITS && above < end) shift(next, above + GAP_UNITS - next)
  }

  /* 2. The free spaces: beside each picture row that is not Edge to edge and not loose, the columns left and right of it
     over its height, on the grid's column lines (or the space's own edges), clear of every other box over that height. */
  const columns = spansOf(lat)
  type Space = {x: number; w: number; row: Box}
  const spaces = (): Space[] => {
    const out: Space[] = []
    for (const r of boxes) {
      const sec = secOf(keyOf(r) ?? '')
      if (!sec || sec._type !== 'mediaRowSection' || isBreak(sec) || isLooseId(r.id)) continue
      const busy = boxes.filter((o) => o !== r && overlapsY(o, r.y, r.y + r.h))
      const sides: [number, number][] = [[0, r.x - GAP_UNITS], [r.x + r.w + GAP_UNITS, W]]
      for (const [lo, hi] of sides) {
        /* from column line to column line, always */
        for (const {x, w} of columns) {
          if (x < lo || x + w > hi || w < MIN_UNITS) continue
          if (busy.some((o) => x < o.x + o.w + GAP_UNITS && o.x - GAP_UNITS < x + w)) continue
          out.push({x, w, row: r})
        }
      }
    }
    return out
  }

  /* 3. Each picked piece goes in a space the seed picks, at its own shape for that width (as the site draws it in the
     box). A piece taller than the row beside it pushes the rows below down. With no space it stays where it stood. */
  const drawnH = (key: string, w: number) => {
    const drawn = pageRows([secOf(key)], REFERENCE.width, REFERENCE, () => Math.floor(w * unit))[0]
    return drawn ? Math.max(2, Math.ceil(drawn.h / unit)) : 2
  }
  const order = [...dealKeys].sort((a, b) => indexOf(secs, a) - indexOf(secs, b))
  for (const key of order) {
    /* only spaces it can fill: a tall picture in a wide space would stop short of its sides */
    const need = needUnits(secOf(key), unit) ?? Infinity
    const least = secOf(key)._type === 'contactFormSection' ? FORM_MIN_PX / unit : 0
    const all = spaces().filter((q) => q.w >= least && q.w <= Math.max(need * GROW, MIN_UNITS))
    const pick = all.length ? all[Math.floor(rand() * all.length)] : null
    let b: Box
    if (pick) {
      const h = drawnH(key, pick.w)
      b = {kind: 'image', x: pick.x, y: pick.row.y, w: pick.w, h, layer: 0, cols: lat.layers[0]?.count ?? 1, from: 'pages', id: nextId()}
      const under = Math.min(...boxes.filter((o) => o.y >= pick.row.y + pick.row.h).map((o) => o.y)) // only as far as it needs: there may be room already
      if (Number.isFinite(under)) shift(under, Math.max(0, pick.row.y + h + GAP_UNITS - under))
    } else {
      /* where it stood: just above the next section, in page order, that still has a row of its own */
      const stood = base.boxes.find((x) => x.id === base.pins![key])!
      const onLines = lat.starts.includes(stood.x) && lat.ends.includes(stood.x + stood.w)
      const old = onLines ? stood : {...stood, ...(({x, w}) => ({x, w}))(rowsToLayout([secOf(key)], latticeId).boxes[0])}
      const next = secs.slice(indexOf(secs, key) + 1).map((x: any) => boxes.find((o) => o.id === pins[x._key] && !isLooseId(o.id))).find(Boolean)
      const y = next ? next.y : Math.max(base.headerUnits, ...boxes.map((x) => x.y + x.h + GAP_UNITS))
      const h = drawnH(key, old.w)
      if (next) shift(y, h + GAP_UNITS)
      b = {...old, y, h, from: 'pages', id: nextId()}
    }
    delete (b as any).caption
    boxes.push(b)
    pins[key] = b.id!
  }
  const bottom = Math.max(0, ...boxes.map((b) => b.y + b.h))
  const out: Layout = {
    ...base, seed, boxes, pins, loose: 0,
    heightUnits: bottom + 2,
    inventory: {head: 0, text: 0, image: boxes.length, video: 0, sketches: 0}, unplaced: {},
  }
  assertNoAssetRefs(out)
  return {sections: secs, layout: out, picked: s.picks, dealt: dealKeys}
}

/**
 * Shuffle with nothing picked: the whole page laid out afresh. The pieces keep the order they were made in, left to
 * right and top to bottom, and rows of pictures stay together (nothing is taken out of the sections). A picture and the
 * words next to it, or two single pictures, go side by side or each on a line of its own; the seed picks among the
 * widths that suit the piece (`needUnits`). Words with no picture beside them keep one column down the whole page.
 * Each grid has its own way, so a page is told apart without its lines: Gerstner's many sizes at the tops of squares (below),
 * Six's even lines (`even`), Times's front page (`front`), and Tufte's margin.
 * On Tufte words keep the wide column, and a picture, or words short enough to be its note, stands in the margin beside them.
 */
export function shufflePage(sections: any[], latticeId: string, seed: number): ShuffleResult {
  type Span = {x: number; w: number}
  type Part = {kind: 'words' | 'picture' | 'row' | 'full'; keys: string[]; need: number}
  const lat = LATTICES[latticeId] ?? LATTICES.six
  const W = lat.widthUnits
  const unit = unitPxAt(W)
  const rand = mulberry32(seed >>> 0)
  const one = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)]
  const spans = spansOf(lat)
  const base = rowsToLayout(sections, latticeId)
  const secs = sections.filter((s: any) => base.pins?.[s?._key])
  const tall = (key: string, w: number) => { const r = pageRows([secs.find((s: any) => s._key === key)], REFERENCE.width, REFERENCE, () => Math.floor(w * unit))[0]; return r ? Math.max(2, Math.ceil(r.h / unit)) : 2 }

  /* the page in parts: words with the buttons and players under them, a single picture, a row of them, and what takes the whole width */
  const parts: Part[] = []
  for (const s of secs) {
    const need = needUnits(s, unit)
    const under = isLine(s._type) && s._type !== 'contactFormSection'
    const last = parts[parts.length - 1]
    if (under && last?.kind === 'words') { last.keys.push(s._key); continue }
    const kind = need === null || isBreak(s) || s._type === 'contactFormSection' ? 'full' : s._type === 'mediaRowSection' ? ((s.items ?? []).length > 1 ? 'row' : 'picture') : 'words'
    parts.push({kind, keys: [s._key], need: need ?? W})
  }
  const fit = (p: Part, least: number): Span[] => {
    const list = spans.filter((s) => s.w >= Math.max(MIN_UNITS, Math.min(W, p.need) * least) && s.w <= p.need * GROW)
    return list.length ? list : [gridSpan(lat, p.need)]
  }
  const heightOf = (p: Part, w: number) => p.keys.reduce((t, k) => t + tall(k, w), 0) + GAP_UNITS * (p.keys.length - 1)
  const margin = marginOf(lat)
  /* a picture `suits` a width when it stays about a screen tall there and its file is not blown up. Tufte: the wide column or the whole page */
  const main = (p: Part): Span[] => (margin ? [margin.words, {x: 0, w: W}] : []).filter((s) => (p.kind === 'words' ? s.w < W : suits(p, s.w)))
  const suits = (p: Part, w: number): boolean => {
    const items: any[] = secs.find((x: any) => x._key === p.keys[0])?.items ?? []
    const file = Math.min(...items.map((it) => Number(/-(\d+)x\d+-[a-z0-9]+$/.exec(it?.image?.asset?._ref ?? '')?.[1] ?? Infinity)))
    return heightOf(p, w) <= SCREEN_UNITS && (w * unit) / Math.max(1, items.length) <= file * GROW
  }
  const shots = (p: Part): number => secs.find((x: any) => x._key === p.keys[0])?.items?.length ?? 0
  const reading = (p: Part) => { if (margin) return [margin.words]; if (lat.id === 'six') return [{x: 0, w: 28}, {x: 10, w: 38}]; const all = fit(p, 0.7), side = all.filter((s) => s.x === 0 || s.x + s.w === W || s.x === W - s.x - s.w); return side.length ? side : all }
  const words = parts.find((p) => p.kind === 'words')
  const column = words ? one(reading(words)) : null

  const boxes: Box[] = []
  const pins: Record<string, string> = {}
  let y = base.headerUnits
  const put = (p: Part, s: Span, top = y): number => {
    let at = top
    for (const key of p.keys) {
      const h = tall(key, s.w)
      const id = `${p.kind === 'full' || p.kind === 'row' ? 'r' : 'l'}${boxes.length + 1}`
      boxes.push({kind: 'image', x: s.x, y: at, w: s.w, h, layer: 0, cols: 1, from: 'pages', id})
      pins[key] = id
      at += h + GAP_UNITS
    }
    return at - top
  }
  const own = lat.id === 'six' ? even : lat.id === 'times' ? front : null
  /*
    Six is even: a line of it always fills the page, in halves, thirds, or two thirds and one; a piece on its own is in the
    middle or the whole width. Returns how many parts it placed.
  */
  function even(i: number): number {
    const [p, q, r] = parts.slice(i, i + 3)
    const small = (t?: Part) => t?.kind === 'picture' || t?.kind === 'words'
    const ways: Span[][] = []
    const lines: number[][] = small(p) && small(q) ? [[28, 28], [38, 18], [18, 38], ...(small(r) ? [[18, 18, 18], [18, 18, 18]] : [])] : []
    for (const ws of lines) {
      const ps = parts.slice(i, i + ws.length)
      const hs = ps.map((t, k) => heightOf(t, ws[k]))
      if (ps.filter((t) => t.kind === 'words').length > 1 || ps.some((t, k) => t.kind === 'picture' ? !suits(t, ws[k]) : ws[k] > 28)) continue
      if (Math.max(...hs) - Math.min(...hs) > (ps.some((t) => t.kind === 'words') ? 18 : 12)) continue
      let x = 0
      ways.push(ws.map((w) => { const at = {x, w}; x += w + GAP_UNITS; return at }))
    }
    if (ways.length && rand() < 0.85) { const way = one(ways); y += Math.max(...way.map((at, k) => put(parts[i + k], at))); return way.length }
    const middle = [{x: 0, w: W}, {x: 10, w: 38}].filter((at) => suits(p, at.w))
    y += put(p, p.kind === 'words' ? column! : one(middle.length ? middle : [p.kind === 'row' ? {x: 0, w: W} : {x: 20, w: 18}]))
    return 1
  }
  /*
    Times is a front page: a lead takes the wide right side, and what stands around it in the page is stacked small in the
    column on its left, level with its top and no longer than it. With nothing to stack, a lead runs right across.
  */
  function front(i: number): number {
    const [col, brief, lead] = [{x: 0, w: lat.ends.filter((e) => e < 20).at(-1)!}, {x: lat.starts[1], w: lat.ends[1] - lat.starts[1]}, {x: 20, w: 38}]
    const ways: {n: number; k: number; side: Span}[] = []
    for (let n = 2; n <= 4 && i + n <= parts.length && parts[i + n - 1].kind !== 'full'; n++) for (let k = 0; k < n; k++) for (const side of [col, brief]) {
      const group = parts.slice(i, i + n), rest = group.filter((_, j) => j !== k)
      if (group[k].kind === 'words' || !suits(group[k], lead.w) || rest.some((t) => (t.kind === 'words' ? side !== col : shots(t) > (side === col ? 2 : 1)))) continue // words need the wider one
      const tallest = heightOf(group[k], lead.w), stack = rest.reduce((t, x) => t + heightOf(x, side.w) + GAP_UNITS, -GAP_UNITS)
      if (stack <= tallest + 3 && stack >= tallest * (rest.every((t) => t.kind === 'words') ? 0 : 0.5)) ways.push({n, k, side})
    }
    const across = parts[i].kind !== 'words' && suits(parts[i], W)
    if (ways.length && !(across && rand() < 0.3)) {
      const {n, k, side} = one(ways)
      let at = y, end = y
      parts.slice(i, i + n).forEach((t, j) => { if (j === k) end = Math.max(end, y + put(t, lead)); else at += put(t, side, at) })
      y = Math.max(at, end)
      return n
    }
    const p = parts[i]
    y += put(p, p.kind === 'words' ? lead : across || p.kind === 'row' ? {x: 0, w: W} : suits(p, lead.w) ? lead : col)
    return 1
  }
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i], q = parts[i + 1]
    if (own && p.kind !== 'full') { i += own(i) - 1; continue }
    const pair = q && ((p.kind === 'picture' && q.kind !== 'full' && q.kind !== 'row') || (p.kind === 'words' && q.kind === 'picture'))
    /* on Tufte a picture too upright for the wide column always looks for something to stand beside */
    const likely = margin && [p, q].some((t) => t?.kind === 'picture' && !main(t).length) ? 1 : 0.7
    if (pair && rand() < likely) {
      /* left to right is the order they were made in; neither runs on alone for more than half a screen */
      const beside = margin ? [[margin.words, margin.side], [margin.side, margin.words]].filter(([a, b]) => {
        const [sideP, mainP] = a === margin.side ? [p, q] : [q, p]
        if (!main(mainP).some((s) => s.w < W)) return false
        return heightOf(sideP, margin.side.w) - heightOf(mainP, margin.words.w) <= (sideP.kind === 'words' ? 0 : 18)
      }) : null
      const both = beside ?? fit(p, 0.45).flatMap((a) => fit(q, 0.45).filter((b) => b.x >= a.x + a.w + GAP_UNITS).map((b) => [a, b]))
        .filter(([a, b]) => [[p, a], [q, b]].every(([t, s]) => (t as Part).kind !== 'words' || (s as Span).w >= (t as Part).need * 0.65))
        .filter(([a, b]) => Math.abs(heightOf(p, a.w) - heightOf(q, b.w)) <= 18)
      const full = both.filter(([a, b]) => a.w + b.w >= W * 0.72)
      if (both.length) {
        const [a, b] = one(full.length ? full : both)
        y += Math.max(put(p, a), put(q, b))
        i++
        continue
      }
    }
    if (p.kind === 'full') { const b = base.boxes.find((x) => x.id === base.pins![p.keys[0]])!; y += put(p, b) }
    else if (p.kind === 'words') y += put(p, column!)
    else if (p.kind === 'row') y += put(p, one(main(p).length ? main(p) : margin ? [{x: 0, w: W}] : fit(p, 0.7)))
    else {
      const all = main(p).length ? main(p) : margin ? [margin.side] : fit(p, 0.6), side = all.filter((s) => s.x === 0 || s.x + s.w === W || s.x === column?.x || s.x === W - s.x - s.w)
      y += put(p, one(side.length ? side : all))
    }
  }
  const layout: Layout = {...base, seed, boxes, pins, heightUnits: y + 2, inventory: {...base.inventory, image: boxes.length}}
  assertNoAssetRefs(layout)
  return {sections, layout, picked: [], dealt: secs.map((s: any) => s._key)}
}

/** shufflePage, but one not among the thumbnails yet if there is one, else any but the one on show; null when that is the only one. */
export function freshPage(sections: any[], latticeId: string, seed: number, seen: (Layout | null)[], now: Layout | null): ShuffleResult | null {
  const look = (l: Layout) => [l.latticeId, ...l.boxes.map((b) => [b.x, b.y, b.w])].join()
  const had = new Set(seen.flatMap((l) => (l ? [look(l)] : [])))
  let other: ShuffleResult | null = null
  for (let i = 0; i < 24; i++) {
    const r = shufflePage(sections, latticeId, seed + i * 7919)
    if (now && look(r.layout) === look(now)) continue
    if (!had.has(look(r.layout))) return r
    other ??= r
  }
  return other
}

/** The box each section has in a saved layout, by key. */
export function boxOf(layout: Layout, key: string): Box | undefined {
  const id = layout.pins?.[key]
  return id === undefined ? undefined : layout.boxes.find((b) => b.id === id)
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The others out of the way of the box `id`: each one it covers goes down to just under it, and so on down the page. */
export function makeRoom(boxes: Box[], id: string): Box[] {
  const me = boxes.find((b) => b.id === id)!
  const done = [me]
  const gap = me.exact ? 1 : GAP_UNITS // the same on the page: one that is not exact is drawn at half
  const at = new Map<Box, Box>([[me, me]])
  for (const b of boxes.filter((o) => o !== me).sort((p, q) => p.y - q.y)) {
    let c = b
    for (let hit = done.filter((o) => overlaps(c, o)); hit.length; hit = done.filter((o) => overlaps(c, o))) c = {...c, y: Math.max(...hit.map((o) => o.y + o.h)) + gap}
    done.push(c)
    at.set(b, c)
  }
  return boxes.map((b) => at.get(b)!)
}

/**
 * The layout after the sections changed (a row placed, removed, resized, moved in the list): every section keeps its box,
 * a row whose shape changed takes its new size where it stood (one a piece was taken out of keeps what is left at the size
 * it had, on the columns) and what it then covers makes room, a new one goes below everything. Null when no piece is
 * loose any more: the page is rows only again and keeps no layout.
 */
export function reconcile(before: any[], after: any[], layout: Layout, latticeId: string): Layout | null {
  const next = refit(before, after, layout, latticeId)
  return hasLoose(next) ? next : null
}

/** reconcile's layout, loose pieces or not. */
function refit(before: any[], after: any[], layout: Layout, latticeId: string): Layout {
  const changed = new Set<string>()
  for (const s of after) {
    const b = before.find((x) => x?._key === s._key)
    if (b && JSON.stringify(b) !== JSON.stringify(s)) changed.add(s._key)
  }
  const next = boxesFor(after, layout, latticeId, changed)
  const lat = LATTICES[latticeId]
  after.forEach((s, i) => {
    const was = boxOf(layout, s._key)
    if (!was || !changed.has(s._key)) return
    let box = next.boxes[i]
    const had = before.find((x) => x?._key === s._key)?.items?.length ?? 0
    const has = s.items?.length ?? 0
    if (lat && has && has < had && was.w < lat.widthUnits) {
      const wide = (was.w * has) / had
      const ends = lat.ends.filter((e) => e > was.x && e <= was.x + was.w)
      const end = ends.reduce((a, e) => (Math.abs(e - was.x - wide) < Math.abs(a - was.x - wide) ? e : a), ends[0] ?? was.x + was.w)
      const w = end - was.x
      box = {...box, x: was.x, w, h: Math.max(2, Math.round((box.h * w) / box.w))}
      next.boxes[i] = box
    }
    const grew = box.x < was.x || box.x + box.w > was.x + was.w || box.y + box.h > was.y + was.h
    if (grew && next.boxes.some((b) => b !== box && overlaps(b, box))) next.boxes = makeRoom(next.boxes, box.id!)
  })
  next.heightUnits = Math.max(next.heightUnits, ...next.boxes.map((b) => b.y + b.h + 2))
  return next
}

/**
 * A thumbnail taken later is its arrangement only: which pictures share a row, and where each box stands. The words,
 * pictures and row settings are today's, in today's order. A picture added since stays in its row (one with no room left
 * there stays where it is now); what was removed since does not come back; a new section goes above the one after it.
 */
export function redeal(shot: {sections: any[]; layout: Layout}, today: any[]): {sections: any[]; layout: Layout} {
  const isRow = (x: any) => x?._type === 'mediaRowSection'
  const then = new Map<string, {row: any; at: number}>() // each item of the thumbnail's rows: its row there, and its place in it
  for (const r of shot.sections) if (isRow(r)) (r.items ?? []).forEach((it: any, at: number) => then.set(it._key, {row: r, at}))
  /* who stays in today's row: what is new, what was in it then, and all of a row whose own heading would be left with nothing */
  const rows = new Map<string, {it: any; rank: number}[]>()
  const movers: {it: any; from: any}[] = []
  for (const r of today.filter(isRow)) {
    const headed = !!r.heading && !(r.items ?? []).some((it: any) => then.get(it._key)?.row._key === r._key)
    let rank = -1
    for (const it of r.items ?? []) {
      const was = then.get(it._key)
      rank = was ? was.at : rank + 0.001
      if (!was || headed || was.row._key === r._key) rows.set(r._key, [...(rows.get(r._key) ?? []), {it, rank}])
      else movers.push({it, from: r})
    }
  }
  for (const {it, from} of movers) {
    const was = then.get(it._key)!
    const to = (rows.get(was.row._key)?.length ?? 0) < MAX_ITEMS ? was.row._key : from._key
    rows.set(to, [...(rows.get(to) ?? []), {it, rank: was.at}])
  }
  const itemsOf = (key: string) => rows.get(key)!.sort((a, b) => a.rank - b.rank).map((x) => x.it)
  const here = new Set(today.map((x) => x._key))
  const sections = today.flatMap((r) => {
    if (!isRow(r) || !r.items?.length) return [r]
    const items = rows.has(r._key) ? itemsOf(r._key) : []
    const same = items.length === r.items.length && items.every((it, i) => it === r.items[i])
    /* a row of the thumbnail's that is gone today (two were made one since) comes back right after where its first picture is */
    const back = shot.sections.filter((o) => isRow(o) && !here.has(o._key) && rows.has(o._key) && r.items.includes(itemsOf(o._key)[0]))
    return [...(same ? [r] : items.length ? [{...r, items}] : []), ...back.map(({heading: _gone, items: _old, ...o}) => ({...o, items: itemsOf(o._key)}))]
  })
  /* a box keeps the thumbnail's size unless its row holds other pictures or is set another way; words typed change nothing */
  const shape = (x: any) => (isRow(x) ? JSON.stringify([x.items?.map((i: any) => i._key), x.edgeToEdge, x.wide, x.panel, x.rowLayout]) : x._type)
  const now = new Map(sections.map((x) => [x._key, x]))
  const boxed = (x: any) => shot.layout.pins?.[x._key] !== undefined
  const before = shot.sections.map((x) => (now.has(x._key) && shape(now.get(x._key)) === shape(x) ? now.get(x._key) : x))
  if (sections.length === shot.sections.length && sections.every((x) => boxed(x) && before.includes(x))) return {sections, layout: shot.layout}
  let layout = refit(before, sections, shot.layout, shot.layout.latticeId)
  sections.forEach((x, i) => {
    const under = !boxed(x) && sections.slice(i + 1).find(boxed)
    if (under) layout = putAbove(layout, x._key, under._key)
  })
  return {sections, layout}
}
