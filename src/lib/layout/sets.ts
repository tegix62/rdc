import {cluster} from './cluster.ts'
import {gatherFit, gatherLeadFit} from './gatherSet.ts'

/*
  How a set of sketches fills a box: one entry point over the room deck's fillers, shared with the Layouts tool.
  Grid is each tool's own cells (a lattice's columns); the others place every sketch at its own shape.
*/
export type SetMode = 'grid' | 'cluster' | 'gather' | 'gatherL' | 'gatherR'
export type SetSpot = {i: number; x: number; y: number; w: number; h: number}

export const SET_MODES: {id: SetMode; label: string}[] = [
  {id: 'grid', label: 'Grid'},
  {id: 'cluster', label: 'Cluster'},
  {id: 'gather', label: 'Gather'},
  {id: 'gatherL', label: 'Gather left'},
  {id: 'gatherR', label: 'Gather right'},
]

export function fillSet(mode: Exclude<SetMode, 'grid'>, tiles: {ratio: number}[], w: number, h: number, gap: number, strict = true): {take: number; spots: SetSpot[]} | null {
  switch (mode) {
    case 'cluster': {
      const spots = cluster(tiles, w, h, gap)
      return {take: spots.length, spots}
    }
    case 'gather':
      return gatherFit(tiles, w, h, gap, strict)
    case 'gatherL':
      return gatherLeadFit(tiles, w, h, gap, 'left', strict)
    case 'gatherR':
      return gatherLeadFit(tiles, w, h, gap, 'right', strict)
  }
}
