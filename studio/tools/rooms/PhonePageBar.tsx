/*
  One page at a time (board 8 of docs/superpowers/specs/rooms-ux-mockups): Previous and Next, "Page N of M", and one row
  of icon buttons: Try another layout, Keep this layout, Arrange by hand, Back to automatic (a page made by hand), and the
  plus. The words are the buttons' names for screen readers and tooltips, never printed. Plain elements, copy from ui/copy.ts.
*/
import {COPY} from './ui/copy'
import {Icon} from '../icons'
import {RButton} from './ui/RButton'
import {COLOR, FONT} from '../look'

type Props = {
  at: number
  count: number
  kept: boolean
  hand: boolean
  onlyOne: boolean
  /** a dealt page: it can be tried again and kept */
  canTry: boolean
  onPrev: () => void
  onNext: () => void
  onTry: () => void
  onKeep: () => void
  onBack: () => void
  /** opens the Arrange sheet; left out until there is one */
  onArrange?: () => void
  /** a Sketches shown large page: how many are large (1 to 4, or -3 for edge to edge) */
  media?: {value: number; onChange: (v: number) => void}
  /** the plus: what to add to this page (taps open the chooser at the button); left out where it does not apply */
  onAdd?: (at: {left: number; top: number}) => void
  /** a line saying why the last add did nothing */
  addNote?: string
  /** a line of help under the buttons (drag a box, an edge to resize) */
  note?: string
}

const L = COPY.layout
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

const IB = {width: 48, minHeight: 48, padding: 0} as const
/** the plus is the way to add, so it carries the navy edge the rest do not */
const ADD = {border: '2px solid ' + COLOR.navy, color: COLOR.navy} as const

export function PhonePageBar({at, count, kept, hand, onlyOne, canTry, onPrev, onNext, onTry, onKeep, onBack, onArrange, media, note, onAdd, addNote}: Props) {
  return (
    <div data-phone-pagebar data-page-bar style={{width: '100%', display: 'flex', flexDirection: 'column', gap: 8}}>
      {/* one row when there is room (previous, page, next, the icons, the plus), two on a phone */}
      <div style={{display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap'}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 200px'}}>
        <RButton aria-label={L.previous} title={L.previous} style={IB} disabled={at <= 0} onClick={onPrev}><Icon name="back" size={18} /></RButton>
        <div data-page-of style={{flex: 1, textAlign: 'center', fontFamily: FONT.head, fontSize: 16, fontWeight: 600, color: COLOR.ink}}>{L.page} {at + 1} {L.of} {count}</div>
        <RButton aria-label={L.next} title={L.next} style={IB} disabled={at >= count - 1} onClick={onNext}><Icon name="chevron-right" size={18} /></RButton>
      </div>
      <div data-icon-row style={{display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 auto', justifyContent: 'flex-end'}}>
        {hand ? (
          <>
            <RButton aria-label={L.backToAuto} title={L.backToAuto} style={IB} onClick={onBack}><Icon name="undo" size={18} /></RButton>
            <span style={{fontFamily: FONT.body, fontSize: 15, color: COLOR.ink}}>{L.madeByHand}</span>
          </>
        ) : canTry && (
          <>
            <RButton aria-label={L.tryAnother} title={L.tryAnother} style={IB} disabled={kept} onClick={onTry}><Icon name="shuffle" size={18} /></RButton>
            <RButton aria-label={L.keep} title={L.keep} aria-pressed={kept} style={{...IB, ...(kept ? SELECTED : {})}} onClick={onKeep}><Icon name="lock" size={18} /></RButton>
          </>
        )}
        {onArrange && <RButton aria-label={L.arrange} title={L.arrange} style={IB} onClick={onArrange}><Icon name="move" size={18} /></RButton>}
        {onAdd && <RButton data-add aria-label={L.add} title={L.add} style={{...IB, ...ADD}} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onAdd({left: r.left + r.width / 2, top: r.bottom}) }}><Icon name="plus" size={22} /></RButton>}
      </div>
      </div>
      {media && (
        <div data-media-controls style={{display: 'flex', flexDirection: 'column', gap: 6}}>
          <span style={{fontFamily: FONT.head, fontSize: 14, fontWeight: 600, color: COLOR.ink}}>{L.mediaTitle}</span>
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            {[1, 2, 3, 4].map((n) => <RButton key={n} aria-pressed={media.value === n} onClick={() => media.onChange(n)} style={{minHeight: 44, minWidth: 48, ...(media.value === n ? SELECTED : {})}}>{n}</RButton>)}
            <RButton aria-pressed={media.value < 0} onClick={() => media.onChange(-3)} style={{minHeight: 44, ...(media.value < 0 ? SELECTED : {})}}>{L.mediaBleed}</RButton>
          </div>
        </div>
      )}
      {note && !onlyOne && <div style={{fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>{note}</div>}
      {onlyOne && <div data-only-one style={{fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>{L.onlyOne}</div>}
      {addNote && <div data-add-note style={{fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>{addNote}</div>}
    </div>
  )
}
