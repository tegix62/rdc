/*
  A screen inside the room on a phone (boards 19 to 21 of docs/superpowers/specs/rooms-ux-mockups): a back link, a
  centred title, then the content, all in the page flow (no fixed overlay: iOS Safari mispaints those). Plain elements.
*/
import type {ReactNode} from 'react'
import {Icon} from '../icons'
import {R_CSS} from './ui/RButton'
import {COLOR, FONT} from '../look'

export function PhoneSheet({title, backLabel, onBack, children}: {title: string; backLabel: string; onBack: () => void; children: ReactNode}) {
  return (
    <div data-phone-sheet style={{display: 'flex', flexDirection: 'column', background: COLOR.white}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', alignItems: 'center', minHeight: 56, padding: '0 12px'}}>
        <button type="button" data-sheet-back data-rfocus onClick={onBack}
          style={{all: 'unset', boxSizing: 'border-box', width: 96, minHeight: 44, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontFamily: FONT.head, fontSize: 16, fontWeight: 500, color: COLOR.ink}}>
          <Icon name="back" size={18} />{backLabel}
        </button>
        <div data-sheet-title style={{flex: 1, textAlign: 'center', fontFamily: FONT.head, fontSize: 17, fontWeight: 600, color: COLOR.ink}}>{title}</div>
        <div style={{width: 96}} />
      </div>
      <div style={{padding: '4px 12px 24px'}}>{children}</div>
    </div>
  )
}
