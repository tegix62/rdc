/*
  Room settings on a phone (board 21): rows, ONE open at a time, around the panels the desktop already has (Room details,
  with Stages and Paste scope from contract, and Words and look). Close room and Turn off are in Manage. Plain elements,
  every word from ui/copy.ts.
*/
import {useState} from 'react'
import type {Env} from './Composer'
import {Details, type RoomFull} from './Drawer'
import {WordsPanel} from './WordsPanel'
import {COPY} from './ui/copy'
import {Icon} from '../icons'
import {R_CSS} from './ui/RButton'
import {COLOR, FONT} from '../look'

type Which = 'details' | 'words'

export function PhoneSettings({env, full, reload, onChanged}: {env: Env; full: RoomFull; reload: () => Promise<unknown>; onChanged: () => void}) {
  const [open, setOpen] = useState<Which | null>(null)
  const row = (k: Which, name: string, body: () => JSX.Element) => {
    const on = open === k
    return (
      <div key={k} style={{background: on ? COLOR.white : COLOR.gray, border: `1px solid ${on ? COLOR.ink : COLOR.gray}`}}>
        <button type="button" data-rfocus data-settings-row={k} aria-expanded={on} onClick={() => setOpen(on ? null : k)}
          style={{all: 'unset', boxSizing: 'border-box', width: '100%', minHeight: 56, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer'}}>
          <span style={{flex: 1, fontFamily: FONT.head, fontSize: 17, fontWeight: 600, color: COLOR.ink}}>{name}</span>
          <Icon name={on ? 'chevron-up' : 'chevron-right'} size={18} />
        </button>
        {on && <div data-settings-open={k} style={{padding: '0 12px 12px'}}>{body()}</div>}
      </div>
    )
  }
  return (
    <div data-phone-settings style={{display: 'flex', flexDirection: 'column', gap: 6}}>
      <style>{R_CSS}</style>
      {row('details', COPY.manage.details, () => <Details env={env} full={full} reload={reload} onChanged={onChanged} />)}
      {row('words', COPY.manage.words, () => <WordsPanel env={env} roomId={full.room.id} onChanged={reload} noStages />)}
    </div>
  )
}
