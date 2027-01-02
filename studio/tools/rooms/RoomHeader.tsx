/*
  The top of a room, on a computer and a phone: the tools' bar (tools/ToolBar.tsx) with Copy link, Open as client and
  Manage, and under it the room's status, its address and its updates as chips. Every word from ui/copy.ts.
*/
import type {ReactNode} from 'react'
import {COPY} from './ui/copy'
import {IconButton, RButton} from '../button'
import {Icon} from '../icons'
import {ToolBar} from '../ToolBar'
import {useNarrow} from './narrow'
import {COLOR, FONT, NAVY} from '../look'

export type HeaderUpdate = {id: number; number: number; label: string}

const R = COPY.room
const STATUS: Record<string, string> = {active: R.statusActive, pitch: R.statusPitch, closed: R.statusClosed, off: R.statusOff}

export function RoomHeader({deck, company, address, status, updates, selected, copied, manageOpen, copyLink, onBack, listOpen, onSelect, onNewUpdate, onOpenAsClient, onManage}: {
  /** no client: no link, no opening as them, no updates strip */
  deck?: boolean
  company: string; address: string; status: string; updates: HeaderUpdate[]; selected: number | null
  copied: string; manageOpen: boolean; copyLink: ReactNode; onBack: () => void; listOpen: boolean
  onSelect: (id: number) => void; onNewUpdate: () => void; onOpenAsClient: () => void; onManage: () => void
}) {
  const narrow = useNarrow()
  const n = updates.length
  const shut = status === 'closed' || status === 'off'
  const chip = {height: narrow ? 44 : 40, flex: 'none'} as const
  return (
    <>
      <ToolBar {...(narrow ? {'data-phone-room-header': ''} : {'data-room-header': ''})}
        back={{label: COPY.common.rooms, onPress: onBack, open: listOpen}} name={company} onName={onManage} nameData={{'data-room-name': ''}} history="slot"
        actions={<>
          {!deck && copyLink}
          {!deck && <IconButton icon="open" label={R.openAsClient} onPress={onOpenAsClient} data-open-client="" />}
          <RButton data-manage style={{padding: '0 10px'}} aria-expanded={manageOpen} aria-pressed={narrow ? undefined : manageOpen} onClick={onManage}>{R.manage}</RButton>
        </>} />
      {!deck && <div data-room-updates style={{display: 'flex', flex: 'none', flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'stretch' : 'center', flexWrap: narrow ? 'nowrap' : 'wrap', gap: 8, padding: '8px 16px', borderBottom: '1px solid ' + NAVY, background: COLOR.white, fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>
        <div data-room-status style={{order: narrow ? 0 : 1, marginLeft: narrow ? 0 : 'auto', color: shut ? COLOR.alert : COLOR.ink, fontWeight: shut ? 600 : 400}}>
          {STATUS[status] ?? status}, {n} {n === 1 ? R.update : R.updates}
          {/* opens the room the way a client sees it (a fresh personal link); the bare address alone would not let anyone in */}
          {!narrow && <>, <a data-room-address href={`https://${address}`} target="_blank" rel="noopener" title={R.addressTitle} style={{color: COLOR.ink, textDecoration: 'underline'}}
            onClick={(e) => { e.preventDefault(); onOpenAsClient() }}>{address}</a></>}
          {copied && <span style={{display: narrow ? 'block' : 'inline', marginLeft: narrow ? 0 : 16}}>{R.copied} {copied}</span>}
        </div>
        {/* a chip's words, not its edge, stand under the status and the name's margin */}
        <div data-strip={narrow ? undefined : true} data-update-chips style={{display: 'flex', gap: 8, ...(narrow ? {overflowX: 'auto', margin: '0 -16px 0 -12px'} : {flexWrap: 'wrap', marginLeft: -12})}}>
          {updates.map((u) => (
            <RButton key={u.id} aria-label={`Open update ${u.number}`} aria-current={u.id === selected ? 'page' : undefined}
              style={chip} onClick={() => onSelect(u.id)}>{u.label}</RButton>
          ))}
          <RButton style={{...chip, gap: 4}} onClick={onNewUpdate}><Icon name="plus" size={16} />{R.newUpdate}</RButton>
        </div>
      </div>}
    </>
  )
}
