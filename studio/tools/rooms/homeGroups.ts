/*
  The list's groups: Decks, Client rooms, Pitches and Closed, in that order, empty groups left out. The input
  order (newest first) is kept inside a group. A room of a status this list does not know goes under Client rooms so it
  never disappears. Pure: no React.
*/
import {COPY} from './ui/copy.ts'

export type HomeRoom = {id: number; company: string; status: string; deck?: number; /** days until the next update is due; negative is overdue; null when the room has no cadence */ dueDays?: number | null}

/** Most urgent first: overdue (worst first), then due soonest, then rooms with no cadence in the order given. */
const byUrgency = <T extends HomeRoom>(rooms: T[]): T[] => {
  const rank = (r: T) => (r.dueDays == null ? Infinity : r.dueDays);
  return rooms.map((r, i) => ({r, i})).sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i).map((x) => x.r);
};

export function groupRooms<T extends HomeRoom>(rooms: T[]): {title: string; rooms: T[]}[] {
  const known = (s: string) => s === 'pitch' || s === 'closed'
  const groups = [
    {title: COPY.home.groupDecks, rooms: rooms.filter((r) => r.deck && r.status !== 'closed')},
    {title: COPY.home.groupActive, rooms: rooms.filter((r) => !r.deck && !known(r.status))},
    {title: COPY.home.groupPitch, rooms: rooms.filter((r) => !r.deck && r.status === 'pitch')},
    {title: COPY.home.groupClosed, rooms: rooms.filter((r) => r.status === 'closed')},
  ]
  return groups.filter((g) => g.rooms.length > 0).map((g) => ({...g, rooms: byUrgency(g.rooms)}))
}
