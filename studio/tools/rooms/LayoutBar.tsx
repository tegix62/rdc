/*
  The layout controls, one piece for desktop and phone: Shuffle, the format, the grid as little pictures you tap, and on
  desktop Lines and Wide pages. How pictures sit is Shuffle's alone (spec 2027-01-01). Plain elements; words from ui/copy.ts.
*/
import type {ReactNode} from 'react'
import {COPY} from './ui/copy'
import {useState} from 'react'
import {Icon, type IconName} from '../icons'
import {GridButton} from '../GridButton'
import {RButton} from '../button'
import {SELECTED} from '../buttonStyle'
import {COLOR, FONT, NAVY} from '../look'

const L = COPY.layout

type Choice = {value: string; grid: IconName}
/* `rail` is Rooms' Times */
const GRIDS: Choice[] = [{value: 'six', grid: 'six'}, {value: 'rail', grid: 'times'}, {value: 'gerstner', grid: 'gerstner'}, {value: 'room', grid: 'room'}]

/** The grid, as pictures: the composer's bar and "Words and look". */
export function GridPick({value, onChange}: {value: string; onChange: (v: string) => void}) {
  // one tab stop for the group; the arrow keys move the choice (the radio group pattern)
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    e.stopPropagation() // the page arrows of the preview are not for this
    const n = (i + d + GRIDS.length) % GRIDS.length
    onChange(GRIDS[n].value)
    ;(e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus()
  }
  return (
    <div role="radiogroup" aria-label={L.grid} style={{display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: '100%'}}>
      {GRIDS.map((c, i) => <GridButton key={c.value} grid={c.grid} on={value === c.value} onPress={() => onChange(c.value)} role="radio" data-rfocus="" tabIndex={value === c.value ? 0 : -1} onKeyDown={(e) => move(e, i)} style={{flex: 'none', width: 64}} />)}
    </div>
  )
}

export function LayoutBar({phone, format, onFormat, lines, onLines, wide, onWide, lattice, onLattice, onShuffle, onPresent, hint, send, desktop}: {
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
  onShuffle: () => void
  onPresent: () => void
  hint?: string
  send?: ReactNode
  desktop: boolean
}) {
  // a narrow screen shows the page first: the grids open from one button. The client's phone has no grid
  const [open, setOpen] = useState(false)
  const showMore = (desktop || open) && !phone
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
        <RButton data-go-present aria-label={desktop ? undefined : L.present} title={L.present} onClick={onPresent} style={{height: 48, gap: 8, ...(desktop ? {} : {width: 48, padding: 0})}}><Icon name="present" size={22} />{desktop && L.present}</RButton>
        <RButton data-shuffle aria-label={L.shuffle} title={L.shuffleTip} onClick={onShuffle} style={{height: 48, padding: '0 16px', gap: 8, border: '2px solid ' + NAVY, fontSize: 17}}><Icon name="shuffleAll" />{L.shuffleWord}</RButton>
        {!desktop && !phone && <RButton data-layout-more aria-label={L.options} title={L.options} aria-expanded={open} onClick={() => setOpen(!open)} style={{width: 48, padding: 0, ...(open ? SELECTED : {})}}><Icon name="options" size={20} /></RButton>}
      </div>
      {hint && <p style={{margin: 0, fontFamily: FONT.body, fontSize: 14}}>{hint}</p>}
      {showMore && <GridPick value={lattice} onChange={onLattice} />}
      {!desktop && open && <div><RButton aria-pressed={lines} onClick={onLines}>{L.lines}</RButton></div>}
    </div>
  )
}
