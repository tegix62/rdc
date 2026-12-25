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
import {useHold} from './pages/hold'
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

/* a row being moved: it follows the pointer, and the rows it passes make room */
function useDrag() {
  const hold = useHold()
  const [at, setAt] = useState<{key: string; keys: string[]; from: number; to: number; dy: number; h: number} | null>(null)
  const just = useRef(false)
  const lift = (el: HTMLElement, id: number, y0: number, key: string, keys: string[], drop: (keys: string[], moved: string) => void) => {
    const rows = [...el.parentElement!.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.matches('[data-order-row]'))
    const mids = rows.map((e) => { const b = e.getBoundingClientRect(); return b.top + b.height / 2 })
    const from = keys.indexOf(key), scroller = el.closest<HTMLElement>('[data-doc-list]')!, s0 = scroller.scrollTop
    let to = from
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const dy = e.clientY - y0 + scroller.scrollTop - s0
      const mid = mids[from] + dy
      to = mids.filter((m, i) => i !== from && m < mid).length
      setAt({key, keys, from, to, dy, h: el.offsetHeight})
    }
    const done = (e: Event) => {
      if (e instanceof PointerEvent && e.pointerId !== id) return
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return
      if (e instanceof KeyboardEvent) e.stopPropagation()
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done); window.removeEventListener('keydown', done, true)
      setAt(null)
      just.current = true; setTimeout(() => { just.current = false }, 50) // the press that ends a drag opens nothing
      if (e.type === 'pointerup' && to !== from) { const next = keys.filter((k) => k !== key); next.splice(to, 0, key); drop(next, key) }
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', done); window.addEventListener('pointercancel', done); window.addEventListener('keydown', done, true)
    setAt({key, keys, from, to: from, dy: 0, h: el.offsetHeight})
  }
  return {
    ended: () => just.current,
    on: (key: string, keys: string[], drop: (keys: string[], moved: string) => void) => ({
      'data-order-row': '',
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        if (e.button) return
        if (e.pointerType !== 'mouse') return hold(e, (p) => lift(p.currentTarget, p.pointerId, p.clientY, key, keys, drop))
        const el = e.currentTarget, id = e.pointerId, y0 = e.clientY
        const far = (m: PointerEvent) => { if (Math.abs(m.clientY - y0) > 4) { stop(); lift(el, id, y0, key, keys, drop) } }
        const stop = () => { window.removeEventListener('pointermove', far); window.removeEventListener('pointerup', stop) }
        window.addEventListener('pointermove', far); window.addEventListener('pointerup', stop)
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        const i = keys.indexOf(key), to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0)
        if (!e.altKey || to === i || to < 0 || to >= keys.length) return
        e.preventDefault()
        const next = keys.filter((k) => k !== key); next.splice(to, 0, key); drop(next, key)
      },
    }),
    look: (key: string) => {
      if (!at) return {}
      const i = at.keys.indexOf(key)
      if (i < 0) return {}
      if (key === at.key) return {position: 'relative', zIndex: 2, transform: `translateY(${at.dy}px)`, outline: `1px solid ${NAVY}`, cursor: 'grabbing', touchAction: 'none'} as const
      const by = i > at.from && i <= at.to ? -at.h : i < at.from && i >= at.to ? at.h : 0
      return {transform: `translateY(${by}px)`, transition: 'transform .12s ease-out'} as const
    },
  }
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
