/*
  SHUFFLE (Pages builder, part 2). Pure; only Studio uses it.

  `shufflePicked` takes the pieces Chris picked out of their rows and deals them loose on the grid: the dealer
  (`dealForPost`, unchanged) is given every box that is not picked as held (`fixed`) and deals the picked ones around
  them. A picture picked out of a row that holds more than one is first split into a media row of its own, right
  after its old row (edit.ts), and that row is what is dealt. A page with no layout starts from `rowsToLayout`.

  Edge to edge rows are breaks: they are held whatever is picked, and the dealer puts nothing beside or across them
  (a held full-width box lifts every column's floor past it). Each dealt box is pinned to its section by key, so the site
  (LayoutPost, through SectionsOrLayout) puts the right piece in it.
*/
import {dealForPost} from '../layout/dealForPost'
import {LATTICES} from '../layout/lattices'
import {assertNoAssetRefs} from '../layout/spec'
import {moveItemToNewRow} from './edit'
import {rowsToLayout, unitPxAt} from './toLayout'
import {pageRows} from './rows'
import {REFERENCE} from '../measure'
import {hasLoose, isLooseId} from './place'
import type {Box, Layout, Measure} from '../layout/types'

export type Pick = {rowKey: string; itemKey?: string}

const indexOf = (sections: any[], key: string): number => sections.findIndex((s) => s?._key === key)

/** The page's saved layout if Pages wrote it (a box for each section), else null. */
export function pagesLayout(spec: unknown, parse: (s: unknown) => Layout | null): Layout | null {
  const l = parse(spec)
  return l && l.boxes.length > 0 && l.boxes.every((b) => b.from === 'pages') ? l : null
}

/** A section's pieces that make it a break: an Edge to edge row. */
export const isBreak = (sec: any): boolean => sec?._type === 'mediaRowSection' && sec.edgeToEdge === true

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
  const textKeys = dealKeys.filter((k) => secOf(k)._type === 'textSection')
  const picKeys = dealKeys.filter((k) => !textKeys.includes(k))
  const cand = dealForPost({
    body: secs, lattice: lat, measure, baseSeed: seed, count: 1, tries: 1, fixed: held, headerFloor: base.headerUnits,
    inventory: {head: 0, text: textKeys.length, image: held.length + picKeys.length, video: 0, sketches: 0}, amount: 'some', loose: 0,
  })[0]
  const dealt = cand.layout.boxes.slice(held.length)
  const wantText = dealt.filter((b) => b.kind === 'text')
  const wantImage = dealt.filter((b) => b.kind !== 'text')
  const boxes: Box[] = [...held]
  const pins: Record<string, string> = {}
  held.forEach((b) => { pins[idToKey.get(b.id!)!] = b.id! })
  const used = new Set(boxes.map((b) => b.id))
  let n = 0
  const nextId = () => { let id: string; do id = `l${++n}`; while (used.has(id)); used.add(id); return id }
  let bottom = Math.max(cand.layout.heightUnits, ...held.map((b) => b.y + b.h))
  const place = (key: string, box: Box | undefined) => {
    const fallback = base.boxes.find((b) => b.id === base.pins![key])!
    const b: Box = box
      ? {...box, kind: 'image', from: 'pages', id: nextId()}
      : (() => { const y = bottom + 2; bottom = y + fallback.h; return {...fallback, x: 0, w: lat.widthUnits, y, id: nextId()} })()
    delete (b as any).caption
    boxes.push(b)
    pins[key] = b.id!
  }
  textKeys.forEach((k, i) => place(k, wantText[i]))
  picKeys.forEach((k, i) => place(k, wantImage[i]))
  /* A dealt box is as tall as its piece is when drawn in it (the site draws a row at the media row rules inside the box,
     so the box's own shape does not decide): then push each down clear of anything it now overlaps. */
  const unit = unitPxAt(lat.widthUnits)
  const dealtBoxes = boxes.filter((b) => !held.includes(b)).sort((a, b) => a.y - b.y || a.x - b.x)
  for (const b of dealtBoxes) {
    const key = Object.keys(pins).find((k) => pins[k] === b.id)!
    const drawn = pageRows([secOf(key)], REFERENCE.width, REFERENCE, () => Math.floor(b.w * unit))[0]
    if (drawn) b.h = Math.max(2, Math.ceil(drawn.h / unit))
  }
  const clash = (a: Box, o: Box) => a.x < o.x + o.w && o.x < a.x + a.w && a.y < o.y + o.h && o.y < a.y + a.h
  for (const b of dealtBoxes) {
    for (let n = 0; n < 200; n++) {
      const hit = boxes.filter((o) => o !== b && clash(b, o) && (held.includes(o) || dealtBoxes.indexOf(o) < dealtBoxes.indexOf(b)))
      if (!hit.length) break
      b.y = Math.max(...hit.map((o) => o.y + o.h)) + 2
    }
    bottom = Math.max(bottom, b.y + b.h)
  }
  const out: Layout = {
    ...base, seed, boxes, pins, loose: 0,
    heightUnits: Math.max(bottom, cand.layout.heightUnits),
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
