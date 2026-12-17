/*
  A checkbox. Desktop keeps the Sanity UI one. On a phone it is a plain native box in the flow: the Sanity UI one is an
  invisible full-size <input> over a drawn box, and on a real iPhone a tap anywhere kept toggling the decision box in
  "What they said" (2026-12-17). Same lesson as RoomsTextInput: plain elements on narrow screens.
*/
import type {ChangeEvent} from 'react'
import {Checkbox} from '@sanity/ui'
import {useNarrow} from './narrow'
import {COLOR} from './ui/tokens'

type Props = {checked: boolean; onChange: (e: ChangeEvent<HTMLInputElement>) => void; disabled?: boolean; 'aria-label'?: string}

export function RoomsCheckbox({checked, onChange, disabled, ...rest}: Props) {
  const narrow = useNarrow()
  if (!narrow) return <Checkbox checked={checked} onChange={onChange} disabled={disabled} {...rest} />
  return <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} {...rest}
    style={{width: 24, height: 24, margin: 0, flex: 'none', accentColor: COLOR.navy}} />
}
