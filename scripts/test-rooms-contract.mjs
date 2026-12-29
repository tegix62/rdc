/*
  Contract signed state in the store (plan 2026-12-17-rooms-contract-level-1-slice-7, task 1).
  Usage: node --experimental-strip-types scripts/test-rooms-contract.mjs
*/
import {parseDeck} from '../src/lib/rooms/deckData.ts'
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
const {check, done} = checker()
const db = fakeD1()
const now = '2026-12-17T10:00:00.000Z'
const throws = async (f, re) => { try { await f(); return false } catch (e) { return re ? re.test(String(e.message)) : true } }
const r = await S.createRoom(db, {slug: 'sign-co', company: 'Sign Co', templateName: 'Brand identity', status: 'active'}, now)
const a = (await S.addPerson(db, r.id, {name: 'Ana'}, now)).person
const b = (await S.addPerson(db, r.id, {name: 'Ben'}, now)).person
const row = async (p) => (await S.listPeople(db, r.id)).find((x) => x.id === p.id)

check('a new person has no signed date', (await row(a)).contract_signed_at == null)
check('Mark signed with no link is refused, with a reason', await throws(() => S.setContractSigned(db, a.id, true, now), /Add a contract link first/))
await S.setContractUrl(db, a.id, 'https://sign.example.com/a')
await S.setContractUrl(db, b.id, 'https://sign.example.com/b')
await S.setContractSigned(db, a.id, true, now)
check('Mark signed stamps the date', (await row(a)).contract_signed_at === now)
check('and only that person', (await row(b)).contract_signed_at == null)
await S.setContractUrl(db, a.id, 'https://sign.example.com/a')
check('saving the same link again keeps the date', (await row(a)).contract_signed_at === now)
await S.setContractSigned(db, a.id, false, now)
check('Undo clears it', (await row(a)).contract_signed_at == null)
await S.setContractSigned(db, a.id, true, now)
await S.setContractUrl(db, a.id, 'https://sign.example.com/a2')
check('a new link clears an old signed date', (await row(a)).contract_signed_at == null)
await S.setContractSigned(db, b.id, true, now)
await S.setContractUrl(db, b.id, null)
check('removing the link clears it too', (await row(b)).contract_signed_at == null)
check('a missing person is refused', await throws(() => S.setContractSigned(db, 9999, true, now), /no such person/))
// ---- Mark paid (Chris, 2026-12-24): one for the room, and a new link is a new payment
{
  const r = await S.createRoom(db, {slug: 'pay-co', company: 'Pay Co', templateName: 'Brand identity'}, now)
  const at = async () => S.getPaid(db, await S.getRoom(db, r.id))
  const mark = async (paid) => S.setPaid(db, await S.getRoom(db, r.id), paid, now)
  check('Mark paid with no link anywhere is refused, with a reason', await throws(() => mark(true), /Add a payment link first/))
  await S.putSetting(db, 'pay_url', 'https://pay.example.com/all')
  await mark(true)
  check('Mark paid stamps the day, on the link in Settings too', (await at()) === now)
  await S.updateRoom(db, r.id, {pay_url: 'https://pay.example.com/final'})
  check('a new link for the room is a new payment', (await at()) === null)
  await mark(true)
  check('and can be marked paid', (await at()) === now)
  await mark(false)
  check('Undo clears it', (await at()) === null)
}
// ---- 6 to a page: written on new updates, never on one already there, and never over a choice Chris made
{
  const r = await S.createRoom(db, {slug: 'six-co', company: 'Six Co', templateName: 'Brand identity'}, now)
  const inside = async (u) => JSON.parse((await db.prepare('SELECT settings_json FROM room_updates WHERE id = ?').bind(u.id).first('settings_json'))).inside
  const a = await S.createUpdate(db, r.id, {}, now)
  check('a new update shows sketches 6 to a page', (await inside(a)) === 'large')
  await S.editUpdate(db, a.id, {settings_json: '{"inside":"dealt"}'})
  check('the next one keeps the way Chris chose', (await inside(await S.createUpdate(db, r.id, {}, now))) === 'dealt')
  const q = await S.createRoom(db, {slug: 'grid-co', company: 'Grid Co', templateName: 'Brand identity'}, now)
  await S.updateRoom(db, q.id, {deck_json: '{"lattice":"six","type":"display","inside":"cluster","media":2}'})
  check('a room with its own way keeps it', (await inside(await S.createUpdate(db, q.id, {}, now))) === undefined)
  await S.updateRoom(db, q.id, {deck_json: '{"lattice":"six","type":"display","inside":"browse","media":2}'})
  const w = await S.createUpdate(db, q.id, {}, now)
  check('a room whose default is browse: a new update takes it', (await inside(w)) === undefined && parseDeck((await S.getRoom(db, q.id)).deck_json, w.settings_json).inside === 'browse')
}
done()
