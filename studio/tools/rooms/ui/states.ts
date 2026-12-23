/*
  A button's look in each state (board 6 of the mockups). Pure, so it can be tested with
  no browser. Disabled is a dashed outline on light gray, never a faded look; busy keeps
  its label (the part draws the 4px bar); confirm is the second tap of a removal.
*/
import type {CSSProperties} from 'react'
import {COLOR, FONT} from '../../look.ts'

export type Variant = 'primary' | 'secondary' | 'quiet'
export type BtnState = 'rest' | 'pressed' | 'focus' | 'disabled' | 'busy' | 'done' | 'confirm'

/** what is chosen: light gray with a navy edge, so solid navy stays for the one main button */
export const SELECTED: CSSProperties = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function buttonStyle(variant: Variant, state: BtnState): CSSProperties {
  const base: CSSProperties = {
    all: 'unset',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    height: variant === 'quiet' ? 40 : 48,
    padding: '0 14px',
    borderRadius: 0,
    fontFamily: FONT.head,
    fontSize: 15,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  }
  const look = (background: string, color: string, border: string): CSSProperties => ({...base, background, color, border})
  if (variant === 'quiet') {
    if (state === 'disabled') return look(COLOR.gray, COLOR.ink, '1px solid ' + COLOR.gray)
    if (state === 'confirm') return look(COLOR.alert, COLOR.white, '1px solid ' + COLOR.alert)
    return look(COLOR.white, COLOR.navy, '1px solid ' + COLOR.white)
  }
  if (state === 'disabled') return {...look(COLOR.gray, COLOR.ink, '1px dashed ' + COLOR.ink), cursor: 'default'}
  if (state === 'confirm') return look(COLOR.alert, COLOR.white, '1px solid ' + COLOR.alert)
  if (state === 'done') return look(COLOR.white, COLOR.navy, '2px solid ' + COLOR.navy)
  if (variant === 'primary') {
    if (state === 'pressed') return look(COLOR.navyDark, COLOR.white, '1px solid ' + COLOR.navyDark)
    return look(COLOR.navy, COLOR.white, '1px solid ' + COLOR.navy)
  }
  if (state === 'pressed') return look(COLOR.ink, COLOR.white, '1px solid ' + COLOR.ink)
  return look(COLOR.white, COLOR.ink, '1px solid ' + COLOR.ink)
}
