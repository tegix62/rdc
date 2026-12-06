import {useEffect, useState} from 'react'
import type {CSSProperties} from 'react'
import {GREY, INK} from '../../src/lib/layout/render'

/* Shared pieces of the Layouts tool's plain interface: hard edges, 1px rules, no fills but ink and paper. */
export const PAPER = '#ffffff'

export const btn = (on = false, off = false): CSSProperties => ({
  border: `1px solid ${off ? GREY : INK}`, background: on ? INK : PAPER, color: on ? PAPER : off ? GREY : INK,
  padding: '2px 8px', font: '12px/18px sans-serif', cursor: off ? 'default' : 'pointer', borderRadius: 0, marginRight: -1,
})
export const row: CSSProperties = {display: 'flex', alignItems: 'center', marginBottom: 8}
export const label: CSSProperties = {font: '12px/18px sans-serif', color: INK, width: 72}

/* One number or word in the style table: typed freely, made safe when you leave it. */
export function Cell({value, width, onCommit}: {value: string; width: number; onCommit: (v: string) => void}) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const done = () => { if (v !== value) onCommit(v); else setV(value) }
  return (
    <input value={v} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      style={{width, border: `1px solid ${INK}`, borderRadius: 0, padding: '1px 4px', font: '12px/16px sans-serif', color: INK, background: PAPER, boxSizing: 'border-box'}} />
  )
}

