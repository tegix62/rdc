/*
  A screen inside the room on a phone (boards 19 to 21 of docs/superpowers/specs/rooms-ux-mockups): the tools' bar, back
  to Manage, then the content, all in the page flow (no fixed overlay: iOS Safari mispaints those). Plain elements.
*/
import type {ReactNode} from 'react'
import {ToolBar} from '../ToolBar'
import {COLOR} from '../look'

export function PhoneSheet({title, backLabel, onBack, children}: {title: string; backLabel: string; onBack: () => void; children: ReactNode}) {
  return (
    <div data-phone-sheet style={{display: 'flex', flexDirection: 'column', background: COLOR.white}}>
      <ToolBar back={{label: backLabel, onPress: onBack, data: {'data-sheet-back': ''}}} name={title} nameData={{'data-sheet-title': ''}} />
      <div style={{padding: '8px 12px 24px'}}>{children}</div>
    </div>
  )
}
