import type {CSSProperties, ReactNode} from 'react'
import {btn, label, row} from './ui'

/*
  The labelled rows of small buttons both layout tools use (the Layouts tool and the room Composer): a label, then
  what you can set. Props only; no Sanity client.
*/
export function Row({label: text, children, style}: {label: string; children: ReactNode; style?: CSSProperties}) {
  return (
    <div style={{...row, ...style}}>
      <span style={label_}>{text}</span>
      {children}
    </div>
  )
}
const label_ = label

/** One choice of several: the chosen button is solid ink. */
export function Choice<T extends string>({value, options, onChange, disabled}: {value: T | null; options: {id: T; label: string; title?: string}[]; onChange: (id: T) => void; disabled?: boolean}) {
  return (
    <>
      {options.map((o) => (
        <button key={o.id} data-choice={o.id} title={o.title} disabled={disabled} aria-pressed={value === o.id} style={btn(value === o.id, !!disabled)} onClick={() => !disabled && onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </>
  )
}
