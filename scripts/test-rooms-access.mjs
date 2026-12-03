/*
  Personal links: who gets into /for/<slug>, and who doesn't.
  Usage: node scripts/test-rooms-access.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {resolveVisitor, effectiveStatus, cookieName} from '../src/lib/rooms/access.ts'
const {check, done} = checker()
const db = fakeD1()
const now = '2026-12-03T10:00:00Z'
const A = await S.createRoom(db, {slug: 'halfmoon-coffee', company: 'Halfmoon', templateName: 'Brand identity', status: 'active'}, now)
const B = await S.createRoom(db, {slug: 'other-co', company: 'Other', templateName: 'Brand identity', status: 'active'}, now)
const {token} = await S.addPerson(db, A.id, {name: 'Jo'}, now)
const {person: bo, token: tokenB} = await S.addPerson(db, B.id, {name: 'Bo'}, now)
const req = (path, cookie) => new Request(`https://rumeaudesign.co${path}`, {headers: cookie ? {cookie} : {}})

const e = await resolveVisitor(req(`/for/halfmoon-coffee?k=${token}`), db, 'halfmoon-coffee', now)
check('valid ?k= -> enter', e.kind === 'enter')
check('redirect drops the token', e.redirect === '/for/halfmoon-coffee')
check('cookie attributes', e.setCookie === `${cookieName('halfmoon-coffee')}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/for/halfmoon-coffee; Max-Age=15552000`)
const ok = await resolveVisitor(req('/for/halfmoon-coffee', `x=1; room_halfmoon-coffee=${token}`), db, 'halfmoon-coffee', now)
check('valid cookie -> ok', ok.kind === 'ok' && ok.room.id === A.id && ok.person.name === 'Jo')
check('room A token as ?k= on room B -> denied', (await resolveVisitor(req(`/for/other-co?k=${token}`), db, 'other-co', now)).kind === 'denied')
check('room A token in room B cookie -> denied', (await resolveVisitor(req('/for/other-co', `room_other-co=${token}`), db, 'other-co', now)).kind === 'denied')
check('no credentials -> denied', (await resolveVisitor(req('/for/halfmoon-coffee'), db, 'halfmoon-coffee', now)).kind === 'denied')
check('unknown slug -> denied', (await resolveVisitor(req(`/for/nope-co?k=${token}`), db, 'nope-co', now)).kind === 'denied')
check('garbage token -> denied', (await resolveVisitor(req('/for/halfmoon-coffee?k=zzz'), db, 'halfmoon-coffee', now)).kind === 'denied')
await S.revokePerson(db, bo.id)
check('revoked person with cookie -> denied', (await resolveVisitor(req('/for/other-co', `room_other-co=${tokenB}`), db, 'other-co', now)).kind === 'denied')
await S.updateRoom(db, A.id, {expires_at: '2026-12-02T00:00:00Z'})
check('expired room -> off', (await resolveVisitor(req('/for/halfmoon-coffee', `room_halfmoon-coffee=${token}`), db, 'halfmoon-coffee', now)).kind === 'off')
check('effectiveStatus expired -> off', effectiveStatus({status: 'active', expires_at: '2026-12-02T00:00:00Z'}, now) === 'off')
check('effectiveStatus not yet expired -> status', effectiveStatus({status: 'closed', expires_at: '2027-01-01T00:00:00Z'}, now) === 'closed')
await S.updateRoom(db, A.id, {expires_at: null})
await S.setRoomStatus(db, A.id, 'off', now)
check('status off -> off', (await resolveVisitor(req('/for/halfmoon-coffee', `room_halfmoon-coffee=${token}`), db, 'halfmoon-coffee', now)).kind === 'off')
done()
