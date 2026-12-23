import {BUILT_IN, cleanLatticeSpec} from './lattices'
import type {Layout} from './types'
import {SET_MODES} from './sets'
import {SCREEN_FORMATS} from './formats'

/*
  The save format. A kept layout is the full box list, never "seed N": text
  metrics differ between machines, so a seed alone does not reproduce a
  layout. It holds boxes and counts only, with placeholder content and no
  asset reference of any kind: this goes in the public Sanity dataset, and
  private client material must never reach it.
*/

const ASSET_PATTERNS = [
  /^(image|file)-[A-Za-z0-9]/i, // Sanity asset ids
  /cdn\.sanity\.io/i,
  /(^|\/)(rooms?|clients?|uploads?|private)\/[^\s]+/i, // storage keys
  /\.(jpe?g|png|webp|gif|avif|svg|mp4|mov|webm|pdf)(\?|$)/i,
]

function walk(v: unknown, found: (s: string) => void) {
  if (typeof v === 'string') found(v)
  else if (Array.isArray(v)) v.forEach((x) => walk(x, found))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { found(k); walk(x, found) }
}

/** Throws if any string in the layout looks like an asset id, a CDN link or a storage key. */
export function assertNoAssetRefs(l: Layout): void {
  walk(l, (s) => {
    if (ASSET_PATTERNS.some((re) => re.test(s))) throw new Error(`layout holds something that looks like an asset reference: ${s.slice(0, 40)}`)
  })
}

export function serializeLayout(l: Layout): string {
  assertNoAssetRefs(l)
  return JSON.stringify(l)
}

const NUMS = ['seed', 'loose', 'headerUnits', 'heightUnits'] as const
const KINDS = ['head', 'text', 'image', 'video', 'sketches']
const BOX_NUMS = ['x', 'y', 'w', 'h', 'layer', 'cols'] as const
const BOX_ID = /^[a-z0-9]{1,12}$/
const PIN_KEY = /^[A-Za-z0-9_-]{1,64}$/
const MAX_PINS = 200

export function parseLayout(s: string): Layout {
  let o: any
  try { o = JSON.parse(s) } catch { throw new Error('layout is not valid JSON') }
  if (!o || o.v !== 1) throw new Error('unknown layout version')
  if (typeof o.latticeId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(o.latticeId)) throw new Error('layout has no lattice')
  if (!(BUILT_IN as readonly string[]).includes(o.latticeId)) {
    if (!o.latticeDef) throw new Error('layout has a lattice it does not carry')
    o.latticeDef = cleanLatticeSpec(o.latticeDef) // throws if it is not a whole lattice
    if (o.latticeDef.id !== o.latticeId) throw new Error('layout lattice does not match its copy')
  }
  if (o.format !== undefined && !Object.prototype.hasOwnProperty.call(SCREEN_FORMATS, o.format)) throw new Error('layout has a bad format')
  if (!['little', 'some', 'lots'].includes(o.amount)) throw new Error('layout has no text amount')
  for (const k of NUMS) if (typeof o[k] !== 'number' || !Number.isFinite(o[k])) throw new Error(`layout is missing ${k}`)
  if (o.frames !== undefined) {
    if (!Array.isArray(o.frames) || o.frames.length > 12) throw new Error('layout has bad frames')
    o.frames = o.frames.map((f: unknown) => {
      const one = parseLayout(JSON.stringify(f))
      if (one.frames) throw new Error('a frame cannot hold frames')
      return one
    })
  }
  if (!o.inventory || typeof o.inventory !== 'object') throw new Error('layout is missing its inventory')
  if (!o.unplaced || typeof o.unplaced !== 'object') throw new Error('layout is missing unplaced')
  for (const k of ['mirror', 'flip']) if (o[k] !== undefined && typeof o[k] !== 'boolean') throw new Error(`layout has a bad ${k}`)
  if (!Array.isArray(o.boxes)) throw new Error('layout is missing its boxes')
  for (const b of o.boxes) {
    if (!b || !KINDS.includes(b.kind)) throw new Error('a box has an unknown kind')
    for (const k of BOX_NUMS) if (typeof b[k] !== 'number' || !Number.isFinite(b[k])) throw new Error(`a box is missing ${k}`)
    const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
    if (b.caption !== undefined && !(b.caption && num(b.caption.rows))) throw new Error('a box has a bad caption')
    if (b.tiles !== undefined && !num(b.tiles)) throw new Error('a box has bad tiles')
    if (b.rows !== undefined && !num(b.rows)) throw new Error('a box has bad rows')
    if (b.set !== undefined && !SET_MODES.some((m) => m.id === b.set)) throw new Error('a box has a bad set')
    if (b.tcols !== undefined && !num(b.tcols)) throw new Error('a box has a bad column count')
    if (b.from !== undefined && b.from !== 'pages' && b.from !== 'post') throw new Error('a box has a bad source')
  }
  const seen = new Set<string>()
  for (const b of o.boxes) {
    if (b.id === undefined) continue
    if (typeof b.id !== 'string' || !BOX_ID.test(b.id)) throw new Error('a box has a bad id')
    if (seen.has(b.id)) throw new Error('two boxes have the same id')
    seen.add(b.id)
  }
  if (o.forPost !== undefined) {
    const f = o.forPost
    if (!f || typeof f !== 'object' || Array.isArray(f) || !KINDS.every((k) => Number.isInteger(f[k]) && f[k] >= 0)) throw new Error('layout has bad post counts')
  }
  if (o.pins !== undefined) {
    if (!o.pins || typeof o.pins !== 'object' || Array.isArray(o.pins)) throw new Error('layout has bad pins')
    const entries = Object.entries(o.pins)
    if (entries.length > MAX_PINS) throw new Error('layout has too many pins')
    for (const [k, v] of entries) if (!PIN_KEY.test(k) || typeof v !== 'string' || !BOX_ID.test(v)) throw new Error('layout has a bad pin')
  }
  assertNoAssetRefs(o)
  return o as Layout
}
