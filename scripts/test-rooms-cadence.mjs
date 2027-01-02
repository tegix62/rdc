/*
  Cadence and due dates (plan 2026-12-17 slice 11): "update every N days", when the next one is due, Home sorted by urgency.
  Usage: node --experimental-strip-types scripts/test-rooms-cadence.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {dueStatus, dueText} from '../src/lib/rooms/cadence.ts'
import {groupRooms} from '../studio/tools/rooms/homeGroups.ts'
const {check, done} = checker()
const day = (d) => `2026-12-${String(d).padStart(2, '0')}T12:00:00.000Z`
const today = new Date(day(17))

const room = (o) => ({status: 'active', cadence_days: 7, created_at: day(1), ...o})
check('no cadence, nothing due', dueStatus(room({cadence_days: null}), null, today) === null)
check('a closed or turned off room is never due', dueStatus(room({status: 'closed'}), null, today) === null && dueStatus(room({status: 'off'}), null, today) === null)
let d = dueStatus(room({created_at: day(7)}), null, today)
check('never sent: counted from the day the room was made (made Dec 7, every 7 days: 3 days overdue)', d.dueAt === '2026-12-14' && d.days === -3, JSON.stringify(d))
d = dueStatus(room({}), day(16), today)
check('sent yesterday, every 7: due in 6 days', d.dueAt === '2026-12-23' && d.days === 6)
d = dueStatus(room({}), day(10), today)
check('sent a week ago: due today', d.days === 0)
check('the words: overdue, today, soon', dueText({days: -3}) === 'Overdue 3 days' && dueText({days: -1}) === 'Overdue 1 day' && dueText({days: 0}) === 'Due today' && dueText({days: 1}) === 'Due tomorrow' && dueText({days: 6}) === 'Due in 6 days' && dueText(null) === '')
check('no dot-like character in the words', !/[\u00B7\u2022\u2026]|\.\.\./.test(['Overdue 3 days', dueText({days: 4})].join('')))

// store: the cadence setting
const db = fakeD1()
const now = new Date().toISOString()
const r = await S.createRoom(db, {slug: 'cad-co', company: 'Cad Co', templateName: 'Brand identity'}, now)
const throws = async (f) => { try { await f(); return false } catch { return true } }
await S.updateRoom(db, r.id, {cadence_days: 7})
check('cadence saves', (await S.getRoom(db, r.id)).cadence_days === 7)
for (const bad of [0, -1, 91, 1.5, 'x']) check(`cadence ${bad} is refused`, await throws(() => S.updateRoom(db, r.id, {cadence_days: bad})))
await S.updateRoom(db, r.id, {cadence_days: null})
check('blank clears it', (await S.getRoom(db, r.id)).cadence_days == null)
await S.updateRoom(db, r.id, {cadence_days: '14'})
check('a number typed as text is accepted', (await S.getRoom(db, r.id)).cadence_days === 14)

// Home: most urgent first inside a group, rooms with no cadence after, the groups as before
const rooms = [
  {id: 1, company: 'Calm', status: 'active', dueDays: 5},
  {id: 2, company: 'None', status: 'active', dueDays: null},
  {id: 3, company: 'Late', status: 'active', dueDays: -4},
  {id: 4, company: 'Today', status: 'active', dueDays: 0},
  {id: 5, company: 'Later', status: 'closed', dueDays: null},
]
const g = groupRooms(rooms)
check('overdue first, then soonest, then no cadence', g[0].rooms.map((x) => x.company).join() === 'Late,Today,Calm,None', g[0].rooms.map((x) => x.company).join())
check('the groups are unchanged', g.map((x) => x.title).join() === 'Client rooms,Closed')
done()
