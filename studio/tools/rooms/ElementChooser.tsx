/*
  What goes in an area the page was just asked to fill, or where the plus was tapped: pictures only, no words (the
  names are for screen readers and the tooltip). Text, an image, a grid of sketches, and a new page when asked.
  Plain elements; closes on Escape or a tap outside.
*/
import {useEffect, useRef} from 'react'
import {COPY} from './ui/copy'
import {Icon, type IconName} from './ui/Icon'
import {COLOR} from './ui/tokens'

export type ElementKind = 'text' | 'image' | 'sketches' | 'page'
const E = COPY.elements
const ITEMS: {id: ElementKind; icon: IconName; label: string}[] = [
  {id: 'text', icon: 'text', label: E.text}, {id: 'image', icon: 'image', label: E.image}, {id: 'sketches', icon: 'grid', label: E.sketches}, {id: 'page', icon: 'page', label: E.page},
]

export function ElementChooser({at, page, onChoose, onClose}: {at: {left: number; top: number}; /** offer a new page too (the plus, not a drawn area) */ page: boolean; onChoose: (c: ElementKind) => void; onClose: () => void}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', key)
    box.current?.querySelector('button')?.focus()
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key) }
  }, [onClose])
  const items = ITEMS.filter((i) => page || i.id !== 'page')
  const w = items.length * 48 + 8
  const left = Math.max(4, Math.min(at.left - w / 2, window.innerWidth - w - 4))
  const top = Math.max(4, Math.min(at.top + 8, window.innerHeight - 56))
  return (
    <div ref={box} data-element-chooser role="toolbar" aria-label={E.title} style={{position: 'fixed', left, top, zIndex: 1000, display: 'flex', gap: 0, padding: 4, background: COLOR.white, border: '2px solid ' + COLOR.ink}}>
      {items.map((i) => (
        <button key={i.id} type="button" data-element={i.id} data-rfocus aria-label={i.label} title={i.label} onClick={() => onChoose(i.id)}
          style={{all: 'unset', boxSizing: 'border-box', cursor: 'pointer', width: 44, height: 44, margin: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', background: COLOR.gray, color: COLOR.ink}}>
          <Icon name={i.icon} size={22} />
        </button>
      ))}
    </div>
  )
}
