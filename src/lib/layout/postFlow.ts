import type {Box, Layout} from './types'
import type {SetMode} from './sets'
import {parseLayout} from './spec'
import {LATTICES} from './lattices'

/*
  A post written on a layout. The body is still an ordinary list of blocks.
  Pictures and embeds go to the layout's picture boxes, text goes to its text
  boxes (see postCells for how), both in reading order (top to bottom, then
  left to right); head boxes are skipped because the post's own title is the
  head, and a sketches box takes part only when it was given a set (Box.set, even 'grid'); one without is ignored as it
  always was. Whatever does not fit flows
  below the grid as usual.
*/
export interface Piece {kind: 'prose' | 'blocks' | 'set'; items: any[]} // set: a run of two or more pictures for a sketches box
export interface Cell {piece: Piece; style: string; index: number; set?: {mode: SetMode; w: number; h: number}} // index: which of the layout's boxes this cell is; set: the box's fill mode and size in units, on a set's cell

const PICTURE = new Set(['image', 'embed'])

export function postPieces(body: unknown): Piece[] {
  if (!Array.isArray(body)) return []
  const out: Piece[] = []
  let text: Piece | null = null
  for (const item of body) {
    if (!item || typeof item !== 'object' || typeof item._type !== 'string') continue
    if (item._type === 'boxBreak') { text = null; continue }
    if (item._type === 'block') {
      if (!text) { text = {kind: 'prose', items: []}; out.push(text) }
      text.items.push(item)
    } else {
      text = null
      out.push({kind: PICTURE.has(item._type) ? 'prose' : 'blocks', items: [item]})
    }
  }
  return out
}

/** True if the layout has a box a picture can go in (an image or a video box). */
export function hasPictureBox(layout: Layout): boolean {
  return layout.boxes.some((b) => b.kind === 'image' || b.kind === 'video')
}

const hasFile = (img: unknown): boolean => typeof (img as {asset?: {_ref?: unknown}} | null | undefined)?.asset?._ref === 'string' && !!(img as {asset: {_ref: string}}).asset._ref
const headerItem = (mainImage: unknown, alt?: string) => ({...(mainImage as object), _type: 'image', _key: 'header', _header: true, ...(alt !== undefined ? {alt} : {})})

/**
 * Does the header image go in the layout's grid (else it is the banner above the post, as it is without a layout)?
 * Only when it fits without pushing anything below the grid: a layout dealt before the header was counted, with a box
 * for each body picture, keeps the banner, so a published post never rearranges itself.
 */
export function headerInGrid(layout: Layout | null | undefined, body: unknown, mainImage: unknown): boolean {
  if (!layout || !hasPictureBox(layout) || !hasFile(mainImage)) return false
  const plain = postCells(layout, body).rest.length
  return postCells(layout, [headerItem(mainImage), ...(Array.isArray(body) ? body : [])]).rest.length <= plain
}

/**
 * A post's header image (mainImage), as the first picture of the body: the layout's picture boxes take it like any
 * other picture, so counting, placing, pinning (key 'header') and dragging need nothing of their own. With a layout
 * given, it is added only if `headerInGrid`; an image with no file adds nothing.
 */
export function withHeader(body: unknown, mainImage: unknown, alt?: string, layout?: Layout | null): unknown {
  if (!hasFile(mainImage)) return body
  if (layout && !headerInGrid(layout, body, mainImage)) return body
  return [headerItem(mainImage, alt), ...(Array.isArray(body) ? body : [])]
}

export function parsePostLayout(spec: unknown): Layout | null {
  if (typeof spec !== 'string' || !spec) return null
  try { return parseLayout(spec) } catch { return null }
}

/** The layout of a page-builder Layout block: its followed `layout` document's spec, or null (draws as plain text). */
export function sectionLayout(section: unknown): Layout | null {
  const spec = (section as {layout?: {spec?: unknown}} | null)?.layout?.spec
  return parsePostLayout(spec)
}

/** The boxes a post fills (text, pictures, video), as seen (mirror and flip applied), in reading order. */
export function placedBoxes(layout: Layout): {boxes: Box[]; units: number; indexes: number[]} {
  const units = LATTICES[layout.latticeId]?.widthUnits ?? layout.latticeDef?.widthUnits ?? 52
  const entries = layout.boxes.flatMap((b, i) => (b.kind === 'text' || b.kind === 'image' || b.kind === 'video' || (b.kind === 'sketches' && b.set !== undefined) ? [{i, b: {
    ...b,
    x: layout.mirror ? units - b.x - b.w : b.x,
    y: layout.flip ? layout.heightUnits - b.y - b.h : b.y,
  }}] : [])).sort((a, c) => a.b.y - c.b.y || a.b.x - c.b.x)
  return {boxes: entries.map((e) => e.b), units, indexes: entries.map((e) => e.i)}
}

/*
  A run of text boxes next to each other in reading order shares the text
  between them, the way threaded frames do in InDesign but a paragraph at a
  time: each box gets a share of the words close to its share of the run's
  area. A box never ends on a heading or in the middle of a list, and a Next
  box line still decides where a box ends. Boxes grow to fit, so a share a
  little too big makes a box a little taller, never cuts text off.
*/
const isText = (p: Piece) => p.items.every((i) => i?._type === 'block')
/* Characters a reader sees. The preview build hides click-to-edit data in zero-width characters inside every span; they take no room. */
export const visibleLength = (b: any): number =>
  (Array.isArray(b?.children) ? b.children : []).reduce((n: number, c: any) => n + (typeof c?.text === 'string' ? c.text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').length : 0), 0)
const weight = (b: any) => 40 + visibleLength(b)
const HEADING = /^h[1-6]$/

/** The text pieces of a run, cut into exactly one piece per area, or null if they cannot be. */
export function shareText(pieces: Piece[], areas: number[]): Piece[] | null {
  const blocks = pieces.flatMap((p) => p.items)
  const forced = new Set<number>()
  let at = 0
  for (const p of pieces) { if (at) forced.add(at); at += p.items.length }
  const n = blocks.length
  const k = areas.length
  if (n < k) return null
  // May a box end just before block i?
  const cut = (i: number) => i === 0 || i === n || forced.has(i) ||
    (!HEADING.test(blocks[i - 1].style ?? '') && !(blocks[i - 1].listItem && blocks[i].listItem))
  const w = blocks.map(weight)
  const total = w.reduce((a, b) => a + b, 0)
  const area = areas.reduce((a, b) => a + b, 0)
  const sum = [0]
  w.forEach((x, i) => sum.push(sum[i] + x))
  // best[j][i]: the least cost of putting the first i blocks into the first j boxes.
  const best = Array.from({length: k + 1}, () => new Array(n + 1).fill(Infinity))
  const from = Array.from({length: k + 1}, () => new Array(n + 1).fill(-1))
  best[0][0] = 0
  for (let j = 1; j <= k; j++) {
    const target = (total * areas[j - 1]) / area
    for (let i = j; i <= n; i++) {
      if (!cut(i)) continue
      for (let a = i - 1; a >= j - 1; a--) {
        if (a < i - 1 && forced.has(a + 1)) break // a Next box line inside this box: no earlier start can work
        if (!cut(a) || best[j - 1][a] === Infinity) continue
        const c = best[j - 1][a] + (sum[i] - sum[a] - target) ** 2
        if (c < best[j][i]) { best[j][i] = c; from[j][i] = a }
      }
    }
  }
  if (best[k][n] === Infinity) return null
  const out: Piece[] = []
  for (let j = k, i = n; j > 0; i = from[j][i], j--) out.unshift({kind: 'prose', items: blocks.slice(from[j][i], i)})
  return out
}

/*
  Pinned text. A pin keeps a paragraph (or a heading with its paragraph, or a
  list) at the start of one box; the text between pins is shared among the boxes
  between them exactly as before. Pins are anchors in the writing, so their boxes
  must run in writing order: a pin that would break that is dropped, and so is one
  at a place a box may not begin (just after a heading, or inside a list). If the
  text between two pins cannot be cut into the boxes between them (a Next box line
  in the way, too few paragraphs), pins are not honoured at all and the text is
  shared as if there were none. Returns null for "share it without pins".
*/
function sharePinned(texts: Piece[], boxes: Box[], pins: Record<string, string>): Piece[] | null {
  const blocks: any[] = []
  const group: number[] = []
  texts.forEach((t, g) => t.items.forEach((b) => { blocks.push(b); group.push(g) }))
  const mayBegin = (j: number) => j === 0 || group[j] !== group[j - 1] ||
    (!HEADING.test(blocks[j - 1].style ?? '') && !(blocks[j - 1].listItem && blocks[j].listItem))
  const anchors: {j: number; box: number}[] = []
  blocks.forEach((b, j) => {
    const id = typeof b?._key === 'string' ? pins[b._key] : undefined
    const box = id === undefined ? -1 : boxes.findIndex((x) => x.id === id)
    if (box < 0 || !mayBegin(j)) return
    const last = anchors[anchors.length - 1]
    if (last && box <= last.box) return // out of writing order: the later-written pin is the one dropped
    anchors.push({j, box})
  })
  if (!anchors.length) return null
  const cuts = [{j: 0, box: 0}, ...anchors, {j: blocks.length, box: boxes.length}]
  const out: Piece[] = []
  for (let s = 0; s + 1 < cuts.length; s++) {
    const from = cuts[s], to = cuts[s + 1]
    const segment = blocks.slice(from.j, to.j)
    const areas = boxes.slice(from.box, to.box).map((b) => b.w * b.h)
    if (!areas.length) { if (segment.length) return null; continue }
    const pieces: Piece[] = []
    segment.forEach((b, i) => {
      if (i === 0 || group[from.j + i] !== group[from.j + i - 1]) pieces.push({kind: 'prose', items: []})
      pieces[pieces.length - 1].items.push(b)
    })
    const shared = shareText(pieces, areas)
    if (!shared) return null
    out.push(...shared)
  }
  return out.length === boxes.length ? out : null
}

/** A post laid out in reading order (readingLayout.ts): every box was written by it. */
export const inReadingOrder = (layout: Layout | null | undefined): boolean => !!layout && layout.boxes.length > 0 && layout.boxes.every((b) => b.from === 'post')

export const hasWords = (b: any): boolean => visibleText(b).trim() !== ''

/*
  A post in reading order: every paragraph stays in the box it is pinned to, and one with no pin (written since) goes
  with the paragraph before it. Blank paragraphs are left out, as the page shows nothing for them, unless they are all
  a box has (a new box, waiting for its words) or it is being typed in (`typing`: the Pages tool's, never the site's). Null when no paragraph is pinned: shared out like any other layout.
*/
function pinnedWords(texts: Piece[], boxes: Box[], pins: Record<string, string>): Map<Box, Piece> | null {
  const blocks = texts.flatMap((t) => t.items)
  const own = (b: any) => boxes.find((x) => x.id !== undefined && x.id === pins[b?._key])
  let box = blocks.map(own).find(Boolean)
  if (!box) return null
  const out = new Map<Box, Piece>()
  for (const b of blocks) {
    box = own(b) ?? box
    if (!out.has(box)) out.set(box, {kind: 'prose', items: []})
    out.get(box)!.items.push(b)
  }
  out.forEach((p) => { const said = p.items.filter((b) => hasWords(b) || b.typing === true); if (said.length) p.items = said })
  return out
}

/*
  Which piece goes in which box is decided by kind, not by position: pictures
  (and embeds, and any other block) go to the layout's picture boxes in reading
  order, and all the text goes to its text boxes, shared out by area. So a post
  can be put on any layout, whatever order it was written in or whatever layout
  it was first made for. What does not fit flows below the grid: pictures past
  the last picture box, and text pieces (Next box lines) past the last text box.
  A picture box with no picture, or a text box with no text, stays empty.
*/
/*
  The body sorted by kind: text blocks in groups that only a Next box line
  separates (a picture between two paragraphs does not split them), and
  everything else as pieces of their own. `order` is where each came from in
  the body, to put leftovers back in writing order.
*/
function sortedPieces(body: unknown): {texts: Piece[]; media: Piece[]; order: Map<Piece, number>} {
  const texts: Piece[] = []
  const media: Piece[] = []
  const order = new Map<Piece, number>()
  if (!Array.isArray(body)) return {texts, media, order}
  let text: Piece | null = null
  for (const item of body) {
    if (!item || typeof item !== 'object' || typeof item._type !== 'string') continue
    if (item._type === 'boxBreak') { text = null; continue }
    if (item._type === 'block') {
      if (!text) { text = {kind: 'prose', items: []}; texts.push(text); order.set(text, order.size) }
      text.items.push(item)
    } else {
      const piece: Piece = {kind: PICTURE.has(item._type) ? 'prose' : 'blocks', items: [item]}
      media.push(piece)
      order.set(piece, order.size)
    }
  }
  return {texts, media, order}
}


/**
 * Sketches boxes, in reading order, each take the next run of pictures that sit together in the body (two or more
 * `image` items with nothing between them, none pinned to a picture box), up to the box's tiles. What a run holds
 * beyond the box stays an ordinary picture piece. Returns the pieces still to fill picture boxes.
 */
function takeSets(body: unknown, media: Piece[], setBoxes: Box[], pins: Record<string, string>, pictureBoxes: Box[], order: Map<Piece, number>, assign: (box: Box, piece: Piece) => void): Piece[] {
  if (!setBoxes.length || !Array.isArray(body)) return media
  const byItem = new Map<unknown, Piece>(media.map((m) => [m.items[0], m]))
  const pinned = (item: any) => typeof item?._key === 'string' && pins[item._key] !== undefined && pictureBoxes.some((b) => b.id === pins[item._key])
  const runs: Piece[][] = []
  let run: Piece[] | null = null
  for (const item of body) {
    const piece = item && typeof item === 'object' && item._type === 'image' && !item._header && !pinned(item) ? byItem.get(item) : undefined
    if (!piece) { run = null; continue }
    if (!run) { run = []; runs.push(run) }
    run.push(piece)
  }
  const taken = new Set<Piece>()
  for (const b of setBoxes) {
    const r = runs.find((x) => x.length >= 2)
    if (!r) break
    const n = Math.min(r.length, b.tiles && b.tiles >= 2 ? b.tiles : r.length)
    const got = r.splice(0, n)
    got.forEach((p) => taken.add(p))
    const piece: Piece = {kind: 'set', items: got.flatMap((p) => p.items)}
    order.set(piece, order.get(got[0])!)
    assign(b, piece)
  }
  return media.filter((m) => !taken.has(m))
}

/** Cells (a piece and the grid placement for its box), the pieces left over, and the grid's width in units. */
export function postCells(layout: Layout, body: unknown): {cells: Cell[]; rest: Piece[]; units: number; rows: string} {
  const {boxes, units, indexes} = placedBoxes(layout)
  const at = new Map<Box, Piece>()
  const {texts, media: allMedia, order} = sortedPieces(body)
  const top = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
  const textBoxes = boxes.filter((b) => b.kind === 'text')
  const setBoxes = boxes.filter((b) => b.kind === 'sketches')
  const mediaBoxes = boxes.filter((b) => b.kind !== 'text' && b.kind !== 'sketches')
  const media = takeSets(body, allMedia, setBoxes, layout.pins ?? {}, mediaBoxes, order, (box, piece) => at.set(box, piece))
  /* Pictures (and other blocks) pinned to a box of theirs take it first; the rest fill the boxes left, in order. */
  const pins = layout.pins ?? {}
  const pinned = new Map<Box, Piece>()
  for (const m of media) {
    const key = m.items[0]?._key
    const box = typeof key === 'string' && pins[key] !== undefined ? mediaBoxes.find((b) => b.id === pins[key]) : undefined
    if (box && !pinned.has(box)) pinned.set(box, m)
  }
  const unpinned = media.filter((m) => ![...pinned.values()].includes(m))
  const emptyBoxes = mediaBoxes.filter((b) => !pinned.has(b))
  const left = new Set<Piece>(unpinned.slice(emptyBoxes.length))
  pinned.forEach((m, b) => at.set(b, m))
  emptyBoxes.forEach((b, i) => { if (unpinned[i]) at.set(b, unpinned[i]) })
  const blocks = texts.reduce((n, t) => n + t.items.length, 0)
  const k = Math.min(textBoxes.length, blocks)
  const use = textBoxes.slice(0, k)
  const reading = inReadingOrder(layout) ? pinnedWords(texts, textBoxes, pins) : null
  const shared = reading ? null : k && texts.length <= k ? (sharePinned(texts, use, pins) ?? shareText(texts, use.map((b) => b.w * b.h))) : null
  if (reading) reading.forEach((piece, b) => at.set(b, piece))
  else if (shared) shared.forEach((piece, i) => at.set(use[i], piece))
  else {
    // More pieces than boxes (Next box lines): one piece to a box, the rest below.
    texts.slice(0, textBoxes.length).forEach((piece, i) => at.set(textBoxes[i], piece))
    texts.slice(textBoxes.length).forEach((piece) => left.add(piece))
  }
  const firstDrawn = boxes.find((b) => at.has(b))
  // Every box takes part in the fitting, an empty one at no height, so what sat below it closes up to where it was.
  const fitted = fitHeights(boxes, (b) => (!at.has(b) ? 0 : b.kind === 'text' ? textRows(at.get(b)!, b.w, units, b === firstDrawn) : b.h), top)
  const cells: Cell[] = boxes.flatMap((b, i) => at.has(b) ? [{
    piece: at.get(b)!,
    style: `grid-column:${b.x + 1}/span ${b.w};grid-row:${fitted[i].y + 1}/span ${fitted[i].h}`,
    index: indexes[i],
    ...(at.get(b)!.kind === 'set' ? {set: {mode: (b.set ?? 'grid') as SetMode, w: b.w, h: b.h}} : {}),
  }] : [])
  return {cells, rest: [...left].sort((a, b) => order.get(a)! - order.get(b)!), units}
}

/*
  The layout adapts to the words. A text box is as tall as its text needs, not
  as tall as it was drawn: less text and the box is shorter, more and it is
  taller. Boxes are then closed up or pushed down to follow, keeping a share of each gap
  the layout had between a box and the one above it (GAP_SCALE). Pictures keep their size.
  A box with nothing in it is not drawn; it counts as no height, so what sat below it closes up to where it was.

  The height is an estimate (the real text is measured by the browser, not
  here), made from the characters in each block at the article's width and
  the site's reading type. The grid's rows still grow if the text turns out
  taller, so a low estimate costs a little blank elsewhere, never overflow.
*/
/*
  Desktop scale (Chris, 2026-12-07: "go with 18"). A post on a layout spans the
  site's content frame, not the 52rem column a plain post reads in, and its
  text is set at 18px there. The text size follows the grid's width (CSS in
  03-blog.css: 18px at LAYOUT_PX, never under 16px), so this estimate, made
  at LAYOUT_PX, holds on any screen wide enough to show the full frame. On
  narrower screens the text stops shrinking at 16px and the rows grow.
*/
export const LAYOUT_PX = 1104 // 72rem content frame less 1.5rem padding each side
export const LAYOUT_TEXT_PX = 18
const FONT = LAYOUT_TEXT_PX
/* Average character width in Gothic A1, in ems, spaces included: 0.447 measured over the published posts' paragraphs
   (2026-12-08). 0.455, with word-by-word wrapping and hyphenation (wrappedLines), gave the browser's own line count
   for 63 of 64 of those paragraphs, one line over for the last, and never under: under is what overflows a box. */
const CHAR = 0.455
/* Vertical measures, in baselines (half a lattice unit; 03-blog.css, THE BASELINE). The opening paragraph is on the same leading. */
const LINE = 3
const PARAGRAPH = 4 // space after a paragraph or a list
const HEADING_BEFORE = 6 // space above a heading, in place of the space after the block before it; none below
const MEASURE = 62 * 0.555 * FONT // .prose caps text at 62ch; a Gothic A1 ch measures 0.555em

/** `opening`: this box holds the post's opening paragraph, which the page styles as a lede. */
/** The block's words as the page shows them, without the preview's invisible click-to-edit markers. */
const visibleText = (b: any): string =>
  (Array.isArray(b?.children) ? b.children : []).map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join('').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')

/**
 * Lines a text takes at `cap` characters to the line, wrapped word by word as a browser does. Dividing the length by
 * the line counts too few: the end of each line is lost when the next word does not fit, and long words lose most.
 * With `hyphenate` (the page's paragraphs: hyphens auto), a word of five letters or more that does not fit is split
 * when at least two of its letters and the hyphen fit, keeping two for the next line; one character of the room is
 * given up, since a word breaks only between syllables.
 */
export function wrappedLines(text: string, cap: number, hyphenate = false): number {
  const c = Math.max(1, Math.floor(cap))
  let lines = 1
  let cur = 0
  for (const w of text.split(/\s+/)) {
    if (!w) continue
    if (w.length > c) { // a word longer than the line takes lines of its own
      if (cur > 0) lines++
      lines += Math.ceil(w.length / c) - 1
      cur = w.length % c || c
      continue
    }
    const need = cur ? cur + 1 + w.length : w.length
    if (need <= c || cur === 0) { cur = need; continue }
    const room = c - cur - 1 - 1 - 1 // the space, the hyphen, and a character for where the syllable falls
    if (hyphenate && w.length >= 5 && room >= 2) { lines++; cur = w.length - Math.min(room, w.length - 2); continue }
    lines++
    cur = w.length
  }
  return lines
}

export function textRows(piece: Piece, widthUnits: number, units: number, _opening = false): number {
  const unit = LAYOUT_PX / units
  const B = unit / 2 // the baseline: half a lattice unit (03-blog.css, THE BASELINE)
  const width = Math.max(1, Math.min(widthUnits * unit, MEASURE))
  const items = piece.items
  let px = 0
  let trailing = 0 // the space after the last block, which nothing follows
  items.forEach((b, i) => {
    const heading = HEADING.test(b.style ?? '')
    const lines = wrappedLines(visibleText(b), width / (CHAR * FONT), !heading) // headings are not hyphenated
    if (heading) {
      px += (i > 0 ? HEADING_BEFORE * B - trailing : 0) + lines * LINE * B // its space above takes the place of the space after the block before it
      trailing = 0
    } else {
      const inList = !!b.listItem && !!items[i + 1]?.listItem // list items sit line on line; the list ends with a paragraph's space
      trailing = inList ? 0 : PARAGRAPH * B
      px += lines * LINE * B + trailing
    }
  })
  px -= trailing
  /* A line of slack: if the count is a line short the words still fit. Words that overflow stretch the grid's rows
     by a fraction of a baseline and every box below leaves the rhythm, so a short count costs far more than air. */
  return Math.max(2, Math.ceil((px + LINE * B) / unit))
}

/** Each box's row and height after fitting: `height(b)` is its wanted height; boxes keep GAP_SCALE of the gap they had to the box above. */
/*
  How much of each vertical gap the layout drew is kept on the page. Gaps drawn
  for a tool canvas read as large on a long page; half keeps the composition
  and loses the dead bands. 1 gives the layout exactly as drawn. Sideways gaps
  are the layout's columns and are never scaled.
*/
export const GAP_SCALE = 0.5

/** The layout with every box where the page draws it (`height`: as given to fitHeights): it looks the same, and a box can now be put anywhere. */
export function exactly(layout: Layout, height: (b: Box) => number): Layout {
  const {boxes} = placedBoxes(layout)
  if (!boxes.length) return layout
  const top = Math.min(...boxes.map((b) => b.y))
  const at = new Map(fitHeights(boxes, height, top).map((f, i) => [boxes[i].id, f]))
  const next = layout.boxes.map((b) => { const f = at.get(b.id); return f ? {...b, y: top + f.y, h: f.h, exact: true} : b })
  return {...layout, boxes: next, heightUnits: Math.max(...next.map((b) => b.y + b.h)) + 2}
}

export function fitHeights(boxes: Box[], height: (b: Box) => number, top: number): {y: number; h: number}[] {
  if (boxes.length > 0 && boxes.every((b) => b.from === 'pages' || b.from === 'post')) return fitPagesHeights(boxes, height, top)
  const out = boxes.map((b) => ({y: b.y - top, h: height(b)}))
  boxes.forEach((b, i) => {
    let y = Math.round((b.y - top) * GAP_SCALE)
    let found = false
    for (let j = 0; j < i; j++) {
      const a = boxes[j]
      if (a.y + a.h > b.y || a.x + a.w <= b.x || b.x + b.w <= a.x) continue // not above, or not in the same columns
      const wanted = out[j].y + out[j].h + Math.round((b.y - (a.y + a.h)) * GAP_SCALE)
      y = found ? Math.max(y, wanted) : wanted
      found = true
    }
    out[i].y = y
  })
  return out
}

/*
  A PAGES LAYOUT (every box `from: 'pages'`, written by the Pages tool) is rows down the page with loose pieces beside
  them, so it is spaced as bands, not as columns: a box clears every box that ends above it, whatever its columns, and
  boxes that start level stay level (a loose piece beside a row is drawn beside it, not lower or higher). A post in
  reading order (`from: 'post'`) is spaced the same way. Dealt layouts never take this path.
  Halved, a box could only stand beside the upper half of a taller one. Once a piece is dragged the boxes are kept where
  they are drawn (`exact`), and nothing is halved: it can stand anywhere beside it.
*/
function fitPagesHeights(boxes: Box[], height: (b: Box) => number, top: number): {y: number; h: number}[] {
  const out = boxes.map((b) => ({y: b.y - top, h: height(b)}))
  const order = boxes.map((_, i) => i).sort((i, j) => boxes[i].y - boxes[j].y || boxes[i].x - boxes[j].x)
  const kept = boxes.some((b) => b.exact) ? 1 : GAP_SCALE
  const done: number[] = []
  for (const i of order) {
    const b = boxes[i]
    const level = done.find((j) => boxes[j].y === b.y)
    if (level !== undefined) { out[i].y = out[level].y; done.push(i); continue }
    let y = Math.round((b.y - top) * kept)
    let found = false
    for (const j of done) {
      const a = boxes[j]
      if (a.y + a.h > b.y) continue
      const wanted = out[j].y + out[j].h + Math.round((b.y - (a.y + a.h)) * kept)
      y = found ? Math.max(y, wanted) : wanted
      found = true
    }
    out[i].y = y
    done.push(i)
  }
  return out
}

/*
  How a picture sits in its box. Photos are cropped to fill it, from the
  hotspot. Logos and marks are never cropped (Chris, 2026-12-02): they are
  shown whole, with air, inside a hairline box. A picture with transparency
  (a logo file, a cut-out mockup) is taken to be one of those; the choice in
  Studio ("In a layout box": Crop or Whole) overrides that either way.
*/
export function pictureFit(item: any): 'crop' | 'whole' {
  if (item?.boxFit === 'whole') return 'whole'
  if (item?.boxFit === 'crop') return 'crop'
  return item?.hasAlpha === true ? 'whole' : 'crop'
}

/**
 * Did the pin on this body item take: is the item in the box it is pinned to (for text, at the start of it)?
 * The Layout view asks this before it saves a drop, so a drop the page could not honour is refused.
 */
export function pinTakes(layout: Layout, body: unknown, key: string): boolean {
  const id = layout.pins?.[key]
  if (id === undefined) return false
  const {cells} = postCells(layout, body)
  const cell = cells.find((c) => c.piece.items.some((i: any) => i?._key === key))
  if (!cell || layout.boxes[cell.index]?.id !== id) return false
  return cell.piece.items[0]?._type !== 'block' || cell.piece.items[0]._key === key
}
