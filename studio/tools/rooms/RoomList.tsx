/* PRESENTATION: what the list holds (tools/DocList.tsx draws it): Decks, Client rooms, Pitches, Closed, and Settings & templates. */
import {DocList} from '../DocList'
import {groupRooms, type HomeRoom} from './homeGroups'
import {COPY} from './ui/copy'
import {dueText} from '../../../src/lib/rooms/cadence'

export function RoomList({rooms, selected, settingsOpen, onOpen, onNew, onSettings, ...screen}: {
  rooms: HomeRoom[] | null; selected: number | null; settingsOpen: boolean; onOpen: (id: number) => void; onNew: (deck: boolean) => void; onSettings: () => void
  title?: string; onBack?: () => void; width?: number | string
}) {
  const grouped = rooms ? groupRooms(rooms) : []
  /* Decks and Client rooms stand even when empty: their plus is how one is made */
  const pluses = [{title: COPY.home.groupDecks, label: COPY.home.newDeck, deck: true}, {title: COPY.home.groupActive, label: COPY.home.newRoom, deck: false}]
  if (rooms) for (const [at, p] of pluses.entries()) if (!grouped.some((g) => g.title === p.title)) grouped.splice(at, 0, {title: p.title, rooms: []})
  return <DocList data-room-list="" {...screen}
    status={rooms === null ? COPY.common.loading : rooms.length === 0 ? COPY.common.noRooms : undefined}
    groups={grouped.map((g) => ({
      title: g.title,
      add: pluses.filter((p) => p.title === g.title).map((p) => ({type: p.deck ? 'deck' : 'room', label: p.label, onPress: () => onNew(p.deck)}))[0],
      rows: g.rooms.map((r) => ({key: String(r.id), name: r.company, note: r.dueDays == null ? undefined : dueText({days: r.dueDays}), alert: (r.dueDays ?? 0) < 0, on: r.id === selected && !settingsOpen, onPress: () => onOpen(r.id), data: {'data-list-room': String(r.id)}})),
    }))}
    foot={{label: COPY.home.settings, on: settingsOpen, onPress: onSettings, data: {'data-list-settings': ''}}} />
}
