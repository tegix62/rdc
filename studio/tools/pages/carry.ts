/*
  A piece in the hand, on pages and posts alike, with a mouse or a finger: the whole screen is listened to while it is
  carried, so a quick hand is never lost, and held near the top or bottom of the page it scrolls under the piece. A
  press is picked up by the canvas (a finger's by hold.ts); what counts as moved, where the piece lands and how that is
  saved are each canvas's own.

  Only the hand that picked it up is heard: a second finger does nothing. Escape gives the drag up, and so does finding
  the button already up (its release was never heard), so nothing is saved by accident.
*/

/**
 * Follows pointer `id` until it is let go or taken away, and gives back what stops it sooner. `move` hears every
 * movement and says whether the piece has moved: from the first yes the page scrolls at its edges (`sc`), and `move`
 * hears the last movement again each time it does.
 */
export function carry(sc: HTMLElement, id: number, to: {move: (e: PointerEvent) => boolean; up: (e: PointerEvent) => void; cancel: () => void}): () => void {
  let last: PointerEvent | null = null
  let still: (() => void) | null = null
  let over = false
  let moved = false
  const move = (e: PointerEvent) => {
    if (e.pointerId !== id) return
    if (e.buttons === 0) return cancel()
    last = e
    const now = to.move(e)
    moved ||= now
    if (now && !still && !over) still = edgeScroll(sc, () => last!, () => { to.move(last!) })
  }
  const up = (e: PointerEvent) => { if (e.pointerId === id) { stop(); to.up(e) } }
  const lost = (e: PointerEvent) => { if (e.pointerId === id) cancel() }
  const cancel = () => { stop(); to.cancel() }
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !moved) return
    e.preventDefault(); e.stopPropagation()
    /* the hand is still down: letting it go is no click */
    const eat = (c: Event) => c.stopPropagation()
    window.addEventListener('pointerup', () => { window.addEventListener('click', eat, true); setTimeout(() => window.removeEventListener('click', eat, true), 60) }, {once: true})
    cancel()
  }
  const stop = () => {
    over = true
    still?.()
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', lost); window.removeEventListener('keydown', key, true)
  }
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', lost); window.addEventListener('keydown', key, true)
  return stop
}

/* `at` is where the hand is now; `moved` draws the piece again after the page has gone past it. Gives back what stops it. */
function edgeScroll(sc: HTMLElement, at: () => {clientY: number}, moved: () => void): () => void {
  let last = performance.now()
  const tick = (now: number) => {
    const y = at().clientY, b = sc.getBoundingClientRect(), far = Math.min(32, now - last) * 0.6 // 0.6px a millisecond, whatever the screen's rate
    last = now
    const by = y > b.bottom - 56 ? far : y < b.top + 56 ? -far : 0
    if (by) { const was = sc.scrollTop; sc.scrollTop += by; if (sc.scrollTop !== was) moved() }
    frame = requestAnimationFrame(tick)
  }
  let frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
