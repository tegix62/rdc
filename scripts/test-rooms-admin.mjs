/*
  functions/api/rooms-admin/[[path]].ts: refuses everything without a valid
  Cloudflare Access identity; with one, drives the store. JWTs are signed
  here with a throwaway RS256 key served as the team's certs.
  Usage: node scripts/test-rooms-admin.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {fakeD1, memBucket, checker} from './lib/fake-d1.mjs'
import * as S from '../src/lib/rooms/store.ts'
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'rooms-admin-test')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'admin.mjs')
await build({entryPoints: [path.join(root, 'functions/api/rooms-admin/[[path]].ts')], outfile, bundle: true, format: 'esm', platform: 'neutral', logLevel: 'error'})
const {onRequest} = await import(outfile)

const alg = {name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}
const good = await crypto.subtle.generateKey(alg, true, ['sign', 'verify'])
const evil = await crypto.subtle.generateKey(alg, true, ['sign', 'verify'])
const jwk = {...(await crypto.subtle.exportKey('jwk', good.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig'}
const b64u = (b) => Buffer.from(b).toString('base64url')
async function jwt(claims, key = good.privateKey, kid = 'k1') {
  const h = b64u(JSON.stringify({alg: 'RS256', kid, typ: 'JWT'}))
  const p = b64u(JSON.stringify(claims))
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${h}.${p}`))
  return `${h}.${p}.${b64u(sig)}`
}
const nowS = Math.floor(Date.now() / 1000)
const claims = {aud: ['aud-tag'], email: 'chris@rumeaudesign.co', exp: nowS + 600, iat: nowS}
globalThis.fetch = async (url) => {
  if (String(url) === 'https://team.cloudflareaccess.com/cdn-cgi/access/certs') return Response.json({keys: [jwk]})
  return new Response('no', {status: 503})
}
const db = fakeD1()
const bucket = memBucket()
const env = {DB: db, ROOMS_BUCKET: bucket, ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'aud-tag', ARENA_TOKEN: 't'}
async function call(p, {token, method = 'GET', body, form, origin} = {}) {
  const headers = {}
  if (token) headers['Cf-Access-Jwt-Assertion'] = token
  const o = origin === undefined && method !== 'GET' && method !== 'OPTIONS' ? 'https://rumeau-design-co.sanity.studio' : origin
  if (o) headers.origin = o
  if (body) headers['content-type'] = 'application/json'
  return onRequest({request: new Request(`https://rumeaudesign.co/api/rooms-admin${p}`, {method, headers, body: form ?? (body ? JSON.stringify(body) : undefined)}), env, waitUntil: () => {}})
}
const T = await jwt(claims)
check('no JWT -> 401', (await call('/rooms')).status === 401)
check('JWT signed by another key -> 401', (await call('/rooms', {token: await jwt(claims, evil.privateKey)})).status === 401)
check('wrong aud -> 401', (await call('/rooms', {token: await jwt({...claims, aud: ['other']})})).status === 401)
check('expired -> 401', (await call('/rooms', {token: await jwt({...claims, exp: nowS - 10})})).status === 401)
check('garbage token -> 401', (await call('/rooms', {token: 'a.b.c'})).status === 401)

/* The 401 says which check failed, so a wrong setting can be found without guessing */
const why = async (opts, patchEnv) => {
  const keep = {...env}
  Object.assign(env, patchEnv ?? {})
  const body = await (await call('/rooms', opts)).json().catch(() => ({}))
  Object.assign(env, keep)
  return body.why
}
check('401 names a missing token', (await why({})) === 'no-token')
check('401 names an audience that is not ACCESS_AUD', (await why({token: await jwt({...claims, aud: ['other']})})) === 'wrong-audience')
check('401 names a signature the team keys do not verify', (await why({token: await jwt(claims, evil.privateKey)})) === 'bad-signature')
check('401 names an expired token', (await why({token: await jwt({...claims, exp: nowS - 10})})) === 'expired')
check('401 names a token it cannot read', (await why({token: 'a.b.c'})) === 'unreadable-token')
check('401 names a missing ACCESS_AUD', (await why({token: T}, {ACCESS_AUD: undefined})) === 'ACCESS_AUD-not-set')
check('401 names a missing ACCESS_TEAM_DOMAIN', (await why({token: T}, {ACCESS_TEAM_DOMAIN: undefined})) === 'ACCESS_TEAM_DOMAIN-not-set')
check('401 names team keys it could not fetch', (await why({token: T}, {ACCESS_TEAM_DOMAIN: 'wrong.example.com'})) === 'team-keys-unreachable')

const created = await call('/rooms', {token: T, method: 'POST', body: {slug: 'halfmoon-coffee', company: 'Halfmoon Coffee', templateName: 'Brand identity', status: 'active'}})
const room = await created.json()
check('create room', created.status === 200 && room.slug === 'halfmoon-coffee')
/* A save that arrives empty or cut off changes nothing */
{
  const disclaimer = await S.getSetting(db, 'disclaimer')
  await S.putSetting(db, 'disclaimer', 'Keep me')
  const person = await S.addPerson(db, room.id, {name: 'Pat', email: 'pat@example.com'}, '2026-01-01T00:00:00Z')
  const pid = person.person.id
  await S.setContractUrl(db, pid, 'https://example.com/contract.pdf')
  await S.setContractSigned(db, pid, true, '2026-01-01T00:00:00Z')
  await S.putSetting(db, 'pay_url', 'https://pay.example.com/a')
  await call(`/rooms/${room.id}/paid`, {token: T, method: 'POST', body: {paid: true}})
  for (const [name, p, method] of [['contract link', `/people/${pid}`, 'PATCH'], ['signed', `/people/${pid}/signed`, 'POST'], ['paid', `/rooms/${room.id}/paid`, 'POST'], ['setting', '/settings/disclaimer', 'PUT']]) {
    const r = await call(p, {token: T, method})
    check(`an empty ${name} save is refused`, r.status === 400, r.status)
  }
  const kept = await db.prepare('SELECT contract_url, contract_signed_at FROM room_people WHERE id = ?').bind(pid).first()
  check('the contract link and signed date are still there', kept.contract_url === 'https://example.com/contract.pdf' && !!kept.contract_signed_at, JSON.stringify(kept))
  check('the setting and Paid are still there', (await S.getSetting(db, 'disclaimer')) === 'Keep me' && !!(await S.getPaid(db, await S.getRoom(db, room.id))))
  const clear = await call(`/people/${pid}`, {token: T, method: 'PATCH', body: {contractUrl: null}})
  check('clearing the contract link on purpose still works', clear.status === 200 && !(await db.prepare('SELECT contract_url FROM room_people WHERE id = ?').bind(pid).first()).contract_url)
  /* a new shared link is a new payment */
  await S.putSetting(db, 'pay_url', 'https://pay.example.com/b')
  check('a new shared pay link takes the old Paid off', !(await S.getPaid(db, await S.getRoom(db, room.id))))
  await S.putSetting(db, `paid:${room.id}`, JSON.stringify({at: '2026-01-01T00:00:00Z', url: null}))
  check('a Paid marked before this, on the shared link, stands', !!(await S.getPaid(db, await S.getRoom(db, room.id))))
  await S.putSetting(db, `paid:${room.id}`, '')
  await db.prepare('DELETE FROM room_people WHERE id = ?').bind(pid).run()
  await S.putSetting(db, 'pay_url', '')
  await S.putSetting(db, 'disclaimer', disclaimer)
}
/* Chris opens any room as a client without adding himself: one hidden preview person, a fresh link each time */
{
  const a = await (await call(`/rooms/${room.id}/preview-link`, {token: T, method: 'POST', body: {}})).json()
  const b = await (await call(`/rooms/${room.id}/preview-link`, {token: T, method: 'POST', body: {}})).json()
  check('preview-link gives a personal link', /^https:\/\/rumeaudesign\.co\/for\/halfmoon-coffee\?k=.{20,}$/.test(a.link ?? ''), a.link)
  check('and a different one each time (the old one stops)', a.link !== b.link)
  const bTok = new URL(b.link).searchParams.get('k')
  const aTok = new URL(a.link).searchParams.get('k')
  const {hashToken} = await import('../src/lib/rooms/tokens.ts')
  check('the new link opens the room as the preview person', (await S.getPersonByHash(db, await hashToken(bTok)))?.name === S.PREVIEW_PERSON)
  check('the old link no longer matches anyone', (await S.getPersonByHash(db, await hashToken(aTok))) === undefined || (await S.getPersonByHash(db, await hashToken(aTok))) === null)
  const detail = await (await call(`/rooms/${room.id}`, {token: T})).json()
  check('the preview person is not listed among the room\'s people', !detail.people.some((p) => p.name === S.PREVIEW_PERSON))
  check('and only one exists however often it is asked', (await S.listPeople(db, room.id)).filter((p) => p.name === S.PREVIEW_PERSON).length === 1)
  check('a missing room gives 404', (await call('/rooms/99999/preview-link', {token: T, method: 'POST', body: {}})).status === 404)
}
/* Copy link: a person gets a fresh link and the old one stops */
{
  const {hashToken} = await import('../src/lib/rooms/tokens.ts')
  const added = await (await call(`/rooms/${room.id}/people`, {token: T, method: 'POST', body: {name: 'Jordan'}})).json()
  const oldTok = new URL(added.link).searchParams.get('k')
  const plain = await call(`/people/${added.person.id}/relink`, {token: T, method: 'POST', body: {}})
  check('no secret: plain Copy link is refused rather than silently breaking the old link', plain.status === 409 && (await plain.json()).needsFresh === true)
  const res = await call(`/people/${added.person.id}/relink`, {token: T, method: 'POST', body: {fresh: true}})
  const re = await res.json()
  const newTok = new URL(re.link ?? 'https://x/').searchParams.get('k')
  check('relink gives a new personal link', res.status === 200 && /\/for\/halfmoon-coffee\?k=.{20,}$/.test(re.link ?? '') && newTok !== oldTok, re.link)
  check('relink retires the old link', !(await S.getPersonByHash(db, await hashToken(oldTok))) && (await S.getPersonByHash(db, await hashToken(newTok)))?.id === added.person.id)
  check('relink of a missing person -> 404', (await call('/people/99999/relink', {token: T, method: 'POST', body: {}})).status === 404)
}
/* With ROOMS_LINK_SECRET a person's link never changes unless Chris asks for a new one */
{
  const {hashToken} = await import('../src/lib/rooms/tokens.ts')
  env.ROOMS_LINK_SECRET = 'test-secret-0123456789'
  const tokOf = (l) => new URL(l).searchParams.get('k')
  const first = await (await call(`/rooms/${room.id}/people`, {token: T, method: 'POST', body: {name: 'Stable'}})).json()
  const again = await (await call(`/people/${first.person.id}/relink`, {token: T, method: 'POST', body: {}})).json()
  const third = await (await call(`/people/${first.person.id}/relink`, {token: T, method: 'POST', body: {}})).json()
  check('stable: Copy link returns the same link as when they were added', again.link === first.link && third.link === first.link)
  check('stable: that link opens the room', (await S.getPersonByHash(db, await hashToken(tokOf(first.link))))?.id === first.person.id)
  const fresh = await (await call(`/people/${first.person.id}/relink`, {token: T, method: 'POST', body: {fresh: true}})).json()
  check('stable: asking for a new link gives a different one and retires the old', tokOf(fresh.link) !== tokOf(first.link) && !(await S.getPersonByHash(db, await hashToken(tokOf(first.link)))))
  const after = await (await call(`/people/${first.person.id}/relink`, {token: T, method: 'POST', body: {}})).json()
  check('stable: the new link then stays put too', after.link === fresh.link)
  await call(`/people/${first.person.id}/revoke`, {token: T, method: 'POST', body: {}})
  await call(`/people/${first.person.id}/relink`, {token: T, method: 'POST', body: {}})
  check('stable: Copy link does not un-revoke', (await S.getPersonByHash(db, await hashToken(tokOf(fresh.link))))?.revoked === 1)
  const other = await (await call(`/rooms/${room.id}/people`, {token: T, method: 'POST', body: {name: 'Second'}})).json()
  check('stable: two contacts get different links', tokOf(other.link) !== tokOf(first.link))
  delete env.ROOMS_LINK_SECRET
}
check('bad slug -> 400', (await call('/rooms', {token: T, method: 'POST', body: {slug: 'Bad', company: 'x', templateName: 'Brand identity'}})).status === 400)
const pr = await (await call(`/rooms/${room.id}/people`, {token: T, method: 'POST', body: {name: 'Jordan', email: 'j@x.co'}})).json()
check('add person returns a link with ?k=', /^https:\/\/rumeaudesign\.co\/for\/halfmoon-coffee\?k=[A-Za-z0-9_-]{40,}$/.test(pr.link))
const phases = await S.listPhases(db, room.id)
const fd = new FormData()
fd.set('kind', 'sketch'); fd.set('phaseId', String(phases[0].id)); fd.set('caption', 'Seal')
fd.set('original', new File(['ORIG'], 'seal.png', {type: 'image/png'}))
fd.set('client', new File(['CLIENT'], 'seal.jpg', {type: 'image/jpeg'}))
const up = await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: fd})
const item = await up.json()
check('upload sketch -> item number 1', up.status === 200 && item.number === 1)
const keys = [...bucket.store.keys()]
check('both objects stored under rooms/<id>/o and /c', keys.some((k) => k.startsWith(`rooms/${room.id}/o/`) && k.endsWith('.png')) && keys.some((k) => k.startsWith(`rooms/${room.id}/c/`) && k.endsWith('.jpg')))
check('upload response carries no R2 keys', !JSON.stringify(item).includes('_key'))
const orig = await call(`/items/${item.id}/original`, {token: T})
check('Chris can fetch the original', (await orig.text()) === 'ORIG')
check('the original is served as a download that cannot run', orig.headers.get('content-disposition') === 'attachment' && orig.headers.get('x-content-type-options') === 'nosniff' && (orig.headers.get('content-security-policy') || '').includes('sandbox'))
{
  env.ROOMS_ADMIN_EMAIL = 'someone-else@example.com'
  const locked = await call('/rooms', {token: T})
  env.ROOMS_ADMIN_EMAIL = 'CHRIS@rumeaudesign.co'
  const open = await call('/rooms', {token: T})
  delete env.ROOMS_ADMIN_EMAIL
  check('ROOMS_ADMIN_EMAIL: another Access login is refused, the named one (any case) gets in', locked.status === 403 && open.status === 200)
}
{
  const go = await call('/signed-in?to=http%3A%2F%2Flocalhost%3A3333', {token: T})
  const evil = await call('/signed-in?to=https%3A%2F%2Fevil.example', {token: T})
  const none = await call('/signed-in')
  check('signed-in sends Chris back to the Studio Rooms screen (local Studio too), never to an unknown site', go.status === 302 && go.headers.get('location') === 'http://localhost:3333/rooms' && evil.headers.get('location') === 'https://rumeau-design-co.sanity.studio/rooms')
  check('signed-in needs a login', none.status === 401)
}
const fd2 = new FormData(); fd2.set('kind', 'sketch'); fd2.set('phaseId', String(phases[0].id)); fd2.set('original', new File(['x'], 'x.png'))
check('sketch without client version -> 400', (await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: fd2})).status === 400)
{
  // upload safety: reserved numbers, an upload key, the original later
  const ph = phases[0].id
  const reserve = await call(`/rooms/${room.id}/numbers`, {token: T, method: 'POST', body: {kind: 'sketch', count: 2}})
  const {numbers: nums} = await reserve.json()
  check('reserve numbers gives the count asked for', reserve.status === 200 && nums.length === 2)
  check('a bad reservation is a 400', (await call(`/rooms/${room.id}/numbers`, {token: T, method: 'POST', body: {kind: 'sketch', count: 0}})).status === 400)
  const copy = (n, key, extra = {}) => { const f = new FormData(); f.set('kind', 'sketch'); f.set('phaseId', String(ph)); f.set('uploadKey', key); f.set('number', String(n)); f.set('originalLater', '1'); f.set('client', new File(['C' + key], 'c.jpg', {type: 'image/jpeg'})); for (const [k, v] of Object.entries(extra)) f.set(k, v); return f }
  const before = bucket.store.size
  const a = await (await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: copy(nums[0], 'ka')})).json()
  check('a sketch can go in with only its small copy, numbered as held', a.number === nums[0] && a.originalSaved === false && a.hasOriginal === false && bucket.store.size === before + 1, JSON.stringify(a))
  const sizeAfter = bucket.store.size
  const a2 = await (await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: copy(nums[1], 'ka')})).json()
  check('sending the same key again returns that item and stores nothing', a2.id === a.id && bucket.store.size === sizeAfter)
  const bad = await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: copy(88888, 'kb')})
  check('a number nobody held is a 400 and leaves no file', bad.status === 400 && bucket.store.size === sizeAfter)
  const nofile = new FormData(); nofile.set('kind', 'sketch'); nofile.set('phaseId', String(ph)); nofile.set('client', new File(['x'], 'c.jpg'))
  check('without originalLater a missing original is still a 400', (await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: nofile})).status === 400)
  const put = (id, file) => { const f = new FormData(); if (file) f.set('original', file); return call(`/items/${id}/original`, {token: T, method: 'POST', form: f}) }
  check('attach with no file is a 400', (await put(a.id, null)).status === 400)
  check('the original can follow', (await put(a.id, new File(['ORIG1'], 'o.png', {type: 'image/png'}))).status === 200)
  const listed = (await (await call(`/rooms/${room.id}`, {token: T})).json()).items.find((i) => i.id === a.id)
  check('and the item then reads original saved', listed.originalSaved === true && listed.hasOriginal === true)
  check('Chris can download it', (await (await call(`/items/${a.id}/original`, {token: T})).text()) === 'ORIG1')
  const objs = bucket.store.size
  await put(a.id, new File(['ORIG2'], 'o.png', {type: 'image/png'}))
  check('a second original replaces the first, which is deleted', (await (await call(`/items/${a.id}/original`, {token: T})).text()) === 'ORIG2' && bucket.store.size === objs)
  await call(`/items/${a.id}`, {token: T, method: 'DELETE'})
  check('a deleted item takes no original', (await put(a.id, new File(['x'], 'o.png'))).status === 404)
  const lf = new FormData(); lf.set('kind', 'loom'); lf.set('phaseId', String(ph)); lf.set('url', 'https://www.loom.com/share/abc')
  const lm = await (await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: lf})).json()
  check('a loom takes no original', (await put(lm.id, new File(['x'], 'o.png'))).status === 400)
}
const note = await (await call(`/rooms/${room.id}/notes`, {token: T, method: 'POST', body: {kind: 'decision', source: 'text', body: 'Direction B'}})).json()
check('log a decision from text', note.kind === 'decision' && note.source === 'text')
await call(`/rooms/${room.id}/phases/${phases[1].id}/current`, {token: T, method: 'POST'})
{
  // cadence: set it, and the room list says when the next update is due
  const cad = await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {cadence_days: 7}})
  const bad = await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {cadence_days: 0}})
  const row = (await (await call('/rooms', {token: T})).json()).find((r) => r.id === room.id)
  check('cadence saves through PATCH and a bad one is a 400', cad.status === 200 && bad.status === 400)
  check('the room list carries dueDays and dueAt for a room with a cadence', Number.isInteger(row.dueDays) && /^\d{4}-\d{2}-\d{2}$/.test(row.dueAt), JSON.stringify([row.dueDays, row.dueAt]))
  await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {cadence_days: null}})
  const none = (await (await call('/rooms', {token: T})).json()).find((r) => r.id === room.id)
  check('and neither when there is none', none.dueDays == null && none.dueAt == null)
}
const list = await (await call('/rooms', {token: T})).json()
check('GET /rooms includes round count', list[0].rounds === 2)
const cors = await call('/rooms', {token: T, origin: 'https://rumeau-design-co.sanity.studio'})
check('CORS for the Studio origin, with credentials', cors.headers.get('access-control-allow-origin') === 'https://rumeau-design-co.sanity.studio' && cors.headers.get('access-control-allow-credentials') === 'true')
const evilOrigin = await call('/rooms', {token: T, origin: 'https://evil.example'})
check('no CORS for other origins', !evilOrigin.headers.get('access-control-allow-origin'))
const pre = await call('/rooms', {method: 'OPTIONS', origin: 'https://rumeau-design-co.sanity.studio'})
check('preflight answered without a JWT', pre.status === 204)
check('admin responses never set a cookie', !cors.headers.get('set-cookie') && !created.headers.get('set-cookie'))
const patched = await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {scope_revisions: 'Two rounds of refinement'}})
check('PATCH room scope', patched.status === 200 && (await S.getRoom(db, room.id)).scope_revisions === 'Two rounds of refinement')
check('PATCH unknown field -> 400', (await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {next_number: 1}})).status === 400)
check('revoke person', (await call(`/people/${pr.person.id}/revoke`, {token: T, method: 'POST'})).status === 200 && (await S.listPeople(db, room.id)).find((x) => x.id === pr.person.id).revoked === 1)
check('templates list', (await (await call('/templates', {token: T})).json()).some((t) => t.name === 'Video'))
check('settings disclaimer', (await (await call('/settings/disclaimer', {token: T})).json()).value.startsWith('Work in progress.'))
const r2 = await S.createRoom(db, {slug: 'csrf-co', company: 'C', templateName: 'Brand identity', status: 'active'}, new Date().toISOString())
const {person: victim} = await S.addPerson(db, r2.id, {name: 'V'}, new Date().toISOString())
check('POST with no Origin -> 403', (await call(`/people/${victim.id}/revoke`, {token: T, method: 'POST', origin: null})).status === 403)
check('POST from a foreign Origin -> 403', (await call(`/people/${victim.id}/revoke`, {token: T, method: 'POST', origin: 'https://evil.example'})).status === 403)
check('refused POSTs changed nothing', (await S.listPeople(db, r2.id))[0].revoked === 0)
check('revoke of a missing person -> 404', (await call('/people/99999/revoke', {token: T, method: 'POST'})).status === 404)
check('unknown route -> 404', (await call('/nope', {token: T})).status === 404)

// ---- Room decks ----
const cu = await call(`/rooms/${room.id}/updates`, {token: T, method: 'POST', body: {phaseId: phases[1].id, dateLabel: 'Dec 4'}})
const upd = await cu.json()
check('create an update', cu.status === 200 && upd.number === 2 && upd.status === 'draft')
check('create update with a foreign phase -> 400', (await call(`/rooms/${room.id}/updates`, {token: T, method: 'POST', body: {phaseId: 99999}})).status === 400)
const ed = await call(`/updates/${upd.id}`, {token: T, method: 'PATCH', body: {words: 'Here are my first sketches.', next: 'Pick up to 3.'}})
check('edit an update', ed.status === 200 && (await S.getUpdate(db, upd.id)).words === 'Here are my first sketches.')
check('PATCH update with bad layout -> 400', (await call(`/updates/${upd.id}`, {token: T, method: 'PATCH', body: {layout_json: '{"seed":-1}'}})).status === 400)
check('PATCH a missing update -> 404', (await call('/updates/99999', {token: T, method: 'PATCH', body: {words: 'x'}})).status === 404)
check('publish', (await call(`/updates/${upd.id}/publish`, {token: T, method: 'POST'})).status === 200 && (await S.getUpdate(db, upd.id)).status === 'published')
await call(`/rooms/${room.id}/updates`, {token: T, method: 'POST', body: {phaseId: phases[1].id}})
const all = await (await call(`/rooms/${room.id}/updates`, {token: T})).json()
check('list updates incl. drafts', all.map((u) => `${u.number}${u.status[0]}`).join() === '1d,2p,3d')
const fd3 = new FormData()
fd3.set('kind', 'sketch'); fd3.set('phaseId', String(phases[1].id)); fd3.set('updateId', String(upd.id)); fd3.set('width', '1600'); fd3.set('height', '1200')
fd3.set('original', new File(['O'], 'a.png', {type: 'image/png'})); fd3.set('client', new File(['C'], 'a.jpg', {type: 'image/jpeg'}))
const it3 = await (await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: fd3})).json()
check('upload into an update with its size', it3.update_id === upd.id && it3.width === 1600 && it3.height === 1200)
const qn = await (await call(`/rooms/${room.id}/notes`, {token: T, method: 'POST', body: {kind: 'decision', source: 'call', body: 'Should the half-moon be its own badge?', isQuestion: true, updateId: upd.id}})).json()
check('add a question to an update', qn.is_question === 1 && qn.update_id === upd.id)
check('attach a note to an update', (await call(`/notes/${note.id}/update`, {token: T, method: 'POST', body: {updateId: upd.id}})).status === 200 && (await S.listNotes(db, room.id)).find((n) => n.id === note.id).update_id === upd.id)
check('attach an item to an update', (await call(`/items/${item.id}/update`, {token: T, method: 'POST', body: {updateId: upd.id}})).status === 200 && (await S.getItem(db, item.id)).update_id === upd.id)
check('room labels via PATCH', (await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {labels_json: '{"next":"Up next"}'}})).status === 200 && (await S.getRoom(db, room.id)).labels_json === '{"next":"Up next"}')
check('room PATCH bad labels -> 400', (await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {labels_json: '{"bogus":"x"}'}})).status === 400)
check('update routes need the Studio origin', (await call(`/updates/${upd.id}/publish`, {token: T, method: 'POST', origin: 'https://evil.example'})).status === 403)
// ---- Stage 3: the composer's routes ----
const draft = all.find((u) => u.status === 'draft')
await call(`/updates/${draft.id}`, {token: T, method: 'PATCH', body: {words: 'Draft words'}})
const dq = await (await call(`/rooms/${room.id}/notes`, {token: T, method: 'POST', body: {kind: 'decision', source: 'call', body: 'Draft question', isQuestion: true, updateId: draft.id}})).json()
const pv = await call(`/rooms/${room.id}/preview?update=${draft.id}`, {token: T})
const view = await pv.json()
check('preview answers 200', pv.status === 200)
check('preview shows the draft update', view.updates?.some((u) => u.number === draft.number && u.words.join(' ').includes('Draft words')))
check('preview carries the draft question', JSON.stringify(view).includes('Draft question'))
check('preview has no emails', !JSON.stringify(view).includes('@'))
check('preview of a missing update -> 404', (await call(`/rooms/${room.id}/preview?update=99999`, {token: T})).status === 404)
check('preview of another room’s update -> 404', (await call(`/rooms/${r2.id}/preview?update=${draft.id}`, {token: T})).status === 404)
check('a new pitch room is refused (pitch is retired)', (await call('/rooms', {token: T, method: 'POST', body: {slug: 'pitchy', company: 'P', templateName: 'Brand identity', status: 'pitch'}})).status === 400)
const af = await call(`/rooms/${room.id}/files/${item.number}`, {token: T})
check('admin file route serves the client version', af.status === 200 && (await af.text()) === 'CLIENT' && af.headers.get('x-content-type-options') === 'nosniff')
check('admin file route: unknown number -> 404', (await call(`/rooms/${room.id}/files/999`, {token: T})).status === 404)
check('admin file route is never cached', af.headers.get('cache-control') === 'private, no-store')
check('admin arena route: unknown block -> 404', (await call(`/rooms/${room.id}/arena/999`, {token: T})).status === 404)
const {person: answerer} = await S.addPerson(db, room.id, {name: 'A'}, new Date().toISOString())
const aq = await (await call(`/rooms/${room.id}/notes`, {token: T, method: 'POST', body: {kind: 'decision', source: 'call', body: 'Answered one', isQuestion: true, updateId: draft.id}})).json()
await S.answerQuestion(db, aq.id, answerer.id, 'yes', new Date().toISOString())
check('question on a draft can be removed', (await call(`/notes/${dq.id}`, {token: T, method: 'DELETE'})).status === 200 && !(await S.listNotes(db, room.id)).some((n) => n.id === dq.id))
check('answered question cannot be removed', (await call(`/notes/${aq.id}`, {token: T, method: 'DELETE'})).status === 400)
check('question on a published update cannot be removed', (await call(`/notes/${qn.id}`, {token: T, method: 'DELETE'})).status === 400)
check('a note that is not a question cannot be removed', (await call(`/notes/${note.id}`, {token: T, method: 'DELETE'})).status === 400)
check('DELETE needs the Studio origin', (await call(`/notes/${aq.id}`, {token: T, method: 'DELETE', origin: 'https://evil.example'})).status === 403)
// ---- 3a: running order, setups, suggestions, phases ----
const bu = await (await call(`/rooms/${room.id}/updates`, {token: T, method: 'POST', body: {phaseId: phases[1].id, blocks: [{id: 'a', type: 'cover'}, {id: 'b', type: 'next'}]}})).json()
check('create an update from a setup', JSON.parse(bu.blocks_json).map((b) => b.type).join() === 'cover,next')
check('create an update from a bad setup -> 400', (await call(`/rooms/${room.id}/updates`, {token: T, method: 'POST', body: {phaseId: phases[1].id, blocks: [{id: 'a', type: 'bogus'}]}})).status === 400)
check('PATCH update blocks_json', (await call(`/updates/${bu.id}`, {token: T, method: 'PATCH', body: {blocks_json: '[{"id":"a","type":"cover"}]'}})).status === 200)
check('PATCH update bad blocks_json -> 400', (await call(`/updates/${bu.id}`, {token: T, method: 'PATCH', body: {blocks_json: '{}'}})).status === 400)
check('PATCH room order_json', (await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {order_json: '[{"id":"a","type":"cover"}]'}})).status === 200)
check('PATCH room bad order_json -> 400', (await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {order_json: '[{"id":"a","type":"zzz"}]'}})).status === 400)
check('PUT template setups', (await call('/templates/Brand%20identity/setups', {token: T, method: 'PUT', body: {setups: [{id: 's1', name: 'Quick round', blocks: [{id: 'a', type: 'cover'}]}]}})).status === 200)
check('GET template setups', (await (await call('/templates/Brand%20identity/setups', {token: T})).json())[0].name === 'Quick round')
check('PUT bad setups -> 400', (await call('/templates/Brand%20identity/setups', {token: T, method: 'PUT', body: {setups: [{id: 's1', name: '', blocks: []}]}})).status === 400)
check('PUT template suggestions', (await call('/templates/Brand%20identity/suggestions', {token: T, method: 'PUT', body: {suggestions: {yes: ['Yep']}}})).status === 200)
check('PUT unknown template -> 400', (await call('/templates/Nope/setups', {token: T, method: 'PUT', body: {setups: []}})).status === 400)
check('PUT template order', (await call('/templates/Brand%20identity/order', {token: T, method: 'PUT', body: {order_json: '[{"id":"a","type":"cover"}]'}})).status === 200)
const extra = await (await call(`/rooms/${room.id}/phases`, {token: T, method: 'POST', body: {name: 'Spare step'}})).json()
check('DELETE an unused phase', (await call(`/phases/${extra.id}`, {token: T, method: 'DELETE'})).status === 200)
check('DELETE a phase an update uses -> 400', (await call(`/phases/${phases[1].id}`, {token: T, method: 'DELETE'})).status === 400)
check('phase and template routes need the Studio origin', (await call(`/phases/${phases[0].id}`, {token: T, method: 'DELETE', origin: 'https://evil.example'})).status === 403)
// ---- one update screen (plan 2026-12-09, Task 3) ----
{
  const made = await (await call('/rooms', {token: T, method: 'POST', body: {slug: 'one-screen', company: 'One Screen', templateName: 'Brand identity'}})).json()
  const ups = await (await call(`/rooms/${made.id}/updates`, {token: T})).json()
  check('a new room comes with Update 1 drafted', made.status === 'active' && ups.length === 1 && ups[0].id === made.firstUpdateId && ups[0].status === 'draft')
  const ph = await S.listPhases(db, made.id)
  const items = []
  for (let k = 0; k < 2; k++) items.push(await S.addItem(db, made.id, {phaseId: ph[0].id, kind: 'sketch', originalKey: 'o', clientKey: 'c', updateId: made.firstUpdateId}, new Date().toISOString()))
  const r = await call(`/updates/${made.firstUpdateId}/items/order`, {token: T, method: 'POST', body: {itemIds: [items[1].id, items[0].id]}})
  check('POST /updates/:id/items/order reorders', r.status === 200 && (await S.getItem(db, items[1].id)).number === items[0].number)
  const q = await S.addNote(db, made.id, {kind: 'decision', source: 'page', body: 'Q?', isQuestion: true, updateId: made.firstUpdateId}, new Date().toISOString())
  const a = await call(`/notes/${q.id}/answer`, {token: T, method: 'POST', body: {answer: 'no'}})
  check('POST /notes/:id/answer logs the answer', a.status === 200 && (await S.listNotes(db, made.id)).find((n) => n.id === q.id).answer === 'no')
  check('pitch status -> 400', (await call(`/rooms/${made.id}/status`, {token: T, method: 'POST', body: {status: 'pitch'}})).status === 400)
}
{
  // the preview shows progress as it will be once the draft is sent
  const pr = await (await call('/rooms', {token: T, method: 'POST', body: {slug: 'preview-progress', company: 'PP', templateName: 'Brand identity'}})).json()
  const pp = await S.listPhases(db, pr.id)
  await S.editUpdate(db, pr.firstUpdateId, {phase_id: pp[2].id})
  const v = await (await call(`/rooms/${pr.id}/preview?update=${pr.firstUpdateId}`, {token: T})).json()
  check('preview shows progress as it will be once sent', v.phases.slice(0, 4).map((p) => p.status[0]).join('') === 'ddcu', JSON.stringify(v.phases))
}
{
  // scope, stage weeks and links (2026-12-09)
  const ph2 = await S.listPhases(db, room.id)
  const pr2 = await (await call(`/rooms/${room.id}/people`, {token: T, method: 'POST', body: {name: 'Signer'}})).json()
  const bad = await call(`/people/${pr2.person.id}`, {token: T, method: 'PATCH', body: {contractUrl: 'javascript:x'}})
  check('a javascript: contract link -> 400', bad.status === 400)
  const okc = await call(`/people/${pr2.person.id}`, {token: T, method: 'PATCH', body: {contractUrl: 'https://sign.example.com/a'}})
  check('contract link saves for that person', okc.status === 200 && (await S.listPeople(db, room.id)).find((x) => x.id === pr2.person.id).contract_url === 'https://sign.example.com/a')
  const sg = (signed, id = pr2.person.id) => call(`/people/${id}/signed`, {token: T, method: 'POST', body: {signed}})
  const personRow = async () => (await S.listPeople(db, room.id)).find((x) => x.id === pr2.person.id)
  check('Mark signed stamps the date for that person', (await sg(true)).status === 200 && !!(await personRow()).contract_signed_at)
  check('Undo clears it', (await sg(false)).status === 200 && (await personRow()).contract_signed_at == null)
  const nolink = await call(`/rooms/${room.id}/people`, {token: T, method: 'POST', body: {name: 'NoLink'}})
  const nl = await nolink.json()
  const refused = await sg(true, nl.person.id)
  check('Mark signed with no link is a 400 with its reason', refused.status === 400 && /contract link/.test((await refused.json()).error))
  check('Mark signed for a missing person is a 400', (await sg(true, 99999)).status === 400)
  const pp = await call(`/phases/${ph2[0].id}`, {token: T, method: 'PATCH', body: {plan: {fromWeek: 1, toWeek: 2, note: 'Kick off'}}})
  check('a stage plan saves through PATCH /phases/:id', pp.status === 200 && (await S.listPhases(db, room.id))[0].plan_to_week === 2)
  const ap = await call(`/rooms/${room.id}/scope-apply`, {token: T, method: 'POST', body: {revisions: 'Two rounds', stages: [{name: 'Brand new stage', fromWeek: 3, toWeek: 3}]}})
  const apj = await ap.json()
  check('scope-apply returns the stages with their weeks', ap.status === 200 && apj.phases.some((x) => x.name === 'Brand new stage' && x.plan_from_week === 3))
  check('room PATCH takes a start date and pay link', (await call(`/rooms/${room.id}`, {token: T, method: 'PATCH', body: {project_start: '2026-03-02', pay_url: 'https://pay.example.com/x'}})).status === 200)
}
{
  // review fix: PATCH /phases/:id needs a name or a plan, and a bad plan changes nothing
  const ph3 = (await S.listPhases(db, room.id))[0]
  check('PATCH /phases/:id with nothing in it -> 400', (await call(`/phases/${ph3.id}`, {token: T, method: 'PATCH', body: {}})).status === 400)
  const r3 = await call(`/phases/${ph3.id}`, {token: T, method: 'PATCH', body: {name: 'Renamed in vain', plan: {fromWeek: 5, toWeek: 2}}})
  check('a good name with a bad plan -> 400 and no rename', r3.status === 400 && (await S.listPhases(db, room.id))[0].name === ph3.name)
}
{
  // no R2 bucket bound to the site: a plain message naming the setting, not "reading 'put'" (Chris, 2026-12-09)
  const keep = env.ROOMS_BUCKET
  env.ROOMS_BUCKET = undefined
  const ph4 = (await S.listPhases(db, room.id))[0]
  const fd = new FormData(); fd.set('kind', 'sketch'); fd.set('phaseId', String(ph4.id)); fd.set('original', new File(['x'], 'x.png')); fd.set('client', new File(['x'], 'x.png'))
  const r4 = await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: fd})
  const j4 = await r4.json().catch(() => ({}))
  env.ROOMS_BUCKET = keep
  check('an upload with no storage bound says so by name', r4.status >= 400 && /ROOMS_BUCKET/.test(j4.error || '') && !/undefined/.test(j4.error || ''), JSON.stringify(j4))
}
{
  // Storage: files of removed items can be cleared out of R2; pictures no update uses can be removed, never one that is picked
  const ph5 = (await S.listPhases(db, room.id))[0]
  const up5 = async (name, kind = 'image') => {
    const f = new FormData(); f.set('kind', kind); f.set('phaseId', String(ph5.id)); f.set('original', new File(['ORIGINAL-' + name], name + '.png', {type: 'image/png'})); f.set('client', new File(['C-' + name], name + '.jpg', {type: 'image/jpeg'}))
    return (await (await call(`/rooms/${room.id}/items`, {token: T, method: 'POST', form: f})).json())
  }
  const used = await up5('used'), gone = await up5('gone'), idle = await up5('idle')
  const upd5 = await S.createUpdate(db, room.id, {phaseId: ph5.id}, '2026-12-09T10:00:00Z')
  await call(`/updates/${upd5.id}`, {token: T, method: 'PATCH', body: {board_json: JSON.stringify([{i: used.number}])}})
  await call(`/items/${gone.id}`, {token: T, method: 'DELETE'})
  const rep = await (await call('/storage', {token: T})).json()
  check('the storage report counts removed items and their bytes, and pictures nothing uses', rep.removed.count >= 1 && rep.removed.bytes >= ('ORIGINAL-gone'.length + 'C-gone'.length) && rep.unusedPictures.count >= 1, JSON.stringify(rep))
  const before = bucket.store.size
  const clr = await (await call('/storage/clear-removed', {token: T, method: 'POST', body: {}})).json()
  const goneRow = await S.getItem(db, gone.id)
  check('clearing removed files deletes them from R2 and keeps the row (its number stays retired)', clr.cleared >= 1 && bucket.store.size === before - 2 * clr.cleared && goneRow.deleted === 1 && goneRow.original_key === null && goneRow.client_key === null)
  check('a picture an update uses is untouched by the clear-out', (await S.getItem(db, used.id)).original_key !== null)
  const unused = await (await call('/storage/remove-unused-pictures', {token: T, method: 'POST', body: {}})).json()
  check('removing unused pictures takes the idle one and never the picked one', unused.removed >= 1 && (await S.getItem(db, idle.id)).deleted === 1 && (await S.getItem(db, used.id)).deleted === 0)
  check('storage routes need a login', (await call('/storage')).status === 401)
}
done()
