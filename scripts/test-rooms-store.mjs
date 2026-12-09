/*
  src/lib/rooms/store.ts - rooms, people, phases, against real SQL.
  Usage: node scripts/test-rooms-store.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {hashToken} from '../src/lib/rooms/tokens.ts'
const {check, throws, done} = checker()
const db = fakeD1()
const now = '2026-12-03T10:00:00Z'

const r = await S.createRoom(db, {slug: 'halfmoon-coffee', company: 'Halfmoon Coffee', templateName: 'Brand identity', status: 'active'}, now)
let ph = await S.listPhases(db, r.id)
check('active room seeds 7 Brand identity phases', ph.length === 7 && ph[0].name === 'Moodboard & discovery')
check('exactly one current phase, the first', ph.filter((p) => p.status === 'current').length === 1 && ph[0].status === 'current')

check('a new pitch room is refused (pitch is retired)', await throws(() => S.createRoom(db, {slug: 'pitch-co', company: 'Pitch Co', templateName: 'Brand identity', status: 'pitch'}, now)))

check('slug "Halfmoon Coffee" rejected', !S.isValidSlug('Halfmoon Coffee'))
check('slug "halfmoon-coffee" accepted', S.isValidSlug('halfmoon-coffee'))
check('createRoom refuses a bad slug', await throws(() => S.createRoom(db, {slug: 'Bad Slug', company: 'x', templateName: 'Brand identity'}, now)))
check('duplicate slug rejected', await throws(() => S.createRoom(db, {slug: 'halfmoon-coffee', company: 'x', templateName: 'Brand identity'}, now)))

const {person, token} = await S.addPerson(db, r.id, {name: 'Jordan', email: 'j@example.com'}, now)
const row = await db.prepare('SELECT token_hash FROM room_people WHERE id=?').bind(person.id).first()
check('addPerson stores the hash, not the token', row.token_hash !== token && row.token_hash === (await hashToken(token)))
await S.revokePerson(db, person.id)
check('revokePerson sets revoked', (await S.listPeople(db, r.id))[0].revoked === 1)

await S.setCurrentPhase(db, r.id, ph[2].id, now)
ph = await S.listPhases(db, r.id)
check('setCurrentPhase leaves exactly one current', ph.filter((x) => x.status === 'current').length === 1 && ph[2].status === 'current')
check('old current marked done with ended_at', ph[0].status === 'done' && !!ph[0].ended_at)
check('skipped phase stays upcoming', ph[1].status === 'upcoming')

const added = await S.addPhase(db, r.id, 'Extra round')
await S.renamePhase(db, added.id, 'Bonus round')
await S.reorderPhases(db, r.id, [added.id, ...ph.map((x) => x.id)])
const re = await S.listPhases(db, r.id)
check('addPhase, renamePhase, reorderPhases', re[0].name === 'Bonus round')
await S.updateRoom(db, r.id, {intro: 'Hello', scope_revisions: 'Two rounds'})
check('updateRoom patches editable fields', (await S.getRoomBySlug(db, 'halfmoon-coffee')).intro === 'Hello')
check('updateRoom refuses unknown fields', await throws(() => S.updateRoom(db, r.id, {next_number: 1})))
{
  const nr = await S.createRoom(db, {slug: 'starts-active', company: 'Starts', templateName: 'Brand identity'}, '2026-12-09T10:00:00Z')
  const nph = await S.listPhases(db, nr.id)
  check('new rooms start active with stage 1 current', nr.status === 'active' && nph[0].status === 'current')
  check('pitch is refused', await throws(() => S.setRoomStatus(db, nr.id, 'pitch', '2026-12-09T10:00:00Z')))
}
// ---- sketches are numbered on their own: 1, 2, 3 with no gaps for Looms, pictures or files ----
{
  const R = await S.createRoom(db, {slug: 'num-co', company: 'Num Co', templateName: 'Brand identity'}, '2026-12-09T10:00:00Z')
  const P = await S.listPhases(db, R.id)
  const now = '2026-12-09T10:00:00Z'
  const k = {originalKey: 'o', clientKey: 'c'}
  const loom = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'loom', url: 'https://www.loom.com/share/abc'}, now)
  const s1 = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'sketch', ...k}, now)
  const img = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'image', ...k}, now)
  const s2 = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'sketch', ...k}, now)
  const file = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'file', originalKey: 'o'}, now)
  const s3 = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'sketch', ...k}, now)
  check('sketches count 1, 2, 3 whatever else is added between them', [s1, s2, s3].map((x) => x.number).join() === '1,2,3', [s1, s2, s3].map((x) => x.number).join())
  check('Looms, pictures and files are numbered apart from sketches, from 1001', [loom, img, file].map((x) => x.number).join() === '1001,1002,1003', [loom, img, file].map((x) => x.number).join())
  await S.deleteItem(db, s2.id)
  const s4 = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'sketch', ...k}, now)
  check("a removed sketch's number is still never reused", s4.number === 4)
}
done()
