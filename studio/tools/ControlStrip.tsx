import type {CSSProperties, ReactNode} from 'react'
import {INK} from '../../src/lib/layout/render'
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

/** A count with minus and plus: `Header - 1 +`. */
export function Stepper({label: text, value, min = 0, max, onChange}: {label: string; value: number; min?: number; max?: number; onChange: (n: number) => void}) {
  return (
    <span style={{display: 'inline-flex', alignItems: 'center', marginRight: 14}}>
      <span style={{marginRight: 4}}>{text}</span>
      <button style={btn(false, value <= min)} onClick={() => value > min && onChange(value - 1)}>-</button>
      <span style={{border: `1px solid ${INK}`, padding: '2px 6px', minWidth: 22, textAlign: 'center', marginRight: -1}}>{value}</span>
      <button style={btn(false, max !== undefined && value >= max)} onClick={() => (max === undefined || value < max) && onChange(value + 1)}>+</button>
    </span>
  )
}
