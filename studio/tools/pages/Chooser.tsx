/*
  PAGES: what to place, each as a small drawing of itself (AddSheet), under the plus that was pressed. No heading, no
  Cancel: a click or tap anywhere outside, or Escape, closes it. On a phone (`reveal`) it stands across the bottom of the
  screen, and the page scrolls so the place it adds to shows above it.
*/
import {eatSecondPress} from '../secondPress'
import {useEffect, useLayoutEffect, useRef} from 'react'
import {createPortal} from 'react-dom'
import {AddSheet} from './AddSheet'
import type {AddId} from '../../../src/lib/blocks'
import {COLOR, NAVY} from '../look'

/* Where a click would open a chooser again: the click that closes this one stops there. */
const REOPENS = '[data-page-bg], [data-add-zone]'

export function Chooser({x, y, onChoose, onCancel, only, reveal = false, hasForm = false}: {x: number; y: number; onChoose: (kind: string) => void; onCancel: () => void; /** what this plus can add, when not everything */ only?: AddId[]; reveal?: boolean; /** the page holds the contact form already: a page takes one */ hasForm?: boolean}) {
  const el = useRef<HTMLDivElement>(null)
  const choose = (kind: string) => { eatSecondPress(); onChoose(kind) }
  const cancel = useRef(onCancel)
  cancel.current = onCancel
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element
      if (el.current?.contains(t)) return
      if (t.closest?.(REOPENS)) {
        const eat = (ev: Event) => ev.stopPropagation()
        const off = () => { window.removeEventListener('click', eat, true); window.removeEventListener('pointerdown', off, true) }
        window.addEventListener('click', eat, true)
        window.addEventListener('pointerdown', off, true)
      }
      cancel.current()
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel.current() }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down, true); document.removeEventListener('keydown', key) }
  }, [])
  const shell = reveal ? document.querySelector<HTMLElement>('[data-phone-shell]') : null
  useLayoutEffect(() => {
    const canvas = shell?.querySelector<HTMLElement>('[data-canvas]')
    const place = canvas?.querySelector('[data-plus-open]')
    if (!canvas || !place || !el.current) return
    const over = place.getBoundingClientRect().bottom + 16 - el.current.getBoundingClientRect().top
    if (over > 0) canvas.scrollTop += over
  }, [shell])
  useLayoutEffect(() => { if (!shell) el.current?.scrollIntoView?.({block: 'nearest'}) }, [shell])
  if (shell) return createPortal(
    <div ref={el} data-chooser onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} style={{position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 90, background: COLOR.white, borderTop: `2px solid ${NAVY}`}}><AddSheet only={only} hasForm={hasForm} onChoose={choose} /></div>, shell)
  /* `x` is the middle of the plus; it stays on the page */
  const w = only && only.length !== 3 ? 280 : 432
  return (
    <div ref={el} data-chooser onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} style={{position: 'absolute', left: `clamp(8px, ${Math.round(x - w / 2)}px, calc(100% - ${w + 8}px))`, top: y, zIndex: 70, width: w, background: COLOR.white, border: `2px solid ${NAVY}`, boxSizing: 'border-box'}}><AddSheet only={only} hasForm={hasForm} onChoose={choose} /></div>
  )
}
