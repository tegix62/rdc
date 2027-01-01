/*
  PAGES: what a picked piece's button opens, over its bar: on a computer under the buttons (over them where there is more
  room), on a phone over the bar at the bottom. Escape or a press anywhere else closes it.
*/
import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import type {CSSProperties, ReactNode} from 'react'
import {COLOR, NAVY} from '../look'
import {side, useAway} from '../pop'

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
  useAway(open, () => setOpen(false), [box, list])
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
    const {up, room} = side(bar, Math.min(el.scrollHeight, 240) + 16)
    place({width, left: Math.max(8, Math.min(bar.left, window.innerWidth - width - 8)), ...(up ? {bottom: window.innerHeight - bar.top + 6} : {top: bar.bottom + 6}), maxHeight: room - 16})
  })
  return (
    <span ref={box} style={{display: 'contents'}}>
      {button(() => { setAt({visibility: 'hidden'}); setOpen((o) => !o) }, open)}
      {held && createPortal((
        <div ref={list} {...data} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} style={{zIndex: 90, boxSizing: 'border-box', overflowY: 'auto', padding: 8, background: COLOR.white, boxShadow: `0 0 0 2px ${NAVY}`, position: 'fixed', ...style, ...at}}>
          {held}
        </div>
      ), document.body)}
    </span>
  )
}
