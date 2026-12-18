/*
  The layout controls, one piece for desktop and phone (plan 2026-12-18 layout play): the format, the grid and the way sets
  sit as little pictures you tap, Shuffle all layouts, and on desktop Lines and Wide pages. Plain elements; every word from
  ui/copy.ts. Radio groups: one choice at a time, named for screen readers.
*/
import type {ReactNode} from 'react'
import {COPY} from './ui/copy'
import {useState} from 'react'
import {Icon} from './ui/Icon'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'
import {SwatchPicture, type Swatch} from './LayoutSwatches'

const L = COPY.layout
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

type Choice = {value: string; text: string; swatch: Swatch}
const GRIDS: Choice[] = [{value: 'six', text: L.gridSix, swatch: 'six'}, {value: 'rail', text: L.gridRail, swatch: 'rail'}, {value: 'gerstner', text: L.gridGerstner, swatch: 'gerstner'}, {value: 'room', text: L.gridRoom, swatch: 'room'}]
const SETS: Choice[] = [
  {value: 'dealt', text: L.setsDealt, swatch: 'dealt'}, {value: 'grid', text: L.setsGrid, swatch: 'grid'}, {value: 'cluster', text: L.setsCluster, swatch: 'cluster'},
  {value: 'gather', text: L.setsGather, swatch: 'gather'}, {value: 'gatherL', text: L.setsGatherL, swatch: 'gatherL'}, {value: 'gatherR', text: L.setsGatherR, swatch: 'gatherR'},
  {value: 'browse', text: L.setsBrowse, swatch: 'browse'},
]

function Group({label, choices, value, onChange}: {label: string; choices: Choice[]; value: string; onChange: (v: string) => void}) {
  // one tab stop for the group; the arrow keys move the choice (the radio group pattern)
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    e.stopPropagation() // the page arrows of the preview are not for this
    const n = (i + d + choices.length) % choices.length
    onChange(choices[n].value)
    ;(e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus()
  }
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
      <span style={{fontFamily: FONT.head, fontSize: 13, fontWeight: 600, color: COLOR.ink}}>{label}</span>
      <div role="radiogroup" aria-label={label} style={{display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: '100%'}}>
        {choices.map((c, i) => (
          <button key={c.value} type="button" role="radio" aria-checked={value === c.value} aria-label={c.text} title={c.text} data-rfocus tabIndex={value === c.value ? 0 : -1} onClick={() => onChange(c.value)} onKeyDown={(e) => move(e, i)}
            style={{all: 'unset', boxSizing: 'border-box', cursor: 'pointer', width: 52, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', background: COLOR.white, border: '1px solid ' + COLOR.ink, color: COLOR.ink, ...(value === c.value ? SELECTED : {})}}>
            <SwatchPicture name={c.swatch} scale={0.8} />
          </button>
        ))}
      </div>
    </div>
  )
}

export function LayoutBar({phone, format, onFormat, lines, onLines, wide, onWide, lattice, onLattice, inside, onInside, onShuffle, hint, send, desktop, more}: {
  /** the Phone format: only what reaches the client's phone (the grid is for the desktop pages) */
  phone: boolean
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
  /** more to choose from (the phone's block looks); on a narrow screen it opens with the grids and sets */
  more?: ReactNode
}) {
  // a narrow screen shows the page first: the grids, sets and looks open from one button
  const [open, setOpen] = useState(false)
  const showMore = desktop || open
  const formats = [['16:9', '16:9'], ['3:2', '3:2'], ['phone', 'Phone']]
  return (
    <div data-layout-bar data-phone-layout={!desktop ? '' : undefined} style={{width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10, padding: '8px 12px', background: COLOR.white, color: COLOR.ink, borderBottom: '1px solid ' + COLOR.ink}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center'}}>
        {/* the format is one choice of three, joined; Lines and Wide pages are switches and sit apart */}
        <div role="group" aria-label="Format" style={{display: 'flex'}}>
          {formats.map(([id, label], k) => (
            <RButton key={id} aria-pressed={format === id} onClick={() => onFormat(id)} style={{height: 44, marginLeft: k ? -1 : 0, ...(format === id ? {...SELECTED, position: 'relative'} : {})}}>{label}</RButton>
          ))}
        </div>
        {desktop && <RButton aria-pressed={lines} onClick={onLines} style={{height: 44, ...(lines ? SELECTED : {})}}>{L.lines}</RButton>}
        {desktop && <RButton data-wide aria-pressed={wide} title={L.widePagesTitle} onClick={onWide} style={{height: 44, ...(wide ? SELECTED : {})}}>{wide ? L.showForm : L.widePages}</RButton>}
        <div style={{flex: 1}} />
        {send}
        <RButton data-shuffle aria-label={L.shuffle} title={L.shuffle} onClick={onShuffle} style={{height: 44, width: 48, padding: 0}}><Icon name="shuffle" size={20} /></RButton>
        {!desktop && <RButton data-layout-more aria-label={L.options} title={L.options} aria-expanded={open} onClick={() => setOpen(!open)} style={{height: 44, width: 48, padding: 0, ...(open ? SELECTED : {})}}><Icon name="options" size={20} /></RButton>}
      </div>
      {hint && <p style={{margin: 0, fontFamily: FONT.body, fontSize: 14}}>{hint}</p>}
      {showMore && (
        <div style={{display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start'}}>
          {!phone && <Group label={L.grid} choices={GRIDS} value={lattice} onChange={onLattice} />}
          <Group label={L.sets} choices={SETS} value={inside} onChange={onInside} />
        </div>
      )}
      {!desktop && open && <div><RButton aria-pressed={lines} onClick={onLines} style={{height: 44, ...(lines ? SELECTED : {})}}>{L.lines}</RButton></div>}
      {showMore && more}
    </div>
  )
}
