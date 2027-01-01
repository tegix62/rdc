/* One switch of a block, with its words beside it: "Starts a new page", "Client can pick". A plain native box (see RoomsCheckbox). */
import type {CSSProperties} from 'react'
import {COLOR, FONT} from '../look'

export function Tick({label, on, onChange, style, ...data}: {label: string; on: boolean; onChange: (on: boolean) => unknown; style?: CSSProperties; [data: `data-${string}`]: string}) {
  return (
    <label {...data} style={{display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontFamily: FONT.body, fontSize: 15, color: COLOR.ink, cursor: 'pointer', ...style}}>
      <input type="checkbox" aria-label={label} checked={on} onChange={(e) => onChange(e.currentTarget.checked)} style={{width: 24, height: 24, margin: 0, flex: 'none', accentColor: COLOR.navy}} />
      {label}
    </label>
  )
}
