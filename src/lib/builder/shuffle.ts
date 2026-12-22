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
import {LATTICES} from '../layout/lattices'
import {assertNoAssetRefs} from '../layout/spec'
import {moveItemToNewRow} from './edit'
import {GROW, needUnits, rowsToLayout, unitPxAt} from './toLayout'
import {pageRows} from './rows'
import {REFERENCE} from '../measure'
import {hasLoose, isLooseId} from './place'
import type {Box, Layout, Measure} from '../layout/types'

export type Pick = {rowKey: string; itemKey?: string}

const GAP_UNITS = 2
/* The narrowest space a loose piece is put in: about 180px at the reference window. */
const MIN_UNITS = 8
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
    else if (changed.has(s._key) && isLooseId(e.id) && s._type !== 'mediaRowSection') box = {...e} // words typed in, a button renamed: its box keeps its size, and the page grows if the words need it
    else if (changed.has(s._key)) box = {...f, x: isLooseId(e.id) ? Math.max(0, Math.min(e.x, W - f.w)) : f.x, y: e.y} // a row keeps its place in the page (centred, or on its columns); a loose piece keeps where it was put
    else box = {...e}
    boxes.push(box)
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
        for (const st of lat.starts) {
          for (const en of lat.ends) {
            const w = en - st
            if (st < lo || en > hi || w < MIN_UNITS) continue
            if (busy.some((o) => st < o.x + o.w + GAP_UNITS && o.x - GAP_UNITS < en)) continue
            out.push({x: st, w, row: r})
          }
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

/** The box each section has in a saved layout, by key. */
export function boxOf(layout: Layout, key: string): Box | undefined {
  const id = layout.pins?.[key]
  return id === undefined ? undefined : layout.boxes.find((b) => b.id === id)
}

/**
 * The layout after the sections changed (a row placed, removed, resized, moved in the list): every section keeps its box,
 * a row whose shape changed takes its new size where it stood, a new one goes below everything. Null when no piece is
 * loose any more: the page is rows only again and keeps no layout.
 */
export function reconcile(before: any[], after: any[], layout: Layout, latticeId: string): Layout | null {
  const changed = new Set<string>()
  for (const s of after) {
    const b = before.find((x) => x?._key === s._key)
    if (b && JSON.stringify(b) !== JSON.stringify(s)) changed.add(s._key)
  }
  const next = boxesFor(after, layout, latticeId, changed)
  return hasLoose(next) ? next : null
}
