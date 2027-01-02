/*
  THE DEMO'S BACKEND, IN THE PAGE.

  The real Functions code (src/lib/rooms: clientRoutes, adminRoutes, store,
  arena, notify) runs here unchanged, over SQLite-in-WebAssembly with the
  real db/rooms.sql and an in-memory bucket. window.fetch is wrapped so the
  real room page and the real Studio tool talk to it as if it were
  Cloudflare. The outside world is faked too: Are.na answers with a sample
  board, Resend's emails become on-screen notices, Sanity answers pitch
  references with sample projects.

  Only differences from production: no Cloudflare Access (adminAuth is
  stubbed by the build), and everything resets on reload.
*/
import initSqlJs from 'sql.js'
import {handleClient} from '../../src/lib/rooms/clientRoutes'
import {handleAdmin} from '../../src/lib/rooms/adminRoutes'
import {makeClientVersion} from '../../studio/lib/roomsWatermark'
import ROOMS_SQL from '../../db/rooms.sql'
import {d1, memBucket} from './d1'
import {blankFile, moodBlob, sketchFile, textFile} from './art'

declare const __SQL_WASM_B64__: string

export const SITE = 'https://rumeaudesign.co'
const ADMIN = `${SITE}/api/rooms-admin`
const STUDIO_ORIGIN = 'https://rumeau-design-co.sanity.studio'

export type Viewer = {slug: string; person: string}
export const tokens: Record<string, Record<string, string>> = {}
let viewer: Viewer = {slug: 'halfmoon-coffee', person: 'Jordan'}
export const setViewer = (v: Viewer) => (viewer = v)

let onEmail: (subject: string) => void = () => {}
export const setOnEmail = (f: (s: string) => void) => (onEmail = f)
let seeding = true

export const PROJECTS = [
  {_id: 'p-adelante', title: 'Adelante Barbell Club', slug: 'adelante-barbell-club', year: '2024', seed: 2},
  {_id: 'p-chateau', title: 'Chateau Seven', slug: 'chateau-seven', year: '2023', seed: 7},
  {_id: 'p-dumpstat', title: 'DumpStat, a D&D Podcast', slug: 'dumpstat', year: '2024', seed: 12},
  {_id: 'p-hugamug', title: 'Hug a Mug Coffeehouse & Ceramics Studio', slug: 'hug-a-mug', year: '2022', seed: 17},
  {_id: 'p-twopointoh', title: 'Two Point Oh', slug: 'two-point-oh', year: '2025', seed: 21},
]

const realFetch = window.fetch.bind(window)
const moodCache = new Map<number, Blob>()

/* What the real code reaches outside Cloudflare, faked. */
async function outside(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input instanceof Request ? input.url : input)
  const u = new URL(url)
  if (u.hostname === 'api.are.na') {
    const m = u.pathname.match(/^\/v2\/channels\/([^/]+)(\/contents)?$/)
    if (!m) return new Response('{}', {status: 404})
    if (!m[2]) return Response.json({title: 'Halfmoon moodboard', status: 'private'})
    const page = Number(u.searchParams.get('page') || 1)
    const per = Number(u.searchParams.get('per') || 100)
    // "big-moodboard" is a 300-image channel, the size Chris keeps; every other channel has 16
    const n = m[1] === 'big-moodboard' ? 300 : 16
    const contents = Array.from({length: n}, (_, i) => ({
      id: (n === 300 ? 20000 : 9000) + i, class: 'Image', title: null, connected_at: new Date(Date.UTC(2026, 9, 1, 0, i)).toISOString(),
      image: {display: {url: `https://demo.invalid/mood/${(i % 16) + 1}.jpg`}}, source: null,
    })).slice((page - 1) * per, page * per)
    return Response.json({contents})
  }
  if (u.hostname === 'demo.invalid') {
    const n = Number(u.pathname.match(/(\d+)/)?.[1] || 1)
    if (!moodCache.has(n)) moodCache.set(n, await moodBlob(n))
    return new Response(moodCache.get(n), {headers: {'Content-Type': 'image/jpeg'}})
  }
  if (u.hostname === 'api.resend.com') {
    try {
      const body = JSON.parse(String(init?.body || '{}'))
      if (!seeding && body.subject) onEmail(body.subject)
    } catch {}
    return Response.json({id: 'demo'})
  }
  return new Response('Not available in the demo', {status: 502})
}

/* A Request-like object that may carry Cookie and Origin (a real Request drops them). */
function requestLike(url: string, init: RequestInit = {}, extra: Record<string, string> = {}) {
  const real = new Request(url, init)
  const headers = new Headers(init.headers as HeadersInit)
  for (const [k, v] of Object.entries(extra)) headers.set(k, v)
  return {
    url: real.url, method: real.method, headers,
    json: () => real.json(), text: () => real.text(), arrayBuffer: () => real.arrayBuffer(),
    // Hand an upload over as it is: Safari's own re-parse of multipart drops files whose names have dashes or accents.
    formData: () => (init.body instanceof FormData ? Promise.resolve(init.body) : real.formData()),
  } as unknown as Request
}

let deps: any

/* Everything the page fetches goes through here. */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const raw = String(input instanceof Request ? input.url : input)
  const url = new URL(raw, SITE)
  const now = new Date().toISOString()
  if (url.href.startsWith(ADMIN)) {
    return handleAdmin(requestLike(url.href, init, {origin: STUDIO_ORIGIN}), {...deps, now})
  }
  if (url.origin === SITE && url.pathname.startsWith('/for/')) {
    const slug = url.pathname.split('/')[2]
    const token = slug === viewer.slug ? tokens[slug]?.[viewer.person] : undefined
    return handleClient(requestLike(url.href, init, token ? {cookie: `room_${slug}=${token}`} : {}), {...deps, now})
  }
  if (url.hostname.endsWith('.sanity.io') && url.hostname !== 'cdn.sanity.io') {
    const ids: string[] = JSON.parse(url.searchParams.get('$ids') || '[]')
    const result = ids.map((id) => PROJECTS.find((p) => p._id === id)).filter(Boolean).map((p) => ({...p, img: `demo:mood:${p!.seed}`}))
    return Response.json({result})
  }
  return realFetch(input as any, init)
}

export async function moodUrl(seed: number) {
  if (!moodCache.has(seed)) moodCache.set(seed, await moodBlob(seed, 960, 720))
  return URL.createObjectURL(moodCache.get(seed)!)
}

/* ---------- start-up: the database, then three sample rooms through the real admin routes ---------- */

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** A room comes with Update 1 drafted (spec 2026-12-09): the seed's first update fills that one in, later ones are new. */
const firstUsed = new Set<number>()
async function seedUpdate(room: {id: number; firstUpdateId?: number}, body: {phaseId: number; dateLabel?: string}) {
  if (room.firstUpdateId && !firstUsed.has(room.id)) {
    firstUsed.add(room.id)
    await admin(`/updates/${room.firstUpdateId}`, {method: 'PATCH', json: {phase_id: body.phaseId, ...(body.dateLabel ? {date_label: body.dateLabel} : {})}})
    return admin(`/rooms/${room.id}/updates`).then((us: any[]) => us.find((u) => u.id === room.firstUpdateId))
  }
  return admin(`/rooms/${room.id}/updates`, {method: 'POST', json: body})
}

async function admin(path: string, init: RequestInit & {json?: unknown} = {}) {
  const {json, ...rest} = init
  const r = await demoFetch(ADMIN + path, {...rest, ...(json !== undefined ? {body: JSON.stringify(json), headers: {'Content-Type': 'application/json'}} : {})})
  const out = await r.json()
  if (!r.ok) throw new Error(`${path}: ${out.error}`)
  return out
}
async function upload(roomId: number, phaseId: number, kind: string, file?: File, extra: Record<string, string> = {}) {
  const form = new FormData()
  form.set('phaseId', String(phaseId))
  form.set('kind', kind)
  for (const [k, v] of Object.entries(extra)) form.set(k, v)
  if (file) {
    form.set('original', file)
    if (kind === 'sketch' || kind === 'image') {
      const c = await makeClientVersion(file)
      form.set('client', c.file)
      form.set('width', String(c.width))
      form.set('height', String(c.height))
    }
  }
  return admin(`/rooms/${roomId}/items`, {method: 'POST', body: form})
}
async function asClient(slug: string, person: string, route: string, body: unknown) {
  const prev = viewer
  viewer = {slug, person}
  const r = await demoFetch(`${SITE}/for/${slug}/${route}`, {method: 'POST', body: JSON.stringify(body), headers: {'Content-Type': 'application/json'}})
  viewer = prev
  return r.json()
}
const tokenOf = (link: string) => new URL(link).searchParams.get('k')!

export async function start(progress: (t: string) => void) {
  const SQL = await initSqlJs({wasmBinary: b64(__SQL_WASM_B64__) as any})
  const db = new SQL.Database()
  db.exec('PRAGMA foreign_keys = ON;')
  db.exec(ROOMS_SQL)
  deps = {
    db: d1(db), bucket: memBucket(), fetch: outside,
    env: {RESEND_API_KEY: 'demo', CONTACT_NOTIFY_EMAIL: 'chris@example.com', CONTACT_FROM_EMAIL: 'rooms@example.com', ARENA_TOKEN: 'demo', ACCESS_AUD: 'demo', ACCESS_TEAM_DOMAIN: 'demo'},
    waitUntil: (p: Promise<unknown>) => void p.catch(() => {}),
  }
  window.fetch = demoFetch as typeof fetch

  // 0. Sample Co: every phase done and filled with placeholders, to click through everything.
  progress('Making the sample room…')
  const sc = await admin('/rooms', {method: 'POST', json: {company: 'Sample Co', slug: 'sample-co', templateName: 'Brand identity', status: 'active'}})
  await admin(`/rooms/${sc.id}`, {method: 'PATCH', json: {
    intro: 'Placeholder note from Chris. Every phase in this room has something in it, so you can click through all of it.',
    scope_deliverables: 'Placeholder: primary mark, secondary lockup, badge; AI, SVG, PDF, PNG.',
    scope_revisions: 'Placeholder: two rounds of refinement.',
    scope_process_line: 'Placeholder: sketches and rounds stay the designer’s; finals are handed off.',
    arena_channel: 'https://www.are.na/rumeau/sample-moodboard',
    review_url: 'https://www.google.com/search?q=rumeau+design+co',
    ask_visible: 1,
  }})
  tokens['sample-co'] = {}
  for (const name of ['Casey', 'Morgan']) tokens['sample-co'][name] = tokenOf((await admin(`/rooms/${sc.id}/people`, {method: 'POST', json: {name}})).link)
  const sp = (await admin(`/rooms/${sc.id}`)).phases as {id: number; name: string}[]
  const plan = [
    {imgs: 2, loom: false, text: 'Placeholder: words from the discovery call.'},
    {imgs: 8, loom: true, text: 'Placeholder: what this round of rough sketches explores.'},
    {imgs: 3, loom: true, text: 'Placeholder: three directions picked from the sketches.'},
    {imgs: 4, loom: false, text: 'Placeholder: the chosen direction, first pass.'},
    {imgs: 2, loom: true, text: 'Placeholder: refinement notes.'},
    {imgs: 2, loom: false, text: 'Placeholder: vector build.'},
    {imgs: 0, loom: true, text: 'Placeholder: handoff walkthrough. Final files are below.'},
  ]
  let k = 0
  for (const [i, ph] of sp.entries()) {
    const pl = plan[i] || {imgs: 2, loom: false, text: 'Placeholder text.'}
    if (i > 0) await admin(`/rooms/${sc.id}/phases/${ph.id}/current`, {method: 'POST', json: {}})
    if (pl.loom) await upload(sc.id, ph.id, 'loom', undefined, {url: 'https://www.loom.com/share/0123456789abcdef0123456789abcdef', caption: `${ph.name} walkthrough`})
    await upload(sc.id, ph.id, 'text', undefined, {caption: pl.text})
    for (let j = 0; j < pl.imgs; j++) { k++; progress(`Placeholder ${k}…`); await upload(sc.id, ph.id, 'sketch', await blankFile(k, `${ph.name} ${j + 1}`)) }
  }
  const lastPh = sp[sp.length - 1]
  for (const f of ['Sample Co primary mark.svg', 'Sample Co lockup.svg', 'Sample Co badge.svg'])
    await upload(sc.id, lastPh.id, 'file', await textFile(f, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#eee"/><text x="100" y="105" font-family="Arial" font-size="14" text-anchor="middle">${f}</text></svg>`))
  await admin(`/rooms/${sc.id}/arena/refresh`, {method: 'POST', json: {}})
  const sfull = await admin(`/rooms/${sc.id}`)
  await admin(`/rooms/${sc.id}/arena/anchors`, {method: 'POST', json: {blockIds: sfull.board.filter((b: any) => [2, 5, 9].includes(b.number)).map((b: any) => b.block_id)}})
  // Room decks: one published update, the rough sketches, so the deck has something to draw.
  const su = await seedUpdate(sc, {phaseId: sp[1].id, dateLabel: 'Placeholder date'})
  for (const it of sfull.items.filter((i: any) => i.phase_id === sp[1].id && i.kind === 'sketch')) await admin(`/items/${it.id}/update`, {method: 'POST', json: {updateId: su.id}})
  await admin(`/updates/${su.id}`, {method: 'PATCH', json: {words: 'Placeholder: what this round of rough sketches explores.', next: 'Placeholder: what happens next.'}})
  await admin(`/updates/${su.id}/publish`, {method: 'POST', json: {}})
  const sd1 = await admin(`/rooms/${sc.id}/notes`, {method: 'POST', json: {kind: 'decision', source: 'call', body: 'Placeholder decision, already confirmed.', phaseId: sp[0].id}})
  await asClient('sample-co', 'Casey', 'confirm', {noteId: sd1.id})
  await admin(`/rooms/${sc.id}/notes`, {method: 'POST', json: {kind: 'decision', source: 'text', body: 'Placeholder decision waiting for a yes (try Confirm).', phaseId: sp[2].id}})
  const scr = await admin(`/rooms/${sc.id}/notes`, {method: 'POST', json: {kind: 'note', source: 'email', body: 'Placeholder change request: an extra deliverable.', phaseId: sp[3].id}})
  await demoFetch(`${ADMIN}/notes/${scr.id}/scope`, {method: 'POST', body: JSON.stringify({scopeNote: 'Outside scope: placeholder, +$300'}), headers: {'Content-Type': 'application/json'}})
  await asClient('sample-co', 'Morgan', 'notes', {body: 'Placeholder client note pointing at #4 and #12 (tap the numbers).', itemNumbers: [4, 12]})
  for (const n of [4, 12]) await asClient('sample-co', 'Casey', 'picks', {number: n})

  // 1. Halfmoon Coffee: a live job in round two, told as two updates in plain words (room decks).
  progress('Making Halfmoon Coffee…')
  const hm = await admin('/rooms', {method: 'POST', json: {company: 'Halfmoon Coffee', slug: 'halfmoon-coffee', templateName: 'Brand identity', status: 'active'}})
  await admin(`/rooms/${hm.id}`, {method: 'PATCH', json: {
    intro: 'Here are my first sketches. Tap the ones you like and press Pick, or just text me the numbers.',
    scope_deliverables: 'Primary mark, secondary lockup, badge; positive and negative; two-colour and one-colour; AI, SVG, PDF, PNG, JPG.',
    scope_revisions: 'Two rounds of refinement on one chosen direction.',
    scope_process_line: 'Sketches, rounds and moodboards are internal process work and remain the designer’s property. Final deliverables are the files handed off at the end.',
    arena_channel: 'https://www.are.na/rumeau/halfmoon-moodboard',
    review_url: 'https://www.google.com/search?q=rumeau+design+co',
  }})
  tokens['halfmoon-coffee'] = {}
  for (const name of ['Jordan', 'Sam']) tokens['halfmoon-coffee'][name] = tokenOf((await admin(`/rooms/${hm.id}/people`, {method: 'POST', json: {name}})).link)
  let full = await admin(`/rooms/${hm.id}`)
  // Real weeks (2026-12-09): week 1 began 12 days ago; the first stages carry planned weeks; Jordan has his own contract link.
  await admin(`/rooms/${hm.id}`, {method: 'PATCH', json: {project_start: new Date(Date.now() - 12 * 86400000).toISOString().slice(0, 10), pay_url: 'https://example.com/pay-halfmoon'}})
  const weeks: [number, number, string][] = [[1, 1, 'Discovery call and moodboard'], [2, 2, 'Rough sketches, rolling revisions'], [3, 3, 'Choosing a direction'], [4, 5, 'First designs']]
  for (const [i, [a, b, note]] of weeks.entries()) await admin(`/phases/${full.phases[i].id}`, {method: 'PATCH', json: {plan: {fromWeek: a, toWeek: b, note}}})
  const jordan = full.people.find((x: any) => x.name === 'Jordan')
  await admin(`/people/${jordan.id}`, {method: 'PATCH', json: {contractUrl: 'https://example.com/sign-jordan'}})
  full = await admin(`/rooms/${hm.id}`)
  const [p1, p2] = full.phases
  const note = (json: unknown) => admin(`/rooms/${hm.id}/notes`, {method: 'POST', json})
  const post = (path: string, json: unknown) => admin(path, {method: 'POST', json})

  // Update 1: the moodboard. Its set is the Are.na board.
  progress('Reading the sample Are.na board…')
  await admin(`/rooms/${hm.id}/arena/refresh`, {method: 'POST', json: {}})
  full = await admin(`/rooms/${hm.id}`)
  await admin(`/rooms/${hm.id}/arena/anchors`, {method: 'POST', json: {blockIds: full.board.filter((b: any) => [3, 7, 12].includes(b.number)).map((b: any) => b.block_id)}})
  const u1 = await seedUpdate(hm, {phaseId: p1.id, dateLabel: 'Nov 18'})
  await admin(`/updates/${u1.id}`, {method: 'PATCH', json: {
    set_source: 'board',
    words: 'On our call you said: honest, warm, like an old 1950s coffee counter. Not cute.\n\nThese are pictures I collected to match that. Tap the ones that feel like you.',
    next: 'First sketches arrive Dec 4.',
  }})
  const firstDecision = await note({kind: 'decision', source: 'call', body: 'Go with the old coffee-tin look (M3, M7, M12). No mascot.', phaseId: p1.id, updateId: u1.id})
  await post(`/updates/${u1.id}/publish`, {})
  await asClient('halfmoon-coffee', 'Jordan', 'confirm', {noteId: firstDecision.id})

  // Update 2: the first sketches.
  await post(`/rooms/${hm.id}/phases/${p2.id}/current`, {})
  const u2 = await seedUpdate(hm, {phaseId: p2.id, dateLabel: 'Dec 4'})
  for (let i = 1; i <= 20; i++) { progress(`Watermarking sketch ${i}…`); await upload(hm.id, p2.id, 'sketch', await sketchFile(i), {updateId: String(u2.id)}) }
  const loom = await upload(hm.id, p2.id, 'loom', undefined, {url: 'https://www.loom.com/share/0123456789abcdef0123456789abcdef', caption: 'A 6-minute video of me walking you through them', updateId: String(u2.id)})
  const agreed = await note({kind: 'decision', source: 'text', body: 'The name will be hand-drawn. A simpler font is used only when it is very small.', phaseId: p2.id, updateId: u2.id})
  await note({kind: 'decision', source: 'call', body: 'Should the half-moon be its own separate badge, apart from the name?', phaseId: p2.id, updateId: u2.id, isQuestion: true})
  const cr = await note({kind: 'note', source: 'text', body: 'Can we add a holiday version for the cups?', phaseId: p2.id})
  await post(`/notes/${cr.id}/scope`, {scopeNote: 'My answer: yes, as an extra. It costs $450 and adds 4 days.'})
  await post(`/notes/${cr.id}/update`, {updateId: u2.id})
  await admin(`/updates/${u2.id}`, {method: 'PATCH', json: {
    words: 'Here are my first sketches. They build on the coffee tins you liked (M3, M7, M12).\n\nTap the ones you like and press Pick, or just text me the numbers. Nothing is final yet.',
    next: 'Pick up to 3 sketches you like by Friday. The week after, I will develop 3 of them further.',
    loom_item_id: loom.id,
  }})
  await post(`/updates/${u2.id}/publish`, {})
  await asClient('halfmoon-coffee', 'Sam', 'confirm', {noteId: agreed.id})
  const quote = await asClient('halfmoon-coffee', 'Jordan', 'notes', {body: 'Really into #9 and #14. Could #20 work as a cup sleeve?', itemNumbers: [9, 14, 20]})
  await admin(`/updates/${u2.id}`, {method: 'PATCH', json: {quote_note_id: quote.id}})
  for (const n of [9, 14]) await asClient('halfmoon-coffee', 'Jordan', 'picks', {number: n})
  await asClient('halfmoon-coffee', 'Sam', 'picks', {number: 14})

  // 2. Northline Supply: before anything is signed, a hook update: a Loom and a mood board.
  progress('Making Northline Supply…')
  const nl = await admin('/rooms', {method: 'POST', json: {company: 'Northline Supply', slug: 'northline-supply', templateName: 'Brand identity'}})
  tokens['northline-supply'] = {Alex: tokenOf((await admin(`/rooms/${nl.id}/people`, {method: 'POST', json: {name: 'Alex'}})).link)}
  const nph = (await admin(`/rooms/${nl.id}`)).phases
  const moods = []
  for (let i = 0; i < 5; i++) moods.push(await upload(nl.id, nph[0].id, 'image', await sketchFile(80 + i)))
  const nloom = await upload(nl.id, nph[0].id, 'loom', undefined, {url: 'https://www.loom.com/share/0123456789abcdef0123', caption: 'Three minutes on where I would start', updateId: String(nl.firstUpdateId)})
  await admin(`/updates/${nl.firstUpdateId}`, {method: 'PATCH', json: {
    loom_item_id: nloom.id,
    words: 'Thanks for the call. Here is where my head is at: hand-drawn marks for brands that sell on a counter and on a shirt.',
    board_json: JSON.stringify(moods.map((m: any, i: number) => ({i: m.number, ...(i === 0 ? {big: true} : {})}))),
  }})
  await admin(`/updates/${nl.firstUpdateId}/publish`, {method: 'POST', json: {}})

  // 3. Gristmill Bakery: finished and closed, files handed off, ask showing.
  progress('Making Gristmill Bakery…')
  const gm = await admin('/rooms', {method: 'POST', json: {company: 'Gristmill Bakery', slug: 'gristmill-bakery', templateName: 'Brand identity', status: 'active'}})
  await admin(`/rooms/${gm.id}`, {method: 'PATCH', json: {review_url: 'https://www.google.com/search?q=rumeau+design+co', ask_visible: 1, scope_deliverables: 'Primary mark and badge, positive and negative, AI, SVG, PDF, PNG.'}})
  tokens['gristmill-bakery'] = {Robin: tokenOf((await admin(`/rooms/${gm.id}/people`, {method: 'POST', json: {name: 'Robin'}})).link)}
  const gfull = await admin(`/rooms/${gm.id}`)
  const gp = gfull.phases
  for (let i = 0; i < 4; i++) await upload(gm.id, gp[1].id, 'sketch', await sketchFile(60 + i))
  const svg = (label: string, fill: string, bg = 'none') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="${bg}"/><circle cx="100" cy="100" r="80" fill="none" stroke="${fill}" stroke-width="8"/><text x="100" y="112" font-family="Arial" font-weight="700" font-size="30" text-anchor="middle" fill="${fill}">${label}</text></svg>`
  const last = gp[gp.length - 1]
  await upload(gm.id, last.id, 'file', await textFile('Gristmill primary mark — positive.svg', svg('GRISTMILL', '#1a1a1a')))
  await upload(gm.id, last.id, 'file', await textFile('Gristmill primary mark — negative.svg', svg('GRISTMILL', '#ffffff', '#1a1a1a')))
  await upload(gm.id, last.id, 'file', await textFile('Gristmill badge — one colour.svg', svg('EST. 1998', '#7a2e1f')))
  for (const ph of gp.slice(1)) await admin(`/rooms/${gm.id}/phases/${ph.id}/current`, {method: 'POST', json: {}})
  await admin(`/rooms/${gm.id}/notes`, {method: 'POST', json: {kind: 'decision', source: 'email', body: 'Final: badge in oxblood, mark in black.'}})
  // Room decks: two published updates (sketches, then the handoff) for the closed room to keep.
  const gu = await seedUpdate(gm, {phaseId: gp[1].id, dateLabel: 'Oct 2'})
  for (const it of (await admin(`/rooms/${gm.id}`)).items.filter((i: any) => i.kind === 'sketch')) await post(`/items/${it.id}/update`, {updateId: gu.id})
  await admin(`/updates/${gu.id}`, {method: 'PATCH', json: {words: 'Four rough sketches to start.', next: 'You pick one. I refine it.'}})
  await post(`/updates/${gu.id}/publish`, {})
  const gd = await seedUpdate(gm, {phaseId: last.id, dateLabel: 'Nov 20'})
  await admin(`/updates/${gd.id}`, {method: 'PATCH', json: {words: 'That’s a wrap. Your final files are here.'}})
  await post(`/updates/${gd.id}/publish`, {})
  await admin(`/rooms/${gm.id}/status`, {method: 'POST', json: {status: 'closed'}})

  seeding = false
}
