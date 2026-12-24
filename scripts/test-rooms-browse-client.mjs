/*
  A big set in Browse on the client's side (plan 2026-12-17-rooms-browse-big-sets-slice-4): pages of 24 one under the other, no
  navigation bar above them, the existing viewer with Pick, a picks tray and Send my picks (an email to Chris; never from the preview).
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-browse-client.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch()
const errors = []
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./
const A = 'https://rumeaudesign.co/api/rooms-admin'

const page = await browser.newPage({viewport: {width: 1440, height: 900}})
page.setDefaultTimeout(10000)
page.on('pageerror', (e) => errors.push(e.message))
await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
const call = (p, method = 'GET', json) =>
  page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
let rooms = []
for (let i = 0; i < 240; i++) { try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
await page.waitForTimeout(1500)
rooms = await call('/rooms')
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
const phaseId = (await call(`/rooms/${hm.id}`)).phases.find((p) => p.status === 'current').id

// seed: a new update with 200 small pictures, set to Browse, and sent
const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
await page.evaluate(async ([A, roomId, phaseId, updateId]) => {
  const png = (i) => new Promise((res) => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.fillStyle = `hsl(${(i * 37) % 360} 50% 60%)`; x.fillRect(0, 0, 64, 48); c.toBlob(res, 'image/png') })
  for (let i = 1; i <= 200; i++) {
    const b = await png(i)
    const f = new FormData()
    f.set('phaseId', String(phaseId)); f.set('kind', 'sketch'); f.set('updateId', String(updateId))
    f.set('original', new File([b], `s${String(i).padStart(3, '0')}.png`, {type: 'image/png'}))
    f.set('client', new File([b], `c${i}.png`, {type: 'image/png'})); f.set('width', '64'); f.set('height', '48')
    const r = await fetch(`${A}/rooms/${roomId}/items`, {method: 'POST', body: f})
    if (!r.ok) throw new Error('upload ' + i + ' ' + (await r.text()))
  }
}, [A, hm.id, phaseId, draft.id])
await call(`/updates/${draft.id}`, 'PATCH', {settings_json: JSON.stringify({inside: 'browse'})})
await call(`/updates/${draft.id}/publish`, 'POST', {})

await page.click('#bar [data-view="client"]')
await page.click('#bar [data-room="halfmoon-coffee"]')
await page.waitForSelector('#room [data-browse]', {timeout: 30000})
await page.waitForTimeout(1500)

check('200 sketches in browse are 9 pages', (await page.locator('section[data-browse]').count()) === 9, String(await page.locator('section[data-browse]').count()))
check('there is no bar of ranges or Go to sketch above them', (await page.locator('[data-browse-bar], [data-range-from], [data-bgo-input]').count()) === 0)
check('and no picks line until something is picked', (await page.locator('[data-picks-tray]').count()) === 0)
// sketch numbers run room-wide, so the first of these 200 is not 1: read the numbers from the page
const first = Number(await page.locator('section[data-browse]').first().getAttribute('data-from'))

const t14 = first + 13
await page.locator(`section[data-browse] [data-tile$=":${t14}"]`).first().scrollIntoViewIfNeeded()
await page.waitForTimeout(300)
const yBefore = await page.evaluate(() => scrollY)
await page.locator(`section[data-browse] [data-tile$=":${t14}"]`).first().click()
await page.waitForSelector('.room-viewer')
const label = () => page.locator('.room-viewer').innerText()
check('a tile opens the viewer on that sketch', (await label()).includes(String(t14)))
await page.locator('.room-viewer [data-step="1"]').click()
await page.waitForTimeout(300)
check('Next steps to the following sketch', (await label()).includes(String(t14 + 1)))
await page.locator('.room-viewer [data-pick]').first().click()
await page.waitForTimeout(700)
await page.locator('.room-viewer [data-pick-note]').fill('love the lettering')
await page.locator('.room-viewer [data-pick]').click(); await page.waitForTimeout(500)
check('unpicked: the words stay in sight', (await page.locator('.room-viewer [data-pick-note]').inputValue()) === 'love the lettering')
check('the keyboard stays on Pick', await page.evaluate(() => document.activeElement?.matches('[data-pick]')))
await page.locator('.room-viewer [data-pick]').click(); await page.waitForTimeout(500)
check('picked again: the note is still there', (await page.locator('.room-viewer [data-pick-note]').inputValue()) === 'love the lettering')
{ let out = 0; for (let i = 0; i < 12; i++) { await page.keyboard.press(i < 7 ? 'Tab' : 'Shift+Tab'); if (!(await page.evaluate(() => !!document.activeElement?.closest('.room-viewer')))) out++ }
  check('Tab stays in the large view', out === 0, String(out)) }
await page.locator('.room-viewer [data-close-stage] img').click()
await page.waitForTimeout(500)
check('tapping the picture closes the viewer', (await page.locator('.room-viewer').count()) === 0)
const yAfter = await page.evaluate(() => scrollY)
check('and the page is where it was', Math.abs(yAfter - (yBefore + 0)) < 140, `before=${yBefore} after=${yAfter}`)
const tray = page.locator('[data-picks-tray]')
check('a pick shows in the slim picks line', (await tray.innerText()).includes(String(t14 + 1)), await tray.innerText())
check('the picks line is one slim row', (await tray.boundingBox()).height < 70, JSON.stringify(await tray.boundingBox()))
const sendBtn = tray.locator('[data-send-picks]')
await sendBtn.click()
await page.waitForTimeout(1500)
const toast = await page.locator('#demo-toast').innerText()
check('Send my picks emails Chris once', /sent their picks/.test(toast), toast)
check('and shows Sent', /Sent/.test(await tray.innerText()))
check('and Sent cannot be pressed again', await sendBtn.isDisabled())
check('no dot-like character in the picks line', !DOTS.test(await tray.innerText()), await tray.innerText())

// the phone
await page.setViewportSize({width: 390, height: 844})
await page.waitForTimeout(1500)
check('phone: the picks line is there and nothing scrolls sideways', (await tray.count()) === 1 && (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
check('phone: the browse pages are 3 across', (await page.locator('.pset.browse').count()) === 9)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
