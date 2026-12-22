/*
  PAGES: what to place. Image and Text as two large buttons, then every other block the page can hold as plain words
  on one line under them. No heading, no Cancel: a click or tap anywhere outside, or Escape, closes it.
  On a phone (`reveal`) it is AddSheet, across the bottom of the screen; the page scrolls so the place it adds to shows above it.
*/
import {useEffect, useLayoutEffect, useRef} from 'react'
import {createPortal} from 'react-dom'
import {AddSheet} from './AddSheet'
import {ADD_CHOICES} from '../../../src/lib/blocks'
import {PAPER} from '../ui'

const NAVY = '#002885'
const INK = '#1a1a1a'
/* The words the page builder uses for the blocks beyond Image and Text (the Layout view's Add a box says the same). */
const OTHER: {id: string; label: string}[] = [
  ...ADD_CHOICES.filter((c) => c.id !== 'text' && c.id !== 'image').map((c) => ({id: c.id as string, label: c.label})),
  {id: 'statCalloutSection', label: 'Stat callout'},
  {id: 'achievementsSection', label: 'Achievements'},
  {id: 'aestheticRangeSection', label: 'Icon tray'},
  {id: 'videoHeroSection', label: 'Video hero'},
]
/* Where a click would open a chooser again: the click that closes this one stops there. */
const REOPENS = '[data-page-bg], [data-add-zone]'

export function Chooser({x, y, onChoose, onCancel, only = false, reveal = false, hasForm = false}: {x: number; y: number; onChoose: (kind: string) => void; onCancel: () => void; only?: boolean; reveal?: boolean; /** the page holds the contact form already: a page takes one */ hasForm?: boolean}) {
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
  const shell = reveal ? document.querySelector<HTMLElement>('[data-phone-shell]') : null
  useLayoutEffect(() => {
    const canvas = shell?.querySelector<HTMLElement>('[data-canvas]')
    const place = canvas?.querySelector('[data-plus-open]')
    if (!canvas || !place || !el.current) return
    const over = place.getBoundingClientRect().bottom + 16 - el.current.getBoundingClientRect().top
    if (over > 0) canvas.scrollTop += over
  }, [shell])
  if (shell) return createPortal(
    <div ref={el} data-chooser onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} style={{position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 90, background: PAPER, borderTop: `2px solid ${NAVY}`}}><AddSheet only={only} hasForm={hasForm} onChoose={onChoose} /></div>, shell)
  const primary = {height: 56, minWidth: 140, padding: '0 20px', background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, borderRadius: 0, font: '700 16px "Inter Tight", sans-serif', cursor: 'pointer'} as const
  const word = {height: 40, padding: '0 12px', background: '#fff', color: INK, border: `1px solid ${INK}`, borderRadius: 0, font: '400 15px "Gothic A1", sans-serif', whiteSpace: 'nowrap', cursor: 'pointer'} as const
  return (
    <div ref={el} data-chooser onPointerDown={(e) => e.stopPropagation()} style={{position: 'absolute', left: x, top: y, zIndex: 70, width: 'max-content', maxWidth: only ? undefined : `calc(100% - ${x + 4}px)`, background: PAPER, outline: `2px solid ${NAVY}`, padding: 8, boxSizing: 'border-box'}}>
      <div style={{display: 'flex', gap: 8}}>
        <button type="button" data-choose="image" style={primary} onClick={() => onChoose('image')}>Image</button>
        <button type="button" data-choose="text" style={primary} onClick={() => onChoose('text')}>Text</button>
      </div>
      {(
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8}}>
          {(only ? OTHER.filter((o) => o.id === 'button' || o.id === 'embed') : OTHER.filter((o) => !(hasForm && o.id === 'contact'))).map((o) => <button key={o.id} type="button" data-choose={o.id} style={word} onClick={() => onChoose(o.id)}>{o.label}</button>)}
        </div>
      )}
    </div>
  )
}
