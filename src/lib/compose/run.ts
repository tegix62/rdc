/*
  Runs the composer over a page: sets every matching paragraph, then sets a
  paragraph again whenever its width changes (a resize, a phone turned
  round), not when its height does. On a phone-width screen (40rem or
  narrower, where the layouts stack) the composer is allowed its narrow-column
  settings, see paragraph.ts. While the width is changing, the
  paragraph is left to the browser, then set again once it settles.
*/
import {composeParagraph, restoreParagraph} from './paragraph'

/** `root`: where to look, if not this page (Pages draws posts in a frame of its own). */
export function startComposer(selector: string, patterns: (w: string) => string, root: ParentNode & Node = document): void {
  const view = (root.ownerDocument ?? (root as Document)).defaultView!
  const widths = new WeakMap<Element, number>()
  const set = (ps: HTMLElement[]) =>
    ps.forEach((p) => {
      widths.set(p, p.clientWidth)
      const narrow = !!view.matchMedia('(max-width: 40rem)')?.matches // nothing, in a frame that has gone
      if (p.dataset.compose === 'phone' && !narrow) restoreParagraph(p) // asked for on a phone only
      else composeParagraph(p, patterns, narrow)
    })
  const ps = [...root.querySelectorAll<HTMLElement>(selector)]
  set(ps)
  const waiting = new Set<HTMLElement>()
  let timer: ReturnType<typeof setTimeout> | undefined
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      const p = e.target as HTMLElement
      if (p.clientWidth === widths.get(p) || waiting.has(p)) continue
      // Back to the browser's setting at once, so the old lines never spill past the new width while it settles.
      restoreParagraph(p)
      waiting.add(p)
    }
    if (!waiting.size) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      set([...waiting])
      waiting.clear()
    }, 150)
  })
  ps.forEach((p) => ro.observe(p))
}
