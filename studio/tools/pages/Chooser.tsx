/*
  PAGES: what to place: Image and Text, side by side, and nothing else. A click or tap anywhere outside, or Escape,
  closes it.
*/
import {useEffect, useRef} from 'react'
import {PAPER} from '../ui'

const NAVY = '#002885'
/* Where a click would open a chooser again: the click that closes this one stops there. */
const REOPENS = '[data-page-bg], [data-add-zone]'

export function Chooser({x, y, onChoose, onCancel}: {x: number; y: number; onChoose: (kind: string) => void; onCancel: () => void}) {
  const el = useRef<HTMLDivElement>(null)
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
  const primary = {height: 56, minWidth: 140, padding: '0 20px', background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, borderRadius: 0, font: '700 16px "Inter Tight", sans-serif', cursor: 'pointer'} as const
  return (
    <div ref={el} data-chooser onPointerDown={(e) => e.stopPropagation()} style={{position: 'absolute', left: x, top: y, zIndex: 70, display: 'flex', gap: 8, background: PAPER, outline: `2px solid ${NAVY}`, padding: 8, boxSizing: 'border-box'}}>
      <button type="button" data-choose="image" style={primary} onClick={() => onChoose('image')}>Image</button>
      <button type="button" data-choose="text" style={primary} onClick={() => onChoose('text')}>Text</button>
    </div>
  )
}
