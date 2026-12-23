/*
  A page's pictures and text (sections[]) in the form the layout engine already reads for a post (postFlow.ts): a list
  where words are `block` items and everything else is one item that takes a picture box and is drawn by Sections.
  So a case study, a page or the home page can be put on a grid with the same dealing, placing and editing as a post.

  A text section gives its words as blocks (its heading first, as a heading block), so text is shared out across the
  layout's text boxes. A text section that carries anything else keeps whole, like every other block (a media row, a
  gather, the Mosaic block): it takes a box of its own and draws as it does on the page.
*/
import type {Lattice, Layout} from './types'
import {LATTICES} from './lattices'
import {LAYOUT_PX, postPieces, textRows} from './postFlow'
import type {Piece} from './postFlow'
import {lineSize} from '../builder/rows'
import {isLine, newBlock} from '../blocks'
import {linkShape} from '../video'
import type {AddId} from '../blocks'
const TEXT_KEYS = new Set(['_type', '_key', 'body', 'heading', 'label'])

export function sectionsToBody(sections: unknown): any[] {
  if (!Array.isArray(sections)) return []
  const out: any[] = []
  for (const s of sections) {
    if (!s || typeof s !== 'object' || typeof (s as any)._type !== 'string') continue
    const sec = s as any
    const wholeText = sec._type === 'textSection' && Array.isArray(sec.body) && Object.keys(sec).every((k) => TEXT_KEYS.has(k)) && sec.body.every((b: any) => b?._type === 'block')
    if (!wholeText) { out.push(sec); continue }
    const key = typeof sec._key === 'string' ? sec._key : 'text'
    if (typeof sec.heading === 'string' && sec.heading.trim()) {
      out.push({_type: 'block', _key: `${key}-h`, style: 'h2', markDefs: [], children: [{_type: 'span', _key: 's', text: sec.heading, marks: []}]})
    }
    out.push(...sec.body)
  }
  return out
}

/*
  Editing the page from its Layout view: a box is a block of the page, so adding a box adds a block, removing a box
  removes it, and typing in a box changes its words. These work on the list the view shows (a page's sections, a
  post's body) and return the new list or the one patch to send; they never change what they are given.
*/
export type NewKind = AddId
export const newItem = newBlock

/** The list with a new block at the end, and the key the layout pins to the new box (a paragraph's own key for text). */
export function addContent(list: unknown, kind: NewKind, isPost: boolean): {list: any[]; key: string} {
  const {item, key} = newItem(kind, isPost)
  return {list: [...(Array.isArray(list) ? list : []), item], key}
}

/** The list without these keys. A key may be a block of the page, a paragraph inside a text section, or a text section's heading. */
export function removeContent(list: unknown, keys: string[]): any[] {
  const gone = new Set(keys)
  const out: any[] = []
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') { out.push(item); continue }
    if (gone.has(item._key)) continue
    if (item._type === 'textSection' && Array.isArray(item.body)) {
      const body = item.body.filter((b: any) => !gone.has(b?._key))
      const heading = gone.has(`${item._key}-h`) ? undefined : item.heading
      if (!body.length && !(typeof heading === 'string' && heading.trim())) continue
      out.push(body.length === item.body.length && heading === item.heading ? item : {...item, body, ...(heading === undefined ? {heading: undefined} : {})})
      continue
    }
    out.push(item)
  }
  return out
}

/** Every key a body list's box would hold for this item key: a text section's paragraphs go with the section. */
export function keysOf(list: unknown, key: string): string[] {
  const hit = (Array.isArray(list) ? list : []).find((i: any) => i?._key === key)
  if (hit?._type === 'textSection' && Array.isArray(hit.body)) return [key, `${key}-h`, ...hit.body.map((b: any) => b._key)]
  return [key]
}

const plainBlock = (b: any): boolean => !!b && b._type === 'block' && Array.isArray(b.children) && b.children.length > 0 && b.children.every((c: any) => c?._type === 'span' && (!c.marks || c.marks.length === 0))

/**
 * Typing in a box: the one patch that gives a paragraph (or a text section's heading) these words, or null when the
 * paragraph carries bold, italic or a link (the editor in the Page tab keeps those; here they are never flattened).
 * `field` is where the list lives on the document: 'sections' for a page, 'body' for a post.
 */
export function textPatch(list: unknown, field: 'sections' | 'body', key: string, text: string): {path: string; value: unknown} | null {
  for (const item of Array.isArray(list) ? list : []) {
    if (!item || typeof item !== 'object') continue
    if (item._key === key && plainBlock(item)) return {path: `${field}[_key=="${key}"].children`, value: [{...item.children[0], text}]}
    if (item._type === 'textSection') {
      if (key === `${item._key}-h` && typeof item.heading === 'string') return {path: `${field}[_key=="${item._key}"].heading`, value: text}
      const b = (item.body ?? []).find((x: any) => x?._key === key)
      if (b && plainBlock(b)) return {path: `${field}[_key=="${item._key}"].body[_key=="${key}"].children`, value: [{...b.children[0], text}]}
    }
  }
  return null
}

/** An empty page on a grid: no boxes yet, the place a page with nothing on it starts from. */
export function blankLayout(latticeId: string): Layout {
  return {
    v: 1, latticeId, amount: 'some', seed: 1, loose: 0, headerUnits: LATTICES[latticeId]?.headerUnits ?? 10, heightUnits: 40,
    inventory: {head: 0, text: 0, image: 0, video: 0, sketches: 0}, boxes: [], unplaced: {},
  }
}

/*
  A page with no saved layout, drawn as the site draws it: one box to a piece of the page, in order, each the grid's full
  width, stacked from the header strip down with the grid's gap between them. This is what the Layout view shows on a
  page that has never been arranged, so it opens looking like the page; the first change saves it as the layout.

  Text is as tall as its words need at that width. A picture block is as tall as its row of pictures at that width,
  side by side with the row's gap, each at its real shape (its asset reference gives the size; with none, 3:2; a video
  is 16:9). Any other block (Mosaic, Gather, the stat callout) takes 3:2 of the width. No pins: reading order puts each piece in its own box.
*/
const ASSET_SHAPE = /-(\d+)x(\d+)-[a-z0-9]+$/i
const shapeOf = (source: any): number | null => {
  const ref = source?.asset?._ref
  const m = typeof ref === 'string' ? ASSET_SHAPE.exec(ref) : null
  return m && Number(m[2]) > 0 ? Number(m[1]) / Number(m[2]) : null
}
function pictureShapes(item: any): number[] | null {
  if (item?._type === 'image') return [shapeOf(item) ?? 3 / 2]
  if (item?._type === 'embed') return [16 / 9]
  if (item?._type === 'mediaRowSection') {
    const shapes = (Array.isArray(item.items) ? item.items : []).flatMap((i: any) =>
      i?._type === 'mediaImage' ? [shapeOf(i.image) ?? 3 / 2] : i?._type === 'mediaVideo' ? [shapeOf(i.videoPoster) ?? linkShape(i.url)] : [])
    return shapes.length ? shapes : [3 / 2]
  }
  return null
}

/** `own`: a grid Chris built (its working lattice); the layout then carries its definition, as every layout on such a grid does. */
export function stackLayout(body: unknown, latticeId: string, own?: Lattice): Layout {
  const lat = own && own.id === latticeId ? own : LATTICES[latticeId] ?? LATTICES.six
  const width = lat.widthUnits
  const gap = lat.layers[0]?.gapUnits ?? 2
  const cols = lat.layers[0]?.count ?? 1
  const boxes: Layout['boxes'] = []
  let y = lat.headerUnits
  const pieces: Piece[] = postPieces(body)
  pieces.forEach((piece, n) => {
    const first = piece.items[0]
    const text = piece.items.every((i) => i?._type === 'block')
    let h: number
    let kind: 'text' | 'image' | 'video' = 'image'
    if (text) { kind = 'text'; h = textRows(piece, width, width) }
    else {
      const shapes = pictureShapes(first)
      if (shapes) {
        const room = width - gap * (shapes.length - 1)
        h = Math.max(2, Math.round(room / shapes.reduce((a, b) => a + b, 0)))
        if (first?._type === 'embed' || (first?._type === 'mediaRowSection' && (first.items ?? []).every((i: any) => i?._type === 'mediaVideo'))) kind = 'video'
      } else h = Math.round((width * 2) / 3)
      if (isLine(first?._type)) h = Math.max(2, Math.ceil((lineSize(first, LAYOUT_PX).h * width) / LAYOUT_PX))
    }
    const id = `s${n + 1}`
    boxes.push({kind, x: 0, y, w: width, h, layer: 0, cols, id})
    y += h + gap
  })
  const count = (k: string) => boxes.filter((b) => b.kind === k).length
  const layout: Layout = {
    v: 1, latticeId: lat.id, ...(lat.def ? {latticeDef: lat.def} : {}), amount: 'some', seed: 0, loose: 0, headerUnits: lat.headerUnits,
    heightUnits: Math.max(y - gap, lat.headerUnits) + 2,
    inventory: {head: 0, text: count('text'), image: count('image'), video: count('video'), sketches: 0},
    boxes, unplaced: {},
  }
  return layout
}
