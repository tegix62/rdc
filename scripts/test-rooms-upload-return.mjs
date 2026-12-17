/*
  Finishing an interrupted upload, the "Original waiting" marker and the warning before sending
  (plan 2026-12-17-rooms-upload-screens-slice-6, task 3). The demo cannot survive a reload, so a batch is left behind
  with Pause and Finish later; the device store here is the in-memory one, the code path is the same.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-upload-return.mjs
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

async function boot(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const call = (p, method = 'GET', json) => page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
  let rooms = []
  for (let i = 0; i < 240; i++) { try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  return {page, call, hm, draft}
}
const choose = (page, names) => page.evaluate(async (names) => {
  const dt = new DataTransfer()
  for (const name of names) {
    const c = document.createElement('canvas'); c.width = 120; c.height = 90
    const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 120, 90)
    const b = await new Promise((r) => c.toBlob(r, 'image/png'))
    dt.items.add(new File([b], name, {type: 'image/png'}))
  }
  document.querySelector('[data-sketch-drop]').dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}))
}, names)
const slow = (page, ms) => page.evaluate((ms) => { const real = window.fetch; window.__real = window.__real || real; window.fetch = (u, init) => (/\/original$/.test(String(u)) ? new Promise((r) => setTimeout(r, ms)).then(() => window.__real(u, init)) : window.__real(u, init)) }, ms)
const state = (page, s) => page.waitForSelector(`[data-upload="${s}"]`, {timeout: 60000})
const items = async (S) => (await S.call(`/rooms/${S.hm.id}`)).items.filter((i) => i.update_id === S.draft.id && i.kind === 'sketch' && !i.deleted)

const S = await boot({width: 1440, height: 900})
const {page} = S
check('with nothing left over there is no banner', (await page.locator('[data-upload-return]').count()) === 0)
await slow(page, 900)
await choose(page, ['r1.png', 'r2.png', 'r3.png', 'r4.png'])
await state(page, 'preflight')
await page.locator('[data-upload-go]').click()
await state(page, 'running')
await page.waitForFunction(() => /[1-9] of 4/.test(document.querySelector('[data-upload-copies]')?.innerText ?? ''))
await page.locator('[data-upload-pause]').click()
await state(page, 'paused')
await page.locator('[data-upload-later]').click()
await page.waitForSelector('[data-upload-return]')
const banner = await page.locator('[data-upload-return]').innerText()
check('Finish later leaves a banner naming what is in and what waits', /An upload did not finish/.test(banner) && /still waiting on this phone/.test(banner), banner)
check('no dot-like character in the banner', !DOTS.test(banner), banner)
const waitingTags = await page.locator('[data-original-waiting]').count()
const inRoom = (await items(S)).length
check('sketches whose original is missing carry the Original waiting tag', waitingTags >= 1 && waitingTags === (await items(S)).filter((i) => i.originalSaved === false).length, `${waitingTags} of ${inRoom}`)

// the warning before sending
await page.getByRole('button', {name: 'Send to client'}).click()
const q = await page.getByText(/still waiting\. Send anyway\?/).first().innerText()
check('sending with originals missing asks first, with the count', /original(s are| is) still waiting/.test(q), q)
await page.getByRole('button', {name: 'Cancel'}).click()
await page.waitForTimeout(400)
check('Cancel sends nothing', (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id).status !== 'published')

await page.locator('[data-upload-return-later]').click()
check('Not now hides the banner', (await page.locator('[data-upload-return]').count()) === 0)
await page.locator('[data-sketch-drop]').scrollIntoViewIfNeeded()
await choose(page, ['x1.png'])
await state(page, 'preflight')
await page.locator('[data-upload-cancel]').click()
await page.waitForSelector('[data-upload-return]')
check('and it comes back the next time the panel closes', true)
await page.locator('[data-upload-return-resume]').click()
await state(page, 'running')
await state(page, 'done')
const dn = await page.locator('[data-upload="done"]').innerText()
check('Resume finishes the batch: 4 of 4 originals saved', /4 of 4 originals saved/.test(dn), dn)
const list = await items(S)
check('with no duplicate sketches and every original saved', list.length === 4 && list.every((i) => i.originalSaved === true), String(list.length))
await page.locator('[data-upload-see]').click()
check('the banner and the tags are gone', (await page.locator('[data-upload-return]').count()) === 0 && (await page.locator('[data-original-waiting]').count()) === 0)

await page.getByRole('button', {name: 'Send to client'}).click()
await page.waitForTimeout(600)
check('with every original saved there is no waiting question', (await page.getByText(/still waiting\. Send anyway/).count()) === 0 && (await page.getByRole('button', {name: 'Send', exact: true}).count()) === 1)
await page.getByRole('button', {name: 'Cancel'}).click()

// Discard: the files waiting on this device can be thrown away
{
  await slow(page, 900)
  await page.locator('[data-sketch-drop]').scrollIntoViewIfNeeded()
  await choose(page, ['w1.png', 'w2.png'])
  await state(page, 'preflight')
  await page.locator('[data-upload-go]').click()
  await state(page, 'running')
  await page.locator('[data-upload-pause]').click()
  await state(page, 'paused')
  await page.locator('[data-upload-later]').click()
  await page.waitForSelector('[data-upload-return]')
  await page.locator('[data-upload-return-discard]').click()
  await page.getByRole('button', {name: 'Discard', exact: true}).first().click() // the confirm dialog's button comes first
  await page.waitForTimeout(500)
  check('Discard removes the waiting batch from the device and the banner goes', (await page.locator('[data-upload-return]').count()) === 0)
}

// the phone
const P = await boot({width: 390, height: 844}, true)
if (!(await P.page.locator('[data-sketch-drop]').count())) { await P.page.locator('[data-block][data-type="set"]').first().click().catch(() => {}); await P.page.waitForTimeout(500) }
await slow(P.page, 900)
await choose(P.page, ['q1.png', 'q2.png', 'q3.png'])
await state(P.page, 'preflight')
await P.page.locator('[data-upload-go]').click()
await state(P.page, 'running')
await P.page.waitForFunction(() => /[1-9] of 3/.test(document.querySelector('[data-upload-copies]')?.innerText ?? ''))
await P.page.locator('[data-upload-pause]').click()
await state(P.page, 'paused')
await P.page.locator('[data-upload-later]').click()
await P.page.waitForSelector('[data-upload-return]')
check('phone: the banner fits and its buttons are 44px high', (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && await P.page.locator('[data-upload-return] [data-rbutton]').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
