/*
  A button that opens a short list. @sanity/ui 4 has no menu, so this is the
  small one the composer needs: it closes when you choose, press Escape or
  click elsewhere, and its rows are real menu items for keyboards and readers.
*/
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {RButton} from '../button'
import {COLOR, FONT} from '../look'
import {Icon} from '../icons'
import type {IconName} from '../icons'
import {IconButton} from '../button'
import {AddGrid, type AddItem} from '../AddGrid'

export type PopItem = {text: string; onClick: () => void; disabled?: boolean; pressed?: boolean; divider?: boolean}

export function PopMenu({text, items = [], icon, grid, onChoose}: {text: string; items?: PopItem[]; /** drawings to choose from, in place of a list */ grid?: AddItem[]; onChoose?: (id: string) => void; /** in a bar: the button is this icon, the words its name */ icon?: IconName}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  /** it opens upward when it would run past the end of its pane (or under the pane's own foot) and there is more room above */
  const [up, setUp] = useState(false)
  /** the room a grid has that way: it scrolls inside it */
  const [room, setRoom] = useState(420)
  useLayoutEffect(() => {
    if (!open || !box.current || !list.current) return setUp(false)
    const at = box.current.getBoundingClientRect(), pane = box.current.closest('[data-form]')
    const foot = pane?.querySelector('[data-send]')?.getBoundingClientRect().top ?? pane?.getBoundingClientRect().bottom ?? innerHeight
    const below = Math.min(foot, innerHeight) - at.bottom, above = at.top - Math.max(0, pane?.getBoundingClientRect().top ?? 0)
    const upward = list.current.offsetHeight + 4 > below && above > below
    setUp(upward)
    setRoom(Math.max(180, Math.min(520, (upward ? above : below) - 12)))
  }, [open])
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
      {icon
        ? <IconButton icon={icon} label={text} onPress={() => setOpen(!open)} data-copy-link="" data-menu="" />
        : <RButton aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} style={{height: 40}}>{text}<Icon name="chevron-down" size={16} /></RButton>}
      {open && (
        <div ref={list} role="menu" style={{position: 'absolute', zIndex: 20, [up ? 'bottom' : 'top']: '100%', [icon ? 'right' : 'left']: 0, minWidth: 200, ...(grid ? {width: 'min(432px, calc(100vw - 32px))'} : {}), maxHeight: grid ? room : 320, overflow: 'auto', margin: '4px 0', background: COLOR.white, border: '1px solid ' + COLOR.ink, borderRadius: 0, boxShadow: 'none', padding: 0}}>
          {grid && <AddGrid menu items={grid} onChoose={(id) => { setOpen(false); onChoose?.(id) }} />}
          {items.map((it, i) => (
            <div key={i}>
              {it.divider && <div style={{borderTop: '1px solid ' + COLOR.ink}} />}
              <button type="button" role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick() }}
                data-rfocus style={{display: 'block', width: '100%', boxSizing: 'border-box', textAlign: 'left', padding: '0 12px', minHeight: 40, border: 0, borderRadius: 0, background: it.pressed ? COLOR.gray : COLOR.white, color: it.disabled ? COLOR.navy : COLOR.ink, fontFamily: FONT.head, fontWeight: 600, fontSize: 15, cursor: it.disabled ? 'default' : 'pointer', textDecoration: it.disabled ? 'line-through' : 'none'}}>
                {it.text}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
