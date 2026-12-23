/*
  Sending a client a room, all the way through: a new room made in the Rooms tool, words, sketches and a video added, sent,
  and opened by the link as the client, on a computer and a phone. The client has what was sent, only the watermarked copy
  of a sketch, nothing before it is sent, and nobody gets in without the link.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-send.mjs   (SHOTS=folder for pictures)
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const SITE = 'https://rumeaudesign.co', ADMIN = `${SITE}/api/rooms-admin`
const browser = await chromium.launch()

for (const phone of [false, true]) {
  const at = phone ? 'phone' : 'computer', errors = []
  const page = await browser.newPage(phone ? {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true} : {viewport: {width: 1440, height: 900}})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const call = (p, method = 'GET', json) => page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [ADMIN + p, method, json])
  for (let i = 0; i < 120; i++) { try { if ((await call('/rooms')).some((x) => x.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1200)
  await page.click('#bar [data-view="studio"]')
  /* a new room */
  if (phone) await page.locator('[data-room-list] [data-new="room"]').click(); else await page.locator('[data-room-list] [data-new="room"]').click()
  const form = page.locator('[data-new-room]')
  await form.waitFor()
  await form.locator('input').nth(0).fill('Maple Harbor Dental')
  await form.getByRole('button', {name: 'Create room', exact: true}).click()
  await page.locator('[data-composer]').waitFor()
  await page.waitForTimeout(800)
  /* their name and email, under Manage, People */
  await page.locator('[data-manage]').click()
  if (phone) await page.locator('[data-manage-row="people"]').click(); else await page.locator('[data-drawer]').getByRole('button', {name: /^People/}).click()
  await page.locator('input[aria-label="Name"]').fill('Casey')
  await page.locator('input[aria-label="Email"]').fill('casey@example.com')
  await page.getByRole('button', {name: 'Add person'}).click()
  await page.waitForTimeout(1000)
  if (phone) { await page.locator('[data-sheet-back]').click(); await page.locator('[data-phone-manage]').getByRole('button', {name: 'Done'}).click() } else await page.locator('[data-manage]').click()
  await page.locator('[data-composer]').waitFor()
  await page.waitForTimeout(800)
  const room = (await call('/rooms')).find((r) => r.slug === 'maple-harbor-dental')
  check(`${at}: the room is made`, !!room)
  const full = () => call(`/rooms/${room.id}`)
  const as = (route, k, asText) => page.evaluate(async ([u, slug, k, asText]) => { const r = await fetch(u, {headers: k ? {cookie: `room_${slug}=${k}`} : {}}); return {status: r.status, body: asText ? await r.text() : await r.arrayBuffer().then((b) => [...new Uint8Array(b)])} }, [`${SITE}/for/maple-harbor-dental${route}`, 'maple-harbor-dental', k, asText])
  /* the link that is copied for the client (the demo has no link secret, so it is made fresh) */
  const person = (await full()).people?.[0]
  const link = (await call(`/people/${person.id}/relink`, 'POST', {fresh: true})).link ?? ''
  const k = link ? new URL(link).searchParams.get('k') : ''
  check(`${at}: there is a link to send`, !!k && link.includes('/for/maple-harbor-dental'), link)
  /* its content, made in the tool */
  const WORDS = 'Week one: the front desk sketches are below.'
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 600); g.fillStyle = '#002885'; g.fillRect(200, 150, 500, 300); return c.toDataURL('image/png').split(',')[1] }), 'base64')
  const add = async (what) => { await page.locator('button:visible', {hasText: 'Add a block'}).first().click(); const item = page.getByRole('menuitem', {name: what, exact: true}); if (await item.count()) await item.click(); else { await page.keyboard.press('Escape'); await page.getByText(what, {exact: true}).last().click() } await page.waitForTimeout(700) }
  const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({path: path.join(process.env.SHOTS, `send-${at}-${n}.png`)}) }
  await shot('room')
  await add('Your words')
  await page.locator('textarea:visible').last().fill(WORDS)
  await page.waitForTimeout(900)
  await add('Sketches')
  await page.locator('input[type=file]').first().setInputFiles(['a', 'b', 'c'].map((n) => ({name: `${n}.png`, mimeType: 'image/png', buffer: png})))
  await page.locator('[data-upload-go]').click()
  await page.locator('[data-upload="done"]').waitFor({timeout: 30000})
  await page.locator('[data-upload-see]').click()
  await shot('made')
  const [upd] = await call(`/rooms/${room.id}/updates`)
  check(`${at}: the words are saved, in a draft`, upd.words === WORDS && upd.status === 'draft', `${upd.status} ${upd.words}`)

  /* before it is sent, and without the link */
  const seen = async (key = k) => { const r = await as('/room.json', key, true); return {status: r.status, body: r.body} }
  const early = await seen()
  check(`${at}: before it is sent the client has no words and no sketch`, early.status === 200 && !early.body.includes('front desk') && (await as('/files/1', k)).status === 404, `${early.status} ${(await as('/files/1', k)).status}`)

  const send = async (name) => {
    await page.locator('button:visible', {hasText: name}).first().click()
    await page.waitForTimeout(500)
    await shot(name === 'Send to client' ? 'sure' : 'sure-again')
    await page.getByRole('button', {name: 'Send', exact: true}).last().click()
    await page.waitForTimeout(1200)
  }
  await send('Send to client')
  check(`${at}: it is sent`, (await call(`/rooms/${room.id}/updates`))[0].status === 'published')

  /* what the client has is what the tool showed for this update */
  const got = JSON.parse((await seen()).body)
  const shown = await call(`/rooms/${room.id}/preview?update=${upd.id}`)
  const strip = (o) => { const {you, ...rest} = o; return JSON.stringify(rest) }
  check(`${at}: the client's room is the preview, all of it`, strip(got) === strip(shown), `${strip(got).length} and ${strip(shown).length}`)
  check(`${at}: with the words`, JSON.stringify(got).includes(WORDS))
  const files = []
  for (const n of [1, 2, 3]) files.push(await as(`/files/${n}`, k))
  check(`${at}: and the three sketches`, files.every((f) => f.status === 200 && f.body.length > 1000), files.map((f) => `${f.status} ${f.body.length}`).join())
  check(`${at}: each one the watermarked copy, never the file that was dropped in`, files.every((f) => Buffer.compare(Buffer.from(f.body), png) !== 0) && !/original/i.test(JSON.stringify(got)))
  check(`${at}: nobody without the link: no room, no sketch`, (await seen('')).status === 404 && (await seen('wrong')).status === 404 && (await as('/files/1', '')).status === 404)

  await shot('after')
  /* a change after it is sent waits for Send changes */
  if (!(await page.locator('textarea:visible').count())) { await page.getByText('Your words', {exact: true}).first().click(); await page.waitForTimeout(500) }
  await page.locator('textarea:visible').first().fill(`${WORDS} And a second look.`)
  await page.locator('textarea:visible').first().blur() // words save on leaving the box
  await page.waitForTimeout(1500)
  await shot('changed')
  const held = (await seen()).body
  const offers = await page.locator('button:visible', {hasText: 'Send changes'}).count()
  check(`${at}: a change after it is sent is not there until it is sent too`, !held.includes('second look') && offers > 0, `${held.includes('second look')} ${offers}`)
  if (offers) {
    await page.locator('button:visible', {hasText: 'Send changes'}).first().click()
    await page.waitForTimeout(700)
    const sure = page.getByRole('button', {name: 'Send', exact: true})
    if (await sure.count()) await sure.last().click()
    await page.waitForTimeout(1200)
    check(`${at}: then it is`, (await seen()).body.includes('second look'))
  }

  /* and the page itself, opened from the link */
  await page.evaluate((l) => window.__openAsClient(l), link)
  await page.waitForTimeout(2500)
  const page1 = await page.evaluate(() => ({text: document.querySelector('#client').innerText, pics: [...document.querySelectorAll('#client img[data-demo-src*="/files/"]')].filter((i) => i.naturalWidth > 0).length, wide: document.documentElement.scrollWidth - innerWidth}))
  await shot('client')
  check(`${at}: the page opens with the name, the words and every sketch drawn`, page1.text.includes('Maple Harbor Dental') && page1.text.includes('second look') && page1.pics >= 3, `${page1.pics} pictures; ${page1.text.slice(0, 200)}`)
  check(`${at}: nothing off the side`, page1.wide <= 0, String(page1.wide))
  check(`${at}: no errors`, errors.length === 0, errors.slice(0, 3).join(' | '))
  await page.close()
}
await browser.close()
done()
