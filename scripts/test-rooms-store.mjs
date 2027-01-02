/*
  src/lib/rooms/store.ts - rooms, people, phases, against real SQL.
  Usage: node scripts/test-rooms-store.mjs
*/
import {fakeD1, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
import {hashToken} from '../src/lib/rooms/tokens.ts'
import {resolveVisitor} from '../src/lib/rooms/access.ts'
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
// ---- Scope, timeline and links (2026-12-09) ----
{
  const R = await S.createRoom(db, {slug: 'scope-co', company: 'Scope Co', templateName: 'Brand identity', status: 'active'}, now)
  check('javascript: pay link refused', await throws(() => S.updateRoom(db, R.id, {pay_url: 'javascript:alert(1)'})))
  check('javascript: review link refused', await throws(() => S.updateRoom(db, R.id, {review_url: 'javascript:alert(1)'})))
  check('javascript: Are.na channel refused, a bare channel name and a web link kept', (await throws(() => S.updateRoom(db, R.id, {arena_channel: 'javascript:alert(1)'}))) && !(await throws(() => S.updateRoom(db, R.id, {arena_channel: 'halfmoon-refs'}))) && !(await throws(() => S.updateRoom(db, R.id, {arena_channel: 'https://www.are.na/c/refs'}))))
  const PH = await S.listPhases(db, R.id)
  check('a loom link must be a web link', (await throws(() => S.addItem(db, R.id, {phaseId: PH[0].id, kind: 'loom', url: 'javascript:alert(1)'}, now))) && (await throws(() => S.addItem(db, R.id, {phaseId: PH[0].id, kind: 'loom', url: 'data:text/html,x'}, now))))
  check('an impossible start date refused', await throws(() => S.updateRoom(db, R.id, {project_start: '2026-13-40'})))
  await S.updateRoom(db, R.id, {project_start: '2026-03-02', pay_url: 'https://pay.example.com/x'})
  const saved = await S.getRoom(db, R.id)
  check('start date and pay link save', saved.project_start === '2026-03-02' && saved.pay_url === 'https://pay.example.com/x')
  await S.updateRoom(db, R.id, {pay_url: null})
  check('pay link can be cleared', (await S.getRoom(db, R.id)).pay_url === null)
  const P = await S.listPhases(db, R.id)
  check('a plan with weeks backwards is refused', await throws(() => S.setPhasePlan(db, P[0].id, {fromWeek: 3, toWeek: 2})))
  check('a plan with only one week is refused', await throws(() => S.setPhasePlan(db, P[0].id, {fromWeek: 3, toWeek: null})))
  await S.setPhasePlan(db, P[0].id, {fromWeek: 2, toWeek: 3, note: ' Rolling revisions '})
  let p0 = (await S.listPhases(db, R.id))[0]
  check('plan stores weeks and a trimmed note', p0.plan_from_week === 2 && p0.plan_to_week === 3 && p0.plan_note === 'Rolling revisions')
  await S.setPhasePlan(db, P[0].id, {fromWeek: null, toWeek: null})
  p0 = (await S.listPhases(db, R.id))[0]
  check('a plan can be cleared', p0.plan_from_week === null && p0.plan_to_week === null && p0.plan_note === null)

  const {person: signer} = await S.addPerson(db, R.id, {name: 'Signer'}, now)
  const {person: other} = await S.addPerson(db, R.id, {name: 'Other'}, now)
  check('ftp contract link refused', await throws(() => S.setContractUrl(db, signer.id, 'ftp://x')))
  check('contract link for a missing person refused', await throws(() => S.setContractUrl(db, 99999, 'https://sign.example.com/a')))
  await S.setContractUrl(db, signer.id, 'https://sign.example.com/a')
  const people = await S.listPeople(db, R.id)
  check('contract link sits on that person only', people.find((x) => x.id === signer.id).contract_url === 'https://sign.example.com/a' && people.find((x) => x.id === other.id).contract_url === null)

  await S.updateRoom(db, R.id, {scope_deliverables: 'Keep me'})
  const before = (await S.listPhases(db, R.id)).length
  const after = await S.applyScope(db, R.id, {deliverables: '', revisions: ' Two rounds ', stages: [
    {name: 'rough sketches ', fromWeek: 1, toWeek: 2},
    {name: 'Final files', fromWeek: 3, toWeek: 3, note: 'x'},
  ]})
  check('apply matches a stage by name and appends the new one', after.length === before + 1 && after.find((x) => x.name === 'Rough sketches').plan_to_week === 2 && after.find((x) => x.name === 'Final files').plan_from_week === 3)
  const rr = await S.getRoom(db, R.id)
  check('apply never blanks a field and trims what it writes', rr.scope_deliverables === 'Keep me' && rr.scope_revisions === 'Two rounds')
  const again = await S.applyScope(db, R.id, {stages: [{name: 'Final files', fromWeek: 3, toWeek: 4}]})
  check('applying again does not duplicate stages', again.length === before + 1 && again.find((x) => x.name === 'Final files').plan_to_week === 4)
  const n = (await S.listPhases(db, R.id)).length
  check('one bad stage means nothing is written', await throws(() => S.applyScope(db, R.id, {revisions: 'NEW', stages: [{name: 'Fine', fromWeek: 1, toWeek: 1}, {name: 'Bad', fromWeek: 5, toWeek: 2}]})))
  check('and nothing was written', (await S.listPhases(db, R.id)).length === n && (await S.getRoom(db, R.id)).scope_revisions === 'Two rounds')
}
{
  // review fix: a re-paste without weeks never wipes weeks set by hand
  const R = await S.createRoom(db, {slug: 'repaste-co', company: 'Repaste Co', templateName: 'Brand identity', status: 'active'}, now)
  const P = await S.listPhases(db, R.id)
  await S.setPhasePlan(db, P[1].id, {fromWeek: 2, toWeek: 3, note: 'By hand'})
  await S.applyScope(db, R.id, {stages: [{name: P[1].name, fromWeek: null, toWeek: null, note: ''}]})
  let q = (await S.listPhases(db, R.id))[1]
  check('a pasted stage with no weeks and no note changes nothing', q.plan_from_week === 2 && q.plan_to_week === 3 && q.plan_note === 'By hand')
  await S.applyScope(db, R.id, {stages: [{name: P[1].name, fromWeek: null, toWeek: null, note: 'New line'}]})
  q = (await S.listPhases(db, R.id))[1]
  check('a pasted note alone updates the line and keeps the weeks', q.plan_from_week === 2 && q.plan_to_week === 3 && q.plan_note === 'New line')
}
{
  // a stage a client once opened (the email to Chris records it) can still be removed
  const extra = await S.addPhase(db, r.id, 'Opened once')
  const {person: seen} = await S.addPerson(db, r.id, {name: 'Sam', email: 's@example.com'}, now)
  await S.recordPhaseOpen(db, seen.id, extra.id, now)
  const refused = await throws(() => S.removePhase(db, extra.id))
  check('a stage a client once opened can be removed', !refused && !(await S.listPhases(db, r.id)).some((x) => x.id === extra.id))
}
{
  // words typed on the page (D10): a question's wording until the update is sent, a final file's name, a cover title
  const R = await S.createRoom(db, {slug: 'typed-co', company: 'Typed Co', templateName: 'Brand identity', status: 'active'}, now)
  const u = await S.createUpdate(db, R.id, {blocks: [{id: 'b1', type: 'cover', heading: 'Look at this'}, {id: 'b2', type: 'questions'}]}, now)
  check('a new update starts with no cover title, whatever it was made from', !JSON.parse(u.blocks_json)[0].heading)
  await S.editUpdate(db, u.id, {blocks_json: JSON.stringify([{id: 'b1', type: 'cover', heading: 'Look at this'}, {id: 'b2', type: 'questions'}])})
  check('a cover keeps a title of its own', JSON.parse((await S.getUpdate(db, u.id)).blocks_json)[0].heading === 'Look at this')
  const q = await S.addNote(db, R.id, {kind: 'decision', source: 'call', body: 'Old wording?', updateId: u.id, isQuestion: true}, now)
  await S.rewordQuestion(db, q.id, '  New wording?  ')
  check('a question on a draft can be reworded', (await S.listNotes(db, R.id)).find((n) => n.id === q.id).body === 'New wording?')
  check('but not emptied', await throws(() => S.rewordQuestion(db, q.id, '  ')))
  const fi = await S.addItem(db, R.id, {phaseId: u.phase_id, kind: 'file', originalKey: 'k', caption: 'Logo pack.zip', updateId: u.id}, now)
  await S.renameFile(db, fi.id, 'Your logos')
  check('a final file can be renamed, and keeps its ending', (await S.getItem(db, fi.id)).caption === 'Your logos.zip', (await S.getItem(db, fi.id)).caption)
  await S.renameFile(db, fi.id, 'All of it.ZIP')
  check('an ending typed is not doubled', (await S.getItem(db, fi.id)).caption === 'All of it.ZIP')
  await S.publishUpdate(db, u.id, now)
  check('a sent question keeps its words', await throws(() => S.rewordQuestion(db, q.id, 'Later?')))
  const next = await S.createUpdate(db, R.id, {}, now)
  check('the next update does not take the cover title', !JSON.parse(next.blocks_json)[0].heading, next.blocks_json)
}
// a deck (the Presentation tab): a room with nobody on it, that no link opens
{
  const d = await S.createDeck(db, ' Northwind Agency ', now)
  check('a deck is a room marked so, with its own address', d.deck === 1 && d.company === 'Northwind Agency' && S.isValidSlug(d.slug) && d.slug.startsWith('deck-'))
  const u = await S.createUpdate(db, d.id, {}, now)
  const blocks = JSON.parse(u.blocks_json)
  check('it starts as a cover, Text and Media without numbers', blocks.map((b) => b.type).join() === 'cover,words,set' && blocks[2].numbers === false)
  check('an ordinary room is not a deck', !(await S.getRoom(db, r.id)).deck)
  const {token: t} = await S.addPerson(db, d.id, {name: 'Someone'}, now)
  const seen = await resolveVisitor(new Request(`https://x.test/for/${d.slug}?k=${t}`), db, d.slug, now)
  check('even with a link, nobody gets into a deck', seen.kind === 'denied')
}

done()
