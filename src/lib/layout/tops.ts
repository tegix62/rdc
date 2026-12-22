/*
  TOPS ON THE LINES. On a computer the pieces of a page start on the lines of its baseline grid (24px, the body text's
  line): a picture's top edge lands on a line, and so do the words of a text section. Pictures are as tall as their
  shape makes them, so without this what follows starts wherever the last one ended. Only the space between pieces
  grows, by under a line each; columns, widths and pictures are as they were. Pieces that start level stay together: beside a picture, words come
  down the few pixels that put their first line on the next line under its top edge.

  ON GERSTNER the lines alone are not enough: his grid is a square, divided the same way down as across, and one unit of
  it is one line of text. So down the page a unit is a line: a square is 58 lines, two lines of gap, and again. Pieces start
  at the top of a field of it (the same numbers as the column starts); a button or a player stays on the lines, close
  under the words it follows. Pictures keep their own shape, so their bottoms fall where they fall.

  The first piece of the page stays put and decides where the lines are. The Pages tool places its rows with the same
  arithmetic (`lineShifts`), and the site nudges its sections with `alignTops` (browser only, SectionsOrLayout.astro).
*/
import {LATTICES} from './lattices'

export const LINE = 24

const GERSTNER = LATTICES.mobile
/** Lines from one square to the next, and the lines of it a field starts on. */
export const SQUARE = GERSTNER.squareUnits! + GERSTNER.layers[0].gapUnits
const FIELDS = new Set(GERSTNER.starts)

/** `y`: the piece's top. `first`: from there to the baseline of its first line of body text, or null when its top edge is what should land on a line. `under`: a button or a player, which only follows. */
export interface Piece {y: number; first: number | null; under?: boolean}

/** Pieces level with each other: one start, as a hand would call it. */
const LEVEL = 2
const edgeOf = (level: Piece[]): number => { const pic = level.find((p) => p.first === null); return pic ? pic.y : level[0].y + level[0].first! }

/** Where the lines are: any one of them, from the first pieces of the page. */
export function lineAt(pieces: Piece[]): number {
  if (!pieces.length) return 0
  const top = Math.min(...pieces.map((p) => p.y))
  return edgeOf(pieces.filter((p) => p.y - top <= LEVEL))
}

/* What is missing to a whole number of lines. */
const short = (by: number): number => { const over = ((by % LINE) + LINE) % LINE; return over > 0.5 && over < LINE - 0.5 ? over : 0 }

/* Where a piece starts on the squares: a picture's top edge, or the top of the line its words begin on. */
const startOf = (level: Piece[]): number => { const pic = level.find((p) => p.first === null); return pic ? pic.y : level[0].y + level[0].first! - Math.ceil(level[0].first! / LINE - 0.02) * LINE }

/** Where the first square of the page starts. */
export function squareAt(pieces: Piece[]): number {
  if (!pieces.length) return 0
  const top = Math.min(...pieces.map((p) => p.y))
  return startOf(pieces.filter((p) => p.y - top <= LEVEL))
}

/** How far down each piece moves, in the order given; the first piece not at all. `squares`: to the fields of Gerstner. */
export function lineShifts(pieces: Piece[], squares = false): number[] {
  const out = pieces.map(() => 0)
  const order = pieces.map((_, i) => i).sort((a, b) => pieces[a].y - pieces[b].y)
  const line = lineAt(pieces)
  const from = squareAt(pieces)
  let shift = 0
  for (let i = 0; i < order.length;) {
    let j = i + 1
    while (j < order.length && pieces[order[j]].y - pieces[order[i]].y <= LEVEL) j++
    const level = order.slice(i, j)
    const those = level.map((n) => pieces[n])
    if (squares && !those.every((p) => p.under)) {
      const start = startOf(those)
      let n = Math.max(0, Math.ceil((start + shift - from) / LINE - 0.02))
      while (!FIELDS.has(n % SQUARE)) n++
      shift = from + n * LINE - start
    } else shift += short(line - edgeOf(those) - shift)
    for (const n of level) out[n] = shift + short(line - pieces[n].y - (pieces[n].first ?? 0) - shift)
    i = j
  }
  return out
}

const UNDER = '.work-section--button, .work-section--embed'

/** The sections of a page, or the boxes of its layout, under `list`. Below 64rem they stand as they are, one below the next. */
export function alignTops(list: HTMLElement): void {
  const win = list.ownerDocument.defaultView!
  const parts = (Array.from(list.children) as HTMLElement[]).filter((e) => e.tagName !== 'SCRIPT' && e.offsetHeight > 0)
  for (const e of parts) e.style.top = ''
  list.style.paddingBottom = ''
  if (!win.matchMedia('(min-width: 64rem)').matches) return
  const pieces = parts.map((e): Piece => {
    /* the build may put a script first in a cell: it has no place on the page */
    const top = ((e.classList.contains('layout-post__cell') && e.querySelector(':scope > :not(script)')) || e).getBoundingClientRect().top
    const words = (e.matches('.work-section--text') ? e : e.querySelector(':scope > .work-section--text'))?.querySelector('p')
    if (!words) return {y: top, first: null, under: !!(e.matches(UNDER) || e.querySelector(`:scope > :is(${UNDER})`))}
    const probe = list.ownerDocument.createElement('i')
    probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
    words.prepend(probe)
    const base = probe.getBoundingClientRect().bottom
    probe.remove()
    return {y: top, first: base - top}
  })
  const shifts = lineShifts(pieces, list.dataset.squares !== undefined)
  parts.forEach((e, i) => { if (!shifts[i]) return; if (win.getComputedStyle(e).position === 'static') e.style.position = 'relative'; e.style.top = `${shifts[i]}px` })
  const last = Math.max(0, ...shifts)
  if (last) list.style.paddingBottom = `${parseFloat(win.getComputedStyle(list).paddingBottom) + last}px`
}

/** Every page on the document: now, once the fonts are in, and whenever a piece changes size (a window made narrower, a player that loads). */
export function alignPageTops(doc: Document = document): void {
  const lists = Array.from(doc.querySelectorAll<HTMLElement>('.page-sections, .work-band__inner')).flatMap((e) => {
    const grid = e.querySelector<HTMLElement>(':scope > .work-section--layout-pages .layout-post__grid')
    return grid ? [grid] : e.querySelector(':scope > .work-section--layout') ? [] : [e]
  })
  const fit = () => lists.forEach(alignTops)
  fit()
  doc.fonts?.ready.then(fit)
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(fit)
    for (const list of lists) for (const e of Array.from(list.children)) ro.observe(e)
  }
}
