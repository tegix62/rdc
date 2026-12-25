/*
  Putting things in order by dragging, one way for every tool: with a mouse at once, with a finger held still a moment;
  Alt and an arrow key do the same. Each thing that moves takes `on()` and `look()`; they are the children of one element.
  A press that ends a drag opens nothing: ask `ended()`.
*/
import {useRef, useState} from 'react'
import type React from 'react'
import {useHold} from './pages/hold'
import {NAVY} from './look'

/** A row being moved: it follows the pointer, and the rows it passes make room. `axis` 'x': things side by side (they may wrap). */
export function useDrag(axis: 'y' | 'x' = 'y') {
  const across = axis === 'x'
  const hold = useHold()
  const [at, setAt] = useState<{key: string; keys: string[]; from: number; to: number; dx: number; dy: number; h: number} | null>(null)
  const just = useRef(false)
  const lift = (el: HTMLElement, id: number, x0: number, y0: number, key: string, keys: string[], drop: (keys: string[], moved: string) => void) => {
    const rows = [...el.parentElement!.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.matches('[data-order-row]'))
    const boxes = rows.map((e) => e.getBoundingClientRect())
    const mids = boxes.map((b) => ({x: b.left + b.width / 2, y: b.top + b.height / 2}))
    const from = keys.indexOf(key), scroller = el.closest<HTMLElement>('[data-doc-list], [data-scrolls]'), s0 = scroller?.scrollTop ?? 0
    /* side by side, the others move over by its width and the space between two */
    const size = across ? el.offsetWidth + Math.max(0, boxes.length > 1 ? boxes[1].left - boxes[0].right : 0) : el.offsetHeight
    let to = from
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const dy = e.clientY - y0 + (scroller?.scrollTop ?? 0) - s0, dx = across ? e.clientX - x0 : 0
      const me = {x: mids[from].x + dx, y: mids[from].y + dy}
      /* before it: higher up, or side by side on its line and further left */
      to = mids.filter((m, i) => i !== from && (across ? m.y < me.y - boxes[from].height / 2 || (Math.abs(m.y - me.y) <= boxes[from].height / 2 && m.x < me.x) : m.y < me.y)).length
      setAt({key, keys, from, to, dx, dy, h: size})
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
    setAt({key, keys, from, to: from, dx: 0, dy: 0, h: size})
  }
  return {
    ended: () => just.current,
    on: (key: string, keys: string[], drop: (keys: string[], moved: string) => void) => ({
      'data-order-row': '',
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.button) return
        if (e.pointerType !== 'mouse') return hold(e, (p) => lift(p.currentTarget, p.pointerId, p.clientX, p.clientY, key, keys, drop))
        const el = e.currentTarget, id = e.pointerId, x0 = e.clientX, y0 = e.clientY
        const far = (m: PointerEvent) => { if (Math.abs(m.clientY - y0) > 4 || (across && Math.abs(m.clientX - x0) > 4)) { stop(); lift(el, id, x0, y0, key, keys, drop) } }
        const stop = () => { window.removeEventListener('pointermove', far); window.removeEventListener('pointerup', stop) }
        window.addEventListener('pointermove', far); window.addEventListener('pointerup', stop)
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        const i = keys.indexOf(key), to = i + (e.key === (across ? 'ArrowLeft' : 'ArrowUp') ? -1 : e.key === (across ? 'ArrowRight' : 'ArrowDown') ? 1 : 0)
        if (!e.altKey || to === i || to < 0 || to >= keys.length) return
        e.preventDefault()
        const next = keys.filter((k) => k !== key); next.splice(to, 0, key); drop(next, key)
      },
    }),
    look: (key: string) => {
      if (!at) return {}
      const i = at.keys.indexOf(key)
      if (i < 0) return {}
      if (key === at.key) return {position: 'relative', zIndex: 2, transform: `translate(${at.dx}px, ${at.dy}px)`, outline: `1px solid ${NAVY}`, cursor: 'grabbing', touchAction: 'none'} as const
      const by = i > at.from && i <= at.to ? -at.h : i < at.from && i >= at.to ? at.h : 0
      return {transform: across ? `translateX(${by}px)` : `translateY(${by}px)`, transition: 'transform .12s ease-out'} as const
    },
  }
}
