/* A plain native <select> for the phone shell: 48px, 16px (iOS zooms the page for anything smaller), 1px ink border, square. */
import {COLOR, FONT} from './tokens.ts'

export type SelectOption = {value: string; text: string}

export function RSelect({label, value, options, onChange}: {label: string; value: string; options: SelectOption[]; onChange: (v: string) => void}) {
  return (
    <select aria-label={label} data-rfocus value={value} onChange={(e) => onChange(e.currentTarget.value)}
      style={{boxSizing: 'border-box', width: '100%', height: 48, padding: '0 12px', border: '1px solid ' + COLOR.ink, borderRadius: 0, background: COLOR.white, color: COLOR.ink, fontFamily: FONT.body, fontSize: 16}}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.text}</option>)}
    </select>
  )
}
