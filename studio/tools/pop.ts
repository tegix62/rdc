/*
  What opens over the page (BarPop, the add menus, PopMenu): how it closes, and which side of its button has the room.
  Escape, or a press anywhere outside `inside`, closes it. Escape goes no further, so it does not also stop what is under it.
*/
import {useEffect, useRef} from 'react'
import type {RefObject} from 'react'

/** `pressed`: told what was pressed outside, before it closes. */
export function useAway(open: boolean, close: () => void, inside: RefObject<Element | null>[], pressed?: (on: Element) => void) {
  const now = useRef({close, inside, pressed})
  now.current = {close, inside, pressed}
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => {
      if (now.current.inside.some((r) => r.current?.contains(e.target as Node))) return
      now.current.pressed?.(e.target as Element)
      now.current.close()
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); now.current.close() } }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true) }
  }, [open])
}

/** Under `at`, or over it when `h` does not fit under and there is more room over; `room` is what there is that way. */
export function side(at: {top: number; bottom: number}, h: number, top = 0, bottom = window.innerHeight) {
  const below = bottom - at.bottom, above = at.top - top
  const up = below < h && above > below
  return {up, room: up ? above : below}
}
