/*
  The list of what a tool holds, Pages and Rooms alike (Chris: one set of parts): groups with a plus that makes a new one,
  rows, the open one chosen the way everything is. A row may carry one fact of its own under its name (a room: when its next update is due). On a
  computer the list opens over the work from the bar's back arrow; on a phone it is a screen of its own. However long the
  list, every group's heading and plus stay on the screen, stacked at the top or the foot; a heading pressed goes to its rows.
  A group that can be put in order (`onOrder`) has its rows dragged: with a mouse at once, with a finger held still a moment;
  Alt and an arrow key do the same.
*/
import {useEffect, useRef, useState} from 'react'
import type {ReactNode} from 'react'
import {Plus} from './pages/Plus'
import {useDrag} from './useDrag'
import {BAR_H, ToolBar, type History} from './ToolBar'
import {SELECTED} from './buttonStyle'
import {ALERT, COLOR, FONT, INK, NAVY} from './look'

type Data = {[k: `data-${string}`]: string | undefined}
export type DocRow = {key: string; name: string; note?: string; alert?: boolean; on?: boolean; onPress: () => void; data?: Data}
/** a heading, at a finger's height */
const HEAD_H = 45
export type DocGroup = {title?: string; add?: {type: string; label: string; onPress: () => void}; rows: DocRow[]; onOrder?: (keys: string[], moved: string) => void}

export function DocList({title, onBack, history, groups, status, foot, width = 280, ...data}: {
  /** the list's own bar, when it is a screen by itself */ title?: string; onBack?: () => void; history?: History
  groups: DocGroup[]
  /** said when there is nothing to list yet */ status?: string
  foot?: {label: string; on: boolean; onPress: () => void; data?: Data}
  width?: number | string
} & Data) {
  const drag = useDrag()
  const row = (r: DocRow, g: DocGroup) => (
    <button key={r.key} type="button" data-rfocus aria-current={!!r.on} onClick={() => { if (!drag.ended()) r.onPress() }} {...r.data} {...(g.onOrder && g.rows.length > 1 ? drag.on(r.key, g.rows.map((x) => x.key), g.onOrder) : {})}
      style={{display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 'none', width: '100%', minHeight: 44, textAlign: 'left', padding: '4px 16px', boxSizing: 'border-box', border: 0, borderRadius: 0, cursor: 'pointer', background: COLOR.white, color: INK, fontFamily: FONT.body, fontSize: 15, lineHeight: '20px', overflowWrap: 'anywhere', ...(r.on && SELECTED), ...drag.look(r.key)}}>
      <span>{r.name}</span>
      {r.note && <span data-due style={{fontSize: 13, fontWeight: r.alert ? 700 : 400, color: r.alert ? ALERT : INK}}>{r.note}</span>}
    </button>
  )
  const nav = useRef<HTMLElement>(null)
  const titled = groups.filter((g) => g.title), above = title ? BAR_H : 0
  const goTo = (i: number) => {
    const at = nav.current?.querySelector<HTMLElement>(`[data-group-start="${i}"]`)
    if (at) nav.current!.scrollTop += at.getBoundingClientRect().top - nav.current!.getBoundingClientRect().top - above - (i + 1) * HEAD_H
  }
  return (
    <nav ref={nav} data-doc-list {...data} style={{width, flex: 'none', maxHeight: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', background: COLOR.white, borderRight: `1px solid ${NAVY}`, overflowY: 'auto'}}>
      {title && <ToolBar name={title} back={onBack && {label: 'Back', onPress: onBack}} history={history} />}
      {status && <p style={{margin: 0, padding: '12px 16px', fontFamily: FONT.body, fontSize: 15, color: INK}}>{status}</p>}
      {groups.map((g, k) => {
        const i = titled.indexOf(g)
        return (
          <section key={g.title ?? k} style={{display: 'contents'}}>
            {g.title && (
              <div data-list-head style={{position: 'sticky', top: above + i * HEAD_H - 1 /* its line and the bar's are one */, marginTop: k ? 0 : -1, bottom: (titled.length - 1 - i) * HEAD_H, zIndex: 1, display: 'flex', flex: 'none', height: HEAD_H, boxSizing: 'border-box', background: COLOR.white, borderTop: `1px solid ${NAVY}`}}>
                <h2 data-list-group style={{margin: 0, flex: '1 1 0', display: 'flex'}}>
                  <button type="button" data-rfocus onClick={() => goTo(i)} style={{flex: 1, border: 0, padding: '0 16px', background: 'none', textAlign: 'left', cursor: 'pointer', fontFamily: FONT.head, fontSize: 13, fontWeight: 700, lineHeight: '16px', color: NAVY}}>{g.title}</button>
                </h2>
                {g.add && <button type="button" data-rfocus data-new={g.add.type} aria-label={g.add.label} title={g.add.label} onClick={g.add.onPress} style={{width: 44, padding: 0, border: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', fontFamily: FONT.head}}><Plus /></button>}
              </div>
            )}
            {g.title && <span data-group-start={i} style={{flex: 'none', height: 0}} />}
            {g.rows.map((r) => row(r, g))}
          </section>
        )
      })}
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
