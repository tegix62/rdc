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
import {SettingsRows} from './SettingsRows'

export function PhoneSettings({env, full, reload, onChanged}: {env: Env; full: RoomFull; reload: () => Promise<unknown>; onChanged: () => void}) {
  const [open, setOpen] = useState<'details' | 'words' | null>(null)
  return (
    <div data-phone-settings>
      <SettingsRows open={open} onOpen={setOpen} rows={[
        ['details', COPY.manage.details, () => <Details env={env} full={full} reload={reload} onChanged={onChanged} />],
        ['words', COPY.manage.words, () => <WordsPanel env={env} roomId={full.room.id} onChanged={reload} />],
      ]} />
    </div>
  )
}
