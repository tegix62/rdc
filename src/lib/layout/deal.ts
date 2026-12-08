import {mulberry32, normalizeInventory} from './rng'
import {layerEdges} from './lattices'
import type {Box, ColumnLayer, Inventory, Kind, Lattice, Layout, Measure, TextAmount} from './types'

/*
  The dealer: seeded chance over a lattice and a count of pieces. It never
  scores or ranks a layout; the only preferences are the geometric rules
  (shared axes, tops on shared row lines) the trials taught.

  Coordinates are whole lattice units and page-absolute: the header strip is
  y in [0, headerUnits), the body starts at headerUnits.
*/

const GAP = 2
const MIN_TEXT_UNITS = 13 // 120 px at 10 px per unit
const MAX_ROWS = 120
const MAX_PICTURE_UNITS = 46
const PICTURES: Kind[] = ['image', 'video']

/* [h / w, weight]: 4:5 and 5:4 carry 68 of 100, the rest are the breaks from the rule */
const ASPECTS: [number, number][] = [
  [5 / 4, 34], [4 / 5, 34], [1, 8], [2 / 3, 6], [3 / 2, 3], [3 / 4, 4], [4 / 3, 3], [9 / 16, 5], [16 / 9, 3],
]

const clampRows = (n: number): number => (Number.isFinite(n) ? Math.min(MAX_ROWS, Math.max(2, Math.ceil(n))) : 2)

interface Cand {
  li: number; k: number; x: number; w: number; y: number; h: number; rows?: number; tcols?: number
}

export function deal(input: {
  lattice: Lattice; inventory: Inventory; seed: number; loose: number; amount: TextAmount; measure: Measure
  /** Boxes held where they are (locked); the rest of the inventory is dealt around them. */
  fixed?: Box[]
  /** The header strip never shrinks below this, so held boxes stay clear of it. */
  headerFloor?: number
}): Layout {
  const {lattice, measure, amount} = input
  const loose = Math.min(1, Math.max(0, Number.isFinite(input.loose) ? input.loose : 0))
  const inventory = normalizeInventory(input.inventory)
  const rng = mulberry32(input.seed)
  const W = lattice.widthUnits
  const edges = lattice.layers.map(layerEdges)
  const squares = lattice.squareUnits !== null
  const period = (lattice.squareUnits ?? 0) + GAP

  /* held boxes count against the inventory; the rest is dealt around them */
  const held = (input.fixed ?? []).map((b) => ({...b}))
  const rem: Inventory = {...inventory}
  for (const f of held) {
    if (f.kind === 'sketches') rem.sketches = 0
    else rem[f.kind] = Math.max(0, rem[f.kind] - 1)
  }
  const heldHeads = held.filter((b) => b.kind === 'head')
  const heldBody = held.filter((b) => b.kind !== 'head')

  /* headers first, stacked in the strip above the body */
  const boxes: Box[] = [...heldHeads]
  let hy = heldHeads.reduce((m, b) => Math.max(m, b.y + b.h + GAP), 0)
  for (let i = 0; i < rem.head; i++) {
    /* the first header is big, the rest smaller; the size is a chance pick, in rows of leading */
    const size = i === 0 ? [5, 6, 8][Math.floor(rng() * 3)] : [2, 3][Math.floor(rng() * 2)]
    const h = Math.min(60, Math.max(1, Math.ceil(Number(measure.headRows(W, size)) || 1)))
    boxes.push({kind: 'head', x: 0, y: hy, w: W, h, layer: 0, cols: lattice.layers[0].count, rows: size})
    hy += h + GAP
  }
  const headerUnits = Math.max(lattice.headerUnits, hy, input.headerFloor ?? 0)
  const Y0 = headerUnits

  /* the pieces, shuffled by seed */
  const pieces: Kind[] = []
  for (let i = 0; i < rem.image; i++) pieces.push('image')
  for (let i = 0; i < rem.text; i++) pieces.push('text')
  for (let i = 0; i < rem.video; i++) pieces.push('video')
  if (rem.sketches > 0) pieces.push('sketches')
  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[pieces[i], pieces[j]] = [pieces[j], pieces[i]]
  }

  const sky = new Array<number>(W).fill(Y0 - GAP)
  const used = new Set<number>()
  const unplaced: Partial<Record<Kind, number>> = {}
  let bottom = Y0 + (squares ? lattice.squareUnits! : 58)

  const skyMax = (x: number, w: number) => {
    let m = -Infinity
    for (let u = x; u < x + w; u++) m = Math.max(m, sky[u])
    return m
  }
  const pos = (l: ColumnLayer, g: number) => Y0 + Math.floor(g / l.count) * period + (g % l.count) * (l.colUnits + l.gapUnits)
  /* first row line at or below `from` where k rows fit (inside one square if `within`) */
  const snap = (l: ColumnLayer, from: number, k: number, within: boolean) => {
    for (let g = Math.max(0, Math.floor((from - Y0) / period) * l.count); ; g++) {
      if (pos(l, g) < from) continue
      if (within && (g % l.count) + k > l.count) continue
      return {y: pos(l, g), h: pos(l, g + k - 1) + l.colUnits - pos(l, g)}
    }
  }

  const foot0 = (b: Box) => ({x: b.x, y: b.y, w: b.w, h: b.h + (b.caption ? b.caption.rows : 0)})
  for (const b of heldBody) {
    boxes.push(b)
    used.add(b.y)
    const f = foot0(b)
    for (let u = Math.max(0, f.x); u < Math.min(W, f.x + f.w); u++) sky[u] = Math.max(sky[u], f.y + f.h)
    bottom = Math.max(bottom, f.y + f.h)
  }

  const textual = (b: Box) => b.kind === 'text' || b.kind === 'head' || b.kind === 'sketches'
  const foot = (b: {x: number; y: number; w: number; h: number; caption?: {rows: number}}) => ({
    x: b.x, y: b.y, w: b.w, h: b.h + (b.caption ? b.caption.rows : 0),
  })
  const clearOfText = (r: {x: number; y: number; w: number; h: number}) =>
    !boxes.some((o) => textual(o) && r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h)

  for (const kind of pieces) {
    const pieceSeed = Math.floor(rng() * 2147483647)
    /* a picture's shape: mostly the site's 4:5 and 5:4, now and then something else (h / w) */
    let roll = rng() * 100
    let ratio = 1
    for (const [r, wt] of ASPECTS) { ratio = r; if ((roll -= wt) < 0) break }
    ratio = Math.min(ratio, 1.5) // 9:16 is 2:3 at most
    const hasCaption = PICTURES.includes(kind) && rng() < 0.6
    const rangeRoll = rng()
    const ranges: [number, number][] =
      kind === 'text' ? [[MIN_TEXT_UNITS, 30], [28, 40]] :
      kind === 'video' ? [[28, 58], [38, 58]] :
      [[8, 18], [18, 30], [28, 40], [38, 58]]
    /* small and middling sizes are the usual; the very large ones are the exception */
    const weights = kind === 'text' ? [0.6, 0.4] : kind === 'video' ? [0.65, 0.35] : [0.38, 0.32, 0.2, 0.1]
    let pick = 0
    for (let acc = weights[0]; pick < weights.length - 1 && rangeRoll >= acc; acc += weights[++pick]);
    const [lo, hi] = ranges[pick]
    /* rows include one unit of air between the picture and its caption */
    const capCache = new Map<number, number>()
    const capRows = (w: number) => {
      if (!capCache.has(w)) capCache.set(w, 1 + Math.max(1, Math.ceil(Number(measure.captionRows(w)) || 1)))
      return capCache.get(w)!
    }
    const txtCache = new Map<string, number>()

    const cands: Cand[] = []
    for (let li = 0; li < lattice.layers.length; li++) {
      const l = lattice.layers[li]
      if (kind === 'text' && squares && l.count > 4) continue
      if (kind === 'sketches' && !l.tracks && l.colUnits !== 8) continue
      const e = edges[li]
      for (let i = 0; i < l.count; i++) {
        for (let k = 1; i + k <= l.count; k++) {
          const x = e.starts[i]
          const w = e.ends[i + k - 1] - x
          if (kind === 'text' && w < MIN_TEXT_UNITS) continue
          if (kind === 'sketches') {
            let ok = k <= inventory.sketches
            for (let t = i; t < i + k; t++) if (e.ends[t] - e.starts[t] !== 8) ok = false
            if (!ok) continue
          }
          let h: number
          let rows: number | undefined
          let tcols: number | undefined
          if (kind === 'sketches') {
            rows = Math.ceil(inventory.sketches / k)
            h = rows * 8 + (rows - 1) * GAP
          } else if (kind === 'text') {
            /* the type runs in the lattice columns the box spans, when each is wide enough to read */
            const colW = l.tracks ? 0 : l.colUnits
            tcols = colW >= MIN_TEXT_UNITS ? k : 1
            const key = `${w}:${tcols}`
            if (!txtCache.has(key)) txtCache.set(key, clampRows(measure.textRows(w, tcols, amount, pieceSeed)))
            const lines = txtCache.get(key)!
            h = lines
            if (squares) {
              rows = 1
              while (rows * l.colUnits + (rows - 1) * l.gapUnits < lines) rows++
            }
          } else if (kind === 'video') {
            h = Math.max(1, Math.round((w * 9) / 16))
            if (squares) rows = Math.max(1, Math.round((k * 9) / 16))
          } else {
            h = Math.max(1, Math.round(w * ratio))
            /* on Gerstner a picture is a block of modules: as many rows as come nearest the shape, never more than one square holds */
            if (squares) {
              rows = 1
              let off = Infinity
              for (let r = 1; r <= l.count; r++) {
                const d = Math.abs((r * l.colUnits + (r - 1) * l.gapUnits) / w - ratio)
                if (d < off) { off = d; rows = r }
              }
            }
          }
          const need = skyMax(x, w) + GAP
          let y = need
          if (squares && !l.tracks && rows !== undefined) {
            const s = snap(l, need, rows, false)
            y = s.y
            h = s.h
          }
          cands.push({li, k, x, w, y, h, rows, tcols})
        }
      }
    }
    if (cands.length === 0) {
      unplaced[kind] = (unplaced[kind] ?? 0) + (kind === 'sketches' ? inventory.sketches : 1)
      continue
    }
    const inRange = cands.filter((c) => c.w >= lo && c.w <= hi)
    /* a picture is at most about a screen tall: a 58-wide portrait is not a picture, it is a wall */
    const okSize = (c: Cand) => !PICTURES.includes(kind) || (c.h <= MAX_PICTURE_UNITS && (kind !== 'image' || c.h / c.w <= 1.5))
    const sane = (list: Cand[]) => {
      const fit = list.filter(okSize)
      if (fit.length) return fit
      /* nothing in this size range is sane at this shape: take it from any range, else the shortest there is */
      const any = cands.filter(okSize)
      if (any.length) return any
      const low = Math.min(...cands.map((c) => c.h / c.w))
      return cands.filter((c) => c.h / c.w <= low + 0.15)
    }
    /* a picture takes the shape it rolled when some spot in its size range can make it; the nearer, the better */
    const near = (list: Cand[], tol: number) => (kind === 'image' ? list.filter((c) => Math.abs(c.h / c.w - ratio) <= tol) : [])
    const base = sane(inRange.length ? inRange : cands)
    const tight = near(base, 0.12)
    const loosely = near(base, 0.3)
    const pool = tight.length ? tight : loosely.length ? loosely : base
    let best = pool[0]
    let bestScore = Infinity
    for (const c of pool) {
      /* air stranded under a box, averaged across its width, counts against the spot */
      let stranded = 0
      for (let u = c.x; u < c.x + c.w; u++) stranded += Math.max(0, c.y - (sky[u] + GAP))
      stranded /= c.w
      const shape = kind === 'image' ? Math.abs(c.h / c.w - ratio) * 4 : 0
      const columns = kind === 'text' && (c.tcols ?? 1) > 1 ? 4 : 0 // text likes to run in columns, softly
      const score = c.y - (used.has(c.y) ? 8 : 0) + c.h * 1.0 + shape + stranded * 1.0 - columns + rng() * (3 + loose * 14)
      if (score < bestScore) { best = c; bestScore = score }
    }

    const box: Box = {kind, x: best.x, y: best.y, w: best.w, h: best.h, layer: best.li, cols: best.k}
    if (best.rows !== undefined && kind !== 'image') box.rows = best.rows
    if (best.tcols !== undefined) box.tcols = best.tcols
    if (kind === 'sketches') box.tiles = inventory.sketches
    if (hasCaption) box.caption = {rows: capRows(best.w)}

    /* Loose: break the lattice, pictures only, and always say so */
    if (loose >= 0.6 && PICTURES.includes(kind) && rng() < (loose - 0.5) * 1.2) {
      const which = Math.floor(rng() * 3)
      const mag = 1 + Math.floor(rng() * 3)
      const dir = rng() < 0.5 ? -1 : 1
      const trial = {...box}
      if (which === 0) trial.x = Math.min(W - box.w, Math.max(0, box.x + dir * mag))
      else if (which === 1) trial.h = dir < 0 ? Math.round((box.w * 3) / 4) : Math.round((box.w * 4) / 3)
      else trial.y = Math.max(Y0, box.y - mag * 2)
      const changed = trial.x !== box.x || trial.h !== box.h || trial.y !== box.y
      if (changed && clearOfText(foot(trial))) {
        box.x = trial.x; box.h = trial.h; box.y = trial.y
        box.off = true
      }
    }

    boxes.push(box)
    used.add(best.y)
    const f = foot(box)
    for (let u = f.x; u < f.x + f.w; u++) sky[u] = Math.max(sky[u], f.y + f.h)
    bottom = Math.max(bottom, f.y + f.h)
  }

  return {
    v: 1, latticeId: lattice.id, ...(lattice.def ? {latticeDef: lattice.def} : {}), seed: input.seed, loose, amount, inventory,
    boxes, headerUnits, heightUnits: bottom, unplaced,
  }
}
