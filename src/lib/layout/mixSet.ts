/*
  THE MIX: a set of pictures laid over pages, a different way for every seed (spec 2027-01-01-rooms-play-present).
  Every picture whole and at its own shape, in order, filling the page (unless a deck asks to crop to fill: then the
  same arrangement is stretched to the page, and the drawing crops each picture to its place). One engine for a room's sketches, its mood
  boards and a box placed by hand.

  An arrangement is a tree of rows and columns. With the pictures' shapes fixed, a tree has one exact size for a given
  height, so nothing is searched for or nudged: many trees are drawn, the ones that fill the page with no thumbnail in
  them are kept, and the seed picks among those.

  Pure: the same input always gives the same pages. Checked by scripts/test-layout-mix.mjs.
*/
import type {Spot} from './cluster.ts'
import {mulberry32} from './rng.ts'

/** The least a picture's short side should be, in units: under it a picture is a thumbnail. */
const MIN_SIDE = 5
const DRAWS = 240

/** The most pictures on a page: a few large ones in a small set, more where there are many to get through. */
export const mixMax = (n: number): number => (n <= 24 ? 6 : n <= 60 ? 9 : n <= 120 ? 12 : 16)

/** How many pictures go on each page, in order. `alone` says which picture is wide enough to fill a page by itself. */
export function mixSplit(n: number, seed: number, alone: (i: number) => boolean = () => true): number[] {
  const rng = mulberry32(seed)
  const max = mixMax(n)
  const out: number[] = []
  let left = n
  while (left > 0) {
    // now and then one or two alone, large; a long set keeps its other pages full, or it would never end
    const least = max <= 6 ? 2 : Math.ceil(max * 0.7)
    let k = rng() < 0.15 ? 1 + Math.floor(rng() * 2) : least + Math.floor(rng() * (max - least + 1))
    if (k === out[out.length - 1]) k = k === max ? k - 1 : k + 1
    if (k === 1 && !alone(n - left)) k = out[out.length - 1] === 2 ? 3 : 2
    out.push(Math.min(k, left))
    left -= out[out.length - 1]
  }
  // what is left over is never one picture on a page of its own, unless it fills it
  const last = out.length - 1
  if (last > 0 && out[last] === 1 && out[last - 1] > 2) { out[last - 1]--; out[last]++ }
  else if (last > 0 && out[last] === 1 && !alone(n - 1)) { out[last - 1]++; out.pop() }
  return out
}

/** A page's color: mostly white, now and then ink or navy. */
export function mixGround(seed: number): 'ink' | 'navy' | undefined {
  const r = mulberry32(seed ^ 0x5bd1e995)()
  return r < 0.17 ? 'ink' : r < 0.28 ? 'navy' : undefined
}

type Tree = {i: number} | {row: boolean; kids: Tree[]}
/** width = a * height + b: what a tree measures with its gaps in it. */
type Line = {a: number; b: number}

const shape = (t: {ratio: number}) => (t.ratio > 0 && Number.isFinite(t.ratio) ? t.ratio : 1)

function line(t: Tree, ratios: number[], gap: number): Line {
  if ('i' in t) return {a: ratios[t.i], b: 0}
  const ls = t.kids.map((k) => line(k, ratios, gap))
  const gaps = gap * (ls.length - 1)
  if (t.row) return {a: ls.reduce((s, l) => s + l.a, 0), b: ls.reduce((s, l) => s + l.b, gaps)}
  const s = ls.reduce((v, l) => v + 1 / l.a, 0)
  return {a: 1 / s, b: (ls.reduce((v, l) => v + l.b / l.a, 0) - gaps) / s}
}

/** Pictures from..to cut into two to four runs, each cut again the other way. */
function grow(rng: () => number, from: number, to: number, row: boolean): Tree {
  const n = to - from
  if (n === 1) return {i: from}
  const cuts = new Set<number>()
  const want = Math.min(n, 2 + Math.floor(rng() * 3)) - 1
  while (cuts.size < want) cuts.add(from + 1 + Math.floor(rng() * (n - 1)))
  const at = [from, ...[...cuts].sort((a, b) => a - b), to]
  return {row, kids: at.slice(1).map((z, k) => grow(rng, at[k], z, !row))}
}

/** `stretch`: the parts share the whole of w x h in proportion, whatever their shapes. */
function place(t: Tree, ratios: number[], gap: number, x: number, y: number, w: number, h: number, out: Spot[], stretch = false): void {
  if ('i' in t) { out.push({i: t.i, x, y, w, h}); return }
  const sizes = t.kids.map((k) => { const l = line(k, ratios, gap); return t.row ? l.a * h + l.b : (w - l.b) / l.a })
  const by = stretch ? ((t.row ? w : h) - gap * (t.kids.length - 1)) / sizes.reduce((s, v) => s + v, 0) : 1
  for (const [at, k] of t.kids.entries()) {
    const kw = t.row ? sizes[at] * by : w, kh = t.row ? h : sizes[at] * by
    place(k, ratios, gap, x, y, kw, kh, out, stretch)
    if (t.row) x += kw + gap
    else y += kh + gap
  }
}

/** The tree as large as the box holds it; null when its gaps leave a picture nothing. */
function sized(t: Tree, ratios: number[], w: number, h: number, gap: number): {spots: Spot[]; w: number; h: number} | null {
  const l = line(t, ratios, gap)
  const fw = l.a * h + l.b <= w ? l.a * h + l.b : w
  const fh = fw === w ? (w - l.b) / l.a : h
  const spots: Spot[] = []
  place(t, ratios, gap, 0, 0, fw, fh, spots)
  return spots.every((q) => q.w > 0 && q.h > 0) ? {spots, w: fw, h: fh} : null
}

/**
  Every picture of `tiles` in a w x h box, `gap` apart. `as`: the box the way is chosen for, when the same page is also
  drawn in another shape (3:2 takes the way chosen for 16:9).
  `near`: how close to the fullest way one must fill to be picked (a deck asks for nearly all of it: no holes).
*/
export function mixFit(tiles: {ratio: number; crop?: true}[], w: number, h: number, gap: number, seed: number, as: {w: number; h: number} = {w, h}, near = 0.72): Spot[] {
  if (!tiles.length || w <= 0 || h <= 0) return []
  const ratios = tiles.map(shape)
  const rng = mulberry32(seed)
  const side = rng()
  const seen = new Map<string, {tree: Tree; fill: number; least: number}>()
  for (let d = 0; d < DRAWS; d++) {
    const tree = grow(rng, 0, tiles.length, d % 2 === 0)
    const name = JSON.stringify(tree)
    if (seen.has(name)) continue
    const s = sized(tree, ratios, as.w, as.h, gap)
    if (s) seen.set(name, {tree, fill: (s.w * s.h) / (as.w * as.h), least: Math.min(...s.spots.map((q) => Math.min(q.w, q.h)))})
  }
  const all = [...seen.values()]
  if (!all.length) return sized({i: 0}, ratios, w, h, 0)?.spots ?? []
  // no thumbnails where that can be had; then the ones that fill the page nearly as well as the best
  const most = Math.max(...all.map((c) => c.least))
  const clear = all.filter((c) => c.least >= Math.min(most, Math.max(MIN_SIDE, most * 0.58)))
  const best = Math.max(...clear.map((c) => c.fill))
  const good = clear.filter((c) => c.fill >= best * near)
  const {tree} = good[Math.floor(rng() * good.length)]
  if (tiles[0].crop) {
    const spots: Spot[] = []
    place(tree, ratios, gap, 0, 0, w, h, spots, true)
    if (spots.every((q) => q.w > 0 && q.h > 0)) return spots.sort((a, b) => a.i - b.i)
  }
  const s = sized(tree, ratios, w, h, gap) ?? sized(good[0].tree, ratios, w, h, gap)
  if (!s) return []
  // narrower than the page: on the left edge, the right edge or in the middle; lower than it: from the top
  const dx = side < 0.5 ? 0 : side < 0.8 ? w - s.w : (w - s.w) / 2
  return s.spots.map((q) => ({...q, x: q.x + dx})).sort((a, b) => a.i - b.i)
}
