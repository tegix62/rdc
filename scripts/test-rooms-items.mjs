/*
  Item numbers: per room, assigned once, never reused.
  Usage: node scripts/test-rooms-items.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
const {check, throws, done} = checker()
const db = fakeD1()
const now = '2026-12-03T10:00:00Z'
const a = await S.createRoom(db, {slug: 'aa', company: 'A', templateName: 'Brand identity', status: 'active'}, now)
const b = await S.createRoom(db, {slug: 'bb', company: 'B', templateName: 'Brand identity', status: 'active'}, now)
const [p1, p2] = await S.listPhases(db, a.id)
const sk = (phaseId) => ({phaseId, kind: 'sketch', originalKey: 'o', clientKey: 'c'})
const i1 = await S.addItem(db, a.id, sk(p1.id), now)
const i2 = await S.addItem(db, a.id, sk(p1.id), now)
const i3 = await S.addItem(db, a.id, sk(p2.id), now)
check('numbers run 1,2,3 across phases', [i1, i2, i3].map((i) => i.number).join() === '1,2,3')
await S.deleteItem(db, i2.id)
const i4 = await S.addItem(db, a.id, sk(p2.id), now)
check('delete 2 then add -> 4, never 2', i4.number === 4)
check('deleted item not listed', !(await S.listItems(db, a.id)).some((i) => i.number === 2))
const bp = (await S.listPhases(db, b.id))[0]
check('numbers are per room', (await S.addItem(db, b.id, sk(bp.id), now)).number === 1)
check('kind "pdf" rejected', await throws(() => S.addItem(db, a.id, {phaseId: p1.id, kind: 'pdf', url: 'x'}, now)))
check('sketch without clientKey rejected', await throws(() => S.addItem(db, a.id, {phaseId: p1.id, kind: 'sketch', originalKey: 'o'}, now)))
check('file without originalKey rejected', await throws(() => S.addItem(db, a.id, {phaseId: p1.id, kind: 'file'}, now)))
check('loom without url rejected', await throws(() => S.addItem(db, a.id, {phaseId: p1.id, kind: 'loom'}, now)))
check('phase from another room rejected', await throws(() => S.addItem(db, a.id, sk(bp.id), now)))
await S.replaceClientKey(db, i1.id, 'c2')
check('replaceClientKey', (await S.listItems(db, a.id))[0].client_key === 'c2')
done()
