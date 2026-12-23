/*
  The phone shell's button: a plain <button> (no Sanity UI, which paints badly on iOS Safari).
  States come from buttonStyle. A disabled button always says why, in a line under it.
  Busy keeps the label and draws a 4px bar along the bottom edge.
*/
import {useState, type ButtonHTMLAttributes, type ReactNode} from 'react'
import {buttonStyle, type BtnState, type Variant} from './states.ts'
import {COLOR, FONT} from '../../look.ts'

/** Keyboard focus ring (the site's: 2px navy, offset 2). Added once, to the tool's stylesheet. */
/** `!important`: the plain buttons reset themselves inline (`all: unset`), which would otherwise beat this rule. data-rfocus marks those. */
export const R_CSS = `@media (pointer:coarse){[data-rbutton]{min-height:44px !important}}[data-rbutton]:focus-visible,[data-rfocus]:focus-visible{outline:2px solid ${COLOR.navy} !important;outline-offset:2px !important}`

type Props = {
  variant?: Variant
  /** the size inside a panel or a row; a finger still gets 44px */
  small?: boolean
  /** takes something away: the words are alert red (Remove, Delete, Turn off, Revoke) */
  takesAway?: boolean
  busy?: boolean
  /** how far the bar has filled, 0 to 1 (a busy button with no number shows half) */
  progress?: number
  /** disables the button and says why, under it */
  disabledReason?: string
  /** draws the alert look (a question that removes something) */
  confirm?: boolean
  children: ReactNode
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>

export function RButton({variant = 'secondary', small, takesAway, busy, progress, disabledReason, confirm, children, style, disabled, ...rest}: Props) {
  const [pressed, setPressed] = useState(false)
  const off = !!disabledReason || !!disabled
  const state: BtnState = off ? 'disabled' : confirm ? 'confirm' : busy ? 'busy' : pressed ? 'pressed' : 'rest'
  const btn = (
    <button
      type="button"
      data-rbutton={variant}
      data-state={state}
      {...rest}
      disabled={off}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      style={{...buttonStyle(variant, state), ...(small && {height: variant === 'quiet' ? 24 : 28, padding: variant === 'quiet' ? '0 6px' : '0 8px', fontSize: 13, flex: 'none'}), ...(takesAway && state === 'rest' && {color: COLOR.alert}), ...style}}
    >
      {children}
      {busy && <span data-bar aria-hidden="true" style={{position: 'absolute', left: 0, bottom: 0, height: 4, width: `${Math.round((progress ?? 0.5) * 100)}%`, background: variant === 'primary' ? COLOR.white : COLOR.ink}} />}
    </button>
  )
  if (!disabledReason) return btn
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      {btn}
      <span data-rbutton-reason style={{fontFamily: FONT.body, fontSize: 13, lineHeight: '18px', color: COLOR.ink}}>{disabledReason}</span>
    </div>
  )
}
