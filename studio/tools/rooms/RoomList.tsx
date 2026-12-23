/* ROOMS: what the list holds (tools/DocList.tsx draws it): Active, Pitches, Closed, and Settings & templates. */
import {DocList} from '../DocList'
import {groupRooms, type HomeRoom} from './homeGroups'
import {COPY} from './ui/copy'
import {dueText} from '../../../src/lib/rooms/cadence'

export function RoomList({rooms, selected, settingsOpen, onOpen, onNew, onSettings, ...screen}: {
  rooms: HomeRoom[] | null; selected: number | null; settingsOpen: boolean; onOpen: (id: number) => void; onNew: () => void; onSettings: () => void
  title?: string; onBack?: () => void; width?: number | string
}) {
  const grouped = rooms ? groupRooms(rooms) : []
  /* Active stands even when empty: its plus is how a room is made */
  if (rooms && !grouped.some((g) => g.title === COPY.home.groupActive)) grouped.unshift({title: COPY.home.groupActive, rooms: []})
  return <DocList data-room-list="" {...screen}
    status={rooms === null ? COPY.common.loading : rooms.length === 0 ? COPY.common.noRooms : undefined}
    groups={grouped.map((g) => ({
      title: g.title,
      add: g.title === COPY.home.groupActive ? {type: 'room', label: COPY.home.newRoom, onPress: onNew} : undefined,
      rows: g.rooms.map((r) => ({key: String(r.id), name: r.company, note: r.dueDays == null ? undefined : dueText({days: r.dueDays}), alert: (r.dueDays ?? 0) < 0, on: r.id === selected && !settingsOpen, onPress: () => onOpen(r.id), data: {'data-list-room': String(r.id)}})),
    }))}
    foot={{label: COPY.home.settings, on: settingsOpen, onPress: onSettings, data: {'data-list-settings': ''}}} />
}
