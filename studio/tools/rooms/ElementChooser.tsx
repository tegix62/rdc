/*
  What goes in an area the page was just asked to fill (text, media, sketches already here), or from the page's plus:
  everything an update can hold, the same list as Contents (blocksUi.ts). Drawings over names, as in Pages (../AddGrid.tsx).
  Closes on Escape or a tap outside.
*/
import {useEffect, useRef} from 'react'
import {COPY} from './ui/copy'
import type {BlockType} from '../../../src/lib/rooms/deck/blocks'
import {AddGrid, type AddItem} from '../AddGrid'
import {elementArt} from './BlockArt'
import {COLOR, NAVY} from '../look'

/** What an area drawn on the page can hold. */
export type ElementKind = 'text' | 'image' | 'sketches'
const E = COPY.elements
const AREA: {id: ElementKind; label: string}[] = [{id: 'text', label: E.text}, {id: 'image', label: E.image}, {id: 'sketches', label: E.sketches}]

export function ElementChooser({at, all, onChoose, onClose}: {at: {left: number; top: number}; /** the plus, not a drawn area: what it offers */ all?: AddItem[]; onChoose: (c: ElementKind | BlockType) => void; onClose: () => void}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', key)
    box.current?.querySelector('button')?.focus()
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', key) }
  }, [onClose])
  const items: AddItem[] = all ?? AREA.map((i) => ({...i, art: elementArt[i.id]}))
  const cols = all ? Math.min(4, Math.floor((window.innerWidth - 28) / 96)) : items.length
  const w = cols * 96 + 20
  const tall = all ? Math.min(420, window.innerHeight - 16) : 104
  const left = Math.max(4, Math.min(at.left - w / 2, window.innerWidth - w - 4))
  const top = Math.max(4, Math.min(at.top + 8, window.innerHeight - tall - 8))
  return (
    <div ref={box} data-element-chooser role="toolbar" aria-label={E.title} style={{position: 'fixed', left, top, zIndex: 1000, width: w, maxHeight: `calc(100vh - ${top + 8}px)`, overflowY: 'auto', background: COLOR.white, border: '2px solid ' + NAVY, boxSizing: 'border-box'}}>
      <AddGrid items={items} cols={cols} onChoose={(id) => onChoose(id as ElementKind | BlockType)} />
    </div>
  )
}
