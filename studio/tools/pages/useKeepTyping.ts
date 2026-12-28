/*
  PAGES, on a phone: the keyboard must not cover the line being typed. While `on`, the line `find()` returns is kept
  inside the part of the screen the keyboard leaves (the visual viewport), now, after the keyboard has come up, and
  whenever the viewport changes. Gives back how much of the bottom the keyboard takes, so the canvas can pad its end
  and let the last line be scrolled up.
*/
import {useEffect, useState} from 'react'
import {TOOLS_H} from './PhoneChrome'
import type {RefObject} from 'react'

export function useKeepTyping(on: boolean, scroller: RefObject<HTMLElement | null>, find: () => HTMLElement | null, deps: unknown[]): number {
  const [pad, setPad] = useState(0)
  useEffect(() => {
    if (!on) { setPad(0); return }
    const vv = window.visualViewport
    const run = () => {
      const sc = scroller.current
      const el = find()
      if (!sc || !el) return
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight
      const covered = Math.max(0, Math.round((sc.closest('[data-pages-tool]') ?? sc).getBoundingClientRect().bottom - bottom))
      setPad(covered)
      const tools = sc.closest('[data-pages-tool]')?.querySelector<HTMLElement>('[data-phone-tools]')?.offsetHeight || TOOLS_H // two rows while words are typed
      const low = Math.min(covered ? bottom - tools : bottom, sc.getBoundingClientRect().bottom) - 24 // the tools stand on the keyboard
      const r = el.getBoundingClientRect()
      const top = sc.getBoundingClientRect().top
      if (r.bottom > low) sc.scrollTop += Math.min(r.bottom - low, Math.max(0, r.top - top - 8))
      else if (r.top < top + 8) sc.scrollTop -= top + 8 - r.top
    }
    run()
    const t = [setTimeout(run, 120), setTimeout(run, 400)]
    vv?.addEventListener('resize', run)
    vv?.addEventListener('scroll', run)
    return () => { t.forEach(clearTimeout); vv?.removeEventListener('resize', run); vv?.removeEventListener('scroll', run) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ...deps])
  return pad
}
