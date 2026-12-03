/*
  db/rooms.sql: applies twice (idempotent), and its constraints hold - the
  ones the rest of the rooms code leans on rather than re-checking.
  Usage: node scripts/test-rooms-schema.mjs
*/
import {fakeD1, ROOMS_SQL, checker} from './lib/fake-d1.mjs'
const {check, throws, done} = checker()
const db = fakeD1()
db.exec(ROOMS_SQL)
check('schema applies twice', true)
const now = '2026-12-03T00:00:00Z'
const room = await db.prepare(`INSERT INTO rooms (slug, company, status, created_at) VALUES (?,?,?,?) RETURNING id`).bind('a', 'A', 'active', now).first()
check('INSERT ... RETURNING works', room && room.id === 1)
check('unknown room status rejected', await throws(() => db.prepare(`INSERT INTO rooms (slug, company, status, created_at) VALUES (?,?,?,?)`).bind('b', 'B', 'archived', now).run()))
const ins = () => db.prepare(`INSERT INTO room_items (room_id, kind, number, url, created_at) VALUES (1,'loom',1,'x',?)`).bind(now).run()
await ins()
check('duplicate item number in a room rejected', await throws(ins))
const person = () => db.prepare(`INSERT INTO room_people (room_id, name, token_hash, created_at) VALUES (1,'P','h',?)`).bind(now).run()
await person()
check('duplicate token hash rejected', await throws(person))
const t = await db.prepare(`SELECT phases_json FROM room_templates WHERE name='Brand identity'`).first()
check('Brand identity template seeded with 7 phases', JSON.parse(t.phases_json).length === 7)
const d = await db.prepare(`SELECT value FROM room_settings WHERE key='disclaimer'`).first('value')
check('disclaimer seeded verbatim', d === 'Internal deliverable. Property of Rumeau Design Co. For internal process review only; not a final deliverable.')
done()
