/*
  The look of the one button of the Studio's tools, Pages and Rooms alike, in each state. Pure, so it can be tested with
  no browser. Quiet is navy words or an icon with no box; primary is solid navy, for the one main thing on a screen; alert
  red is only for what takes something away. What does nothing now is light navy; busy keeps its label (the button draws
  the 4px bar); confirm is the second tap of a removal. What is chosen looks the same everywhere (SELECTED).
*/
import type {CSSProperties} from 'react'
import {COLOR, FONT} from './look.ts'

export type Variant = 'primary' | 'quiet'
export type BtnState = 'rest' | 'pressed' | 'disabled' | 'busy' | 'confirm'

/** a finger's height */
export const FINGER = 44
/** the words and icon of a button that does nothing now */
export const FAINT = COLOR.faint

/** what is chosen, in both tools: a navy line under it, and bold. Never a box, never colour alone. */
const LINE = `inset 0 -3px 0 ${COLOR.navy}`
/* both: `all: unset` also unsets Safari's -webkit-box-shadow, which there wins over box-shadow */
export const SELECTED: CSSProperties = {color: COLOR.navy, fontWeight: 700, boxShadow: LINE, WebkitBoxShadow: LINE}

export function buttonStyle(variant: Variant, state: BtnState): CSSProperties {
  const look = (background: string, color: string): CSSProperties => ({
    all: 'unset',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    height: FINGER,
    padding: '0 12px',
    borderRadius: 0,
    fontFamily: FONT.head,
    fontSize: 15,
    fontWeight: 600,
    cursor: state === 'disabled' ? 'default' : 'pointer',
    whiteSpace: 'nowrap',
    touchAction: 'manipulation',
    background,
    color,
  })
  if (state === 'disabled') return look('none', FAINT)
  if (state === 'confirm') return look(COLOR.alert, COLOR.white)
  if (variant === 'primary') return look(state === 'pressed' ? COLOR.navyDark : COLOR.navy, COLOR.white)
  return look(state === 'pressed' ? COLOR.gray : 'none', COLOR.navy)
}
