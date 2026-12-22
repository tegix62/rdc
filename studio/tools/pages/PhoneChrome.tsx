/*
  PAGES, on a phone (R5-02): the bar at the top (Pages, the page's name, Computer / Phone) and the row of tools at the
  bottom where a thumb reaches. The tools scroll sideways in one row, never a menu inside a menu; every button is at
  least 44px tall; the row ends with space, so a button is never cut off without the row showing it scrolls. When
  something is picked its own actions take the row (the canvas puts them in `slotRef`).
*/
import type {CSSProperties, ReactNode} from 'react'

const NAVY = '#002885'
const INK = '#1a1a1a'
export const FINGER = 44

const BTN: CSSProperties = {flex: '0 0 auto', height: FINGER, minWidth: FINGER, padding: '0 14px', background: '#fff', color: INK, border: `1px solid ${INK}`, borderRadius: 0, fontFamily: '"Gothic A1", sans-serif', fontSize: 15, fontWeight: 400, whiteSpace: 'nowrap', cursor: 'pointer', boxSizing: 'border-box', touchAction: 'manipulation'}
const SEL: CSSProperties = {...BTN, background: '#e6e6e6', color: NAVY, border: `2px solid ${NAVY}`, fontWeight: 700}
const OFF: CSSProperties = {...BTN, background: '#f4f4f4', cursor: 'default'}
const MAIN: CSSProperties = {...BTN, background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, fontWeight: 700}
export const phoneBtn = (on = false, off = false, main = false): CSSProperties => (off ? OFF : main ? MAIN : on ? SEL : BTN)
/* the top bar is tight at 390: its buttons keep the 44px height and give back some width */
const top = (on = false): CSSProperties => ({...phoneBtn(on), padding: '0 10px'})
const SWIPE: CSSProperties = {overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch'}

export function PhoneTop({title, onPages, onTitle, view, setView, zoomedIn, setZoomedIn}: {title: string; onPages: () => void; onTitle: () => void; view: 'phone' | 'computer'; setView: (v: 'phone' | 'computer') => void; zoomedIn: boolean; setZoomedIn: (b: boolean) => void}) {
  return (
    <div data-phone-top style={{display: 'flex', alignItems: 'center', gap: 6, height: 56, flex: '0 0 56px', padding: '0 6px', boxSizing: 'border-box', borderBottom: `1px solid ${INK}`, background: '#fff'}}>
      <button type="button" data-back style={top()} onClick={onPages}>Pages</button>
      <button type="button" data-phone-title onClick={onTitle} style={{flex: '1 1 0', minWidth: 0, height: FINGER, padding: 0, border: 0, background: 'none', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', font: '700 16px "Inter Tight", sans-serif', color: NAVY, cursor: 'pointer'}}>{title || 'Untitled'}</button>
      {view === 'computer' && <button type="button" data-zoom-in aria-pressed={zoomedIn} style={top(zoomedIn)} onClick={() => setZoomedIn(!zoomedIn)}>{zoomedIn ? 'Zoom out' : 'Zoom in'}</button>}
      <button type="button" data-view="computer" aria-pressed={view === 'computer'} style={top(view === 'computer')} onClick={() => setView('computer')}>Computer</button>
      <button type="button" data-view="phone" aria-pressed={view === 'phone'} style={top(view === 'phone')} onClick={() => setView('phone')}>Phone</button>
    </div>
  )
}

/* Undo among the tools, Remove among a pick's actions: always in reach at the right edge, the rest scrolls under it. */
export function Pinned({children}: {children: ReactNode}) {
  return <span data-pinned style={{position: 'sticky', right: -8, zIndex: 1, flex: '0 0 auto', display: 'flex', alignItems: 'center', height: '100%', margin: '0 -8px', padding: '0 8px', background: '#fff'}}>{children}</span>
}

/* The row at the bottom: the tools, or (while something is picked) the picked piece's actions, which the canvas puts in `slotRef`. */
export function PhoneTools({picked, slotRef, children}: {picked: boolean; slotRef: (el: HTMLDivElement | null) => void; children: ReactNode}) {
  const row: CSSProperties = {display: 'flex', alignItems: 'center', gap: 8, height: '100%', padding: '0 8px', ...SWIPE}
  return (
    <div data-phone-tools style={{height: 64, flex: '0 0 64px', boxSizing: 'border-box', borderTop: `2px solid ${NAVY}`, background: '#fff'}}>
      <div data-tools-row style={{...row, display: picked ? 'none' : 'flex'}}>
        {children}
        <span aria-hidden="true" style={{flex: '0 0 12px', height: 1}} />
      </div>
      <div data-picked-actions ref={slotRef} style={{...row, display: picked ? 'flex' : 'none'}} />
    </div>
  )
}
