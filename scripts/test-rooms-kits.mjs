/*
  Kits are templates (plan 2026-12-17-rooms-kits-slice-9, task 1).
  Usage: node --experimental-strip-types scripts/test-rooms-kits.mjs
*/
import {readFileSync} from 'node:fs'
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {parseBlocks} from '../src/lib/rooms/deck/blocks.ts'
const {check, done} = checker()
const now = new Date().toISOString()
const db = fakeD1()
const tpl = async (name) => db.prepare('SELECT * FROM room_templates WHERE name = ?').bind(name).first()
const types = (json) => parseBlocks(json)?.map((b) => b.type).join(',')

const pitch = await tpl('Pitch'), weekly = await tpl('Weekly'), project = await tpl('Brand identity')
check('Pitch, Weekly and the Project kit (Brand identity) all exist', !!pitch && !!weekly && !!project)
check('Pitch starts with cover, your words, mood board and what happens next, none dropped by the parser', types(pitch.order_json) === 'cover,words,board,next', types(pitch.order_json))
check('Weekly starts with cover, progress, questions, what happens next and files', types(weekly.order_json) === 'cover,progress,questions,next,files', types(weekly.order_json))
check('each kit has stages', JSON.parse(pitch.phases_json).length >= 1 && JSON.parse(weekly.phases_json).length >= 1)
for (const name of ['Pitch', 'Weekly']) {
  const r = await S.createRoom(db, {slug: `kit-${name.toLowerCase()}`, company: `${name} Co`, templateName: name}, now)
  check(`a room made from ${name} starts with that kit's blocks and stages`, r.order_json === (await tpl(name)).order_json && (await S.listPhases(db, r.id)).length === JSON.parse((await tpl(name)).phases_json).length)
}
const sql = readFileSync(new URL('../db/rooms-2026-12-17-kits.sql', import.meta.url), 'utf8')
const again = fakeD1()
await again.exec?.(sql)
let twice = true
try { for (const stmt of sql.split(';').map((x) => x.replace(/--[^\n]*/g, '').trim()).filter(Boolean)) await again.prepare(stmt).run() } catch { twice = false }
check('the migration file can run twice without error (INSERT OR IGNORE)', twice && (await again.prepare("SELECT COUNT(*) c FROM room_templates WHERE name IN ('Pitch','Weekly')").first()).c === 2)
done()
