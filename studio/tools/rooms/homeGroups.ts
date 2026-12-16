/*
  The phone Home's groups: rooms under Active, Pitches and Closed, in that order, empty groups left out. The input
  order (newest first) is kept inside a group. A room of a status this list does not know goes under Active so it
  never disappears. Pure: no React.
*/
import {COPY} from './ui/copy.ts'

export type HomeRoom = {id: number; company: string; status: string}

export function groupRooms<T extends HomeRoom>(rooms: T[]): {title: string; rooms: T[]}[] {
  const known = (s: string) => s === 'pitch' || s === 'closed'
  const groups = [
    {title: COPY.home.groupActive, rooms: rooms.filter((r) => !known(r.status))},
    {title: COPY.home.groupPitch, rooms: rooms.filter((r) => r.status === 'pitch')},
    {title: COPY.home.groupClosed, rooms: rooms.filter((r) => r.status === 'closed')},
  ]
  return groups.filter((g) => g.rooms.length > 0)
}
