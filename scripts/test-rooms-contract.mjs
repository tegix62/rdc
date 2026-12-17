/*
  Contract signed state in the store (plan 2026-12-17-rooms-contract-level-1-slice-7, task 1).
  Usage: node --experimental-strip-types scripts/test-rooms-contract.mjs
*/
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
done()
