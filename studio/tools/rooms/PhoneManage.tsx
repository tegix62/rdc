/*
  Manage, on a phone (board 19): What they said, People and Room settings as rows with what is behind them, then the
  room-level actions (Close room, Turn off, Reopen) that the desktop keeps in Room settings. Those are the existing
  CloseRoom buttons with their existing "are you sure" dialogs. Plain elements, every word from ui/copy.ts.
*/
import type {ReactNode} from 'react'
import {COPY} from './ui/copy'
import {Icon} from '../icons'
import {ToolBar} from '../ToolBar'
import {COLOR, FONT} from '../look'

type Screen = 'said' | 'people' | 'settings'
const M = COPY.manage

export function PhoneManage({noteCount, peopleCount, onOpen, onDone, closeRoom}: {noteCount: number; peopleCount: number; onOpen: (s: Screen) => void; onDone: () => void; closeRoom: ReactNode}) {
  const row = (screen: Screen, name: string, hint: string) => (
    <button key={screen} type="button" data-rfocus data-manage-row={screen} onClick={() => onOpen(screen)}
      style={{all: 'unset', boxSizing: 'border-box', width: '100%', display: 'flex', alignItems: 'center', gap: 10, minHeight: 56, padding: '0 12px', background: COLOR.gray, cursor: 'pointer', marginBottom: 6}}>
      <span style={{flex: 1, fontFamily: FONT.head, fontSize: 17, fontWeight: 600, color: COLOR.ink}}>{name}</span>
      <span style={{fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>{hint}</span>
      <Icon name="chevron-right" size={18} />
    </button>
  )
  return (
    <div data-phone-manage style={{display: 'flex', flexDirection: 'column', background: COLOR.white}}>
      <ToolBar back={{label: M.done, onPress: onDone}} name={M.title} />
      <div style={{padding: '4px 12px 0'}}>
        {row('said', M.said, `${noteCount} ${noteCount === 1 ? M.note : M.notes}`)}
        {row('people', M.people, `${peopleCount} ${peopleCount === 1 ? M.person : M.persons}`)}
        {row('settings', M.settings, '')}
      </div>
      <div style={{padding: '24px 12px'}}>
        <div style={{fontFamily: FONT.head, fontSize: 14, fontWeight: 600, color: COLOR.ink, marginBottom: 8}}>{M.roomItself}</div>
        {closeRoom}
      </div>
    </div>
  )
}
