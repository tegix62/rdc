import type {ColumnLayer, Lattice, LatticeSpec} from './types'

/** n equal columns across widthUnits with whole-unit gaps; throws if it does not divide. */
export function columnLayer(count: number, widthUnits = 58, gapUnits = 2): ColumnLayer {
  const col = (widthUnits - (count - 1) * gapUnits) / count
  if (!Number.isInteger(count) || count < 1 || !Number.isInteger(col) || col < 1) {
    throw new Error(`${count} columns do not divide ${widthUnits} units with ${gapUnits}-unit gaps`)
  }
  return {count, colUnits: col, gapUnits}
}

/** Unequal tracks laid left to right with a fixed gap. */
export function trackLayer(widths: number[], gapUnits: number): {starts: number[]; ends: number[]} {
  const starts: number[] = []
  const ends: number[] = []
  let x = 0
  for (const w of widths) {
    starts.push(x)
    ends.push(x + w)
    x += w + gapUnits
  }
  return {starts, ends}
}

/** Start and end of every column of one layer. */
export function layerEdges(l: ColumnLayer): {starts: number[]; ends: number[]} {
  if (l.tracks) return trackLayer(l.tracks, l.gapUnits)
  const starts: number[] = []
  const ends: number[] = []
  for (let i = 0; i < l.count; i++) {
    starts.push(i * (l.colUnits + l.gapUnits))
    ends.push(i * (l.colUnits + l.gapUnits) + l.colUnits)
  }
  return {starts, ends}
}

const uniqSorted = (a: number[]) => [...new Set(a)].sort((x, y) => x - y)

function fromLayers(layers: ColumnLayer[]) {
  const starts: number[] = []
  const ends: number[] = []
  for (const l of layers) {
    for (let i = 0; i < l.count; i++) {
      const s = i * (l.colUnits + l.gapUnits)
      starts.push(s)
      ends.push(s + l.colUnits)
    }
  }
  return {starts: uniqSorted(starts), ends: uniqSorted(ends)}
}

const mobileLayers = [2, 3, 4, 5, 6].map((n) => columnLayer(n))
const sixLayers = [columnLayer(6)]
const railWidths = [4, 12, 8, 8, 8, 8]
const rail = trackLayer(railWidths, 2)
/* The client room's columns: a 10rem rail, then 5fr and 7fr of what is left, on 58 units (16 + 16 + 22 with 2-unit gaps),
   with six equal columns as the finer layer for the words and thumbnails. */
const roomTracks = [16, 16, 22]
const roomLayers: ColumnLayer[] = [{count: 3, colUnits: 16, gapUnits: 2, tracks: roomTracks}, columnLayer(6)]
const roomEdges = roomLayers.map(layerEdges)

/* A blog post: the 52rem article column (52 units), one, two or three columns across it. */
const postLayers = [1, 2, 3].map((n) => columnLayer(n, 52))

export const LATTICES: Record<string, Lattice> = {
  mobile: {
    id: 'mobile', name: 'Gerstner', unitPx: 10, widthUnits: 58, headerUnits: 10, squareUnits: 58,
    layers: mobileLayers, ...fromLayers(mobileLayers),
  },
  six: {
    id: 'six', name: 'Six', unitPx: 10, widthUnits: 58, headerUnits: 10, squareUnits: null,
    layers: sixLayers, ...fromLayers(sixLayers),
  },
  rail: {
    id: 'rail', name: 'Tufte', unitPx: 10, widthUnits: 58, headerUnits: 10, squareUnits: null,
    layers: [{count: railWidths.length, colUnits: 8, gapUnits: 2, tracks: railWidths}],
    starts: rail.starts, ends: rail.ends,
  },
  room: {
    id: 'room', name: 'Room', unitPx: 10, widthUnits: 58, headerUnits: 10, squareUnits: null,
    layers: roomLayers, starts: uniqSorted(roomEdges.flatMap((e) => e.starts)), ends: uniqSorted(roomEdges.flatMap((e) => e.ends)),
  },
  post: {
    id: 'post', name: 'Post', unitPx: 10, widthUnits: 52, headerUnits: 6, squareUnits: null,
    layers: postLayers, ...fromLayers(postLayers),
  },
}

/** The lattices that ship with the tool; the rest are Chris's own. */
export const BUILT_IN = ['mobile', 'six', 'rail', 'room', 'post'] as const

/**
 * Every run of whole columns, once. A piece belongs to one layer: on Gerstner two of five columns, never a start of one
 * set and an end of another, which would be a width the grid does not have.
 */
export function spansOf(lat: Lattice): {x: number; w: number}[] {
  const seen = new Map<string, {x: number; w: number}>()
  for (const l of lat.layers) {
    const {starts, ends} = layerEdges(l)
    starts.forEach((x, i) => ends.slice(i).forEach((e) => seen.set(`${x}:${e}`, {x, w: e - x})))
  }
  return [...seen.values()]
}

export type Guide = {pos: number; mark: 'start' | 'end' | 'both'}

/** One guide per distinct position; `both` where a start and an end coincide. */
export function guideLines(l: Lattice): Guide[] {
  const s = new Set(l.starts)
  const e = new Set(l.ends)
  return uniqSorted([...s, ...e]).map((pos) => ({pos, mark: s.has(pos) && e.has(pos) ? 'both' : s.has(pos) ? 'start' : 'end'}))
}

/** A right edge ends at x, so its line is drawn one pixel left of it. */
export function guidePx(g: Guide, unitPx: number): number {
  return g.mark === 'end' ? g.pos * unitPx - 1 : g.pos * unitPx
}

const whole = (v: unknown, lo: number, hi: number, what: string): number => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) throw new Error(`${what} must be a whole number from ${lo} to ${hi}`)
  return n
}

/** A lattice spec checked and made whole; throws a plain sentence saying what is wrong. Every layer must fill the width exactly. */
export function cleanLatticeSpec(raw: unknown): LatticeSpec {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>
  const name = typeof o.name === 'string' ? o.name.replace(/[<>"]/g, '').trim().slice(0, 40) : ''
  if (!name) throw new Error('The lattice needs a name')
  const id = typeof o.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(o.id) ? o.id : ''
  if (!id) throw new Error('The lattice has no id')
  const unitPx = whole(o.unitPx, 4, 20, 'Unit')
  const widthUnits = whole(o.widthUnits, 12, 120, 'Width')
  const headerUnits = whole(o.headerUnits, 0, 60, 'Header')
  if (!Array.isArray(o.layers) || o.layers.length < 1 || o.layers.length > 8) throw new Error('A lattice has 1 to 8 layers')
  const layers: ColumnLayer[] = o.layers.map((l: any, i: number) => {
    const at = `Layer ${i + 1}`
    const gapUnits = whole(l?.gapUnits, 0, 10, `${at} gap`)
    if (Array.isArray(l?.tracks) && l.tracks.length > 0) {
      if (l.tracks.length > 16) throw new Error(`${at} has more than 16 tracks`)
      const tracks = l.tracks.map((t: unknown) => whole(t, 1, widthUnits, `${at} track`))
      const sum = tracks.reduce((a: number, b: number) => a + b, 0) + (tracks.length - 1) * gapUnits
      if (sum !== widthUnits) throw new Error(`${at} is ${sum} units wide, not ${widthUnits}`)
      const usual = [...tracks].sort((a, b) => tracks.filter((t: number) => t === b).length - tracks.filter((t: number) => t === a).length)[0]
      return {count: tracks.length, colUnits: usual, gapUnits, tracks}
    }
    const count = whole(l?.count, 1, 24, `${at} columns`)
    const colUnits = whole(l?.colUnits, 1, widthUnits, `${at} column`)
    const sum = count * colUnits + (count - 1) * gapUnits
    if (sum !== widthUnits) throw new Error(`${at} is ${sum} units wide, not ${widthUnits}`)
    return {count, colUnits, gapUnits}
  })
  return {id, name, unitPx, widthUnits, headerUnits, layers}
}

/** The working lattice for a spec: every column start and end of every layer, no repeating squares. */
export function buildLattice(spec: LatticeSpec): Lattice {
  const starts: number[] = []
  const ends: number[] = []
  for (const l of spec.layers) {
    const e = layerEdges(l)
    starts.push(...e.starts)
    ends.push(...e.ends)
  }
  return {
    id: spec.id, name: spec.name, unitPx: spec.unitPx, widthUnits: spec.widthUnits, headerUnits: spec.headerUnits,
    squareUnits: null, layers: spec.layers, starts: uniqSorted(starts), ends: uniqSorted(ends), def: spec,
  }
}
