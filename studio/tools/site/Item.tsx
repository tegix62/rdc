/*
  One thing in a list of the Site tab (a link, a social link, a result): pressed, it is picked and has its fields under
  it and its buttons there too, or on a phone in the bar at the bottom (as a piece's are on a page). Dragged, it takes
  another place (useDrag.ts).
*/
import type {CSSProperties, ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {eatSecondPress} from '../secondPress'
import {KeyboardDown, RemoveButton} from '../pages/PhoneChrome'
import {COLOR, INK, NAVY} from '../look'
import type {useDrag} from '../useDrag'
import {listOf, setList, type Ctl} from './ctl'

/* under the thing, and never past the right side of the window */
const fit = (el: HTMLDivElement | null) => {
  if (!el) return
  el.style.left = '0px'
  const over = el.getBoundingClientRect().right + 8 - document.documentElement.clientWidth
  if (over > 0) el.style.left = `${-Math.ceil(over)}px`
}

export function Item({ctl, list, first, item, drag, as: Tag = 'div', fields, buttons, style, children}: {
  ctl: Ctl
  /** the field of Site Settings the list is, and what it is until changed */ list: string; first?: any[]
  item: {_key: string}
  drag: ReturnType<typeof useDrag>
  as?: 'div' | 'span' | 'li'
  /** typed in under the thing when it is picked */ fields?: ReactNode
  /** its own buttons, before Remove */ buttons?: ReactNode
  style?: CSSProperties
  children: ReactNode
}) {
  const keys = listOf(ctl.s, list, first).map((i) => i._key)
  const picked = ctl.picked?.list === list && ctl.picked.key === item._key
  const order = (next: string[]) => setList(ctl, list, first ?? [], (all) => next.map((k) => all.find((i) => i._key === k)).filter(Boolean))
  const tools = (
    <>
      {ctl.narrow && <KeyboardDown />}
      {buttons}
      <RemoveButton onPress={() => { eatSecondPress(); ctl.pick(null); setList(ctl, list, first ?? [], (all) => all.filter((i) => i._key !== item._key)) }} />
    </>
  )
  return (
    <Tag data-entry={list} data-key={item._key} data-picked={picked || undefined} {...(keys.length > 1 ? drag.on(item._key, keys, order) : {})}
      onClick={() => { if (!drag.ended()) ctl.pick({list, key: item._key}) }}
      style={{position: 'relative', ...(Tag === 'li' && {width: 'fit-content'}), ...(picked && {outline: `2px solid ${NAVY}`, outlineOffset: 4}), ...style, ...drag.look(item._key)}}>
      {children}
      {picked && (!ctl.narrow || fields) && (
        /* presses and keys in it are its own: they neither drag nor pick */
        <div ref={fit} data-panel onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
          style={{position: 'absolute', top: '100%', left: 0, marginTop: 8, width: fields ? 'min(300px, calc(100vw - 16px))' : 'max-content', zIndex: 30, boxSizing: 'border-box', padding: 8, background: COLOR.white, boxShadow: `0 0 0 2px ${NAVY}`, color: INK, textAlign: 'left', cursor: 'default', font: '400 16px/24px "Gothic A1", sans-serif'}}>
          {fields}
          {!ctl.narrow && <div data-bar style={{display: 'flex', alignItems: 'center', gap: 8, marginTop: fields ? 8 : 0}}>{tools}</div>}
        </div>
      )}
      {picked && ctl.narrow && ctl.slot && createPortal(<div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} style={{display: 'contents'}}>{tools}</div>, ctl.slot)}
    </Tag>
  )
}
