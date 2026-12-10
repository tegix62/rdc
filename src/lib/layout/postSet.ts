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

/** Columns of the plain grid and of the phone's fallback: 2 up to 6 pictures, 3 beyond. */
export const gridCols = (n: number): number => (n <= 6 ? 2 : 3)
