/*
  The rooms list on a phone (board 1 of docs/superpowers/specs/rooms-ux-mockups): a big navy New room button, the rooms
  grouped by status, Settings & templates. Plain elements, every word from ui/copy.ts. The desktop list stays as it was.
*/
import {groupRooms, type HomeRoom} from './homeGroups'
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'
import {dueText} from '../../../src/lib/rooms/cadence'

type Props = {
  rooms: HomeRoom[] | null
  onOpen: (id: number) => void
  onNew: () => void
  onSettings: () => void
}

export function PhoneHome({rooms, onOpen, onNew, onSettings}: Props) {
  return (
    <div data-phone-home style={{display: 'flex', flexDirection: 'column', padding: '24px 12px 24px', background: COLOR.white}}>
      <style>{R_CSS}</style>
      <div style={{fontFamily: FONT.head, fontSize: 34, fontWeight: 700, lineHeight: '38px', letterSpacing: '-0.02em', color: COLOR.ink, marginBottom: 12}}>{COPY.common.rooms}</div>
      <RButton variant="primary" data-home-new style={{width: '100%', height: 52, fontSize: 16}} onClick={onNew}>{COPY.home.newRoom}</RButton>
      {rooms === null && <p style={{fontFamily: FONT.body, fontSize: 15, color: COLOR.ink}}>{COPY.common.loading}</p>}
      {rooms?.length === 0 && <p style={{fontFamily: FONT.body, fontSize: 15, color: COLOR.ink}}>{COPY.common.noRooms}</p>}
      {rooms && groupRooms(rooms).map((g) => (
        <section key={g.title}>
          <h2 data-home-group style={{margin: 0, padding: '24px 0 8px', fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.ink}}>{g.title}</h2>
          <div style={{display: 'flex', flexDirection: 'column', gap: 8}}>
            {g.rooms.map((r) => (
              <button key={r.id} type="button" data-rfocus data-home-room onClick={() => onOpen(r.id)}
                style={{all: 'unset', boxSizing: 'border-box', display: 'flex', alignItems: 'center', minHeight: 64, padding: '12px', background: COLOR.gray, cursor: 'pointer', fontFamily: FONT.head, fontSize: 17, fontWeight: 600, lineHeight: '22px', letterSpacing: '-0.01em', color: COLOR.ink, overflowWrap: 'anywhere'}}>
                <span style={{display: 'flex', flexDirection: 'column', gap: 2}}>
                  {r.company}
                  {r.dueDays != null && <span data-due style={{fontFamily: FONT.body, fontSize: 14, fontWeight: r.dueDays < 0 ? 600 : 400, color: r.dueDays < 0 ? COLOR.alert : COLOR.ink}}>{dueText({days: r.dueDays})}</span>}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <button type="button" data-rfocus data-home-settings onClick={onSettings}
        style={{all: 'unset', boxSizing: 'border-box', minHeight: 48, display: 'flex', alignItems: 'center', marginTop: 24, fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.navy, cursor: 'pointer'}}>
        {COPY.home.settings}
      </button>
    </div>
  )
}
