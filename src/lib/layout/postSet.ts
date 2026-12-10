import {fillSet} from './sets'
import type {SetMode} from './sets'

/*
  Where a post's set puts each picture. The pictures keep their own shapes (ratio = width / height); the answer is in
  percentages of the sketches box so the page can draw it at any width. null means the caller draws the plain grid
  (the mode is 'grid', or the box cannot hold every picture in that mode).
*/
export type PostSpot = {i: number; x: number; y: number; w: number; h: number}

const sane = (r: number): number => (Number.isFinite(r) && r > 0.1 && r < 10 ? r : 1)

export function setSpots(mode: SetMode, ratios: number[], w: number, h: number): {pct: PostSpot[]} | null {
  if (mode === 'grid' || !ratios.length || !(w > 0) || !(h > 0)) return null
  const tiles = ratios.map((r) => ({ratio: sane(r)}))
  let got = fillSet(mode, tiles, w, h, 1, false)
  if ((!got || got.spots.length < tiles.length) && (mode === 'gatherL' || mode === 'gatherR')) got = fillSet('gather', tiles, w, h, 1, false)
  if (!got || got.spots.length < tiles.length) return null
  return {pct: got.spots.map((s) => ({i: s.i, x: (s.x / w) * 100, y: (s.y / h) * 100, w: (s.w / w) * 100, h: (s.h / h) * 100}))}
}

/** The plain grid's tiles as percentages of the box (a half percent of air round each), so it stays inside the box. */
export function gridSpots(n: number): PostSpot[] {
  const cols = gridCols(n)
  const rows = Math.ceil(n / cols)
  return Array.from({length: n}, (_, i) => ({i, x: (i % cols) * (100 / cols) + 0.5, y: Math.floor(i / cols) * (100 / rows) + 0.5, w: 100 / cols - 1, h: 100 / rows - 1}))
}

/** Columns of the plain grid and of the phone's fallback: 2 up to 6 pictures, 3 beyond. */
export const gridCols = (n: number): number => (n <= 6 ? 2 : 3)

/** srcset: the picture's own ladder of widths (lib/image buildSrcSet); sizes are worked out here, where the tile's share of the box is known. */
export interface SetTile {src: string; alt: string; ratio: number; srcset?: string}

/**
 * What the browser is told about a width: on the stacked page (under 62rem, a little wider than the layout's own 55rem
 * switch so a narrow container never gets a file too small) `stacked`; otherwise `px` at most, or `vw` of the window
 * when that is less. The browser picks the smallest file that still covers it.
 */
export function sizesFor(stacked: string, px: number, vw: number): string {
  return `(max-width: 62rem) ${stacked}, min(${Math.round(vw * 10) / 10}vw, ${Math.round(px)}px)`
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const num = (n: number) => String(Math.round(n * 1000) / 1000)

/**
 * The whole cell of a post's set: pictures at their own shapes inside the sketches box, never cropped. `style` is the
 * grid placement from postCells. Positions are percentages of the box; when the mode cannot place every picture (or is
 * 'grid') the cell is a plain grid, and on a phone it always is (03-blog.css).
 */
export function setCellHtml(style: string, mode: SetMode, tiles: SetTile[], w: number, h: number, boxPx = 0, units = 0): string {
  const ok = tiles.filter((t) => t.src)
  if (!ok.length) return ''
  const spots = setSpots(mode, ok.map((t) => t.ratio), w, h)
  const cols = gridCols(ok.length)
  /* boxPx: the box's width on a full-width grid, in px; units: the grid's width in units (a tile's share is its % of the box) */
  const fig = (t: SetTile, pos: string, pct: number) =>
    `<figure class="layout-post__tile" style="${pos}--r:${num(Number.isFinite(t.ratio) && t.ratio > 0.1 && t.ratio < 10 ? t.ratio : 1)}"><img src="${esc(t.src)}"${t.srcset ? ` srcset="${esc(t.srcset)}" sizes="${esc(sizesFor(`${Math.round(100 / cols)}vw`, (boxPx * pct) / 100, (w / units) * pct))}"` : ''} alt="${esc(t.alt)}" loading="lazy" decoding="async"></figure>`
  /* the plain grid is placed like the other modes, inside the box: it never decides how tall the box is */
  const where = spots?.pct ?? gridSpots(ok.length)
  const inner = ok.map((t, i) => {
    const q = where.find((x) => x.i === i)!
    return fig(t, `left:${num(q.x)}%;top:${num(q.y)}%;width:${num(q.w)}%;height:${num(q.h)}%;`, q.w)
  }).join('')
  return `<div class="layout-post__cell layout-post__cell--set" data-set="${esc(mode)}" style="${esc(style)};--cols:${cols}">${inner}</div>`
}
