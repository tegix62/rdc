/*
  Upload safety in the store (plan 2026-12-17-rooms-upload-reliability-slice-5, task 1):
  reserved numbers, a per-file upload key, a sketch whose original comes later.
  Usage: node --experimental-strip-types scripts/test-rooms-upload-store.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
const {check, done} = checker()
const db = fakeD1()
const now = new Date().toISOString()
const throws = async (f, re) => { try { await f(); return false } catch (e) { return re ? re.test(String(e.message)) : true } }
const mk = async (slug) => { const r = await S.createRoom(db, {slug, company: slug, templateName: 'Brand identity', status: 'active'}, now); return {r, ph: (await S.listPhases(db, r.id))[0].id} }
const A = await mk('room-a')
const B = await mk('room-b')
const sk = (m, extra = {}) => ({phaseId: m.ph, kind: 'sketch', originalKey: 'o/x', clientKey: 'c/x', ...extra})

const first = await S.addItem(db, A.r.id, sk(A), now)
const r1 = await S.reserveNumbers(db, A.r.id, 'sketch', 3, now)
const r2 = await S.reserveNumbers(db, A.r.id, 'sketch', 2, now)
const all = [...r1, ...r2]
check('two reservations give five distinct numbers above every existing sketch', new Set(all).size === 5 && all.every((n) => n > first.number), all.join())
check('and they run on from the counter', r1.join() === `${first.number + 1},${first.number + 2},${first.number + 3}`)
const after = await S.addItem(db, A.r.id, sk(A), now)
check('the next ordinary sketch comes after the held ones', after.number === first.number + 6, String(after.number))
for (const [label, args] of [['0', ['sketch', 0]], ['501', ['sketch', 501]], ['1.5', ['sketch', 1.5]], ['kind loom', ['loom', 2]]]) {
  check(`reserve ${label} is refused`, await throws(() => S.reserveNumbers(db, A.r.id, ...args, now)))
}
const other = await S.reserveNumbers(db, A.r.id, 'image', 2, now)
check('images reserve from the other counter', other[0] >= 1001)

const h = await S.reserveNumbers(db, A.r.id, 'sketch', 2, now)
const counterBefore = (await db.prepare('SELECT next_number n FROM rooms WHERE id = ?').bind(A.r.id).first()).n
const it = await S.addItem(db, A.r.id, sk(A, {number: h[0], uploadKey: 'k1'}), now)
check('a held number is taken as given', it.number === h[0])
check('and its hold is gone, the counter unmoved', (await db.prepare('SELECT COUNT(*) c FROM room_number_holds WHERE room_id = ? AND number = ?').bind(A.r.id, h[0]).first()).c === 0 && (await db.prepare('SELECT next_number n FROM rooms WHERE id = ?').bind(A.r.id).first()).n === counterBefore)
const again = await S.addItem(db, A.r.id, sk(A, {number: h[1], uploadKey: 'k1'}), now)
check('the same key again returns the same item, replayed', again.id === it.id && again.replayed === true)
check('and the second number stays held', (await db.prepare('SELECT COUNT(*) c FROM room_number_holds WHERE room_id = ? AND number = ?').bind(A.r.id, h[1]).first()).c === 1)
const hb = await S.reserveNumbers(db, B.r.id, 'sketch', 1, now)
const inB = await S.addItem(db, B.r.id, sk(B, {number: hb[0], uploadKey: 'k1'}), now)
check('the same key in another room is another upload', inB.id !== it.id && inB.room_id === B.r.id)
check('a number held in another room is refused', await throws(() => S.addItem(db, A.r.id, sk(A, {number: hb[0] + 40}), now), /not reserved/))
check('so is a number nobody held', await throws(() => S.addItem(db, A.r.id, sk(A, {number: 9999}), now), /not reserved/))
check('and a number an item already has', await throws(() => S.addItem(db, A.r.id, sk(A, {number: first.number}), now), /not reserved/))
check('a bad key is refused', await throws(() => S.addItem(db, A.r.id, sk(A, {uploadKey: 'no spaces!'}), now)))

const later = await S.addItem(db, A.r.id, {phaseId: A.ph, kind: 'sketch', clientKey: 'c/y', originalLater: true, number: h[1], uploadKey: 'k2'}, now)
check('originalLater stores the sketch with no original, flagged', later.original_key === null && later.original_saved === 0)
check('a sketch with no original and no originalLater is still refused', await throws(() => S.addItem(db, A.r.id, {phaseId: A.ph, kind: 'sketch', clientKey: 'c/z'}, now)))
check('an ordinary item is saved with its original', first.original_saved === 1)
const a1 = await S.attachOriginal(db, later.id, 'o/first')
const a2 = await S.attachOriginal(db, later.id, 'o/second')
const got = await S.getItem(db, later.id)
check('attachOriginal sets the key and flag, naming the one it replaced', a1.replaced === null && a2.replaced === 'o/first' && got.original_key === 'o/second' && got.original_saved === 1)
const loom = await S.addItem(db, A.r.id, {phaseId: A.ph, kind: 'loom', url: 'https://www.loom.com/share/abc'}, now)
check('a loom has no original to attach', await throws(() => S.attachOriginal(db, loom.id, 'o/x'), /only sketches/))

// review fixes
{
  const D = await mk('room-c')
  const hh = await S.reserveNumbers(db, D.r.id, 'sketch', 2, now)
  const one = await S.addItem(db, D.r.id, {phaseId: D.ph, kind: 'sketch', clientKey: 'c/1', originalLater: true, number: hh[0], uploadKey: 'again'}, now)
  await S.deleteItem(db, one.id)
  const hh2 = await S.reserveNumbers(db, D.r.id, 'sketch', 1, now)
  const redo = await S.addItem(db, D.r.id, {phaseId: D.ph, kind: 'sketch', clientKey: 'c/2', originalLater: true, number: hh2[0], uploadKey: 'again'}, now)
  check('a deleted item does not block its upload key', redo.id !== one.id && redo.upload_key === 'again' && !redo.replayed)
  const before = (await db.prepare('SELECT next_number n FROM rooms WHERE id = ?').bind(D.r.id).first()).n
  const holdsBefore = (await db.prepare('SELECT COUNT(*) c FROM room_number_holds WHERE room_id = ?').bind(D.r.id).first()).c
  await S.reserveNumbers(db, D.r.id, 'sketch', 500, now)
  const after = await db.prepare('SELECT next_number n FROM rooms WHERE id = ?').bind(D.r.id).first()
  const holds = (await db.prepare('SELECT COUNT(*) c FROM room_number_holds WHERE room_id = ?').bind(D.r.id).first()).c
  check('500 held numbers match the counter move exactly', after.n === before + 500 && holds === holdsBefore + 500)
  const stmts = []
  const spy = {prepare: (q) => db.prepare(q), batch: (b) => { stmts.push(b.length); return db.batch(b) }}
  await S.reserveNumbers(spy, D.r.id, 'sketch', 40, now)
  check('a reservation is one batch of two statements, however many numbers', stmts.join() === '2', stmts.join())
  const it2 = await S.addItem(db, D.r.id, {phaseId: D.ph, kind: 'sketch', clientKey: 'c/3', originalLater: true}, now)
  const c1 = await S.attachOriginal(db, it2.id, 'o/a')
  const c2 = await S.attachOriginal(db, it2.id, 'o/b')
  check('attach swaps from the key it read (the replaced key is the one before)', c1.replaced === null && c2.replaced === 'o/a')
}

// reordering a long set is a fixed, small number of statements (D1 limits how many one call may run)
{
  const R = await mk('room-order')
  const u = await S.createUpdate(db, R.r.id, {}, now)
  const ids = []
  for (let i = 0; i < 200; i++) ids.push((await S.addItem(db, R.r.id, {phaseId: R.ph, kind: 'sketch', originalKey: 'o', clientKey: 'c', updateId: u.id}, now)).id)
  const before = (await db.prepare('SELECT id, number FROM room_items WHERE update_id = ? ORDER BY number').bind(u.id).all()).results
  const want = [...ids.slice(100), ...ids.slice(0, 100)]
  const sizes = []
  const spy = {prepare: (q) => db.prepare(q), batch: (b) => { sizes.push(b.length); return db.batch(b) }}
  await S.reorderUpdateItems(spy, u.id, want)
  const after = (await db.prepare('SELECT id, number FROM room_items WHERE update_id = ? ORDER BY number').bind(u.id).all()).results
  check('reordering 200 sketches gives the same numbers in the new order', after.map((r) => r.id).join() === want.join() && after.map((r) => r.number).join() === before.map((r) => r.number).join())
  check('and takes two statements, not four hundred', sizes.join() === '2', sizes.join())
  const empty = await S.createUpdate(db, R.r.id, {}, now)
  check('an update with no sketches takes an empty order and does nothing', await (async () => { try { await S.reorderUpdateItems(db, empty.id, []); return true } catch { return false } })())
}
done()
