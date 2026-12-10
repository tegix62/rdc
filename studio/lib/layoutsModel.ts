/*
  The Layouts tool's state, with no React in it so scripts/test-layout-core.mjs
  can check it. The tool deals the wall (chance, with real text measured in
  the browser) and hands it to `deal`; everything else is a pure reducer.
*/
import {deal} from '../../src/lib/layout/deal'
import {LATTICES, buildLattice} from '../../src/lib/layout/lattices'
import {normalizeInventory} from '../../src/lib/layout/rng'
import type {Inventory, Kind, Lattice, Layout, Measure, TextAmount} from '../../src/lib/layout/types'

/** The lattice a layout was dealt on: Chris's own travel inside the layout, the built-in ones by id. */
export const layoutLattice = (l: Layout): Lattice => (l.latticeDef ? buildLattice(l.latticeDef) : LATTICES[l.latticeId])
/** The lattice a state points at: his own saved ones first, then the built-in ones. */
export const latticeOf = (s: {custom: Record<string, Lattice>}, id: string): Lattice => s.custom[id] ?? LATTICES[id]

export type ViewKey = 'baseline' | 'columns' | 'values' | 'mirror' | 'flip'

export interface State {
  lattice: string
  custom: Record<string, Lattice> // lattices Chris built, by id
  inventory: Inventory
  loose: number
  amount: TextAmount
  wall: Layout[]
  selected: number
  view: Record<ViewKey, boolean>
  frames: Record<number, Layout[]> // narrower frames of a wall layout, each on its own lattice; the layout itself is frame 0
  frame: number // the frame being worked on: 0 is the layout, 1.. its frames
  edits: Record<number, Layout> // hand edits, by wall index; the wall keeps what was dealt
  free: boolean // snapping off for the whole layout
  kept: Layout[]
  keptIds: string[] // the saved document behind each kept layout ('' if none)
  openedFrom: Record<number, number> // wall index -> kept index, for a kept layout reopened to edit
}

export type Action =
  | {type: 'setLattice'; id: string}
  | {type: 'setCustom'; lattices: Lattice[]}
  | {type: 'step'; kind: Kind; delta: number}
  | {type: 'setLoose'; value: number}
  | {type: 'setAmount'; amount: TextAmount}
  | {type: 'deal'; wall: Layout[]}
  | {type: 'select'; index: number}
  | {type: 'toggle'; key: ViewKey}
  | {type: 'setEdit'; index: number; layout: Layout}
  | {type: 'resetEdit'; index: number}
  | {type: 'setInventory'; inventory: Inventory}
  | {type: 'toggleFree'}
  | {type: 'addFrame'; layout: Layout}
  | {type: 'setFrame'; frame: number}
  | {type: 'removeFrame'}
  | {type: 'toggleLock'; box: number}
  | {type: 'keep'; id?: string}
  | {type: 'unkeep'; index: number}
  | {type: 'openKept'; index: number}
  | {type: 'replaceKept'; index: number}
  | {type: 'loadKept'; layouts: Layout[]; ids: string[]}

/** The layout as it is being viewed: Mirror and Flip ride along when on, the boxes stay as dealt. */
export function withView(l: Layout, view: {mirror: boolean; flip: boolean}): Layout {
  const out: Layout = JSON.parse(JSON.stringify(l))
  if (view.mirror) out.mirror = true
  if (view.flip) out.flip = true
  return out
}

export const initialState = (): State => ({
  lattice: 'mobile',
  custom: {},
  inventory: {head: 1, text: 2, image: 4, video: 0, sketches: 0},
  loose: 0,
  amount: 'some',
  wall: [],
  selected: 0,
  view: {baseline: false, columns: true, values: false, mirror: false, flip: false},
  frames: {},
  frame: 0,
  edits: {},
  free: false,
  kept: [],
  keptIds: [],
  openedFrom: {},
})

/** The wall layout itself (frame 0): the hand edit if there is one, else what was dealt. */
export const mainLayout = (s: State): Layout | undefined => s.edits[s.selected] ?? s.wall[s.selected]
/** What the working pane shows: the layout, or the frame being worked on. */
export const currentLayout = (s: State): Layout | undefined =>
  s.frame > 0 ? s.frames[s.selected]?.[s.frame - 1] ?? mainLayout(s) : mainLayout(s)
/** What Keep saves: the layout with all its frames. */
export function keptLayout(s: State): Layout | undefined {
  const m = mainLayout(s)
  if (!m) return undefined
  const f = s.frames[s.selected]
  return f && f.length ? {...JSON.parse(JSON.stringify(m)), frames: JSON.parse(JSON.stringify(f))} : m
}
/** The state with the layout being worked on replaced. */
function put(s: State, layout: Layout): State {
  if (s.frame > 0 && s.frames[s.selected]?.[s.frame - 1]) {
    return {...s, frames: {...s.frames, [s.selected]: s.frames[s.selected].map((x, i) => (i === s.frame - 1 ? layout : x))}}
  }
  return {...s, edits: {...s.edits, [s.selected]: layout}}
}

export function reduce(s: State, a: Action): State {
  switch (a.type) {
    case 'setCustom': {
      const custom: Record<string, Lattice> = {}
      for (const l of a.lattices) custom[l.id] = l
      /* a lattice that was deleted or changed under the wall clears it, as picking a lattice does */
      const gone = !LATTICES[s.lattice] && !custom[s.lattice]
      const changed = !!custom[s.lattice] && JSON.stringify(custom[s.lattice].def) !== JSON.stringify(s.custom[s.lattice]?.def)
      return gone ? {...s, custom, lattice: 'mobile', wall: [], edits: {}, frames: {}, frame: 0, openedFrom: {}, selected: 0}
        : changed && s.wall.length ? {...s, custom, wall: [], edits: {}, frames: {}, frame: 0, openedFrom: {}, selected: 0} : {...s, custom}
    }
    case 'setLattice':
      if (!latticeOf(s, a.id)) return s
      return {...s, lattice: a.id, wall: [], edits: {}, frames: {}, frame: 0, openedFrom: {}, selected: 0}
    case 'step': {
      const by = a.kind === 'sketches' ? 4 : 1
      return {...s, inventory: normalizeInventory({...s.inventory, [a.kind]: s.inventory[a.kind] + a.delta * by})}
    }
    case 'setInventory':
      return {...s, inventory: normalizeInventory(a.inventory)}
    case 'setLoose':
      return {...s, loose: Math.min(1, Math.max(0, a.value))}
    case 'setAmount':
      return {...s, amount: a.amount}
    case 'deal':
      return {...s, wall: a.wall, edits: {}, frames: {}, frame: 0, openedFrom: {}, selected: 0}
    case 'select':
      return a.index >= 0 && a.index < s.wall.length ? {...s, selected: a.index, frame: 0} : s
    case 'toggle':
      return {...s, view: {...s.view, [a.key]: !s.view[a.key]}}
    case 'setEdit':
      return a.index === s.selected ? put(s, a.layout) : {...s, edits: {...s.edits, [a.index]: a.layout}}
    case 'resetEdit': {
      const {[a.index]: _gone, ...rest} = s.edits
      return {...s, edits: rest}
    }
    case 'toggleFree':
      return {...s, free: !s.free}
    case 'addFrame': {
      if (!mainLayout(s) || (s.frames[s.selected]?.length ?? 0) >= 12) return s
      const list = [...(s.frames[s.selected] ?? []), a.layout]
      return {...s, frames: {...s.frames, [s.selected]: list}, frame: list.length}
    }
    case 'setFrame':
      return a.frame >= 0 && a.frame <= (s.frames[s.selected]?.length ?? 0) ? {...s, frame: a.frame} : s
    case 'removeFrame': {
      if (s.frame < 1) return s
      const list = (s.frames[s.selected] ?? []).filter((_, i) => i !== s.frame - 1)
      return {...s, frames: {...s.frames, [s.selected]: list}, frame: 0}
    }
    case 'toggleLock': {
      const l = currentLayout(s)
      if (!l || a.box < 0 || a.box >= l.boxes.length) return s
      const out: Layout = JSON.parse(JSON.stringify(l))
      if (out.boxes[a.box].locked) delete out.boxes[a.box].locked
      else out.boxes[a.box].locked = true
      return put(s, out)
    }
    case 'keep': {
      const l = keptLayout(s)
      return l ? {...s, kept: [...s.kept, withView(l, s.view)], keptIds: [...s.keptIds, a.id ?? '']} : s
    }
    case 'loadKept':
      return {...s, kept: a.layouts, keptIds: a.ids}
    case 'unkeep': {
      const openedFrom: Record<number, number> = {}
      for (const [w, k] of Object.entries(s.openedFrom)) if (k !== a.index) openedFrom[Number(w)] = k > a.index ? k - 1 : k
      return {...s, openedFrom, kept: s.kept.filter((_, i) => i !== a.index), keptIds: s.keptIds.filter((_, i) => i !== a.index)}
    }
    case 'openKept': {
      const k = s.kept[a.index]
      if (!k) return s
      /* the lattice follows the kept layout; its mirror and flip become the view, so Keep puts them back */
      const layout: Layout = JSON.parse(JSON.stringify(k))
      delete layout.mirror
      delete layout.flip
      const frames = layout.frames ?? []
      delete layout.frames
      for (const f of frames) { delete f.mirror; delete f.flip }
      let custom = k.latticeDef && !s.custom[k.latticeId] ? {...s.custom, [k.latticeId]: buildLattice(k.latticeDef)} : s.custom
      for (const f of frames) if (f.latticeDef && !custom[f.latticeId]) custom = {...custom, [f.latticeId]: buildLattice(f.latticeDef)}
      const wall = s.lattice === k.latticeId ? s.wall : []
      const at = wall.length
      return {
        ...s, custom, lattice: k.latticeId, wall: [...wall, layout], selected: at, frame: 0,
        frames: {...(s.lattice === k.latticeId ? s.frames : {}), ...(frames.length ? {[at]: frames} : {})},
        edits: s.lattice === k.latticeId ? s.edits : {},
        openedFrom: {...(s.lattice === k.latticeId ? s.openedFrom : {}), [at]: a.index},
        view: {...s.view, mirror: !!k.mirror, flip: !!k.flip},
      }
    }
    case 'replaceKept': {
      const l = keptLayout(s)
      if (!l || a.index < 0 || a.index >= s.kept.length) return s
      return {...s, kept: s.kept.map((x, i) => (i === a.index ? withView(l, s.view) : x))}
    }
  }
}

/** A wall of layouts dealt from consecutive seeds; the same counts, lattice and dials throughout. */
export function dealWall(s: State, measure: Measure, baseSeed: number, count: number): Layout[] {
  const out: Layout[] = []
  for (let i = 0; i < count; i++) {
    out.push(deal({lattice: latticeOf(s, s.lattice), inventory: s.inventory, seed: baseSeed + i, loose: s.loose, amount: s.amount, measure}))
  }
  return out
}

/** The selected layout dealt again from a new seed, with every locked box held exactly where it is. */
export function rerollLayout(s: State, measure: Measure, seed: number): Layout | undefined {
  const cur = currentLayout(s)
  if (!cur) return undefined
  const fixed = cur.boxes.filter((b) => b.locked)
  const out = deal({
    lattice: layoutLattice(cur), inventory: cur.inventory, seed, loose: cur.loose, amount: cur.amount, measure,
    fixed, headerFloor: cur.headerUnits,
  })
  return out
}

/** The layout without box `i`; the inventory it records goes down with it. */
export function removeBox(l: Layout, i: number): Layout {
  if (i < 0 || i >= l.boxes.length) return l
  const out: Layout = JSON.parse(JSON.stringify(l))
  const [gone] = out.boxes.splice(i, 1)
  if (gone.kind === 'sketches') out.inventory.sketches = 0
  else out.inventory[gone.kind] = Math.max(0, out.inventory[gone.kind] - 1)
  return out
}

/**
  One more piece, dealt around everything already there (every box is held).
  A header that would push the body down does not fit the strip: undefined.
*/
export function addPiece(l: Layout, kind: Kind, measure: Measure, amount: TextAmount, seed: number): Layout | undefined {
  /* one sketches box a layout (the dealer places one); a new one is 6 tiles, given the plain grid so a post may fill it */
  if (kind === 'sketches' && (l.boxes.some((b) => b.kind === 'sketches') || l.inventory.sketches > 0)) return undefined
  const out = deal({
    lattice: layoutLattice(l), inventory: {...l.inventory, [kind]: kind === 'sketches' ? 6 : l.inventory[kind] + 1}, seed, loose: l.loose, amount,
    measure, fixed: l.boxes, headerFloor: l.headerUnits,
  })
  if (out.headerUnits > l.headerUnits) return undefined
  if (kind === 'sketches') {
    const i = out.boxes.findIndex((b) => b.kind === 'sketches')
    if (i < 0) return undefined
    out.boxes[i] = {...out.boxes[i], set: 'grid'}
  }
  return out
}

/** The layout's pieces dealt again on another lattice, from the rules: a frame to recompose by hand. */
export function dealFrame(s: State, lattice: Lattice, measure: Measure, seed: number): Layout | undefined {
  const m = mainLayout(s)
  if (!m) return undefined
  return deal({lattice, inventory: m.inventory, seed, loose: m.loose, amount: m.amount, measure})
}
