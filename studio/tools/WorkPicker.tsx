/*
  CHOOSING WORK (a picture's case study link, what a piece belongs to, Home's projects): each by its picture and name, with
  a search over them. The chosen one is bold with a navy line under it; a press on it again takes it off (the caller's to
  do). Where the order matters the chosen ones are numbered.
*/
import {useState} from 'react'
import type {CSSProperties} from 'react'
import {matchPieces, type Piece} from '../lib/pieces'
import {FAINT} from './buttonStyle'
import {COLOR, FIELD, FONT, LABEL, NAVY} from './look'

export type WorkItem = Piece & {/** its picture's address */ src: string | null}

const MOST = 60 // drawn at once: the search reaches the rest

export function WorkPicker({items, chosen, onPick, numbered, full, style}: {
  items: WorkItem[]
  /** in the order they were chosen */ chosen: string[]
  onPick: (id: string) => void
  numbered?: boolean
  /** no more can be added */ full?: boolean
  style?: CSSProperties
}) {
  const [search, setSearch] = useState('')
  const found = matchPieces(items, {query: search}) as WorkItem[]
  /* the chosen ones are always among those drawn */
  const shown = found.filter((w, i) => i < MOST || chosen.includes(w._id))
  return (
    <div data-work-picker style={{maxHeight: 336, overflowY: 'auto', overscrollBehavior: 'contain', ...style}}>
      <div style={{position: 'sticky', top: 0, zIndex: 1, display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 8, background: COLOR.white}}>
        <label htmlFor="work-search" style={LABEL}>Search</label>
        <input id="work-search" data-work-search value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} style={{...FIELD, flex: 1, minWidth: 0, height: 44}} />
      </div>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', alignItems: 'start', gap: 8, padding: '0 2px 2px'}}>
        {shown.map((w) => {
          const at = chosen.indexOf(w._id)
          const off = at < 0 && !!full
          return (
            <button key={w._id} type="button" data-rfocus data-work-choose={w._id} aria-pressed={at >= 0} disabled={off} onClick={() => onPick(w._id)}
              style={{position: 'relative', display: 'block', minWidth: 0, padding: '0 0 4px', border: 0, borderRadius: 0, background: COLOR.white, boxShadow: at >= 0 ? `inset 0 -3px 0 ${NAVY}` : 'none', color: off ? FAINT : NAVY, font: `${at >= 0 ? 700 : 400} 13px/16px ${FONT.head}`, textAlign: 'left', cursor: off ? 'default' : 'pointer', overflowWrap: 'break-word'}}>
              <span style={{display: 'block', aspectRatio: '3 / 2', background: COLOR.gray, overflow: 'hidden', marginBottom: 4}}>{w.src && <img src={w.src} alt="" loading="lazy" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: 'cover'}} />}</span>
              {w.title || 'Untitled'}
              {numbered && at >= 0 && <span data-place style={{position: 'absolute', left: 0, top: 0, width: 24, height: 24, background: NAVY, color: COLOR.white, font: `700 14px/24px ${FONT.head}`, textAlign: 'center'}}>{at + 1}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
