import {useState} from 'react'
import type {ReactNode} from 'react'
import {LAYOUT_PX, LAYOUT_TEXT_PX} from '../../src/lib/layout/postFlow'
import type {Piece} from '../../src/lib/layout/postFlow'
import {sectionsToBody} from '../../src/lib/layout/pageBody'
import {INK} from '../../src/lib/layout/render'
import {PAPER, btn} from '../tools/ui'

const BODY_FACE = "'Gothic A1', sans-serif"

/* The phone's format of a page: the blocks in the order the page stacks them. Move up and Move down change that order. */
const ARRANGEMENTS: {id: string; label: string}[] = [{id: 'row', label: 'Row'}, {id: 'grid', label: 'Grid'}, {id: 'cluster', label: 'Cluster'}, {id: 'gather', label: 'Gather'}, {id: 'gatherL', label: 'Gather lead left'}, {id: 'gatherR', label: 'Gather lead right'}]

export function PhoneStack({sections, draw, onMove, onSet}: {sections: any[]; draw: (piece: Piece) => ReactNode; onMove: (index: number, by: -1 | 1) => void; onSet: (key: string, field: string, value: unknown) => void}) {
  const [sel, setSel] = useState<number | null>(null)
  const [looks, setLooks] = useState(false)
  const rows = (Array.isArray(sections) ? sections : []).filter((x) => x && typeof x._type === 'string')
  const piece = (sec: any): Piece => {
    const flat = sectionsToBody([sec])
    return flat.every((i) => i?._type === 'block') ? {kind: 'prose', items: flat} : {kind: 'blocks', items: [sec]}
  }
  return (
    <div data-phone-stack style={{width: 'min(390px, 100%)', ['--s' as any]: 390 / LAYOUT_PX, ['--b' as any]: '5px'}}>
      {rows.map((sec, i) => (
        <div key={sec._key ?? i} data-phone-row={i} onClick={() => setSel(i)} style={{position: 'relative', padding: '8px 0', outline: sel === i ? '2px solid #002885' : undefined, cursor: 'pointer', fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, fontFamily: BODY_FACE}}>
          {draw(piece(sec))}
        </div>
      ))}
      {looks && sel !== null && rows[sel]?._type === 'mediaRowSection' && (
        <div data-looks-panel style={{background: PAPER, borderTop: '2px solid #002885', padding: '8px 0', display: 'flex', flexWrap: 'wrap', gap: 0}}>
          {ARRANGEMENTS.map((a) => <button key={a.id} data-arrangement={a.id} aria-pressed={(rows[sel].arrangement ?? 'row') === a.id} style={btn((rows[sel].arrangement ?? 'row') === a.id)} onClick={() => onSet(rows[sel]._key, 'arrangement', a.id)}>{a.label}</button>)}
          <button data-edge aria-pressed={rows[sel].edgeToEdge === true} style={{...btn(rows[sel].edgeToEdge === true), marginLeft: 8}} onClick={() => onSet(rows[sel]._key, 'edgeToEdge', rows[sel].edgeToEdge !== true)}>Edge to edge</button>
        </div>
      )}
      <div style={{position: 'sticky', bottom: 0, background: PAPER, borderTop: '2px solid #002885', padding: '8px 0', display: 'flex', gap: 0}}>
        <button data-move-up disabled={sel === null || sel === 0} style={btn(false, sel === null || sel === 0)} onClick={() => { if (sel !== null) { onMove(sel, -1); setSel(sel - 1) } }}>Move up</button>
        <button data-move-down disabled={sel === null || sel >= rows.length - 1} style={btn(false, sel === null || sel >= rows.length - 1)} onClick={() => { if (sel !== null) { onMove(sel, 1); setSel(sel + 1) } }}>Move down</button>
        {sel !== null && rows[sel]?._type === 'mediaRowSection' && <button data-looks aria-pressed={looks} style={btn(looks)} onClick={() => setLooks(!looks)}>Looks</button>}
        {sel === null && <span style={{font: '12px/18px sans-serif', color: INK, marginLeft: 12, alignSelf: 'center'}}>Tap a block</span>}
      </div>
    </div>
  )
}

