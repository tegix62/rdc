/* One switch of a block, with its words beside it: "Starts a new page", "Client can pick". The box is RoomsCheckbox. */
import type {CSSProperties} from 'react'
import {COLOR, FONT} from '../look'
import {RoomsCheckbox} from './RoomsCheckbox'

export function Tick({label, on, onChange, style, ...data}: {label: string; on: boolean; onChange: (on: boolean) => unknown; style?: CSSProperties; [data: `data-${string}`]: string}) {
  return (
    <label {...data} style={{display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontFamily: FONT.body, fontSize: 15, color: COLOR.ink, cursor: 'pointer', ...style}}>
      <RoomsCheckbox aria-label={label} checked={on} onChange={(e) => onChange(e.currentTarget.checked)} />
      {label}
    </label>
  )
}
