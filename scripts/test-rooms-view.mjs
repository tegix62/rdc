/*
  room.json for room decks: published updates only (their items, questions,
  agreed decisions, change requests, quote and video), merged labels, deck
  settings - and nothing private.
  Usage: node scripts/test-rooms-view.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {loadData, previewData} from '../src/lib/rooms/clientRoutes.ts'
import {roomView} from '../src/lib/rooms/view.ts'
const {check, done} = checker()
const db = fakeD1()
const now = '2026-12-03T10:00:00Z'

const r = await S.createRoom(db, {slug: 'halfmoon-coffee', company: 'Halfmoon Coffee', templateName: 'Brand identity', status: 'active'}, now)
await db.prepare(`UPDATE room_templates SET labels_json = '{"next":"Coming up","menu":"Contents"}' WHERE name = 'Brand identity'`).run()
await S.updateRoom(db, r.id, {labels_json: '{"next":"Up next"}', deck_json: '{"lattice":"six","type":"display","inside":"dealt","media":2}'})
const ph = await S.listPhases(db, r.id)
await S.setCurrentPhase(db, r.id, ph[1].id, now)
const {person: jordan} = await S.addPerson(db, r.id, {name: 'Jordan', email: 'jordan@example.com'}, now)

const u1 = await S.createUpdate(db, r.id, {phaseId: ph[1].id}, now)
const draft = await S.createUpdate(db, r.id, {phaseId: ph[1].id}, now)
const sk = await S.addItem(db, r.id, {phaseId: ph[1].id, kind: 'sketch', originalKey: 'rooms/1/o/a.png', clientKey: 'rooms/1/c/a.png', updateId: u1.id, width: 1600, height: 1200}, now)
await S.addItem(db, r.id, {phaseId: ph[1].id, kind: 'sketch', originalKey: 'o2', clientKey: 'c2', updateId: draft.id, caption: 'SECRET DRAFT SKETCH', width: 10, height: 10}, now)
const loom = await S.addItem(db, r.id, {phaseId: ph[1].id, kind: 'loom', url: 'https://loom.com/share/x', caption: 'A 6-minute video of me walking you through them'}, now)
const quote = await S.addNote(db, r.id, {kind: 'note', source: 'page', body: 'Really into #9 and #14.', authorPersonId: jordan.id}, now)
const q = await S.addNote(db, r.id, {kind: 'decision', source: 'call', body: 'Should the half-moon be its own separate badge, apart from the name?', isQuestion: true, updateId: u1.id}, now)
const agreed = await S.addNote(db, r.id, {kind: 'decision', source: 'call', body: 'The name will be hand-drawn.', updateId: u1.id}, now)
await S.confirmNote(db, agreed.id, jordan.id, '2026-12-01T12:00:00Z')
await S.addNote(db, r.id, {kind: 'decision', source: 'call', body: 'Unconfirmed statement', updateId: u1.id}, now)
const asked = await S.addNote(db, r.id, {kind: 'change_request', source: 'text', body: 'Can we add a holiday version for the cups?', updateId: u1.id}, now)
await S.markOutsideScope(db, asked.id, 'My answer: yes, as an extra. It costs $450 and adds 4 days.')
await S.addNote(db, r.id, {kind: 'decision', source: 'call', body: 'DRAFT QUESTION', isQuestion: true, updateId: draft.id}, now)
await S.editUpdate(db, u1.id, {words: 'Here are my first sketches.\n\nTap the ones you like.', next: 'Pick up to 3.', loom_item_id: loom.id, quote_note_id: quote.id, settings_json: '{"media":4,"lattice":"rail"}'})
await S.publishUpdate(db, u1.id, '2026-12-04T15:00:00Z')
await S.answerQuestion(db, q.id, jordan.id, 'yes', '2026-12-05T09:00:00Z')

/* a mood board of its own: an Are.na piece and a dropped picture */
const dropped = await S.addItem(db, r.id, {phaseId: ph[1].id, kind: 'image', originalKey: 'o3', clientKey: 'c3', width: 800, height: 600}, now)
await db.prepare("INSERT INTO room_arena_blocks (room_id, block_id, number, image_key, first_seen_at) VALUES (?, 'b1', 1, 'arena/1.jpg', ?)").bind(r.id, now).run()
await db.prepare('UPDATE room_updates SET board_json = ? WHERE id = ?').bind(JSON.stringify([{a: 1}, {i: dropped.number}]), u1.id).run()
const data = await loadData(db, await S.getRoom(db, r.id), jordan.id, 'active')
const v = roomView(data, 'active')
const s = JSON.stringify(v)
check('drafts hidden', v.updates.map((u) => u.number).join() === '1')
check('draft items hidden everywhere', !s.includes('SECRET DRAFT SKETCH'))
check('draft notes hidden everywhere', !s.includes('DRAFT QUESTION'))
check('labels merged: room over template over default', v.labels.next === 'Up next' && v.labels.menu === 'Contents' && v.labels.yes === 'Yes')
check('room deck settings', v.deck.lattice === 'six' && v.deck.media === 2)
const u = v.updates[0]
check('deck per update', u.settings.media === 4 && u.settings.lattice === 'rail' && u.settings.type === 'display')
check('update basics', u.phase === 'Rough sketches' && u.dateLabel === 'Dec 4' && u.next === 'Pick up to 3.' && u.setSource === 'items' && u.layout === null)
check('words split into paragraphs', u.words.length === 2 && u.words[1] === 'Tap the ones you like.')
check('video', u.loom && u.loom.src === 'https://loom.com/share/x' && u.loom.caption.startsWith('A 6-minute'))
check('quote with author', u.quote && u.quote.body === 'Really into #9 and #14.' && u.quote.author === 'Jordan')
check('items carry proportions, no loom among them', u.items.length === 1 && u.items[0].number === sk.number && u.items[0].width === 1600 && u.items[0].height === 1200)
const qo = u.questions[0]
check('question shape', u.questions.length === 1 && qo.body.startsWith('Should') && qo.answer === 'yes' && qo.answeredBy === 'Jordan' && qo.answeredAt === '2026-12-05T09:00:00Z' && qo.locked === false)
check('agreed: only confirmed statements', u.agreed.length === 1 && u.agreed[0].body === 'The name will be hand-drawn.' && u.agreed[0].confirmedAt === '2026-12-01T12:00:00Z')
check('asked with my answer', u.asked.length === 1 && u.asked[0].scopeNote.startsWith('My answer'))
check('no R2 keys or emails', !/original_key|client_key|rooms\/1\/|@example\.com/.test(s))
const closed = roomView(await loadData(db, await S.getRoom(db, r.id), jordan.id, 'closed'), 'closed')
check('closed locks questions and drops the video', closed.updates[0].questions.every((x) => x.locked) && closed.updates[0].loom === null)
check('a leftover pitch room draws as active', roomView(data, 'pitch').status === 'active' && 'updates' in roomView(data, 'pitch'))
await S.setNoteStatus(db, q.id, 'addressed')
const v2 = roomView(await loadData(db, await S.getRoom(db, r.id), jordan.id, 'active'), 'active')
check('addressed question shows locked', v2.updates[0].questions[0].locked === true)
check('phases in job order with status', v.phases.length === 7 && v.phases[0].status === 'done' && v.phases[1].status === 'current' && v.phases[1].name === ph[1].name && v.phases.slice(2).every((x) => x.status === 'upcoming'))
check('active: the update draws its mood board', u.board.length === 2, JSON.stringify(u.board))
check('closed: no mood board in any update', closed.updates.every((x) => x.board.length === 0) && !JSON.stringify(closed).includes('/arena/'))
check('closed: a dropped board picture is not served either', !(await loadData(db, await S.getRoom(db, r.id), jordan.id, 'closed')).items.some((i) => i.number === dropped.number))
check('closed: no board to make a set from', closed.board === undefined && closed.phases.length === 7)
/* One Google review link for every room, set once (Settings); a room's own link still wins */
await S.updateRoom(db, r.id, {ask_visible: 1, review_url: null})
const askOf = async () => roomView(await loadData(db, await S.getRoom(db, r.id), jordan.id, 'active'), 'active').ask
check('no room link and no default: no ask', (await askOf()) === null)
await S.putSetting(db, 'review_url', 'https://g.page/r/DEFAULT/review')
check('the default link fills in a room with none', (await askOf())?.reviewUrl === 'https://g.page/r/DEFAULT/review')
await S.updateRoom(db, r.id, {review_url: 'https://g.page/r/OWN/review'})
check('a room\'s own link wins over the default', (await askOf())?.reviewUrl === 'https://g.page/r/OWN/review')
await S.updateRoom(db, r.id, {review_url: null, ask_visible: 0})
check('the ask stays off when switched off, default or not', (await askOf()) === null)

// ---- per-update mood board (plan Task 4) ----
{
  const R = await S.createRoom(db, {slug: 'board-view', company: 'Board View', templateName: 'Brand identity'}, now)
  const P = await S.listPhases(db, R.id)
  const {person} = await S.addPerson(db, R.id, {name: 'Jo'}, now)
  for (const n of [1, 3]) await db.prepare(`INSERT INTO room_arena_blocks (room_id, block_id, number, title, image_key, first_seen_at) VALUES (?,?,?,?,?,?)`).bind(R.id, `b${n}`, n, null, `k${n}`, now).run()
  const img = await S.addItem(db, R.id, {phaseId: P[0].id, kind: 'image', originalKey: 'o', clientKey: 'c', width: 200, height: 100}, now)
  const u = (await S.listUpdates(db, R.id, {publishedOnly: false}))[0] ?? await S.createUpdate(db, R.id, {}, now)
  await S.editUpdate(db, u.id, {board_json: JSON.stringify([{a: 3}, {i: img.number, big: true}, {a: 1}])})
  await S.publishUpdate(db, u.id, now)
  const room = await S.getRoom(db, R.id)
  const v = roomView(await loadData(db, room, person.id, room.status), room.status)
  const b = v.updates[0].board
  check('update carries its mood board in order', b.map((x) => x.label).join() === 'M3,P1,M1' && b[1].big === true && b[0].big === false && b[1].ratio === 2 && b[0].src === '/for/board-view/arena/3' && b[1].src === `/for/board-view/files/${img.number}`, JSON.stringify(b))
}
/* Scope, real weeks and links (2026-12-09) */
{
  const R = await S.createRoom(db, {slug: 'links-co', company: 'Links Co', templateName: 'Brand identity', status: 'active'}, now)
  const LP = await S.listPhases(db, R.id)
  const {person: signer} = await S.addPerson(db, R.id, {name: 'Signer'}, now)
  const {person: morgan} = await S.addPerson(db, R.id, {name: 'Morgan'}, now)
  const URL1 = 'https://sign.example.com/SECRET-SIGNER-LINK'
  await S.setContractUrl(db, signer.id, URL1)
  await S.updateRoom(db, R.id, {project_start: '2026-03-02', pay_url: 'https://pay.example.com/x', scope_deliverables: 'Final files', scope_revisions: 'Two rounds'})
  await S.setPhasePlan(db, LP[0].id, {fromWeek: 1, toWeek: 2, note: 'Kick off'})
  const asOf = async (pid) => roomView(await loadData(db, await S.getRoom(db, R.id), pid, 'active'), 'active', '2026-03-10')
  const quiet = JSON.stringify(await asOf(signer.id))
  check('no published update: no scope, weeks or links reach the client', !/Final files|Two rounds|pay\.example|SECRET-SIGNER|Kick off/.test(quiet))
  const u = await S.createUpdate(db, R.id, {phaseId: LP[0].id}, now)
  await S.publishUpdate(db, u.id, '2026-03-03T10:00:00Z')
  const vs = await asOf(signer.id), vm = await asOf(morgan.id)
  check('timeline and pay link in the room', vs.timeline && vs.timeline.weeks.length >= 2 && vs.timeline.weeks[0].from === '2026-03-02' && vs.timeline.stages[0].note === 'Kick off' && vs.links.pay === 'https://pay.example.com/x')
  check('the signer sees their own contract link', vs.links.contract === URL1)
  check('another person never gets it, anywhere in their JSON', vm.links.contract === null && !JSON.stringify(vm).includes('SECRET-SIGNER'))
  const pv = await previewData(db, await S.getRoom(db, R.id), u.id, 'active')
  check('the preview never carries a contract link', !JSON.stringify(roomView(pv, 'active', '2026-03-10')).includes('SECRET-SIGNER'))
  // the draft preview shows what the client will: that a contract waits, that it is signed, Pay, and Paid (Chris, 2026-12-24)
  const links = async () => roomView(await previewData(db, await S.getRoom(db, R.id), u.id, 'active'), 'active', '2026-03-10').links
  check('the preview says a contract is waiting, at an address that is not the contract', !!(await links()).contract && !(await links()).contract.includes('sign.example.com') && !(await links()).contractSigned)
  await S.setContractSigned(db, signer.id, true, '2026-03-04T10:00:00.000Z')
  check('signed: the preview says so, and offers Pay', (await links()).contractSigned === 'Mar 4' && (await links()).pay === 'https://pay.example.com/x' && !(await links()).paid)
  await S.setContractUrl(db, morgan.id, 'https://sign.example.com/MORGAN')
  check('with one of two still to sign, the preview shows the one still to sign', !(await links()).contractSigned && !!(await links()).contract)
  await S.setContractUrl(db, morgan.id, '')
  await S.setPaid(db, await S.getRoom(db, R.id), true, '2026-03-05T10:00:00.000Z')
  check('paid: the preview says so', (await links()).paid === 'Mar 5')
  await S.setPaid(db, await S.getRoom(db, R.id), false, now)
  await S.setContractSigned(db, signer.id, false, now)
  const prevTok = await S.previewToken(db, R.id, now)
  const prevPerson = (await S.listPeople(db, R.id)).find((x) => x.name === S.PREVIEW_PERSON)
  await db.prepare('UPDATE room_people SET contract_url = ? WHERE id = ?').bind(URL1, prevPerson.id).run()
  check('even a stray link on the preview person is not drawn', !JSON.stringify(await asOf(prevPerson.id)).includes('SECRET-SIGNER'))
  await db.prepare('UPDATE rooms SET pay_url = ? WHERE id = ?').bind('javascript:alert(1)', R.id).run()
  check('a non-web pay link already in the database is not drawn', (await asOf(signer.id)).links.pay === null)
  // one pay link for every room (Settings), a room's own overrides it
  await S.putSetting(db, 'pay_url', 'https://pay.example.com/everyone')
  await db.prepare('UPDATE rooms SET pay_url = NULL WHERE id = ?').bind(R.id).run()
  check('a room with no pay link of its own shows the site-wide one', (await asOf(signer.id)).links.pay === 'https://pay.example.com/everyone')
  await db.prepare('UPDATE rooms SET pay_url = ? WHERE id = ?').bind('https://pay.example.com/own', R.id).run()
  check("a room's own pay link wins over the site-wide one", (await asOf(signer.id)).links.pay === 'https://pay.example.com/own')
}
done()
