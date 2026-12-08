/*
  A button that opens a short list. @sanity/ui 4 has no menu, so this is the
  small one the composer needs: it closes when you choose, press Escape or
  click elsewhere, and its rows are real menu items for keyboards and readers.
*/
import {useEffect, useRef, useState} from 'react'
import {Button} from '@sanity/ui'

export type PopItem = {text: string; onClick: () => void; disabled?: boolean; pressed?: boolean; divider?: boolean}

export function PopMenu({text, items}: {text: string; items: PopItem[]}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={box} style={{position: 'relative', display: 'inline-block'}}>
      <Button fontSize={1} padding={2} mode="ghost" text={text} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <div role="menu" style={{position: 'absolute', zIndex: 20, top: '100%', left: 0, minWidth: 200, maxHeight: 320, overflow: 'auto', marginTop: 4, background: '#fff', border: '1px solid #bbb', boxShadow: '0 4px 14px rgba(0,0,0,.18)', padding: 4}}>
          {items.map((it, i) => (
            <div key={i}>
              {it.divider && <div style={{borderTop: '1px solid #ddd', margin: '4px 0'}} />}
              <button type="button" role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick() }}
                style={{display: 'block', width: '100%', textAlign: 'left', padding: '6px 8px', border: 0, background: it.pressed ? '#eef2ff' : 'none', font: '500 13px system-ui, sans-serif', cursor: it.disabled ? 'default' : 'pointer', opacity: it.disabled ? 0.45 : 1}}>
                {it.text}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
