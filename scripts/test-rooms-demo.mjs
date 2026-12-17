/*
  The clickable rooms demo (dist-demo/rooms-demo.html) seeds Halfmoon Coffee
  as two published updates in plain words, through the real admin routes.
  Needs a browser: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-demo.mjs
  (local check, not in CI: build-check has no browser.)
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const {chromium} = createRequire(import.meta.url)('playwright') // the installed one (NODE_PATH), as in CI's npm install --no-save
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch()
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
const A = 'https://rumeaudesign.co/api/rooms-admin'
const get = (p) => page.evaluate(async (u) => (await fetch(u)).json(), A + p)
let rooms = []
for (let i = 0; i < 120; i++) {
  try { rooms = await get('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch {}
  await page.waitForTimeout(500)
}
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
check('demo seeded Halfmoon Coffee', !!hm, errors.join(' | '))
const ups = hm ? await get(`/rooms/${hm.id}/updates`) : []
const full = hm ? await get(`/rooms/${hm.id}`) : {phases: [], notes: [], items: []}
const phaseName = (id) => full.phases.find((p) => p.id === id)?.name
check('two published updates', ups.length === 2 && ups.every((u) => u.status === 'published'), JSON.stringify(ups.map((u) => [u.number, u.status])))
const [u1, u2] = ups
check('update 1: moodboard, board as its set, plain words', u1 && phaseName(u1.phase_id) === 'Moodboard & discovery' && u1.set_source === 'board' &&
  u1.words === 'On our call you said: honest, warm, like an old 1950s coffee counter. Not cute.\n\nThese are pictures I collected to match that. Tap the ones that feel like you.' &&
  u1.next === 'First sketches arrive Dec 4.')
check('update 2: rough sketches, words and next', u2 && phaseName(u2.phase_id) === 'Rough sketches' &&
  u2.words === 'Here are my first sketches. They build on the coffee tins you liked (M3, M7, M12).\n\nTap the ones you like and press Pick, or just text me the numbers. Nothing is final yet.' &&
  u2.next === 'Pick up to 3 sketches you like by Friday. The week after, I will develop 3 of them further.')
const loom = full.items.find((i) => u2 && i.id === u2.loom_item_id)
check('update 2: video caption', loom?.caption === 'A 6-minute video of me walking you through them')
const quote = full.notes.find((n) => u2 && n.id === u2.quote_note_id)
check('update 2: client quote', quote?.body === 'Really into #9 and #14. Could #20 work as a cup sleeve?')
const on2 = full.notes.filter((n) => u2 && n.update_id === u2.id && !n.supersededBy)
check('update 2: the question', on2.some((n) => n.is_question === 1 && n.body === 'Should the half-moon be its own separate badge, apart from the name?'))
check('update 2: agreed', on2.some((n) => n.kind === 'decision' && !n.is_question && n.status === 'confirmed' && n.body === 'The name will be hand-drawn. A simpler font is used only when it is very small.'))
check('update 2: you asked + my answer', on2.some((n) => n.kind === 'change_request' && n.body === 'Can we add a holiday version for the cups?' && n.scope_note === 'My answer: yes, as an extra. It costs $450 and adds 4 days.'))
check('update 2 holds the sketches', full.items.filter((i) => u2 && i.update_id === u2.id && i.kind === 'sketch').length >= 18)
check('Sample Co still seeded', rooms.some((r) => r.slug === 'sample-co'))
await page.click('#bar [data-room="halfmoon-coffee"]')
await page.waitForSelector('#room .fr, #room .ph', {timeout: 20000}).catch(() => {})
check('the deck draws Halfmoon', (await page.$$('#room .fr')).length >= 4)
// ---- stage 3: sketches record their size (the client version's own pixels) ----
const sized = full.items.filter((i) => u2 && i.update_id === u2.id && i.kind === 'sketch')
check('seeded sketches carry their size', sized.length > 0 && sized.every((i) => i.width > 0 && i.height > 0), JSON.stringify(sized.slice(0, 2).map((i) => [i.width, i.height])))
const pngB64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 150, 100); return c.toDataURL('image/png').split(',')[1] })
await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
const beforeIds = new Set((await get(`/rooms/${hm.id}`)).items.map((i) => i.id))
await page.waitForSelector('[data-sketch-drop]')
await page.setInputFiles('input[type="file"][accept="image/*"]', {name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(pngB64, 'base64')})
// the room opens on its latest update; a sent one asks before a change goes live
await page.getByRole('button', {name: 'Change it now'}).click({timeout: 2000}).catch(() => {})
await page.locator('[data-upload-go]').click()
let added = null
for (let i = 0; i < 40 && !added; i++) { await page.waitForTimeout(250); added = (await get(`/rooms/${hm.id}`)).items.find((i) => !beforeIds.has(i.id)) ?? null }
check('a sketch uploaded in Studio records its size', !!added && added.width === 300 && added.height > 200, JSON.stringify(added && [added.width, added.height]))
check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
