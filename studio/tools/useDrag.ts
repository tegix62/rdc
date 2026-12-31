/*
  Putting things in order by dragging, one way for every tool: with a mouse at once, with a finger held still a moment;
  Alt and an arrow key do the same. Held near the top or foot of what scrolls, it scrolls. The things may be inside a
  frame (the Rooms page thumbnails): places are then measured on the screen around it. Each thing that moves takes `on()` and `look()`; they are the children of one element.
  A press that ends a drag opens nothing: ask `ended()`.
*/
import {useRef, useState} from 'react'
import type React from 'react'
import {useHold} from './pages/hold'
import {NAVY} from './look'

const EDGE = 48 // px from the edge of what scrolls where a held thing starts it moving
const scrolls = (e: HTMLElement) => e.scrollHeight > e.clientHeight && /auto|scroll/.test(getComputedStyle(e).overflowY)

/**
 * A row being moved: it follows the pointer, and the rows it passes make room. `axis` 'x': things side by side (they may
 * wrap); 'grid': tiles of one size in rows, which make room by taking each other's places; 'cards': down a list of cards
 * of very different heights, where the pointer decides, not the middle of what is carried.
 */
export function useDrag(axis: 'y' | 'x' | 'grid' | 'cards' = 'y') {
  const across = axis === 'x' || axis === 'grid'
  const hold = useHold()
  const [at, setAt] = useState<{key: string; keys: string[]; from: number; to: number; dx: number; dy: number; h: number; boxes: DOMRect[]} | null>(null)
  const just = useRef(false)
  const holding = useRef(false)
  /* `first`: the movement that picked it up, which counts too (a quick flick may be the only one) */
  const lift = (el: HTMLElement, id: number, x0: number, y0: number, key: string, keys: string[], drop: (keys: string[], moved: string) => void, first?: PointerEvent) => {
    const rows = [...el.parentElement!.children].filter((c): c is HTMLElement => c.matches('[data-order-row]'))
    const doc = el.ownerDocument, win = doc.defaultView ?? window
    const frameEl = win !== window ? win.frameElement : null
    const off = () => frameEl?.getBoundingClientRect().top ?? 0
    const o0 = off()
    const boxes = rows.map((e) => { const r = e.getBoundingClientRect(); return new DOMRect(r.x, r.y + o0, r.width, r.height) })
    y0 += o0
    const mids = boxes.map((b) => ({x: b.left + b.width / 2, y: b.top + b.height / 2}))
    let scroller = el.parentElement
    while (scroller && !scrolls(scroller)) scroller = scroller.parentElement
    for (scroller ??= frameEl?.parentElement ?? null; scroller && !scrolls(scroller);) scroller = scroller.parentElement
    const page = document.scrollingElement as HTMLElement, box = scroller ?? page
    const from = keys.indexOf(key), s0 = box.scrollTop
    /* the others move over by its width or height and the space between two */
    const size = boxes.length < 2 ? (across ? el.offsetWidth : el.offsetHeight) : across ? el.offsetWidth + Math.max(0, boxes[1].left - boxes[0].right) : el.offsetHeight + Math.max(0, boxes[1].top - boxes[0].bottom)
    let to = from, x = x0, y = y0, frame = 0
    const place = () => {
      const dy = y - y0 + box.scrollTop - s0, dx = across ? x - x0 : 0
      const me = {x: mids[from].x + dx, y: mids[from].y + dy}
      /* before it: higher up, or side by side on its line and further left */
      to = mids.filter((m, i) => i !== from && (across ? m.y < me.y - boxes[from].height / 2 || (Math.abs(m.y - me.y) <= boxes[from].height / 2 && m.x < me.x) : m.y < me.y)).length
      /* tiles: the place whose middle it is nearest */
      if (axis === 'grid') { const far = mids.map((m) => Math.hypot(m.x - me.x, m.y - me.y)); to = far.indexOf(Math.min(...far)) }
      /* cards: the one under the pointer gives up its place */
      if (axis === 'cards') { const py = y + box.scrollTop - s0; to = Math.max(0, boxes.filter((b) => b.top <= py).length - 1) }
      setAt({key, keys, from, to, dx, dy, h: size, boxes})
    }
    const move = (e: PointerEvent) => { if (e.pointerId === id) { x = e.clientX; y = e.clientY + off(); place() } }
    const creep = () => {
      frame = requestAnimationFrame(creep)
      if (axis === 'x' || !el.isConnected) return
      const r = box === page ? {top: 0, bottom: window.innerHeight} : box.getBoundingClientRect()
      /* only the way it was carried: something picked up at an edge stays put until it is moved */
      const by = y > Math.min(r.bottom, window.innerHeight) - EDGE && y > y0 + 4 ? 8 : y < Math.max(r.top, 0) + EDGE && y < y0 - 4 ? -8 : 0
      const was = box.scrollTop
      if (by) { box.scrollTop += by; if (box.scrollTop !== was) place() }
    }
    frame = requestAnimationFrame(creep)
    const noSelect = doc.body.style.userSelect
    doc.body.style.userSelect = 'none' // the pointer passes over words: they are not picked out
    win.getSelection()?.removeAllRanges()
    holding.current = true
    const done = (e: Event) => {
      if ('pointerId' in e && (e as PointerEvent).pointerId !== id) return
      if ('key' in e && (e as KeyboardEvent).key !== 'Escape') return
      if ('key' in e) e.stopPropagation()
      win.removeEventListener('pointermove', move); win.removeEventListener('pointerup', done); win.removeEventListener('pointercancel', done); window.removeEventListener('keydown', done, true)
      cancelAnimationFrame(frame)
      holding.current = false
      doc.body.style.userSelect = noSelect
      setAt(null)
      just.current = true; setTimeout(() => { just.current = false }, 50) // the press that ends a drag opens nothing
      if (e.type === 'pointerup' && to !== from) { const next = keys.filter((k) => k !== key); next.splice(to, 0, key); drop(next, key) }
    }
    win.addEventListener('pointermove', move); win.addEventListener('pointerup', done); win.addEventListener('pointercancel', done); window.addEventListener('keydown', done, true)
    setAt({key, keys, from, to: from, dx: 0, dy: 0, h: size, boxes})
    if (first) move(first)
  }
  return {
    ended: () => just.current,
    /** something is in the hand now */
    holding: () => holding.current,
    /** `starts`: what in it may be pressed to pick it up (a handle, or anything but its buttons); without it, all of it */
    on: (key: string, keys: string[], drop: (keys: string[], moved: string) => void, starts?: (pressed: Element) => boolean) => ({
      'data-order-row': '',
      onDragStart: (e: React.DragEvent) => { if ((e.target as Element).tagName === 'IMG') e.preventDefault() }, // the browser's own drag of a picture in it
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.button || (starts && !starts(e.target as Element))) return
        if (e.pointerType !== 'mouse') return hold(e, (p) => lift(p.currentTarget, p.pointerId, p.clientX, p.clientY, key, keys, drop))
        const el = e.currentTarget, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, win = el.ownerDocument.defaultView ?? window
        const far = (m: PointerEvent) => { if (Math.abs(m.clientY - y0) > 4 || (across && Math.abs(m.clientX - x0) > 4)) { stop(); lift(el, id, x0, y0, key, keys, drop, m) } }
        const stop = () => { win.removeEventListener('pointermove', far); win.removeEventListener('pointerup', stop) }
        win.addEventListener('pointermove', far); win.addEventListener('pointerup', stop)
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (starts && !starts(e.target as Element)) return // keys typed in a box of the row move nothing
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
      if (axis === 'grid') {
        const slot = i > at.from && i <= at.to ? i - 1 : i < at.from && i >= at.to ? i + 1 : i
        return {transform: `translate(${at.boxes[slot].left - at.boxes[i].left}px, ${at.boxes[slot].top - at.boxes[i].top}px)`, transition: 'transform .12s ease-out'} as const
      }
      const by = i > at.from && i <= at.to ? -at.h : i < at.from && i >= at.to ? at.h : 0
      return {transform: across ? `translateX(${by}px)` : `translateY(${by}px)`, transition: 'transform .12s ease-out'} as const
    },
  }
}
