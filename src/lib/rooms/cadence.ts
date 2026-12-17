/*
  Cadence: "update every N days". When the next update is due, counted from the last one sent (or from the day the
  room was made if none went out). Pure: the caller says what day it is. Closed and turned off rooms are never due.
  Reminders go to Chris, never to the client (spec section 5).
*/
export type Due = {dueAt: string; days: number};

const DAY = 86400000;
const startOfDay = (iso: string) => Date.parse(iso.slice(0, 10) + 'T00:00:00Z');

export function dueStatus(room: {status: string; cadence_days?: number | null; created_at: string}, lastSentAt: string | null, today: Date): Due | null {
  const n = room.cadence_days;
  if (!n || room.status === 'closed' || room.status === 'off') return null;
  const from = startOfDay(lastSentAt || room.created_at);
  const due = from + n * DAY;
  return {dueAt: new Date(due).toISOString().slice(0, 10), days: Math.round((due - Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) / DAY)};
}

export function dueText(d: {days: number} | null): string {
  if (!d) return '';
  const n = d.days;
  if (n < 0) return `Overdue ${-n} ${-n === 1 ? 'day' : 'days'}`;
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  return `Due in ${n} days`;
}
