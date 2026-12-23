/*
  The list of what a tool holds, Pages and Rooms alike (Chris: one set of parts): groups with a plus that makes a new one,
  rows, the open one chosen the way everything is. A row may carry one fact of its own under its name (a room: when its next update is due). On a
  computer the list opens over the work from the bar's back arrow; on a phone it is a screen of its own.
*/
import {useEffect} from 'react'
import type {ReactNode} from 'react'
import {Plus} from './pages/Plus'
import {ToolBar} from './ToolBar'
import {SELECTED} from './buttonStyle'
import {ALERT, COLOR, FONT, INK, NAVY} from './look'

type Data = {[k: `data-${string}`]: string | undefined}
export type DocRow = {key: string; name: string; note?: string; alert?: boolean; on?: boolean; onPress: () => void; data?: Data}
export type DocGroup = {title?: string; add?: {type: string; label: string; onPress: () => void}; rows: DocRow[]}

export function DocList({title, onBack, groups, status, foot, width = 280, ...data}: {
  /** the list's own bar, when it is a screen by itself */ title?: string; onBack?: () => void
  groups: DocGroup[]
  /** said when there is nothing to list yet */ status?: string
  foot?: {label: string; on: boolean; onPress: () => void; data?: Data}
  width?: number | string
} & Data) {
  const row = (r: DocRow) => (
    <button key={r.key} type="button" data-rfocus aria-current={!!r.on} onClick={r.onPress} {...r.data}
      style={{display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 'none', width: '100%', minHeight: 44, textAlign: 'left', padding: '4px 16px', boxSizing: 'border-box', border: 0, borderRadius: 0, cursor: 'pointer', background: COLOR.white, color: INK, fontFamily: FONT.body, fontSize: 15, lineHeight: '20px', overflowWrap: 'anywhere', ...(r.on && SELECTED)}}>
      <span>{r.name}</span>
      {r.note && <span data-due style={{fontSize: 13, fontWeight: r.alert ? 700 : 400, color: r.alert ? ALERT : INK}}>{r.note}</span>}
    </button>
  )
  return (
    <nav data-doc-list {...data} style={{width, flex: 'none', display: 'flex', flexDirection: 'column', background: COLOR.white, borderRight: `1px solid ${NAVY}`, overflowY: 'auto'}}>
      {title && <ToolBar name={title} back={onBack && {label: 'Back', onPress: onBack}} />}
      {status && <p style={{margin: 0, padding: '12px 16px', fontFamily: FONT.body, fontSize: 15, color: INK}}>{status}</p>}
      {groups.map((g, i) => (
        <section key={g.title ?? i} style={{display: 'flex', flexDirection: 'column', flex: 'none'}}>
          {g.title && (
            <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flex: 'none', fontFamily: FONT.head, fontSize: 13, fontWeight: 700, lineHeight: '16px', color: NAVY, padding: g.add ? '0 0 0 16px' : '16px 16px 6px'}}>
              <h2 data-list-group style={{margin: 0, font: 'inherit', paddingBottom: g.add ? 14 : 0}}>{g.title}</h2>
              {g.add && <button type="button" data-rfocus data-new={g.add.type} aria-label={g.add.label} title={g.add.label} onClick={g.add.onPress} style={{width: 44, height: 44, padding: 0, border: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontFamily: FONT.head}}><Plus /></button>}
            </div>
          )}
          {g.rows.map(row)}
        </section>
      ))}
      {foot && <button type="button" data-rfocus aria-current={foot.on} onClick={foot.onPress} {...foot.data}
        style={{flex: 'none', marginTop: 16, width: '100%', minHeight: 44, textAlign: 'left', padding: '0 16px', boxSizing: 'border-box', border: 0, borderRadius: 0, cursor: 'pointer', background: COLOR.white, color: NAVY, fontFamily: FONT.head, fontSize: 15, fontWeight: 600, ...(foot.on && SELECTED)}}>{foot.label}</button>}
    </nav>
  )
}

/** The list over the work: Escape or a press beside it puts it away. */
export function ListOver({onClose, top = 0, children}: {onClose: () => void; top?: number; children: ReactNode}) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [onClose])
  return <div data-list-away onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }} style={{position: 'absolute', top, left: 0, right: 0, bottom: 0, zIndex: 100, display: 'flex'}}>{children}</div>
}
