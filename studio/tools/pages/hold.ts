/*
  Moving a piece with a finger, on pages and posts alike: a swipe always scrolls, over a picked piece too, and a finger
  held still a moment picks the piece up. The page is kept from scrolling only from then on.
*/
import {useEffect, useRef} from 'react'

export const HOLD_MS = 250
/** how far a finger goes, once it holds a piece, before the piece moves (pages and posts alike) */
export const TAP_PX = 6
/** a screen a finger can touch, whatever its width: there a swipe over a piece has to scroll */
export const touchScreen = () => typeof window !== 'undefined' && !!window.matchMedia?.('(any-pointer: coarse)').matches
const STILL = 8 // px a finger wanders while it is held

/** What a press is remembered as: React's own event has let go of its element by the time the piece is lifted. */
export type Press = {target: EventTarget; currentTarget: HTMLElement; pointerId: number; clientX: number; clientY: number}

export function useHold(): (e: React.PointerEvent, lift: (press: Press) => void) => void {
  const now = useRef<{held: boolean; stop: () => void} | null>(null)
  useEffect(() => {
    const still = (e: TouchEvent) => { if (now.current?.held && e.cancelable) e.preventDefault() }
    const menu = (e: Event) => { if (now.current) e.preventDefault() } // the phone's own menu for a held picture
    document.addEventListener('touchmove', still, {passive: false})
    document.addEventListener('contextmenu', menu)
    return () => { document.removeEventListener('touchmove', still); document.removeEventListener('contextmenu', menu); now.current?.stop() }
  }, [])
  return (e, lift) => {
    now.current?.stop()
    const press: Press = {target: e.target, currentTarget: e.currentTarget as HTMLElement, pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY}
    const win = press.currentTarget.ownerDocument.defaultView ?? window // a thing inside a frame: its own window hears the finger
    const move = (ev: PointerEvent) => { if (!me.held && Math.hypot(ev.clientX - press.clientX, ev.clientY - press.clientY) > STILL) stop() }
    const stop = () => {
      clearTimeout(timer)
      win.removeEventListener('pointermove', move); win.removeEventListener('pointerup', stop); win.removeEventListener('pointercancel', stop)
      if (now.current === me) now.current = null
    }
    const me = {held: false, stop}
    const timer = setTimeout(() => { me.held = true; lift(press) }, HOLD_MS)
    now.current = me
    win.addEventListener('pointermove', move); win.addEventListener('pointerup', stop); win.addEventListener('pointercancel', stop)
  }
}
