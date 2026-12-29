/*
  functions/for/[[path]].ts as real Request -> Response round trips: the
  client side of a room. D1 is real SQL (fake-d1), R2 is in memory, Resend
  and Are.na are a scripted global fetch.
  Usage: node scripts/test-rooms-client.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildTo} from './lib/bundle.mjs'
import {fakeD1, memBucket, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outfile = await buildTo('rooms-client-test', 'for.mjs', {entryPoints: [path.join(root, 'functions/for/[[path]].ts')], platform: 'neutral'})
const {onRequest} = await import(outfile)

const db = fakeD1()
const bucket = memBucket()
const now = new Date().toISOString()
const emails = []
globalThis.fetch = async (url, init) => {
  const u = String(url)
  if (u.includes('api.resend.com')) { emails.push(JSON.parse(init.body)); return new Response('{}') }
  return new Response('nope', {status: 503})
}
const env = {ROOMS_MAX_ZIP_BYTES: '1000000', DB: db, ROOMS_BUCKET: bucket, RESEND_API_KEY: 'k', CONTACT_NOTIFY_EMAIL: 'chris@x', ARENA_TOKEN: 't', ASSETS: {fetch: async (r) => (new URL(r.url).pathname === '/room-shell/' ? new Response('<html>ROOM-SHELL</html>') : new Response('nope', {status: 404}))}}
async function call(p, {cookie, method = 'GET', body} = {}) {
  const pending = []
  const headers = {}
  if (cookie) headers.cookie = cookie
  if (body) headers['content-type'] = 'application/json'
  const res = await onRequest({request: new Request(`https://rumeaudesign.co${p}`, {method, headers, body: body ? JSON.stringify(body) : undefined}), env, waitUntil: (x) => pending.push(x)})
  await Promise.all(pending)
  return res
}

const A = await S.createRoom(db, {slug: 'halfmoon-coffee', company: 'Halfmoon Coffee', templateName: 'Brand identity', status: 'active'}, now)
const B = await S.createRoom(db, {slug: 'other-co', company: 'Other', templateName: 'Brand identity', status: 'active'}, now)
const phases = await S.listPhases(db, A.id)
await bucket.put('rooms/1/o/s1.png', 'ORIGINAL-SKETCH')
await bucket.put('rooms/1/c/s1.jpg', 'CLIENT-SKETCH')
await bucket.put('rooms/1/o/f1.svg', 'FINAL-SVG')
await bucket.put('rooms/2/c/b1.jpg', 'B-CLIENT')
const sketch = await S.addItem(db, A.id, {phaseId: phases[0].id, kind: 'sketch', originalKey: 'rooms/1/o/s1.png', clientKey: 'rooms/1/c/s1.jpg', caption: 'Seal'}, now)
const loomItem = await S.addItem(db, A.id, {phaseId: phases[0].id, kind: 'loom', url: 'https://www.loom.com/share/abc'}, now)
const file = await S.addItem(db, A.id, {phaseId: phases[6].id, kind: 'file', originalKey: 'rooms/1/o/f1.svg', caption: 'Primary mark.svg'}, now)
await S.addItem(db, B.id, {phaseId: (await S.listPhases(db, B.id))[0].id, kind: 'sketch', originalKey: 'x', clientKey: 'rooms/2/c/b1.jpg'}, now)
await bucket.put('rooms/1/c/next.jpg', 'NEXT-ROUND')
const upcoming = await S.addItem(db, A.id, {phaseId: phases[1].id, kind: 'sketch', originalKey: 'rooms/1/o/s1.png', clientKey: 'rooms/1/c/next.jpg'}, now)
const {token} = await S.addPerson(db, A.id, {name: 'Jordan', email: 'jordan@example.com'}, now)
const decision = await S.addNote(db, A.id, {kind: 'decision', source: 'call', body: 'Direction B'}, now)

const enter = await call(`/for/halfmoon-coffee?k=${token}`)
check('?k= -> 302 without the token', enter.status === 302 && enter.headers.get('location') === '/for/halfmoon-coffee')
const cookie = enter.headers.get('set-cookie').split(';')[0]
check('cookie set for this room only', enter.headers.get('set-cookie').includes('Path=/for/halfmoon-coffee'))
emails.length = 0
const page = await call('/for/halfmoon-coffee', {cookie})
check('room page is the built shell', page.status === 200 && (await page.text()).includes('ROOM-SHELL'))
check('room page noindex + no-store', page.headers.get('x-robots-tag') === 'noindex' && page.headers.get('cache-control').includes('no-store'))
check('fetching only the page (what a mail scanner does) sends no "opened" email', emails.length === 0)
await call('/for/halfmoon-coffee/room.json', {cookie})
check('first open emails "opened the room" and the phase', emails.some((e) => e.subject === 'Halfmoon Coffee: Jordan opened the room') && emails.some((e) => e.subject === 'Halfmoon Coffee: Jordan opened Moodboard & discovery'))
emails.length = 0
await call('/for/halfmoon-coffee', {cookie})
await call('/for/halfmoon-coffee/room.json', {cookie})
check('second open sends nothing', emails.length === 0)

const viewRes = await call('/for/halfmoon-coffee/room.json', {cookie})
const raw = await viewRes.text()
const view = JSON.parse(raw)
check('room.json names who is looking', view.you === 'Jordan')
check('room.json: current phase items numbered', view.currentPhase.name === 'Moodboard & discovery' && view.currentPhase.items.map((i) => i.number).join() === '1,1001')
check('room.json: sketch src points at files/1', view.currentPhase.items[0].src === '/for/halfmoon-coffee/files/1')
check('room.json: no R2 keys, no emails, no tokens', !/_key|rooms\/1\/|example\.com/.test(raw) && !raw.includes(token))
check('room.json: canWrite and notes', view.canWrite === true && view.notes.some((n) => n.body === 'Direction B'))
check('room.json: no-store', viewRes.headers.get('cache-control').includes('no-store'))

check('item in an upcoming phase -> 404', (await call(`/for/halfmoon-coffee/files/${upcoming.number}`, {cookie})).status === 404)
check('upcoming items not in room.json', !raw.includes(`/files/${upcoming.number}"`))
check('final file in the upcoming Handoff phase not listed', view.files.length === 0)
check('final file in the upcoming Handoff phase -> 404', (await call(`/for/halfmoon-coffee/files/${file.number}`, {cookie})).status === 404)
const emptyZip = new Uint8Array(await (await call('/for/halfmoon-coffee/files.zip', {cookie})).arrayBuffer())
check('files.zip empty before handoff', new DataView(emptyZip.buffer).getUint16(emptyZip.length - 22 + 10, true) === 0)
await S.setCurrentPhase(db, A.id, phases[6].id, now)
const f1 = await call('/for/halfmoon-coffee/files/1', {cookie})
check('streamed files carry nosniff and a sandbox CSP', f1.headers.get('x-content-type-options') === 'nosniff' && (f1.headers.get('content-security-policy') || '').includes('sandbox'))
check('sketch streams the client version, never the original', (await f1.text()) === 'CLIENT-SKETCH')
const f3 = await call(`/for/halfmoon-coffee/files/${file.number}`, {cookie})
check('file item streams the original', (await f3.text()) === 'FINAL-SVG')
check("room B's item via room A -> 404 (A has no #4)", (await call('/for/halfmoon-coffee/files/4', {cookie})).status === 404)
check('R2 key as path -> 404', (await call('/for/halfmoon-coffee/files/rooms/1/o/s1.png', {cookie})).status === 404)
check('files without cookie -> 404', (await call('/for/halfmoon-coffee/files/1')).status === 404)
check('room A cookie on room B files -> 404', (await call('/for/other-co/files/1', {cookie: cookie.replace('room_halfmoon-coffee', 'room_other-co')})).status === 404)
await S.deleteItem(db, sketch.id)
check('deleted item -> 404', (await call('/for/halfmoon-coffee/files/1', {cookie})).status === 404)

const zip = await call('/for/halfmoon-coffee/files.zip', {cookie})
const zb = new Uint8Array(await zip.arrayBuffer())
const dv = new DataView(zb.buffer)
const nameLen = dv.getUint16(26, true)
const name = new TextDecoder().decode(zb.slice(30, 30 + nameLen))
const size = dv.getUint32(18, true)
const data = new TextDecoder().decode(zb.slice(30 + nameLen, 30 + nameLen + size))
const eocd = zb.length - 22
check('files.zip: one stored entry with the final file bytes', dv.getUint32(0, true) === 0x04034b50 && name === 'Primary mark.svg' && data === 'FINAL-SVG' && dv.getUint16(eocd + 10, true) === 1)
check('files.zip: attachment header', zip.headers.get('content-disposition') === 'attachment; filename="halfmoon-coffee-files.zip"')

env.ROOMS_MAX_ZIP_BYTES = '4'
const big = await call('/for/halfmoon-coffee/files.zip', {cookie})
check('files.zip over the size cap -> 413 with advice', big.status === 413 && (await big.text()).includes('one at a time'))
env.ROOMS_MAX_ZIP_BYTES = '1000000'
emails.length = 0
const note = await call('/for/halfmoon-coffee/notes', {cookie, method: 'POST', body: {body: 'Love #3 and #14', itemNumbers: [3, 14]}})
check('POST note -> 200 and emails', note.status === 200 && emails[0]?.subject === 'Halfmoon Coffee: new note from Jordan')
check('note over 4000 chars -> 400', (await call('/for/halfmoon-coffee/notes', {cookie, method: 'POST', body: {body: 'x'.repeat(4001)}})).status === 400)
emails.length = 0
const conf = await call('/for/halfmoon-coffee/confirm', {cookie, method: 'POST', body: {noteId: decision.id}})
check('POST confirm -> 200 and emails', conf.status === 200 && emails[0]?.subject === 'Halfmoon Coffee: Jordan confirmed a decision')
check('confirm again -> 409', (await call('/for/halfmoon-coffee/confirm', {cookie, method: 'POST', body: {noteId: decision.id}})).status === 409)
const pk = await call('/for/halfmoon-coffee/picks', {cookie, method: 'POST', body: {number: loomItem.number}})
check('POST picks on a visible item', pk.status === 200)
check('POST picks on an upcoming item -> 404', (await call('/for/halfmoon-coffee/picks', {cookie, method: 'POST', body: {number: upcoming.number}})).status === 404)

// ---- Room decks: Yes / No answers, updates in room.json ----
const upd = await S.createUpdate(db, A.id, {phaseId: phases[6].id}, now)
const draftUpd = await S.createUpdate(db, A.id, {phaseId: phases[0].id}, now)
const question = await S.addNote(db, A.id, {kind: 'decision', source: 'call', body: 'Should the half-moon be its own separate badge, apart from the name?', isQuestion: true, updateId: upd.id}, now)
const draftQ = await S.addNote(db, A.id, {kind: 'decision', source: 'call', body: 'Draft question?', isQuestion: true, updateId: draftUpd.id}, now)
await S.publishUpdate(db, upd.id, now)
const bq = await S.addNote(db, B.id, {kind: 'decision', source: 'call', body: 'B question?', isQuestion: true}, now)
const answer = (noteId, a) => call('/for/halfmoon-coffee/answer', {cookie, method: 'POST', body: {noteId, answer: a}})
emails.length = 0
check('answer yes -> 200 and emails Chris', (await answer(question.id, 'yes')).status === 200 && emails.some((e) => e.subject === 'Halfmoon Coffee: Jordan answered yes'))
emails.length = 0
check('a change within 10 minutes is saved and sends no second email', (await answer(question.id, 'no')).status === 200 && emails.length === 0 && (await S.listNotes(db, A.id)).find((n) => n.id === question.id).answer === 'no')
await S.putSetting(db, `answer-mail:${question.id}`, String(Date.now() - 11 * 60 * 1000)) // as if ten minutes had passed
check('answer clear -> 200 and tells Chris', (await answer(question.id, null)).status === 200 && emails.some((e) => e.subject === 'Halfmoon Coffee: Jordan took back their answer'))
check('answer "maybe" -> 400', (await answer(question.id, 'maybe')).status === 400)
check('answer with no noteId -> 400', (await call('/for/halfmoon-coffee/answer', {cookie, method: 'POST', body: {answer: 'yes'}})).status === 400)
check("answer another room's question -> 404", (await answer(bq.id, 'yes')).status === 404)
check('answer a question on a draft update -> 404', (await answer(draftQ.id, 'yes')).status === 404)
const draftDecision = await S.addNote(db, A.id, {kind: 'decision', source: 'call', body: 'Draft statement', updateId: draftUpd.id}, now)
const confirm = (noteId) => call('/for/halfmoon-coffee/confirm', {cookie, method: 'POST', body: {noteId}})
check('confirm a decision on a draft update -> 404', (await confirm(draftDecision.id)).status === 404)
check('draft decision stays unconfirmed', (await S.listNotes(db, A.id)).find((n) => n.id === draftDecision.id).status === 'open')
check('confirm a question -> 404 (questions are answered, not confirmed)', (await confirm(question.id)).status === 404)
check('question stays open after a confirm attempt', (await S.listNotes(db, A.id)).find((n) => n.id === question.id).status === 'open')
const rj = await (await call('/for/halfmoon-coffee/room.json', {cookie})).json()
check('room.json carries updates and labels', rj.updates.length === 1 && rj.updates[0].questions[0].id === question.id && rj.labels.yes === 'Yes' && rj.deck.lattice === 'six')
await S.editUpdate(db, draftUpd.id, {words: 'Draft words only Chris sees'})
const draftSketch = await S.addItem(db, A.id, {phaseId: phases[0].id, kind: 'sketch', originalKey: 'o-draft', clientKey: 'c-draft', updateId: draftUpd.id}, now)
const rj2 = await (await call('/for/halfmoon-coffee/room.json', {cookie})).json()
check('a draft update never reaches the client', !rj2.updates.some((u) => u.number === draftUpd.number) && !JSON.stringify(rj2).includes('Draft words only Chris sees'))
check('a draft question is not in the client JSON', !JSON.stringify(rj2).includes('Draft question?'))
check('a sketch attached only to a draft is not served to the client', (await call(`/for/halfmoon-coffee/files/${draftSketch.number}`, {cookie})).status === 404)
await S.setNoteStatus(db, question.id, 'addressed')
check('answer locked -> 409', (await answer(question.id, 'no')).status === 409)

await S.setRoomStatus(db, A.id, 'closed', now)
check('closed: answer -> 403', (await answer(question.id, 'yes')).status === 403)
const closed = await (await call('/for/halfmoon-coffee/room.json', {cookie})).json()
check('closed: no board, no loom items, canWrite false', !closed.board && closed.canWrite === false && !JSON.stringify(closed).includes('loom.com'))
check('closed: files listed', closed.files?.length === 1)
check('closed: POST notes -> 403', (await call('/for/halfmoon-coffee/notes', {cookie, method: 'POST', body: {body: 'x'}})).status === 403)
check('closed: POST referral -> 200', (await call('/for/halfmoon-coffee/referral', {cookie, method: 'POST', body: {name: 'Sam', contact: 'sam@x.co'}})).status === 200)
await S.setRoomStatus(db, A.id, 'off', now)
const off = await call('/for/halfmoon-coffee', {cookie})
check('off -> 410 "This room is closed."', off.status === 410 && (await off.text()) === 'This room is closed.')
const denied = await call('/for/nope-co')
check('unknown room -> 404 with the "email me my link" page, same as a known room', denied.status === 404 && (await denied.text()).includes('Email me my link'))
check('unknown room, a file path -> 404 "This link isn\'t valid."', await (async () => { const r = await call('/for/nope-co/room.json'); return r.status === 404 && (await r.text()) === "This link isn't valid." })())

// Download names with dashes and accents: the header stays ASCII, the real name rides in filename*.
const {disposition} = await import('../src/lib/rooms/clientRoutes.ts')
const d = disposition('Primary mark — positive "café".svg')
check('download name: header is plain ASCII', /^[\x20-\x7e]+$/.test(d), d)
check('download name: real name in filename*', d.includes("filename*=UTF-8''Primary%20mark%20%E2%80%94%20positive%20caf%C3%A9.svg"), d)
check('download name: valid as a header value', (() => { try { new Headers({'Content-Disposition': d}); return true } catch { return false } })())
/* Chris's own preview of a room never emails Chris */
{
  await S.createRoom(db, {slug: 'preview-co', company: 'Preview Co', templateName: 'Brand identity', status: 'active'}, now)
  const rc = await S.getRoomBySlug(db, 'preview-co')
  const pv = await S.previewToken(db, rc.id, now)
  const e = await call(`/for/preview-co?k=${pv}`)
  const c = e.headers.get('set-cookie')?.split(';')[0]
  emails.length = 0
  const pg = await call('/for/preview-co', {cookie: c})
  check('the preview person can open the room', pg.status === 200)
  check('and it sends no "opened" email', emails.length === 0, JSON.stringify(emails.map((x) => x.subject)))
  // nothing done in a preview is saved: a note or an answer from "Open as client" must never reach the real client (final review)
  const before = (await S.listNotes(db, rc.id)).length
  const sent = await call('/for/preview-co/notes', {cookie: c, method: 'POST', body: {kind: 'note', body: 'testing the box'}})
  check('a note written in a preview is refused, with a reason', sent.status === 403 && (await sent.text()).toLowerCase().includes('preview'))
  check('and nothing is saved', (await S.listNotes(db, rc.id)).length === before)
}

// ---- a draft's mood-board image stays private until an update that picks it is sent (plan Task 4) ----
{
  const R = await S.createRoom(db, {slug: 'board-leak', company: 'Board Leak', templateName: 'Brand identity'}, now)
  const P = await S.listPhases(db, R.id)
  const {token: tk} = await S.addPerson(db, R.id, {name: 'Jo'}, now)
  const ck = `room_board-leak=${tk}`
  await bucket.put('rooms/9/c/m.png', 'MOOD-IMAGE')
  const img = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'image', originalKey: 'rooms/9/o/m.png', clientKey: 'rooms/9/c/m.png'}, now)
  const u = await S.createUpdate(db, R.id, {}, now)
  await S.editUpdate(db, u.id, {board_json: JSON.stringify([{i: img.number}])})
  check("a draft's mood-board image is not served", (await call(`/for/board-leak/files/${img.number}`, {cookie: ck})).status === 404)
  await S.publishUpdate(db, u.id, now)
  check('served once an update that picks it is sent', (await (await call(`/for/board-leak/files/${img.number}`, {cookie: ck})).text()) === 'MOOD-IMAGE')
}

// ---- contract state (plan 2026-12-17 slice 7): each person sees only their own
{
  const R = await S.createRoom(db, {slug: 'contract-co', company: 'Contract Co', templateName: 'Brand identity', status: 'active'}, now)
  const P = await S.listPhases(db, R.id)
  const ana = await S.addPerson(db, R.id, {name: 'Ana'}, now)
  const ben = await S.addPerson(db, R.id, {name: 'Ben'}, now)
  await S.setContractUrl(db, ana.person.id, 'https://sign.example.com/ana')
  await S.setContractUrl(db, ben.person.id, 'https://sign.example.com/ben')
  const u = await S.createUpdate(db, R.id, {}, now)
  await S.publishUpdate(db, u.id, now)
  const cookieFor = async (tok) => (await call(`/for/contract-co?k=${tok}`)).headers.get('set-cookie').split(';')[0]
  const view = async (tok) => (await (await call('/for/contract-co/room.json', {cookie: await cookieFor(tok)})).json()).links
  let la = await view(ana.token), lb = await view(ben.token)
  check('before signing both see their own link and no signed date', la.contract.endsWith('/ana') && lb.contract.endsWith('/ben') && !la.contractSigned && !lb.contractSigned, JSON.stringify([la, lb]))
  await S.setContractSigned(db, ana.person.id, true, '2026-12-17T10:00:00.000Z')
  la = await view(ana.token); lb = await view(ben.token)
  check('after Mark signed only Ana sees Signed Dec 17', la.contractSigned === 'Dec 17' && !lb.contractSigned, JSON.stringify([la, lb]))
  const pv = await S.previewToken(db, R.id, now)
  const pe = await call(`/for/contract-co?k=${pv}`)
  const pc = pe.headers.get('set-cookie')?.split(';')[0]
  const lp = (await (await call('/for/contract-co/room.json', {cookie: pc})).json()).links
  check('the preview person sees no link and no state', !lp.contract && !lp.contractSigned, JSON.stringify(lp))
}

// ---- Send my picks (Browse, plan 2026-12-17 slice 4): an email to Chris, never from the preview ----
{
  const R = await S.createRoom(db, {slug: 'send-picks-co', company: 'Picks Co', templateName: 'Brand identity', status: 'active'}, now)
  const P = await S.listPhases(db, R.id)
  const {token: tk} = await S.addPerson(db, R.id, {name: 'Sam'}, now)
  const ck = `room_send-picks-co=${tk}`
  const u = await S.createUpdate(db, R.id, {}, now)
  await bucket.put('rooms/7/c/p1.png', 'P1')
  const it = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'sketch', originalKey: 'rooms/7/o/p1.png', clientKey: 'rooms/7/c/p1.png', updateId: u.id}, now)
  await S.publishUpdate(db, u.id, now)
  emails.length = 0
  const none = await call('/for/send-picks-co/send-picks', {cookie: ck, method: 'POST', body: {}})
  check('Send my picks with nothing picked is refused, with a reason, and emails nobody', none.status === 400 && (await none.text()).includes('Pick a sketch first') && emails.length === 0)
  await call('/for/send-picks-co/picks', {cookie: ck, method: 'POST', body: {number: it.number}})
  const other = await call('/for/send-picks-co/send-picks', {cookie: ck, method: 'POST', body: {itemNumbers: [it.number + 500]}})
  check('picks the tray did not show are not sent', other.status === 400 && emails.length === 0)
  const ok = await call('/for/send-picks-co/send-picks', {cookie: ck, method: 'POST', body: {itemNumbers: [it.number]}})
  const okBody = await ok.json()
  check('with a pick it answers the numbers sent', ok.status === 200 && JSON.stringify(okBody.sent) === JSON.stringify([it.number]), JSON.stringify(okBody))
  check('and emails Chris once, saying whose picks and which', emails.length === 1 && /Sam sent their picks/.test(emails[0].subject) && JSON.stringify(emails[0]).includes(`#${it.number}`), JSON.stringify(emails.map((x) => x.subject)))
  check('and keeps a note of the picks for Chris', (await S.listNotes(db, R.id)).some((n) => /Picks:/.test(n.body)))
  const withNote = await call('/for/send-picks-co/send-picks', {cookie: ck, method: 'POST', body: {itemNumbers: [it.number], notes: {[it.number]: '  love   the\nlettering  ', 999: 'stray'}}})
  check('a short note on a pick rides along in the note for Chris, tidied, and stray numbers are ignored', withNote.status === 200 && (await S.listNotes(db, R.id)).some((n) => n.body === `Picks: #${it.number} (love the lettering)`))
  check('and the words are in the email', JSON.stringify(emails.at(-1)).includes('love the lettering'))
  // a note on a sketch that is not picked
  await bucket.put('rooms/7/c/p2.png', 'P2')
  const it2 = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'sketch', originalKey: 'rooms/7/o/p2.png', clientKey: 'rooms/7/c/p2.png', updateId: u.id}, now)
  await call('/for/send-picks-co/send-picks', {cookie: ck, method: 'POST', body: {itemNumbers: [it.number], notes: {[it2.number]: 'too busy'}}})
  check('a note on a sketch that is not picked goes too, apart from the picks', (await S.listNotes(db, R.id)).some((n) => n.body === `Picks: #${it.number}\nNotes: #${it2.number} (too busy)`))
  const long = 'x'.repeat(480)
  await call('/for/send-picks-co/send-picks', {cookie: ck, method: 'POST', body: {itemNumbers: [], notes: {[it2.number]: long}}})
  check('notes go without any pick, in full', (await S.listNotes(db, R.id)).some((n) => n.body === `Notes: #${it2.number} (${long})`))
  check('and the email says it is a note', /new note from Sam/.test(emails.at(-1).subject), emails.at(-1).subject)
  // what Chris sees
  const roomPicks = async () => JSON.stringify((await S.listRoomPicks(db, R.id)).map((p) => [p.name, p.number, p.sent]))
  check('a sent pick reads as sent', (await roomPicks()) === JSON.stringify([['Sam', it.number, true]]), await roomPicks())
  await call('/for/send-picks-co/picks', {cookie: ck, method: 'POST', body: {number: it2.number}})
  check('a pick never sent reads as not sent, though its number had a note sent', (await roomPicks()) === JSON.stringify([['Sam', it.number, true], ['Sam', it2.number, false]]), await roomPicks())
  const pv = await S.previewToken(db, R.id, now)
  const e = await call(`/for/send-picks-co?k=${pv}`)
  const c = e.headers.get('set-cookie')?.split(';')[0]
  emails.length = 0
  const pr = await call('/for/send-picks-co/send-picks', {cookie: c, method: 'POST', body: {}})
  await call('/for/send-picks-co/picks', {cookie: c, method: 'POST', body: {number: it.number}})
  check('and picks made while looking as a client are not shown to Chris', (await S.listRoomPicks(db, R.id)).every((p) => p.name === 'Sam'))
  check('from the preview it sends nothing and says so', pr.status === 200 && JSON.stringify((await pr.json()).sent) === '[]' && emails.length === 0)
}

// ---- an update's own items follow Send, not the stage they were dropped under (final review) ----
{
  const R = await S.createRoom(db, {slug: 'stage-back', company: 'Stage Back', templateName: 'Brand identity'}, now)
  const P = await S.listPhases(db, R.id)
  const {token: tk} = await S.addPerson(db, R.id, {name: 'Jo'}, now)
  const ck = `room_stage-back=${tk}`
  await bucket.put('rooms/8/c/a.jpg', 'SENT-A')
  await bucket.put('rooms/8/c/b.jpg', 'SENT-B')
  const u1 = await S.createUpdate(db, R.id, {phaseId: P[3].id}, now)
  const a = await S.addItem(db, R.id, {phaseId: P[3].id, kind: 'sketch', originalKey: 'o', clientKey: 'rooms/8/c/a.jpg', updateId: u1.id}, now)
  await S.publishUpdate(db, u1.id, now)
  check('a sent sketch is served', (await call(`/for/stage-back/files/${a.number}`, {cookie: ck})).status === 200)
  const u2 = await S.createUpdate(db, R.id, {phaseId: P[1].id}, now)
  await S.publishUpdate(db, u2.id, now)
  check('and stays served after a later update moves the stage back', (await call(`/for/stage-back/files/${a.number}`, {cookie: ck})).status === 200)
  const u3 = await S.createUpdate(db, R.id, {phaseId: P[5].id}, now)
  const b = await S.addItem(db, R.id, {phaseId: P[5].id, kind: 'sketch', originalKey: 'o', clientKey: 'rooms/8/c/b.jpg', updateId: u3.id}, now)
  await S.editUpdate(db, u3.id, {phase_id: P[1].id})
  await S.publishUpdate(db, u3.id, now)
  check('a sketch dropped before the stage was lowered is served once sent', (await call(`/for/stage-back/files/${b.number}`, {cookie: ck})).status === 200)
  const rj = await (await call('/for/stage-back/room.json', {cookie: ck})).text()
  check('and room.json lists it', rj.includes(`/files/${b.number}"`))

  // progress follows the latest sent update's stage when it changes, and when stages are reordered
  await S.editUpdate(db, u3.id, {phase_id: P[4].id})
  const cur = (await S.listPhases(db, R.id)).find((p) => p.status === 'current')
  check("changing the latest sent update's stage moves progress with it", cur?.id === P[4].id, cur?.name)
  const ids = (await S.listPhases(db, R.id)).map((p) => p.id)
  await S.reorderPhases(db, R.id, [P[4].id, ...ids.filter((x) => x !== P[4].id)])
  const after = await S.listPhases(db, R.id)
  const at = after.find((p) => p.status === 'current')
  check('after reordering stages nothing is done past the current one', at?.id === P[4].id && after.every((p) => p.status !== 'done' || p.position < at.position), after.map((p) => `${p.position}:${p.status}`).join(' '))
}
// ---- Are.na pieces reach the client only once a sent update picks them (final review) ----
{
  const R = await S.createRoom(db, {slug: 'arena-draft', company: 'Arena Draft', templateName: 'Brand identity'}, now)
  const {token: tk} = await S.addPerson(db, R.id, {name: 'Jo'}, now)
  const ck = `room_arena-draft=${tk}`
  for (const n of [1, 2]) {
    await bucket.put(`rooms/arena/k${n}`, `PIECE-${n}`)
    await db.prepare(`INSERT INTO room_arena_blocks (room_id, block_id, number, title, image_key, first_seen_at) VALUES (?,?,?,?,?,?)`).bind(R.id, `ad${n}`, n, null, `rooms/arena/k${n}`, now).run()
  }
  const u = await S.createUpdate(db, R.id, {}, now)
  await S.editUpdate(db, u.id, {board_json: JSON.stringify([{a: 1}])})
  const before = JSON.parse(await (await call('/for/arena-draft/room.json', {cookie: ck})).text())
  check("a draft's Are.na pieces are not listed in room.json", !(before.board?.blocks ?? []).length, JSON.stringify(before.board))
  check('nor served', (await call('/for/arena-draft/arena/1', {cookie: ck})).status === 404)
  await S.publishUpdate(db, u.id, now)
  const after = JSON.parse(await (await call('/for/arena-draft/room.json', {cookie: ck})).text())
  check('once sent, the picked piece is listed and served, the unpicked one is not', (after.board?.blocks ?? []).map((b) => b.number).join() === '1' && (await (await call('/for/arena-draft/arena/1', {cookie: ck})).text()) === 'PIECE-1' && (await call('/for/arena-draft/arena/2', {cookie: ck})).status === 404, JSON.stringify(after.board))
}
// ---- "email me my link" ----
{
  const R = await S.createRoom(db, {slug: 'relink-co', company: 'Relink Co', templateName: 'Brand identity', status: 'active'}, now)
  const {derivedToken, hashToken} = await import('../src/lib/rooms/tokens.ts')
  env.ROOMS_LINK_SECRET = 'a-long-test-secret'
  const {person, token: tk} = await S.addPerson(db, R.id, {name: 'Casey', email: 'Casey@Example.com'}, now, env.ROOMS_LINK_SECRET)
  await S.addPerson(db, R.id, {name: 'Revoked', email: 'gone@example.com'}, now, env.ROOMS_LINK_SECRET)
  await S.revokePerson(db, (await S.listPeople(db, R.id)).find((x) => x.name === 'Revoked').id)
  const send = (slug, email) => call(`/for/${slug}/send-link`, {method: 'POST', body: {email}})
  const page = await call('/for/relink-co')
  const html = await page.text()
  check('no cookie: the page offers to email the link', page.status === 404 && html.includes('Email me my link'))
  /* The page's own script, run as the browser gets it: a lost backslash once left the button doing nothing (December 2026). */
  const pressed = []
  try {
    let submit
    const el = {addEventListener: (_, fn) => { submit = fn }}
    new Function('document', 'location', 'fetch', html.match(/<script>([\s\S]*)<\/script>/)[1])({getElementById: () => el}, {pathname: '/for/relink-co/'}, (url, init) => { pressed.push([url, init.method, init.body]); return new Promise(() => {}) })
    submit({preventDefault() {}, target: {email: {value: 'casey@example.com'}}})
  } catch (e) { pressed.push(e.message) }
  check('pressing the button on it asks for the link', JSON.stringify(pressed) === JSON.stringify([['/for/relink-co/send-link', 'POST', '{"email":"casey@example.com"}']]), JSON.stringify(pressed))

  emails.length = 0
  const hit = await send('relink-co', 'casey@example.com')
  const hitBody = await hit.text()
  check('a matching address (any case): link emailed to that address only, and it opens the room', emails.length === 1 && emails[0].to === 'Casey@Example.com' && emails[0].text.includes(`/for/relink-co?k=${tk}`))
  emails.length = 0
  const miss = await send('relink-co', 'nobody@example.com'), noRoom = await send('no-such-room', 'casey@example.com'), gone = await send('relink-co', 'gone@example.com')
  const missBody = await miss.text()
  check('an unknown address, unknown room, revoked person: same reply, no email', emails.length === 0 && miss.status === 200 && hit.status === 200 && hitBody === missBody && (await noRoom.text()) === missBody && (await gone.text()) === missBody)
  check('a second request inside an hour sends nothing', (await send('relink-co', 'casey@example.com'), emails.length === 0))
  const hourAgo = (m) => JSON.stringify([Date.now() - m * 60 * 1000])
  await S.putSetting(db, `link-mail:${person.id}`, hourAgo(61))
  await send('relink-co', 'casey@example.com')
  check('after an hour it sends again', emails.length === 1)
  await S.putSetting(db, `link-mail:${person.id}`, JSON.stringify([Date.now() - 23 * 3600e3, Date.now() - 22 * 3600e3, Date.now() - 2 * 3600e3]))
  emails.length = 0
  await send('relink-co', 'casey@example.com')
  check('a fourth request within a day sends nothing', emails.length === 0)
  await S.putSetting(db, `link-mail:${person.id}`, '[]')
  await S.putSetting(db, 'link-mail:all', JSON.stringify(Array.from({length: 20}, (_, i) => Date.now() - i * 60 * 1000)))
  await send('relink-co', 'casey@example.com')
  check('a day of 20 link emails across all rooms stops further ones', emails.length === 0)
  await S.putSetting(db, 'link-mail:all', '[]')
  emails.length = 0
  await send('relink-co', 'casey@example.com')
  check('and it resumes once the day is clear', emails.length === 1)
  check('junk input is refused quietly', (await send('relink-co', 'not an email')).status === 200 && emails.length === 1)
  delete env.ROOMS_LINK_SECRET
  await S.putSetting(db, `link-mail:${person.id}`, '[]')
  emails.length = 0
  await send('relink-co', 'casey@example.com')
  check('without ROOMS_LINK_SECRET nothing is sent', emails.length === 0)
}
// ---- a flood of messages from one link is capped ----
{
  const R = await S.createRoom(db, {slug: 'flood-co', company: 'Flood Co', templateName: 'Brand identity', status: 'active'}, now)
  const {token: tk} = await S.addPerson(db, R.id, {name: 'Spammy'}, now)
  const ck = (await call(`/for/flood-co?k=${tk}`)).headers.get('set-cookie').split(';')[0]
  let last
  for (let i = 0; i < 31; i++) last = await call('/for/flood-co/notes', {cookie: ck, method: 'POST', body: {body: `note ${i}`}})
  check('the 31st note in an hour is refused with 429 and a kind message', last.status === 429 && (await last.text()).includes('text Chris'))
  check('a feedback message is capped by the same limit', (await call('/for/flood-co/feedback', {cookie: ck, method: 'POST', body: {body: 'hi'}})).status === 429)
  check('only 30 notes were saved', (await S.listNotes(db, R.id)).length === 30)
}
done()
