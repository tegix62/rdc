/*
  The editor tools for a long set of sketches (spec section 7): select by tapping or by number ("40 to 60"), then move the
  selection to the front, the end or a position, reverse it, or remove it; and jump to a sketch. A sent update keeps its
  numbers, so it only offers Remove. Plain elements; every word from ui/copy.ts.
*/
import {useState} from 'react'
import {RButton} from '../button'
import {COPY} from './ui/copy'
import {COLOR, FONT} from '../look'

const T = COPY.sketchTools
const fill = (s: string, n: number) => s.replace('{n}', String(n))

export function SketchSelectBar({count, sent, others, onSend, onSelectText, onSelectAll, onClear, onMove, onReverse, onRemove, onJump}: {
  count: number; sent: boolean
  /** the update's other Media, and moving the selection into one */
  others: {id: string; label: string}[]; onSend: (to: string) => void
  onSelectText: (text: string) => void; onSelectAll: () => void; onClear: () => void
  onMove: (to: 'front' | 'end' | number) => void; onReverse: () => void; onRemove: () => void; onJump: (n: number) => boolean
}) {
  const [text, setText] = useState('')
  const [pos, setPos] = useState('')
  const [jump, setJump] = useState('')
  const [miss, setMiss] = useState(false)
  const input = {boxSizing: 'border-box', minHeight: 44, padding: '8px 10px', border: '1px solid ' + COLOR.ink, borderRadius: 0, background: COLOR.white, color: COLOR.ink, fontFamily: FONT.body, fontSize: 16, minWidth: 0} as const
  const label = {fontFamily: FONT.head, fontSize: 14, fontWeight: 600, color: COLOR.ink} as const
  const row = {display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end'} as const
  const field = (name: string, value: string, set: (v: string) => void, extra: {hint?: string; submit: () => void; width?: number; inputMode?: 'numeric'}) => (
    <label style={{display: 'flex', flexDirection: 'column', gap: 4, flex: extra.width ? undefined : 1, minWidth: extra.width ?? 160}}>
      <span style={label}>{name}</span>
      <input aria-label={name} value={value} inputMode={extra.inputMode} placeholder={extra.hint} onChange={(e) => set(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') extra.submit() }} style={{...input, width: '100%'}} />
    </label>
  )
  const go = () => { if (jump.trim()) setMiss(!onJump(Number(jump.trim()))) }
  const posNum = Number(pos.trim())
  return (
    <div data-select-bar style={{background: COLOR.gray, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, color: COLOR.ink, fontFamily: FONT.body}}>
      <div style={row}>
        {field(T.byNumber, text, setText, {hint: T.byNumberHint, submit: () => onSelectText(text)})}
        <RButton variant="primary" onClick={() => onSelectText(text)} style={{minHeight: 44}}>{T.selectBtn}</RButton>
        <RButton onClick={onSelectAll} style={{minHeight: 44}}>{T.selectAll}</RButton>
        {count > 0 && <RButton onClick={onClear} style={{minHeight: 44}}>{T.clear}</RButton>}
      </div>
      <div style={row}>
        {field(T.jump, jump, (v) => { setJump(v); setMiss(false) }, {width: 140, inputMode: 'numeric', submit: go})}
        <RButton onClick={go} style={{minHeight: 44}}>{T.go}</RButton>
        {miss && <span role="status" style={{fontSize: 15, alignSelf: 'center'}}>{T.noMatch}</span>}
      </div>
      {count > 0 && (
        <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
          <b data-select-count style={{fontFamily: FONT.head, fontSize: 15}}>{fill(T.count, count)}</b>
          {sent ? <p style={{margin: 0, fontSize: 15}}>{T.sentStays}</p> : (
            <div style={row}>
              <RButton onClick={() => onMove('front')} style={{minHeight: 44}}>{T.toFront}</RButton>
              <RButton onClick={() => onMove('end')} style={{minHeight: 44}}>{T.toEnd}</RButton>
              <RButton onClick={onReverse} style={{minHeight: 44}}>{T.reverse}</RButton>
              {field(T.toPosition, pos, setPos, {width: 130, inputMode: 'numeric', submit: () => Number.isInteger(posNum) && posNum >= 1 && onMove(posNum)})}
              <RButton disabled={!(Number.isInteger(posNum) && posNum >= 1)} onClick={() => onMove(posNum)} style={{minHeight: 44}}>{T.move}</RButton>
            </div>
          )}
          {others.length > 0 && <div style={row}>{others.map((o) => <RButton key={o.id} data-to-media={o.id} onClick={() => onSend(o.id)} style={{minHeight: 44}}>{T.toMedia.replace('{m}', o.label)}</RButton>)}</div>}
          <div><RButton onClick={onRemove} style={{minHeight: 44}}>{T.removeSel}</RButton></div>
        </div>
      )}
    </div>
  )
}
