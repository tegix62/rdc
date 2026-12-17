/*
  Chris's own lattices (the Layouts tool saves them in Sanity as latticeDef documents), offered as grids in Rooms.
  Read with a plain fetch of the public dataset so the Studio and the standalone phone page get the same list. A lattice
  the deck cannot use (not 58 units wide, no layer of 3 to 8 columns) is left out. The chosen one is copied into the
  update's settings, so a room never needs Sanity to draw.
*/
import {useEffect, useState} from 'react'
import {deckSpec} from '../../../src/lib/rooms/deckData'
import type {LatticeSpec} from '../../../src/lib/layout/types'

const QUERY = encodeURIComponent('*[_type == "latticeDef" && !(_id in path("drafts.**"))] | order(_createdAt asc){_id, spec}')
let cache: LatticeSpec[] | null = null

export function useCustomLattices(): LatticeSpec[] {
  const [list, setList] = useState<LatticeSpec[]>(cache ?? [])
  useEffect(() => {
    if (cache) return
    let live = true
    fetch(`https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production?query=${QUERY}`)
      .then((r) => r.json())
      .then((j: {result?: {_id: string; spec?: string}[]}) => {
        const out: LatticeSpec[] = []
        for (const r of j.result ?? []) {
          try { out.push(deckSpec({...JSON.parse(r.spec ?? ''), id: r._id})) } catch { /* not usable in a room */ }
        }
        cache = out
        if (live) setList(out)
      })
      .catch(() => { /* offline: the built-in grids still work */ })
    return () => { live = false }
  }, [])
  return list
}

/** The select value for a settings object: a built-in name, or custom:<id>. */
export const gridValue = (s: {lattice: string; latticeDef?: LatticeSpec}) => (s.lattice === 'custom' && s.latticeDef ? `custom:${s.latticeDef.id}` : s.lattice)

/** The settings change for a chosen select value. */
export function gridChange<T extends {lattice?: string; latticeDef?: LatticeSpec}>(s: T, v: string, customs: LatticeSpec[]): T {
  const {latticeDef: _drop, ...rest} = s
  if (v.startsWith('custom:')) {
    const spec = customs.find((c) => c.id === v.slice(7)) ?? (s.latticeDef?.id === v.slice(7) ? s.latticeDef : undefined)
    return spec ? ({...rest, lattice: 'custom', latticeDef: spec} as unknown as T) : s
  }
  return {...rest, lattice: v} as unknown as T
}
