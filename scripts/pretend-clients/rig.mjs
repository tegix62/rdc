/*
  PRETEND CLIENTS: lets agents use the real client Room, and the real Rooms tool, the way a person does: by looking at
  pictures of the screen and tapping. See README.md. Nothing reaches the internet: every request is answered in here, the
  browser's proxy is a dead address, and emails are only kept in memory.

    PRETEND_SRC=<checkout to test, built>  PRETEND_OUT=<folder for pictures and logs>  node scripts/pretend-clients/rig.mjs
*/
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {fileURLToPath, pathToFileURL} from 'node:url'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {fakeD1, memBucket} from '../lib/fake-d1.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SRC = path.resolve(process.env.PRETEND_SRC || path.join(HERE, '../..'))
const OUT = path.resolve(process.env.PRETEND_OUT || path.join(SRC, 'dist-demo/pretend-clients'))
const CTL = Number(process.env.PRETEND_PORT || 4500)
const DIST = path.join(SRC, 'dist')
const SITE = 'https://rumeaudesign.co'
const {chromium} = createRequire(import.meta.url)('playwright')
if (!fs.existsSync(path.join(DIST, 'room-shell/index.html'))) throw new Error(`Build the site first: no room-shell in ${DIST}`)
fs.mkdirSync(path.join(OUT, 'private'), {recursive: true})

/* The people: which made-up room each one is in, and what they hold. Company names are invented. */
const PEOPLE = {
  1: {scene: 'pitch', company: 'Juniper Dental', device: 'phone', name: 'Alex'},
  2: {scene: 'pitch', company: 'Lantern Books', device: 'laptop', name: 'Alex'},
  3: {scene: 'contract', company: 'Tidewater Boats', device: 'large', name: 'Pat'},
  4: {scene: 'contract', company: 'Copperline Cycles', device: 'phone', name: 'Pat'},
  5: {scene: 'files', company: 'Gristmill Bakery', device: 'laptop', name: 'Robin'},
  6: {scene: 'files', company: 'Fernwood Florist', device: 'phone', name: 'Robin'},
  7: {scene: 'sketches', company: 'Halfmoon Coffee', device: 'large', name: 'Jordan'},
  8: {scene: 'sketches', company: 'Bluebird Coffee', device: 'small', name: 'Jordan'},
  9: {scene: 'studio', device: 'desk', name: 'Chris'},
  // One whole project in one Room, made from nothing by the person playing Chris. Run each pair in its own rig: PRETEND_PEOPLE=11,12
  11: {scene: 'story', device: 'phone', name: 'Sam', with: 12},
  12: {scene: 'studio', device: 'desk', name: 'Chris', with: 11},
  13: {scene: 'story', device: 'laptop', name: 'Morgan', with: 14},
  14: {scene: 'studio', device: 'phone', name: 'Chris', with: 13},
}
const DEVICE = {
  phone: {viewport: {width: 390, height: 664}, isMobile: true, hasTouch: true},
  small: {viewport: {width: 360, height: 640}, isMobile: true, hasTouch: true},
  laptop: {viewport: {width: 1280, height: 720}},
  desk: {viewport: {width: 1280, height: 800}},
  large: {viewport: {width: 853, height: 480}, deviceScaleFactor: 1.5}, // a laptop with the browser at 150%
}

/* ---------- the real Functions code, from the checkout under test ---------- */
const need = (s) => pathToFileURL(s).href
await build({entryPoints: [path.join(SRC, 'studio/lib/roomsWatermark.ts')], outfile: path.join(OUT, 'private/wm.js'), bundle: true, format: 'iife', globalName: 'WM', logLevel: 'error'})
await build({
  stdin: {contents: `export * from './src/lib/rooms/clientRoutes.ts'; export * from './src/lib/rooms/adminRoutes.ts'`, resolveDir: SRC},
  outfile: path.join(OUT, 'private/routes.mjs'), bundle: true, format: 'esm', platform: 'neutral', logLevel: 'error',
  plugins: [{name: 'no-access', setup(b) { b.onResolve({filter: /adminAuth(\.ts)?$/}, () => ({path: path.join(SRC, 'demo/rooms/adminAuthStub.ts')})) }}],
})
const {handleClient, handleAdmin} = await import(need(path.join(OUT, 'private/routes.mjs')))
const db = fakeD1(fs.readFileSync(path.join(SRC, 'db/rooms.sql'), 'utf8'))
const bucket = memBucket()
const mail = []
const texts = []
const deps = (days = 0) => ({
  db, bucket,
  fetch: async (u, i) => {
    if (!String(u).includes('resend')) return new Response('no', {status: 502})
    const b = JSON.parse(i?.body || '{}')
    mail.push({to: String(b.to), subject: b.subject, text: b.text || b.html || ''})
    return Response.json({id: 'x'})
  },
  env: {RESEND_API_KEY: 'x', CONTACT_NOTIFY_EMAIL: 'chris@example.com', CONTACT_FROM_EMAIL: 'rooms@example.com', ACCESS_AUD: 'x', ACCESS_TEAM_DOMAIN: 'x', ROOMS_LINK_SECRET: 'made-up-secret-for-the-pretend-rooms'},
  now: new Date(Date.now() + days * 864e5).toISOString(),
  waitUntil: (p) => void p.catch(() => {}),
  shell: async () => fs.readFileSync(path.join(DIST, 'room-shell/index.html'), 'utf8'),
})
async function admin(p, method = 'GET', json, form) {
  const r = await handleAdmin(new Request(`${SITE}/api/rooms-admin${p}`, {method, headers: {origin: SITE, ...(json ? {'content-type': 'application/json'} : {})}, body: form || (json ? JSON.stringify(json) : undefined)}), deps())
  const o = await r.json()
  if (!r.ok) throw new Error(p + JSON.stringify(o))
  return o
}

/* ---------- pictures ---------- */
const browser = await chromium.launch({proxy: {server: 'http://127.0.0.1:9'}}) // a dead address: anything not answered below fails
const artPage = await browser.newPage()
fs.copyFileSync(path.join(HERE, 'art.html'), path.join(OUT, 'private/art.html'))
await artPage.goto(need(path.join(OUT, 'private/art.html')))
const sketches = (name) => artPage.evaluate(async (n) => { const o = []; for (let i = 1; i <= 20; i++) o.push(await make(idea(i, n), 's' + i, true)); return o }, name)
const moods = await artPage.evaluate(async () => { const o = []; for (let i = 1; i <= 6; i++) o.push(await make(mood(i), 'm' + i, false)); return o })

/* What Chris has on his own computer or phone, for the story: choose pictures | sketches | files */
const SHELF = {pictures: [], sketches: [], files: []}
async function stock(word) {
  const dir = path.join(OUT, 'private/shelf')
  fs.mkdirSync(dir, {recursive: true})
  const put = (kind, name, body) => { const f = path.join(dir, name); fs.writeFileSync(f, body); SHELF[kind].push(f) }
  moods.slice(0, 5).forEach((m, i) => put('pictures', `mood ${i + 1}.jpg`, Buffer.from(m.client, 'base64')))
  const drawn = await artPage.evaluate(async (n) => { const o = []; for (let i = 1; i <= 12; i++) o.push(await make(idea(i, n), 's' + i, false)); return o }, word)
  drawn.forEach((m, i) => put('sketches', `sketch ${String(i + 1).padStart(2, '0')}.jpg`, Buffer.from(m.client, 'base64')))
  for (const n of ['logo.svg', 'logo.pdf', 'logo.png', 'logo reversed.svg']) put('files', `${word.toLowerCase()} ${n}`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><text x="20" y="120" font-size="60">${word}</text></svg>`)
}

/* ---------- the rooms, made through the real admin routes. Welcome words never say what to press. ---------- */
const P = {}
async function makeRoom(p) {
  const slug = p.company.toLowerCase().replace(/\W+/g, '-')
  const rm = await admin('/rooms', 'POST', {company: p.company, slug, templateName: p.scene === 'pitch' ? 'Pitch' : 'Brand identity', status: 'active'})
  const person = await admin(`/rooms/${rm.id}/people`, 'POST', {name: p.name, email: `${p.name.toLowerCase()}@${slug}.example.com`})
  Object.assign(p, {slug, room: rm.id, link: person.link})
  const full = await admin(`/rooms/${rm.id}`)
  const ph = full.phases
  const up = async (kind, phaseId, file, extra = {}) => {
    const f = new FormData()
    f.set('phaseId', String(phaseId)); f.set('kind', kind)
    for (const [k, v] of Object.entries(extra)) f.set(k, String(v))
    if (file instanceof File) f.set('original', file)
    else if (file) {
      const b = Buffer.from(file.client, 'base64')
      f.set('original', new File([b], 'o.jpg', {type: 'image/jpeg'})); f.set('client', new File([b], 'c.jpg', {type: 'image/jpeg'}))
      f.set('width', String(file.w)); f.set('height', String(file.h))
    }
    return admin(`/rooms/${rm.id}/items`, 'POST', null, f)
  }
  const scope = {
    scope_deliverables: 'Primary mark, secondary lockup, badge; positive and negative; AI, SVG, PDF, PNG, JPG.',
    scope_revisions: 'Two rounds of refinement on one chosen direction.',
    scope_process_line: 'Sketches, rounds and moodboards are internal process work and remain the designer’s property. Final deliverables are the files handed off at the end.',
  }
  const board = async (phaseId) => { const ms = []; for (const m of moods) ms.push(await up('image', phaseId, m)); return JSON.stringify(ms.map((m, i) => ({i: m.number, ...(i ? {} : {big: true})}))) }
  const send = async (id, patch) => { await admin(`/updates/${id}`, 'PATCH', patch); await admin(`/updates/${id}/publish`, 'POST', {}) }
  if (p.scene === 'pitch')
    await send(rm.firstUpdateId, {date_label: 'Dec 22', words: 'Thanks for the call on Tuesday. This is how I would start: warm, plain, made by hand, nothing that looks like everyone else on your street.', next: 'If this feels right, the next step is a short contract.', board_json: await board(ph[0].id)})
  if (p.scene === 'contract') {
    await admin(`/rooms/${rm.id}`, 'PATCH', {...scope, pay_url: 'https://pay.example.com/deposit'})
    await admin(`/people/${full.people[0].id}`, 'PATCH', {contractUrl: 'https://sign.example.com/agreement'})
    await send(rm.firstUpdateId, {phase_id: ph[0].id, date_label: 'Dec 22', words: 'Glad we are doing this. Your contract and the deposit are in this room. Once both are done I start on the sketches.', next: 'First sketches arrive two weeks after you sign.', board_json: await board(ph[0].id)})
  }
  if (p.scene === 'sketches') {
    await admin(`/rooms/${rm.id}`, 'PATCH', scope)
    await admin(`/rooms/${rm.id}/phases/${ph[1].id}/current`, 'POST', {})
    for (const s of await sketches(p.company.split(' ')[0].toUpperCase())) await up('sketch', ph[1].id, s, {updateId: rm.firstUpdateId})
    await admin(`/rooms/${rm.id}/notes`, 'POST', {kind: 'decision', source: 'call', body: 'Should the symbol also work on its own, without the name?', phaseId: ph[1].id, updateId: rm.firstUpdateId, isQuestion: true})
    await send(rm.firstUpdateId, {phase_id: ph[1].id, date_label: 'Dec 22', words: 'Here are the first sketches. They are rough on purpose and nothing is final. I would like to know what you think.', next: 'Next week I take up to three of these further.'})
  }
  if (p.scene === 'files') {
    await admin(`/rooms/${rm.id}`, 'PATCH', {...scope, review_url: 'https://review.example.com/rumeau', ask_visible: 1})
    const last = ph[ph.length - 1]
    for (const x of ph.slice(1)) await admin(`/rooms/${rm.id}/phases/${x.id}/current`, 'POST', {})
    const word = p.company.split(' ')[0]
    const svg = (ink, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect width="400" height="200" fill="${bg}"/><text x="200" y="120" font-family="Georgia" font-size="60" text-anchor="middle" fill="${ink}">${word}</text></svg>`
    for (const [n, type, ink, bg] of [['primary mark, positive.svg', 'image/svg+xml', '#1a1a1a', 'none'], ['primary mark, negative.svg', 'image/svg+xml', '#fff', '#1a1a1a'], ['primary mark, positive.pdf', 'application/pdf', '#1a1a1a', '#fff'], ['primary mark, positive.png', 'image/png', '#1a1a1a', '#fff'], ['badge, one colour.svg', 'image/svg+xml', '#7a2e1f', 'none'], ['badge, one colour.ai', 'application/postscript', '#7a2e1f', 'none']])
      await up('file', last.id, new File([svg(ink, bg)], `${word} ${n}`, {type}), {updateId: rm.firstUpdateId})
    await send(rm.firstUpdateId, {phase_id: last.id, date_label: 'Dec 22', words: 'That is a wrap. Your finished logo files are here. It was good working with you.'})
    await admin(`/rooms/${rm.id}/status`, 'POST', {status: 'closed'})
  }
}

/* ---------- the outside world, answered in here ---------- */
const TYPES = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon'}
const plain = (h, words) => ({contentType: 'text/html', body: `<meta name="viewport" content="width=device-width"><title>${h}</title><body style="font:18px/1.5 sans-serif;padding:32px;max-width:34em">${words}`})
async function answer(p, q) {
  const u = new URL(q.url())
  const h = u.hostname
  if (u.pathname === '/done') { mail.push({to: 'chris@example.com', subject: h.startsWith('sign') ? `Signing service: ${p.name} signed the agreement` : `Bank: $1,500 received from ${p.name}`, text: ''}); return {body: 'ok'} }
  if (h === 'sign.example.com') return plain(h, `<h1>Agreement</h1><p>Design services agreement between Rumeau Design Co and ${p.company || 'you'}.</p><p>One logo, as described in our emails. Two rounds of changes. $3,000 in all: $1,500 now, the rest at the end. About eight weeks.</p><button style="font:inherit;padding:12px 20px" onclick="fetch('/done');document.body.innerHTML='<h1>You have signed</h1><p>Everyone gets a copy by email. You can close this page.</p>'">Click to sign</button>`)
  if (h === 'pay.example.com') return plain(h, `<h1>Deposit</h1><p>Rumeau Design Co. $1,500.</p><button style="font:inherit;padding:12px 20px" onclick="fetch('/done');document.body.innerHTML='<h1>Payment received</h1><p>Thank you. You can close this page.</p>'">Pay now</button>`)
  if (h === 'review.example.com') return plain(h, '<h1>Leave a review</h1><p>A review page for Rumeau Design Co would open here. (Stand-in. Go back.)</p>')
  if (h !== 'rumeaudesign.co') return h.endsWith('sanity.io') ? {json: {result: []}} : {status: 404, body: ''}
  const api = u.pathname.startsWith('/api/rooms-admin')
  if (u.pathname.startsWith('/for/') || (api && p.scene === 'studio')) {
    const hd = new Headers()
    const ck = (await p.ctx.cookies(SITE + u.pathname)).map((c) => `${c.name}=${c.value}`).join('; ')
    if (ck) hd.set('cookie', ck)
    const ct = (await q.allHeaders())['content-type']
    if (ct) hd.set('content-type', ct)
    if (api) hd.set('origin', SITE)
    const req = new Request(u.href, {method: q.method(), headers: hd, body: q.postDataBuffer() || undefined})
    const r = await (api ? handleAdmin : handleClient)(req, deps(p.shift))
    if (q.method() !== 'GET') p.log.push({sent: u.pathname, body: api ? undefined : q.postData(), status: r.status})
    const sc = r.headers.get('set-cookie')
    if (sc) {
      const m = sc.match(/^([^=]+)=([^;]*)/)
      await p.ctx.addCookies([{name: m[1], value: m[2], domain: h, path: sc.match(/Path=([^;]+)/i)[1], secure: true, httpOnly: true, expires: Date.now() / 1000 + (Number((sc.match(/Max-Age=(\d+)/i) || [])[1]) || 3600)}])
    }
    const o = {}
    r.headers.forEach((v, k) => { if (k !== 'set-cookie') o[k] = v })
    // a redirect answered here would send the next request past this function
    if (r.status === 302) return {contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(o.location)})</script>`}
    return {status: r.status, headers: o, body: Buffer.from(await r.arrayBuffer())}
  }
  let f = path.join(u.pathname.startsWith('/rooms-admin') ? path.join(SRC, 'public') : DIST, path.normalize(decodeURIComponent(u.pathname)))
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f += '/index.html'
  if (!fs.existsSync(f)) return {status: 404, body: 'Not found'}
  return {contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f)}
}

/* ---------- what a person can do ---------- */
async function context(p, device) {
  p.dev = DEVICE[device]
  // PRETEND_SHARP=2 for pictures a person will look at; agents tap by the picture's own pixels either way
  if (process.env.PRETEND_SHARP) p.dev = {...p.dev, deviceScaleFactor: Number(process.env.PRETEND_SHARP) * (p.dev.deviceScaleFactor || 1)}
  p.scale = p.dev.deviceScaleFactor || 1
  p.ctx = await browser.newContext({...p.dev, ignoreHTTPSErrors: true, serviceWorkers: 'block', acceptDownloads: true})
  p.page = null
  await p.ctx.route('**/*', async (r) => { try { await r.fulfill(await answer(p, r.request())) } catch (e) { p.log.push({error: String(e).slice(0, 200)}); await r.abort().catch(() => {}) } })
  await p.ctx.exposeBinding('__copied', (_, t) => { p.clip = String(t) })
  await p.ctx.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', {value: {writeText: async (t) => { window.__copied(t) }, write: async (items) => { for (const i of items) if (i.types.includes('text/plain')) window.__copied(await (await i.getType('text/plain')).text()) }}}) })
  p.ctx.on('page', (x) => {
    if (p.page && !p.page.isClosed()) (p.older ??= []).push(p.page)
    p.page = x
    x.on('pageerror', (e) => p.log.push({error: e.message}))
    x.on('download', async (d) => {
      // an answer given in here loses its file name on the way to the browser; the site sends one, so ask for it by address
      const u = new URL(d.url())
      const r = await handleClient(new Request(u.href, {headers: {cookie: (await p.ctx.cookies(u.href)).map((c) => `${c.name}=${c.value}`).join('; ')}}), deps(p.shift))
      p.news = `Your browser says: downloaded "${r.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] || d.suggestedFilename()}".\n`
    })
    x.on('filechooser', (c) => { p.chooser = c; p.news = 'A window for choosing files opened. Use: choose pictures, choose sketches or choose files.\n' })
    x.on('dialog', (d) => { p.news = `A box popped up saying: "${d.message()}". You pressed OK.\n`; d.accept().catch(() => {}) })
  })
}
async function shot(p, extra = '') {
  await p.page.waitForTimeout(500)
  const f = path.join(p.dir, `step${String(++p.step).padStart(3, '0')}.png`)
  await p.page.screenshot({path: f})
  const news = p.news || ''
  p.news = ''
  return `${extra}${news}Address bar: ${p.page.url().replace('https://', '').replace(/\?k=.*/, '')}\nPicture of the screen now: ${f}`
}
async function go(p, url, extra) {
  for (const x of p.ctx.pages()) await x.close()
  p.older = []
  p.page = null
  await p.ctx.newPage()
  await p.page.goto(url, {waitUntil: 'load'})
  await p.page.waitForTimeout(1500)
  return shot(p, extra)
}
const HOME = (p) => (p.scene === 'studio' ? `${SITE}/rooms-admin/` : `${SITE}/for/${p.slug}`)
const TEXT = {
  pitch: 'Hi Alex, good to talk on Tuesday. I put a few thoughts together for you',
  contract: 'Hi Pat, everything we need to get started is here',
  files: 'Hi Robin, your logo is done',
  sketches: 'Hi Jordan, the first sketches are ready',
}
async function act(p, [c, ...a]) {
  const rec = {t: Date.now(), c, a}
  p.log.push(rec)
  if (c === 'text') {
    texts.push({from: p.name + (p.company ? `, ${p.company}` : ''), to: p.with || 9, words: a.join(' '), link: p.scene === 'studio' && /https?:/.test(p.clip || '') ? p.clip : ''})
    const l = texts[texts.length - 1].link
    if (p.scene === 'studio') p.clip = ''
    return `Text sent.${p.scene === 'studio' ? (l ? ' The link you had copied went with it.' : ' No link went with it: nothing was copied.') : ''}`
  }
  if (c === 'inbox' && (p.with || p.scene === 'studio')) {
    const t = texts.filter((x) => x.to === Number(p.n)).map((x) => `Text from ${x.from}: "${x.words}"${x.link ? ` ${x.link.replace(/\?k=.*/, '...')}` : ''}`)
    const m = mail.filter((x) => x.to.includes('chris@') === (p.scene === 'studio')).map((x) => `Email: ${x.subject}\n   ${x.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400)}`)
    return [...t, ...m].join('\n') || 'Nothing new.'
  }
  if (c === 'open' && p.scene === 'story') {
    const l = texts.filter((x) => x.to === Number(p.n) && x.link).pop()?.link.match(/https:\/\/\S+/)?.[0] || mail.filter((x) => !x.to.includes('chris@')).pop()?.text.match(/https:\/\/rumeaudesign\.co\/for\/[^\s"<]+/)?.[0]
    if (!l) return 'Nobody has sent you a link.'
    p.slug = new URL(l).pathname.split('/')[2]
    return go(p, l)
  }
  if (c === 'inbox') {
    const mine = mail.filter((m) => (p.scene === 'studio' ? m.to.includes('chris@') : m.to.includes(`@${p.slug}.`)))
    const emails = mine.map((m) => `Email: ${m.subject}${p.scene === 'studio' ? `\n   ${m.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 400)}` : ''}`).join('\n') || 'No emails.'
    return p.scene === 'studio' ? emails : `Text from Chris (Rumeau Design Co): "${TEXT[p.scene]}: rumeaudesign.co/for/${p.slug}..."\n${emails}`
  }
  if (c === 'open') return go(p, p.link || HOME(p))
  if (c === 'openemail') {
    const m = mail.filter((x) => p.slug && x.to.includes(`@${p.slug}.`)).pop()
    const l = m?.text.match(/https:\/\/rumeaudesign\.co\/for\/[^\s"<]+/)
    return l ? go(p, l[0]) : 'There is no email with a link.'
  }
  if (c === 'leave') { for (const x of p.ctx.pages()) await x.close(); p.page = null; return 'You closed the page and went off to do other things.' }
  if (c === 'return') { p.shift += Number(a[0] || 3); return go(p, HOME(p), 'Later, you open the page again from your browser.\n') }
  if (c === 'otherdevice') { p.shift += 2; await p.ctx.close(); await context(p, 'laptop'); return go(p, HOME(p), 'Two days later, on another computer, you type in the address.\n') }
  const pg = p.page
  if (!pg) return 'The page is not open. Use open.'
  if (c === 'look') return shot(p)
  if (c === 'tap') {
    const x = Number(a[0]) / p.scale, y = Number(a[1]) / p.scale
    if (!(x >= 0 && y >= 0)) return 'Use: tap X Y'
    // kept for whoever checks the run, never told to the person: what was under the finger
    rec.hit = await pg.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); const b = e?.closest('button,a,input,textarea,select,label'); const q = b || e; return q ? `${b ? 'CONTROL ' : ''}${q.tagName} ${JSON.stringify({...q.dataset})} ${(q.textContent || q.getAttribute('aria-label') || '').slice(0, 60)}` : null }, [x, y]).catch(() => null)
    rec.step = p.step
    if (p.dev.hasTouch) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y)
    await pg.waitForTimeout(600)
    const list = p.page === pg ? await pg.evaluate(() => { const e = document.activeElement; return e?.tagName === 'SELECT' ? [...e.options].map((o) => o.text.trim()) : null }).catch(() => null) : null
    return shot(p, p.page !== pg ? 'A new tab opened.\n' : list ? `A list opened with: ${list.join(' | ')}\nUse pick and the exact words, or go on.\n` : '')
  }
  if (c === 'choose') {
    if (!p.chooser) return 'No window for choosing files is open.'
    const f = SHELF[a[0]]
    if (!f) return 'You have: pictures, sketches, files.'
    const ch = p.chooser; p.chooser = null
    await ch.setFiles(ch.isMultiple() ? f : f.slice(0, 1))
    await pg.waitForTimeout(6000)
    return shot(p)
  }
  if (c === 'pick') { // a closed list on the page cannot be photographed open, so its choices are read out instead
    const ok = await pg.evaluate((w) => { const e = document.activeElement; const o = e?.tagName === 'SELECT' && [...e.options].find((x) => x.text.trim().toLowerCase() === w.toLowerCase()); return o ? o.value : null }, a.join(' '))
    if (ok === null) return 'Tap a list first, then: pick and the exact words of one choice.'
    await pg.locator('select:focus').selectOption(ok)
    return shot(p)
  }
  if (c === 'clear') { await pg.keyboard.press('Control+A'); await pg.keyboard.press('Backspace'); return shot(p) }
  if (c === 'type') { await pg.keyboard.type(a.join(' '), {delay: 8}); return shot(p) }
  if (c === 'key') { await pg.keyboard.press(a[0]); return shot(p) }
  if (c === 'scroll') {
    const {width, height} = p.dev.viewport
    const d = (a[1] === 'little' ? 0.3 : a[1] === 'far' ? 3 : 0.8) * height * (a[0] === 'up' ? -1 : 1)
    // "scroll down at X Y" scrolls the part of the screen under that spot
    const i = a.indexOf('at')
    await pg.mouse.move(...(i > 0 ? [a[i + 1] / p.scale, a[i + 2] / p.scale] : [width / 2, height / 2]))
    for (let k = 0; k < 4; k++) { await pg.mouse.wheel(0, d / 4); await pg.waitForTimeout(80) }
    return shot(p)
  }
  if (c === 'closetab') { if (!p.older?.length) return 'This is the only tab. To close it, use leave.'; await pg.close(); p.page = p.older.pop(); return shot(p, 'You closed that tab.\n') }
  if (c === 'back') { const was = pg.url(); await pg.goBack({timeout: 5000}).catch(() => {}); await pg.waitForTimeout(700); return shot(p, pg.url() === was ? 'Back did nothing: there is no earlier page in this tab.\n' : '') }
  return 'Use one of: inbox, open, look, tap X Y, type WORDS, key Enter, scroll down|up [little|far], back, closetab, leave, return.'
}

const only = (process.env.PRETEND_PEOPLE || Object.keys(PEOPLE).join()).split(',')
for (const n of only) {
  const p = (P[n] = {n, step: 0, shift: 0, log: [], ...PEOPLE[n], dir: path.join(OUT, `p${n}`)})
  fs.mkdirSync(p.dir, {recursive: true})
  if (p.scene === 'story') await stock(process.env.PRETEND_WORD || 'MARIGOLD')
  else if (p.scene !== 'studio') await makeRoom(p)
  await context(p, p.device)
}
mail.length = 0
await artPage.close()

http.createServer(async (q, s) => {
  let b = ''
  for await (const c of q) b += c
  try {
    const {n, args} = JSON.parse(b)
    const p = P[n]
    if (!p) return s.end('No such person.')
    // for whoever checks the run: what the person did, and what reached Chris
    if (args[0] === '__state') return s.end(JSON.stringify({log: p.log, mail: mail.filter((m) => !p.company || m.subject.includes(p.company)), notes: p.room ? db.raw.prepare('SELECT * FROM room_notes WHERE room_id = ? AND author_person_id IS NOT NULL').all(p.room) : []}, null, 1))
    if (args[0] === '__eval') return s.end(JSON.stringify(await p.page.evaluate(args[1])) ?? '')
    if (args[0] === '__days') { for (const x of Object.values(P)) x.shift += Number(args[1]); return s.end('ok') }
    if (args[0] === '__all') return s.end(JSON.stringify({texts, mail, notes: db.raw.prepare('SELECT * FROM room_notes').all()}, null, 1))
    if (args[0] === '__size') { await p.page.setViewportSize({width: +args[1], height: +args[2]}); await p.page.reload(); await p.page.waitForTimeout(1200); return s.end('ok') }
    p.busy = (p.busy || Promise.resolve()).then(() => act(p, args)).catch((e) => 'That did not work: ' + e.message.split('\n')[0])
    s.end((await p.busy) + '\n')
  } catch (e) { s.end('That did not work: ' + e.message + '\n') }
}).listen(CTL, '127.0.0.1', () => console.log('READY'))
