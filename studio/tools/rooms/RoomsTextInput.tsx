/*
  The Rooms tool's single-line text box, the same square box as Page settings (../look.ts FIELD). A plain browser
  <input> on every screen: with Sanity UI's text fields on the page, iOS Safari leaves the top of the editor unpainted.
*/
import {forwardRef} from 'react'
import {FIELD} from '../look'

type Props = Omit<React.ComponentPropsWithoutRef<'input'>, 'prefix'> & {prefix?: React.ReactNode}

export const RoomsTextInput = forwardRef<HTMLInputElement, Props>(function RoomsTextInput({prefix, style, ...rest}, ref) {
  const input = <input ref={ref} {...rest} style={{...FIELD, flex: 1, minWidth: 0, margin: 0, WebkitAppearance: 'none', appearance: 'none', ...style}} />
  return prefix ? <div style={{display: 'flex', alignItems: 'center'}}>{prefix}{input}</div> : input
})
