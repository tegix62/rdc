/*
  The room's header on a phone (board 18 of docs/superpowers/specs/rooms-ux-mockups): the name, its status and update
  count, Copy link and Open as client side by side, the updates as ONE scrolling row of chips, and Manage. The desktop
  keeps its header and Drawer. Plain elements, every word from ui/copy.ts.
*/
import {COPY} from './ui/copy'
import {Icon} from './ui/Icon'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'

export type HeaderUpdate = {id: number; number: number; label: string}

type Props = {
  company: string
  status: string
  updates: HeaderUpdate[]
  selected: number | null
  copied: string
  onSelect: (id: number) => void
  onNewUpdate: () => void
  onCopyLink: () => void
  onOpenAsClient: () => void
  onManage: () => void
}

const R = COPY.room
const STATUS: Record<string, string> = {active: R.statusActive, pitch: R.statusPitch, closed: R.statusClosed, off: R.statusOff}
const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function PhoneRoomHeader({company, status, updates, selected, copied, onSelect, onNewUpdate, onCopyLink, onOpenAsClient, onManage}: Props) {
  const n = updates.length
  const shut = status === 'closed' || status === 'off'
  return (
    <div data-phone-room-header style={{padding: '8px 12px 12px', display: 'flex', flexDirection: 'column', gap: 12, background: COLOR.white}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', alignItems: 'flex-start', gap: 8}}>
        <div style={{flex: 1, minWidth: 0}}>
          <div style={{fontFamily: FONT.head, fontSize: 28, fontWeight: 700, lineHeight: '32px', letterSpacing: '-0.02em', color: COLOR.ink, overflowWrap: 'anywhere'}}>{company}</div>
          <div style={{fontFamily: FONT.body, fontSize: 14, marginTop: 2, color: shut ? COLOR.alert : COLOR.ink, fontWeight: shut ? 600 : 400}}>{STATUS[status] ?? status}, {n} {n === 1 ? R.update : R.updates}</div>
        </div>
        {/* copy the link and open the room as the client see it are icons beside Manage, so the header is one row */}
        <RButton data-copy-link aria-label={R.copyLink} title={R.copyLink} style={{height: 44, width: 44, padding: 0}} onClick={onCopyLink}><Icon name="link" size={20} /></RButton>
        <RButton data-open-client aria-label={R.openAsClient} title={R.openAsClientTitle} style={{height: 44, width: 44, padding: 0}} onClick={onOpenAsClient}><Icon name="open" size={20} /></RButton>
        <RButton style={{height: 44}} onClick={onManage}>{R.manage}</RButton>
      </div>
      {copied && <div style={{fontFamily: FONT.body, fontSize: 14, color: COLOR.ink}}>{R.copied} {copied}</div>}
      <div data-update-chips style={{display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -12px', padding: '0 12px'}}>
        {updates.map((u) => (
          <RButton key={u.id} aria-label={`Open update ${u.number}`} aria-current={u.id === selected ? 'page' : undefined}
            style={{height: 40, flex: 'none', ...(u.id === selected ? SELECTED : {})}} onClick={() => onSelect(u.id)}>{u.label}</RButton>
        ))}
        <RButton style={{height: 40, flex: 'none', border: '1px dashed ' + COLOR.ink}} onClick={onNewUpdate}>{R.newUpdate}</RButton>
      </div>
    </div>
  )
}
