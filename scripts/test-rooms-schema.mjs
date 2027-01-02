/*
  db/rooms.sql: applies twice (idempotent), and its constraints hold - the
  ones the rest of the rooms code leans on rather than re-checking.
  Usage: node scripts/test-rooms-schema.mjs
*/
import {readFileSync} from 'node:fs'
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
check('disclaimer seeded verbatim, the same line the upload uses', d === 'Work in progress. Property of Rumeau Design Co. For internal process review only; not a final deliverable.' && readFileSync(new URL('../studio/lib/roomsWatermark.ts', import.meta.url), 'utf8').includes(`'${d}'`))
// ---- Room decks (2026-12-08): updates, answers, labels, deck settings ----
const colNames = async (db, table) => (await db.prepare(`SELECT name FROM pragma_table_info('${table}') ORDER BY name`).all()).results.map((r) => r.name)
const has = async (table, names) => { const c = await colNames(db, table); return names.every((n) => c.includes(n)) }
check('room_updates has its columns', await has('room_updates', ['id', 'room_id', 'phase_id', 'number', 'status', 'published_at', 'date_label', 'words', 'next', 'loom_item_id', 'quote_note_id', 'set_source', 'settings_json', 'layout_json', 'created_at']))
const ph = await db.prepare(`INSERT INTO room_phases (room_id, name, position, status) VALUES (1,'P',0,'current') RETURNING id`).first()
const upd = (status, src, n) => db.prepare(`INSERT INTO room_updates (room_id, phase_id, number, status, set_source, created_at) VALUES (1,?,?,?,?,?)`).bind(ph.id, n, status, src, now).run()
check("update status 'live' rejected", await throws(() => upd('live', 'items', 1)))
check("update set_source 'x' rejected", await throws(() => upd('draft', 'x', 1)))
await upd('draft', 'items', 1)
check('duplicate update number in a room rejected', await throws(() => upd('draft', 'items', 1)))
const u = await db.prepare(`SELECT * FROM room_updates WHERE number = 1`).first()
check('update defaults: draft, items, {} settings and layout', u.status === 'draft' && u.set_source === 'items' && u.settings_json === '{}' && u.layout_json === '{}')
check('rooms has labels_json, deck_json, next_update_number', await has('rooms', ['labels_json', 'deck_json', 'next_update_number']))
const r1 = await db.prepare(`SELECT labels_json, deck_json, next_update_number FROM rooms WHERE id = 1`).first()
check('room defaults {} {} 1', r1.labels_json === '{}' && r1.deck_json === '{}' && r1.next_update_number === 1)
check('room_items has update_id, width, height', await has('room_items', ['update_id', 'width', 'height']))
check('room_notes has update_id, is_question, answer, answered_by_person_id, answered_at', await has('room_notes', ['update_id', 'is_question', 'answer', 'answered_by_person_id', 'answered_at']))
check('room_templates has labels_json', await has('room_templates', ['labels_json']))
const note = (answer) => db.prepare(`INSERT INTO room_notes (room_id, kind, source, body, answer, created_at) VALUES (1,'decision','call','Q?',?,?)`).bind(answer, now).run()
check("answer 'maybe' rejected", await throws(() => note('maybe')))
await note('yes')
check('is_question defaults to 0', (await db.prepare(`SELECT is_question FROM room_notes WHERE answer = 'yes'`).first('is_question')) === 0)
const phases = JSON.parse((await db.prepare(`SELECT phases_json FROM room_templates WHERE name='Brand identity'`).first('phases_json')))
check('Brand identity uses the plain phase names', phases.join('|') === 'Moodboard & discovery|Rough sketches|Choosing a direction|First designs|Refining|Final artwork|Delivery')

const OLD = readFileSync(new URL('./fixtures/rooms-2026-12-03.sql', import.meta.url), 'utf8')
const UP = readFileSync(new URL('../db/rooms-2026-12-08-decks.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-08-blocks.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-09-one-screen.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-09-sketch-numbers.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-09-scope-timeline.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-10-stable-links.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-15-link-email.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-17-upload-safety.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-17-contract-signed.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-17-kits.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2026-12-17-cadence.sql', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../db/rooms-2027-01-02-deck.sql', import.meta.url), 'utf8')
const fresh = fakeD1()
const old = fakeD1(OLD + '\n' + UP)
const tables = (await fresh.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all()).results.map((r) => r.name)
let same = true
for (const t of tables) if ((await colNames(fresh, t)).join() !== (await colNames(old, t)).join()) { same = false; console.log('  differs:', t) }
check('upgrade matches fresh', same && tables.includes('room_updates'))
const oldPh = JSON.parse(await old.prepare(`SELECT phases_json FROM room_templates WHERE name='Brand identity'`).first('phases_json'))
check('upgrade renames the untouched default phases', oldPh[2] === 'Choosing a direction')
const custom = fakeD1(OLD + `\nUPDATE room_templates SET phases_json = '["Mine"]' WHERE name = 'Brand identity';\n` + UP)
check('upgrade keeps phases Chris already changed', (await custom.prepare(`SELECT phases_json FROM room_templates WHERE name='Brand identity'`).first('phases_json')) === '["Mine"]')
// ---- One update screen (2026-12-09): per-update mood board, pitch retired ----
check('room_updates has board_json', await has('room_updates', ['board_json']))
{
  const old = fakeD1(ROOMS_SQL.replace(/\n\s*board_json[^\n]*/, ''))
  const oc = async (t) => (await old.prepare(`SELECT name FROM pragma_table_info('${t}')`).all()).results.map((r) => r.name)
  await old.prepare(`INSERT INTO rooms (slug, company, status, created_at) VALUES ('p','P','pitch',?)`).bind(now).run()
  await old.prepare(`INSERT INTO room_phases (room_id, name, position, status) VALUES (1,'A',0,'upcoming'),(1,'B',1,'upcoming')`).run()
  old.exec(readFileSync(new URL('../db/rooms-2026-12-09-one-screen.sql', import.meta.url), 'utf8'))
  const st = await old.prepare(`SELECT status FROM rooms WHERE slug='p'`).first('status')
  const ps = (await old.prepare(`SELECT status FROM room_phases WHERE room_id=1 ORDER BY position`).all()).results.map((r) => r.status).join()
  check('migration adds board_json, turns pitch rooms active with stage 1 current', (await oc('room_updates')).includes('board_json') && st === 'active' && ps === 'current,upcoming', `${st} ${ps}`)
}
// ---- Sketch numbers (2026-12-09): sketches count on their own, other items from 1001 ----
check('rooms has next_other_number', await has('rooms', ['next_other_number']))
{
  const old = fakeD1(ROOMS_SQL.replace(/\n\s*next_other_number[^\n]*/, ''))
  const oc = async () => (await old.prepare(`SELECT name FROM pragma_table_info('rooms')`).all()).results.map((r) => r.name)
  const before = (await oc()).includes('next_other_number')
  await old.prepare(`INSERT INTO rooms (slug, company, status, created_at, next_number) VALUES ('q','Q','active',?,7)`).bind(now).run()
  old.exec(readFileSync(new URL('../db/rooms-2026-12-09-sketch-numbers.sql', import.meta.url), 'utf8'))
  const row = await old.prepare(`SELECT next_number, next_other_number FROM rooms WHERE slug='q'`).first()
  check('migration adds next_other_number at 1001 and leaves the existing counter', !before && row.next_other_number === 1001 && row.next_number === 7, JSON.stringify(row))
}
check('scope/timeline columns exist on a fresh schema', (await has('rooms', ['project_start', 'pay_url'])) && (await has('room_people', ['contract_url'])) && (await has('room_phases', ['plan_from_week', 'plan_to_week', 'plan_note'])))
{
  const strip = (sql) => sql.replace(/\n\s*project_start[^\n]*/, '').replace(/\n\s*pay_url[^\n]*/, '').replace(/\n\s*contract_url[^\n]*/, '').replace(/\n\s*plan_from_week[^\n]*/, '').replace(/\n\s*plan_to_week[^\n]*/, '').replace(/\n\s*plan_note[^\n]*/, '').replace(/,(\s*(--[^\n]*\n\s*)*\);)/, '$1')
  const old = fakeD1(strip(ROOMS_SQL))
  const cols = async (t) => (await old.prepare(`SELECT name FROM pragma_table_info('${t}')`).all()).results.map((r) => r.name)
  const before = (await cols('rooms')).includes('project_start') || (await cols('room_people')).includes('contract_url') || (await cols('room_phases')).includes('plan_note')
  old.exec(readFileSync(new URL('../db/rooms-2026-12-09-scope-timeline.sql', import.meta.url), 'utf8'))
  const planCols = await cols('room_phases')
  check('migration adds the six scope/timeline columns', !before && (await cols('rooms')).includes('project_start') && (await cols('rooms')).includes('pay_url') && (await cols('room_people')).includes('contract_url') && ['plan_from_week', 'plan_to_week', 'plan_note'].every((c) => planCols.includes(c)))
}
done()
