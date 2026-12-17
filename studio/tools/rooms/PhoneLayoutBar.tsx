/*
  The layout controls on a phone (board 8 of docs/superpowers/specs/rooms-ux-mockups). In the Phone format only what
  reaches the client's phone is offered: Shuffle all layouts (it reseeds the phone layout as well as the desktop
  pages) and Sets. Grid is for the desktop pages, so it shows only in the 16:9 and 3:2 formats. Plain elements.
*/
import {COPY} from './ui/copy'
import {RButton} from './ui/RButton'
import {RSelect} from './ui/RSelect'

type Props = {
  showGrid: boolean
  lattice: string
  /** Chris's own lattices usable in a room: [select value, name] */
  customs?: [string, string][]
  inside: string
  onLattice: (v: string) => void
  onInside: (v: string) => void
  onShuffle: () => void
}

const L = COPY.layout

export function PhoneLayoutBar({showGrid, lattice, customs = [], inside, onLattice, onInside, onShuffle}: Props) {
  return (
    <div data-phone-layout style={{width: '100%', display: 'flex', flexDirection: 'column', gap: 8}}>
      <RButton variant="primary" style={{width: '100%'}} onClick={onShuffle}>{L.shuffle}</RButton>
      <div style={{display: 'flex', gap: 8}}>
        {showGrid && (
          <div style={{flex: 1}}>
            <RSelect label={L.grid} value={lattice} onChange={onLattice} options={[{value: 'six', text: L.gridSix}, {value: 'rail', text: L.gridRail}, {value: 'mobile', text: L.gridGerstner}, ...customs.map(([value, name]) => ({value, text: `Grid: ${name}`}))]} />
          </div>
        )}
        <div style={{flex: 1}}>
          <RSelect label={L.sets} value={inside} onChange={onInside} options={[
            {value: 'dealt', text: L.setsDealt}, {value: 'grid', text: L.setsGrid}, {value: 'cluster', text: L.setsCluster},
            {value: 'browse', text: L.setsBrowse}, {value: 'gather', text: L.setsGather}, {value: 'gatherL', text: L.setsGatherL}, {value: 'gatherR', text: L.setsGatherR},
          ]} />
        </div>
      </div>
    </div>
  )
}
