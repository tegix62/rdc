/*
  The rooms list on desktop: the rooms grouped Active, Pitches and Closed (the phone Home's groups), New room at the top
  and Settings & templates at the foot. The selected room is the gray fill with the navy outline, as the update chips.
  Plain elements; every word from ui/copy.ts.
*/
import {groupRooms, type HomeRoom} from './homeGroups'
import {COPY} from './ui/copy'
import {RButton, R_CSS} from './ui/RButton'
import {COLOR, FONT} from './ui/tokens'
import {dueText} from '../../../src/lib/rooms/cadence'

const SELECTED = {background: COLOR.gray, border: '2px solid ' + COLOR.navy, color: COLOR.navy}

export function DesktopRoomList({rooms, selected, settingsOpen, onOpen, onNew, onSettings}: {
  rooms: HomeRoom[] | null; selected: number | null; settingsOpen: boolean; onOpen: (id: number) => void; onNew: () => void; onSettings: () => void
}) {
  const row = {all: 'unset' as const, boxSizing: 'border-box' as const, display: 'flex', alignItems: 'center', width: '100%', minHeight: 40, padding: '0 10px', fontFamily: FONT.head, fontSize: 15, fontWeight: 600, color: COLOR.ink, cursor: 'pointer', overflowWrap: 'anywhere' as const, border: '2px solid ' + COLOR.white, background: COLOR.white}
  return (
    <nav data-room-list style={{width: 240, flex: 'none', overflow: 'auto', background: COLOR.white, borderRight: '1px solid ' + COLOR.ink, padding: 12, display: 'flex', flexDirection: 'column', gap: 4, boxSizing: 'border-box'}}>
      <style>{R_CSS}</style>
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8}}>
        <span style={{fontFamily: FONT.head, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: COLOR.ink}}>{COPY.common.rooms}</span>
        <RButton variant="primary" onClick={onNew} style={{height: 36}}>{COPY.home.newRoom}</RButton>
      </div>
      {rooms === null && <p style={{margin: 0, fontFamily: FONT.body, fontSize: 15, color: COLOR.ink}}>{COPY.common.loading}</p>}
      {rooms?.length === 0 && <p style={{margin: 0, fontFamily: FONT.body, fontSize: 15, color: COLOR.ink}}>{COPY.common.noRooms}</p>}
      {rooms && groupRooms(rooms).map((g) => (
        <section key={g.title} style={{display: 'flex', flexDirection: 'column', gap: 4}}>
          <h2 style={{margin: 0, padding: '12px 0 4px', fontFamily: FONT.head, fontSize: 14, fontWeight: 600, color: COLOR.ink}}>{g.title}</h2>
          {g.rooms.map((r) => {
            const on = r.id === selected && !settingsOpen
            return (
              <button key={r.id} type="button" data-rfocus data-list-room aria-current={on ? 'true' : undefined} onClick={() => onOpen(r.id)} style={{...row, ...(on ? SELECTED : {})}}>
                <span style={{display: 'flex', flexDirection: 'column'}}>
                  {r.company}
                  {r.dueDays != null && <span data-due style={{fontFamily: FONT.body, fontSize: 13, fontWeight: r.dueDays < 0 ? 600 : 400, color: r.dueDays < 0 ? COLOR.alert : COLOR.ink}}>{dueText({days: r.dueDays})}</span>}
                </span>
              </button>
            )
          })}
        </section>
      ))}
      <button type="button" data-rfocus aria-current={settingsOpen ? 'true' : undefined} onClick={onSettings} style={{...row, marginTop: 16, color: COLOR.navy, ...(settingsOpen ? SELECTED : {})}}>
        {COPY.home.settings}
      </button>
    </nav>
  )
}
