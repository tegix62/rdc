/*
  PAGES, on a phone. The bar at the top is always the same: back to the list, the page's name (its settings), the other
  view, Undo, Redo, Publish. The bar at the bottom holds only what applies now: a picked piece's own controls (the
  canvas puts them in `slotRef`), or Shuffle and the grids in Computer view; with nothing picked in Phone view there is
  none, and the page has the room. Nothing scrolls sideways; every button is at least 44px.
*/
import {useEffect, useRef, useState} from 'react'
import type {CSSProperties, ReactNode, RefObject} from 'react'
import {Icon} from './icons'
import type {IconName} from './icons'

const NAVY = '#002885'
const INK = '#1a1a1a' // the page's own words and dark panels
const FAINT = '#8fa5e6' // a button that does nothing now
export const FINGER = 44
export const TOOLS_H = 64

const BTN: CSSProperties = {flex: '0 0 auto', height: FINGER, minWidth: FINGER, padding: '0 9px', background: '#fff', color: NAVY, border: 0, borderRadius: 0, fontFamily: '"Gothic A1", sans-serif', fontSize: 15, fontWeight: 400, whiteSpace: 'nowrap', cursor: 'pointer', boxSizing: 'border-box', touchAction: 'manipulation', display: 'flex', alignItems: 'center', justifyContent: 'center'}
/* White and navy, and a box only around what is chosen: a named choice that is taken is bold with a line under it, a taken
   icon is navy, the main thing to press is navy. Nothing else has a border or a fill. */
const SEL: CSSProperties = {...BTN, boxShadow: `inset 0 -3px 0 ${NAVY}`, fontWeight: 700}
const FULL: CSSProperties = {...BTN, background: NAVY, color: '#fff'}
const OFF: CSSProperties = {...BTN, color: FAINT, cursor: 'default'}
const MAIN: CSSProperties = {...FULL, fontWeight: 700}
export const phoneBtn = (on = false, off = false, main = false): CSSProperties => (off ? OFF : main ? MAIN : on ? SEL : BTN)

type Data = {[k: `data-${string}`]: string | undefined}
/* one button with an icon; `on` is a choice that is taken */
export function IconButton({icon, label, on, off = false, onPress, children, ...data}: {icon?: IconName; label: string; on?: boolean; off?: boolean; onPress: () => void; children?: ReactNode} & Data) {
  const look = {...(on ? FULL : off ? OFF : BTN), width: FINGER, padding: 0}
  return <button type="button" aria-label={label} title={label} aria-pressed={on} disabled={off} style={look} onClick={onPress} {...data}>{icon ? <Icon name={icon} /> : children}</button>
}

/* choices of one thing, side by side */
export function Group({children}: {children: ReactNode}) {
  return <span data-group style={{display: 'flex', flex: '0 0 auto'}}>{children}</span>
}

const PANEL = {none: '#fff', light: '#f4f4f4', dark: INK} as const
export const Swatch = ({color}: {color: string}) => <span aria-hidden="true" style={{display: 'block', width: 22, height: 22, background: color, border: `1px solid ${NAVY}`, outline: '1px solid #fff', boxSizing: 'border-box'}} />
export function PanelChoice({value, onSet}: {value: string; onSet: (v: 'none' | 'light' | 'dark') => void}) {
  return <Group>{(['none', 'light', 'dark'] as const).map((v) => <IconButton key={v} label={`Panel ${v[0].toUpperCase()}${v.slice(1)}`} on={value === v} onPress={() => onSet(v)} data-bar-panel="" data-panel-value={v}><Swatch color={PANEL[v]} /></IconButton>)}</Group>
}

/* The press leaves the cursor where it is: a typing that ended on the press would redraw the bar and move the button from
   under it. What is typed goes in first, so Undo gives it back with the rest. */
export const RemoveButton = ({onPress}: {onPress: () => void}) => <span style={{marginLeft: 'auto'}} onMouseDown={(e) => e.preventDefault()}><IconButton icon="remove" label="Remove" onPress={() => { (document.activeElement as HTMLElement | null)?.blur?.(); onPress() }} data-bar-remove="" /></span>
/* while words are typed: puts the keyboard away */
export const KeyboardDown = () => <IconButton icon="down" label="Close the keyboard" onPress={() => (document.activeElement as HTMLElement | null)?.blur?.()} data-keyboard-down="" />

export function PhoneTop({title, onPages, onTitle, view, setView, canUndo, undo, canRedo, redo, publish}: {title: string; onPages: () => void; onTitle: () => void; view: 'phone' | 'computer'; setView: (v: 'phone' | 'computer') => void; canUndo: boolean; undo: () => void; canRedo: boolean; redo: () => void; publish: ReactNode}) {
  const other = view === 'phone' ? 'computer' : 'phone'
  return (
    <div data-phone-top style={{display: 'flex', alignItems: 'center', height: 56, flex: '0 0 56px', padding: '0 8px 0 0', boxSizing: 'border-box', borderBottom: `1px solid ${NAVY}`, background: '#fff'}}>
      <IconButton icon="back" label="Pages" onPress={onPages} data-back="" />
      <button type="button" data-phone-title onClick={onTitle} style={{flex: '1 1 0', minWidth: 0, height: FINGER, padding: 0, border: 0, background: 'none', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', font: '700 16px "Inter Tight", sans-serif', color: NAVY, cursor: 'pointer'}}>{title}</button>
      <IconButton icon={other} label={other === 'phone' ? 'Phone' : 'Computer'} onPress={() => setView(other)} data-view={other} />
      <IconButton icon="undo" label="Undo" off={!canUndo} onPress={undo} data-undo="" />
      <IconButton icon="redo" label="Redo" off={!canRedo} onPress={redo} data-redo="" />
      {publish}
    </div>
  )
}

/* On a computer: the picked piece's controls, standing on its top edge (`x` is that edge's left, in the box `room` finds), and never past the right end of the page. */
export function OnPiece({x, place, room, children}: {x: number; place: CSSProperties; room: string; children: ReactNode}) {
  const fit = (el: HTMLDivElement | null) => {
    const page = el?.closest(room)
    if (!el || !page) return
    el.style.left = `${x}px`
    const over = el.getBoundingClientRect().right + 4 - page.getBoundingClientRect().right
    if (over > 0) el.style.left = `${x - Math.ceil(over)}px`
  }
  return <div ref={fit} data-bar onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} style={{position: 'absolute', ...place, zIndex: 70, display: 'flex', alignItems: 'center', width: 'max-content', height: FINGER, background: '#fff', boxShadow: `0 0 0 2px ${NAVY}`, cursor: 'default'}}>{children}</div>
}
/* the phone's page beside the computer's: how wide it is, its line included */
export const BESIDE_W = 391
/** Two canvases side by side: 'hand' was pressed last, and has the controls and the Delete key; 'other' only shows. */
export type Beside = 'hand' | 'other'

/* how much of the bottom of `box` the keyboard covers, while something is being typed */
function useKeyboard(box: RefObject<HTMLElement | null>): number {
  const [covered, setCovered] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const read = () => {
      const at = document.activeElement as HTMLElement | null
      const typing = !!at && (at.isContentEditable || at.tagName === 'INPUT' || at.tagName === 'TEXTAREA')
      const low = box.current?.parentElement?.getBoundingClientRect().bottom ?? 0
      setCovered(typing ? Math.max(0, Math.round(low - vv.offsetTop - vv.height)) : 0)
    }
    const targets: [EventTarget, string][] = [[vv, 'resize'], [vv, 'scroll'], [document, 'focusin'], [document, 'focusout']]
    const later = () => requestAnimationFrame(read) // after the focus has settled
    targets.forEach(([t, e]) => t.addEventListener(e, later))
    return () => targets.forEach(([t, e]) => t.removeEventListener(e, later))
  }, [box])
  return covered
}

/* The bar at the bottom: `children` in Computer view, or the picked piece's controls. It stands on the keyboard while words are typed. */
export function PhoneTools({picked, slotRef, children}: {picked: boolean; slotRef: (el: HTMLDivElement | null) => void; children: ReactNode}) {
  const box = useRef<HTMLDivElement>(null)
  const covered = useKeyboard(box)
  const row: CSSProperties = {display: 'flex', alignItems: 'center', gap: 4, minHeight: TOOLS_H - 1, padding: '4px 8px', boxSizing: 'border-box', flexWrap: 'wrap'}
  return (
    <div ref={box} data-phone-tools style={{flex: '0 0 auto', display: picked || children ? 'block' : 'none', boxSizing: 'border-box', borderTop: `1px solid ${NAVY}`, background: '#fff', ...(covered ? {position: 'relative', zIndex: 80, transform: `translateY(${-covered}px)`} : {})}}>
      <div data-tools-row style={{...row, gap: 4, flexWrap: 'nowrap', display: picked ? 'none' : 'flex'}}>{children}</div>
      <div data-picked-actions ref={slotRef} style={{...row, display: picked ? 'flex' : 'none'}} />
    </div>
  )
}

/* a grid: its lines, and its name under them */
export function GridButton({grid, on, onPress, ...data}: {grid: 'gerstner' | 'six' | 'times' | 'tufte' | 'free'; on: boolean; onPress: () => void} & Data) {
  return (
    <button type="button" aria-pressed={on} onClick={onPress} style={{...phoneBtn(on), flex: '1 1 0', maxWidth: 72, height: 52, padding: 0, flexDirection: 'column', gap: 2, fontSize: 13}} {...data}>
      <Icon name={grid} />{grid[0].toUpperCase() + grid.slice(1)}
    </button>
  )
}
