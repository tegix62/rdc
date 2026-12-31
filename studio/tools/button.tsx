/*
  The one button of the Studio's tools, Pages and Rooms alike: a plain <button> (no Sanity UI, which paints badly on iOS
  Safari). Its look comes from buttonStyle. With aria-pressed or aria-current it shows as chosen. A disabled button can
  say why, in a line under it. Busy keeps the label and draws a 4px bar along the bottom edge.
*/
import {useState, type ButtonHTMLAttributes, type ReactNode} from 'react'
import {buttonStyle, FINGER, SELECTED, type BtnState, type Variant} from './buttonStyle.ts'
import {COLOR, FONT} from './look.ts'
import {Icon, type IconName} from './icons'

/** Keyboard focus ring (the site's: 2px navy, offset 2). Added once, to the tool's stylesheet. */
/** `!important`: the plain buttons reset themselves inline (`all: unset`), which would otherwise beat this rule. data-rfocus marks those. */
export const R_CSS = `@media (pointer:coarse){[data-rbutton]{min-height:44px !important}}[data-rbutton]:focus-visible,[data-rfocus]:focus-visible{outline:2px solid ${COLOR.navy} !important;outline-offset:2px !important}`

type Props = {
  variant?: Variant
  /** the size inside a panel or a row; a finger still gets 44px */
  small?: boolean
  /** first in its row: its words stand on the left edge of what is above and below it (a filled one stands there by its box) */
  edge?: boolean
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

export function RButton({variant = 'quiet', small, edge, takesAway, busy, progress, disabledReason, confirm, children, style, disabled, ...rest}: Props) {
  const [pressed, setPressed] = useState(false)
  const off = !!disabledReason || !!disabled
  const chosen = String(rest['aria-pressed']) === 'true' || String(rest['aria-checked']) === 'true' || (!!rest['aria-current'] && rest['aria-current'] !== 'false')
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
      style={{...buttonStyle(variant, state), ...(small && {height: 24, padding: '0 6px', fontSize: 13, flex: 'none'}), ...(edge && !(variant === 'primary' && !off) && {padding: small ? '0 6px 0 0' : '0 12px 0 0'}), ...(takesAway && state === 'rest' && {color: COLOR.alert}), ...(chosen && !(variant === 'primary' && !off) && SELECTED /* a filled button is never a choice: navy words on navy */), ...style}}
    >
      {children}
      {busy && <span data-bar aria-hidden="true" style={{position: 'absolute', left: 0, bottom: 0, height: 4, width: `${Math.round((progress ?? 0.5) * 100)}%`, background: variant === 'primary' ? COLOR.white : COLOR.navy}} />}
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

type Data = {[k: `data-${string}`]: string | undefined}
/* one button with an icon, on white, a finger square; `on` is a choice that is taken */
export function IconButton({icon, label, on, off = false, onPress, children, ...data}: {icon?: IconName; label: string; on?: boolean; off?: boolean; onPress: () => void; children?: ReactNode} & Data) {
  return <RButton aria-label={label} title={label} aria-pressed={on} disabled={off} style={{flex: '0 0 auto', width: FINGER, padding: 0, ...(!off && !on && {background: COLOR.white})}} onClick={onPress} {...data}>{icon ? <Icon name={icon} /> : children}</RButton>
}

/* choices of one thing, side by side */
export function Group({children}: {children: ReactNode}) {
  return <span data-group style={{display: 'flex', flex: '0 0 auto'}}>{children}</span>
}
