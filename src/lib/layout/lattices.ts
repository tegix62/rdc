import type {ColumnLayer, Lattice} from './types'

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

export const LATTICES: Record<Lattice['id'], Lattice> = {
  mobile: {
    id: 'mobile', name: 'Mobile', unitPx: 10, widthUnits: 58, headerUnits: 10, squareUnits: 58,
    layers: mobileLayers, ...fromLayers(mobileLayers),
  },
  six: {
    id: 'six', name: 'Six', unitPx: 10, widthUnits: 58, headerUnits: 10, squareUnits: null,
    layers: sixLayers, ...fromLayers(sixLayers),
  },
  rail: {
    id: 'rail', name: 'Rail', unitPx: 10, widthUnits: 58, headerUnits: 10, squareUnits: null,
    layers: [{count: railWidths.length, colUnits: 8, gapUnits: 2, tracks: railWidths}],
    starts: rail.starts, ends: rail.ends,
  },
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
