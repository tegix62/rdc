/*
  PAGES: what a picked piece's button opens, over its bar: on a computer under the buttons (over them where there is more
  room), on a phone over the bar at the bottom. Escape or a press anywhere else closes it.
*/
import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import type {CSSProperties, ReactNode} from 'react'
import {NAVY} from '../look'

export function BarPop({button, width = 320, style, children, ...data}: {
  button: (press: () => void, open: boolean) => ReactNode
  width?: number
  style?: CSSProperties
  /** what it holds; `close` shuts it. Nothing is shown while it gives null. */
  children: (close: () => void) => ReactNode
} & {[k: `data-${string}`]: string | undefined}) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState<CSSProperties>({visibility: 'hidden'})
  const box = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const held = open ? children(() => setOpen(false)) : null
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true) }
  }, [open])
  /* where the whole of it is on the screen; asked again as it grows, and as the bar moves with the row */
  useEffect(() => {
    const el = list.current, anchor = box.current?.firstElementChild
    if (!el || !anchor) return
    const bottomBar = anchor.closest<HTMLElement>('[data-phone-tools]')
    const place = (next: CSSProperties) => setAt((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next))
    if (bottomBar) {
      const r = bottomBar.getBoundingClientRect()
      place({left: r.left, width: r.width, bottom: window.innerHeight - r.top, maxHeight: r.top - 8})
      return
    }
    const bar = (anchor.closest<HTMLElement>('[data-bar]') ?? anchor).getBoundingClientRect()
    const below = window.innerHeight - bar.bottom - 16, up = below < Math.min(el.scrollHeight, 240) && bar.top > below
    place({width, left: Math.max(8, Math.min(bar.left, window.innerWidth - width - 8)), ...(up ? {bottom: window.innerHeight - bar.top + 6, maxHeight: bar.top - 16} : {top: bar.bottom + 6, maxHeight: below})})
  })
  return (
    <span ref={box} style={{display: 'contents'}}>
      {button(() => { setAt({visibility: 'hidden'}); setOpen((o) => !o) }, open)}
      {held && createPortal((
        <div ref={list} {...data} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} style={{zIndex: 90, boxSizing: 'border-box', overflowY: 'auto', padding: 8, background: '#fff', boxShadow: `0 0 0 2px ${NAVY}`, position: 'fixed', ...style, ...at}}>
          {held}
        </div>
      ), document.body)}
    </span>
  )
}
