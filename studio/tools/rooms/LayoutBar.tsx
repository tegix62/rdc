/*
  The layout controls, one piece for desktop and phone (plan 2026-12-18 layout play): the format, the grid and the way sets
  sit as little pictures you tap, Shuffle all layouts, and on desktop Lines and Wide pages. Plain elements; every word from
  ui/copy.ts. Radio groups: one choice at a time, named for screen readers.
*/
import type {ReactNode} from 'react'
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'
import {SwatchPicture, type Swatch} from './LayoutSwatches'

const L = COPY.layout
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

type Choice = {value: string; text: string; swatch: Swatch}
const GRIDS: Choice[] = [{value: 'six', text: L.gridSix, swatch: 'six'}, {value: 'rail', text: L.gridRail, swatch: 'rail'}]
const SETS: Choice[] = [
  {value: 'dealt', text: L.setsDealt, swatch: 'dealt'}, {value: 'grid', text: L.setsGrid, swatch: 'grid'}, {value: 'cluster', text: L.setsCluster, swatch: 'cluster'},
  {value: 'gather', text: L.setsGather, swatch: 'gather'}, {value: 'gatherL', text: L.setsGatherL, swatch: 'gatherL'}, {value: 'gatherR', text: L.setsGatherR, swatch: 'gatherR'},
  {value: 'browse', text: L.setsBrowse, swatch: 'browse'},
]

function Group({label, choices, value, onChange}: {label: string; choices: Choice[]; value: string; onChange: (v: string) => void}) {
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      <span style={{fontFamily: FONT.head, fontSize: 14, fontWeight: 600, color: COLOR.ink}}>{label}</span>
      <div role="radiogroup" aria-label={label} style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        {choices.map((c) => (
          <button key={c.value} type="button" role="radio" aria-checked={value === c.value} aria-label={c.text} title={c.text} data-rfocus onClick={() => onChange(c.value)}
            style={{all: 'unset', boxSizing: 'border-box', cursor: 'pointer', minHeight: 56, padding: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, background: COLOR.white, border: '1px solid ' + COLOR.ink, color: COLOR.ink, fontFamily: FONT.head, fontSize: 12, fontWeight: 600, ...(value === c.value ? SELECTED : {})}}>
            <SwatchPicture name={c.swatch} />
            <span style={{lineHeight: '14px'}}>{c.text.replace(/^(Grid|Sets): /, '')}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export function LayoutBar({phone, wide16, format, onFormat, lines, onLines, wide, onWide, lattice, onLattice, inside, onInside, onShuffle, hint, send, desktop}: {
  /** the Phone format: only what reaches the client's phone (the grid is for the desktop pages) */
  phone: boolean
  wide16: boolean
  format: string
  onFormat: (f: string) => void
  lines: boolean
  onLines: () => void
  wide: boolean
  onWide: () => void
  lattice: string
  onLattice: (v: string) => void
  inside: string
  onInside: (v: string) => void
  onShuffle: () => void
  hint?: string
  send?: ReactNode
  desktop: boolean
}) {
  void wide16
  return (
    <div data-layout-bar data-phone-layout={!desktop ? '' : undefined} style={{width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12, padding: 12, background: COLOR.white, color: COLOR.ink}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center'}}>
        {[['16:9', '16:9'], ['3:2', '3:2'], ['phone', 'Phone']].map(([id, label]) => (
          <RButton key={id} aria-pressed={format === id} onClick={() => onFormat(id)} style={{height: 40, ...(format === id ? SELECTED : {})}}>{label}</RButton>
        ))}
        <RButton aria-pressed={lines} onClick={onLines} style={{height: 40, ...(lines ? SELECTED : {})}}>Lines</RButton>
        {desktop && <RButton data-wide aria-pressed={wide} title="Hide the form so the pages get the whole width: room for the grid" onClick={onWide} style={{height: 40, ...(wide ? SELECTED : {})}}>{wide ? 'Show the form' : 'Wide pages'}</RButton>}
        <div style={{flex: 1}} />
        {send}
      </div>
      {hint && <p style={{margin: 0, fontFamily: FONT.body, fontSize: 14}}>{hint}</p>}
      <div style={{display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start'}}>
        {!phone && <Group label={L.grid} choices={GRIDS} value={lattice} onChange={onLattice} />}
        <Group label={L.sets} choices={SETS} value={inside} onChange={onInside} />
      </div>
      <div><RButton variant="primary" onClick={onShuffle} style={{height: 44}}>{L.shuffle}</RButton></div>
    </div>
  )
}
