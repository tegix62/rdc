/*
  What goes in an area the page was just asked to fill, or where the plus was tapped: each as a small drawing over its
  name, the same grid Pages adds from (../AddGrid.tsx). Text, an image, a grid of sketches, and a new page when asked.
  Closes on Escape or a tap outside.
*/
import {useEffect, useRef} from 'react'
import {COPY} from './ui/copy'
import {AddGrid} from '../AddGrid'
import {elementArt} from './BlockArt'
import {COLOR, NAVY} from '../look'

export type ElementKind = 'text' | 'image' | 'sketches' | 'page'
const E = COPY.elements
const ITEMS: {id: ElementKind; label: string}[] = [
  {id: 'text', label: E.text}, {id: 'image', label: E.image}, {id: 'sketches', label: E.sketches}, {id: 'page', label: E.page},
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
  const items = ITEMS.filter((i) => page || i.id !== 'page').map((i) => ({...i, art: elementArt[i.id]}))
  const w = items.length * 96 + 20
  const left = Math.max(4, Math.min(at.left - w / 2, window.innerWidth - w - 4))
  const top = Math.max(4, Math.min(at.top + 8, window.innerHeight - 112))
  return (
    <div ref={box} data-element-chooser role="toolbar" aria-label={E.title} style={{position: 'fixed', left, top, zIndex: 1000, width: w, background: COLOR.white, border: '2px solid ' + NAVY, boxSizing: 'border-box'}}>
      <AddGrid items={items} cols={items.length} onChoose={(id) => onChoose(id as ElementKind)} />
    </div>
  )
}
