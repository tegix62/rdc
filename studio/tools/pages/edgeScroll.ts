/*
  Near the top or bottom of the screen the page scrolls under a piece being moved, for as long as the finger or the
  mouse is held there: one way for pages and posts, on a phone and a computer. `at` is where it is now; `moved` draws
  the piece again after the page has gone past it. Gives back what stops it.
*/
export function edgeScroll(sc: HTMLElement, at: () => {x: number; y: number} | null, moved: () => void): () => void {
  let last = performance.now()
  const tick = (now: number) => {
    const p = at(), b = sc.getBoundingClientRect(), far = Math.min(32, now - last) * 0.6 // 0.6px a millisecond, whatever the screen's rate
    last = now
    const by = !p ? 0 : p.y > b.bottom - 56 ? far : p.y < b.top + 56 ? -far : 0
    if (by) { const was = sc.scrollTop; sc.scrollTop += by; if (sc.scrollTop !== was) moved() }
    frame = requestAnimationFrame(tick)
  }
  let frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
