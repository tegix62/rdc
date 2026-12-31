/*
  The layout controls, one piece for desktop and phone (plan 2026-12-18 layout play): the format, the grid and the way sets
  sit as little pictures you tap, Shuffle all layouts, and on desktop Lines and Wide pages. Plain elements; every word from
  ui/copy.ts. Radio groups: one choice at a time, named for screen readers.
*/
import type {ReactNode} from 'react'
import {COPY} from './ui/copy'
import {useState} from 'react'
import {Icon, type IconName} from '../icons'
import {GridButton} from '../GridButton'
import {RButton} from '../button'
import {SELECTED} from '../buttonStyle'
import {COLOR, FONT, LABEL} from '../look'
import {SwatchPicture, type Swatch} from './LayoutSwatches'

const L = COPY.layout

type Choice = {value: string; text?: string; swatch?: Swatch; grid?: IconName}
/* `rail` is Rooms' Times */
const GRIDS: Choice[] = [{value: 'six', grid: 'six'}, {value: 'rail', grid: 'times'}, {value: 'gerstner', grid: 'gerstner'}, {value: 'room', grid: 'room'}]
const SETS: Choice[] = [
  {value: 'dealt', text: L.setsDealt, swatch: 'dealt'}, {value: 'grid', text: L.setsGrid, swatch: 'grid'}, {value: 'cluster', text: L.setsCluster, swatch: 'cluster'},
  {value: 'gather', text: L.setsGather, swatch: 'gather'}, {value: 'gatherL', text: L.setsGatherL, swatch: 'gatherL'}, {value: 'gatherR', text: L.setsGatherR, swatch: 'gatherR'},
  {value: 'large', text: L.setsLarge, swatch: 'large'}, {value: 'browse', text: L.setsBrowse, swatch: 'browse'},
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
      <span style={LABEL}>{label}</span>
      <div role="radiogroup" aria-label={label} style={{display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: '100%'}}>
        {choices.map((c, i) => (
          c.grid
            ? <GridButton key={c.value} grid={c.grid} on={value === c.value} onPress={() => onChange(c.value)} role="radio" data-rfocus="" tabIndex={value === c.value ? 0 : -1} onKeyDown={(e) => move(e, i)} style={{flex: 'none', width: 64}} />
            : <button key={c.value} type="button" role="radio" aria-checked={value === c.value} aria-label={c.text} title={c.text} data-rfocus tabIndex={value === c.value ? 0 : -1} onClick={() => onChange(c.value)} onKeyDown={(e) => move(e, i)}
              style={{all: 'unset', boxSizing: 'border-box', cursor: 'pointer', width: 48, height: 52, paddingBottom: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', color: COLOR.ink, ...(value === c.value ? SELECTED : {})}}>
              <SwatchPicture name={c.swatch!} scale={0.8} />
            </button>
        ))}
      </div>
    </div>
  )
}

/** The grid and the way sets sit, as pictures: the composer's bar and "Words and look". A phone format has no grid. */
export function GridAndSets({grid = true, lattice, onLattice, inside, onInside}: {grid?: boolean; lattice: string; onLattice: (v: string) => void; inside: string; onInside: (v: string) => void}) {
  return (
    <>
      {grid && <Group label={L.grid} choices={GRIDS} value={lattice} onChange={onLattice} />}
      <Group label={L.sets} choices={SETS} value={inside} onChange={onInside} />
    </>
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
      <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center'}}>
        {/* the format is one choice of three; Lines and Wide pages are switches and sit apart */}
        <div role="group" aria-label="Format" style={{display: 'flex'}}>
          {formats.map(([id, label]) => (
            <RButton key={id} aria-pressed={format === id} onClick={() => onFormat(id)} >{label}</RButton>
          ))}
        </div>
        {desktop && <RButton aria-pressed={lines} onClick={onLines}>{L.lines}</RButton>}
        {desktop && <RButton data-wide aria-pressed={wide} title={L.widePagesTitle} onClick={onWide}>{wide ? L.showForm : L.widePages}</RButton>}
        <div style={{flex: 1}} />
        {send}
        <RButton data-shuffle aria-label={L.shuffle} title={L.shuffle} onClick={onShuffle} style={{width: 48, padding: 0}}><Icon name="shuffleAll" /></RButton>
        {!desktop && <RButton data-layout-more aria-label={L.options} title={L.options} aria-expanded={open} onClick={() => setOpen(!open)} style={{width: 48, padding: 0, ...(open ? SELECTED : {})}}><Icon name="options" size={20} /></RButton>}
      </div>
      {hint && <p style={{margin: 0, fontFamily: FONT.body, fontSize: 14}}>{hint}</p>}
      {showMore && (
        <div style={{display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start'}}>
          <GridAndSets grid={!phone} lattice={lattice} onLattice={onLattice} inside={inside} onInside={onInside} />
        </div>
      )}
      {!desktop && open && <div><RButton aria-pressed={lines} onClick={onLines}>{L.lines}</RButton></div>}
      {showMore && more}
    </div>
  )
}
