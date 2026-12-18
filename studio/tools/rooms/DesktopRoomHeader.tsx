/*
  The room's header on desktop (board 22): the name with its status and update count, its client address, Copy link,
  Open as client and Manage, then the updates as one row of chips. The same look as the phone header
  (PhoneRoomHeader). Plain elements; every word from ui/copy.ts.
*/
import type {ReactNode} from 'react'
import {COPY} from './ui/copy'
import {Icon} from './ui/Icon'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'
import type {HeaderUpdate} from './PhoneRoomHeader'

const R = COPY.room
const STATUS: Record<string, string> = {active: R.statusActive, pitch: R.statusPitch, closed: R.statusClosed, off: R.statusOff}
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function DesktopRoomHeader({company, address, onAddressClick, status, updates, selected, copied, manageOpen, copyLink, onSelect, onNewUpdate, onOpenAsClient, onManage}: {
  company: string; address: string; onAddressClick: () => void; status: string; updates: HeaderUpdate[]; selected: number | null
  copied: string; manageOpen: boolean; copyLink: ReactNode
  onSelect: (id: number) => void; onNewUpdate: () => void; onOpenAsClient: () => void; onManage: () => void
}) {
  const n = updates.length
  const shut = status === 'closed' || status === 'off'
  return (
    <div data-room-header style={{background: COLOR.white, borderBottom: '1px solid ' + COLOR.ink, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 12}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap'}}>
        <div style={{flex: 1, minWidth: 240}}>
          <div style={{fontFamily: FONT.head, fontSize: 28, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.02em', color: COLOR.ink}}>{company}</div>
          <div style={{fontFamily: FONT.body, fontSize: 14, marginTop: 2, color: shut ? COLOR.alert : COLOR.ink, fontWeight: shut ? 600 : 400}}>
            {STATUS[status] ?? status}, {n} {n === 1 ? R.update : R.updates},{' '}
            {/* opens the room the way a client sees it (a fresh personal link); the bare address alone would not let anyone in */}
            <a data-room-address href={`https://${address}`} target="_blank" rel="noopener" title={R.addressTitle} style={{color: COLOR.ink, textDecoration: 'underline'}}
              onClick={(e) => { e.preventDefault(); onAddressClick() }}>{address}</a>
          </div>
        </div>
        <div style={{display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
          {copied && <span style={{fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>{R.copied} {copied}</span>}
          {copyLink}
          <RButton data-open-client aria-label={R.openAsClient} title={R.openAsClientTitle} onClick={onOpenAsClient} style={{height: 40, width: 44, padding: 0}}><Icon name="open" size={20} /></RButton>
          <RButton aria-expanded={manageOpen} onClick={onManage} style={{height: 40, ...(manageOpen ? SELECTED : {})}}>{R.manage}</RButton>
        </div>
      </div>
      <div data-strip data-update-chips style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        {updates.map((u) => (
          <RButton key={u.id} aria-label={`Open update ${u.number}`} aria-current={u.id === selected ? 'page' : undefined}
            style={{height: 40, ...(u.id === selected ? SELECTED : {})}} onClick={() => onSelect(u.id)}>{u.label}</RButton>
        ))}
        <RButton style={{height: 40, border: '1px dashed ' + COLOR.ink}} onClick={onNewUpdate}>{R.newUpdate}</RButton>
      </div>
    </div>
  )
}
