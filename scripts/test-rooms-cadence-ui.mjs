/*
  Cadence on screen (plan 2026-12-17 slice 11): the setting in Room settings, the due text and the urgent-first order on
  the phone Home and the desktop list, and the Weekly kit's default.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-cadence-ui.mjs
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
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A\u25B8\u25BE]|\.\.\./
const A = 'https://rumeaudesign.co/api/rooms-admin'

async function boot(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const call = (p, method = 'GET', json) => page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
  let rooms = []
  for (let i = 0; i < 240; i++) { try { rooms = await call('/rooms'); if (rooms.some((x) => x.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  return {page, call, rooms}
}
async function seed(S) {
  // Halfmoon: every 7 days and made long ago: overdue. Northline: every 30 days: not due for a while. Sample Co: none.
  const by = (slug) => S.rooms.find((r) => r.slug === slug)
  await S.call(`/rooms/${by('halfmoon-coffee').id}`, 'PATCH', {cadence_days: 3})
  await S.call(`/rooms/${by('northline-supply').id}`, 'PATCH', {cadence_days: 90})
}

// ---- desktop
const D2 = await boot({width: 1440, height: 900})
await seed(D2)
// the list reads rooms on load, so open Studio after seeding by reloading the tool: switch views
await D2.page.click('#bar [data-view="client"]')
await D2.page.click('#bar [data-view="studio"]')
await D2.page.waitForSelector('[data-room-list]')
await D2.page.waitForTimeout(800)
const list = D2.page.locator('[data-room-list]')
const items = await list.locator('[data-list-room]').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
check('a room with a cadence shows when its next update is due', items.some((t) => /Halfmoon Coffee.*(Overdue|Due)/.test(t)), items.join(' | '))
check('and a room with no cadence shows nothing extra', items.some((t) => t === 'Sample Co'), items.join(' | '))
check('the most urgent room comes first in its group', /^Halfmoon Coffee/.test(items.find((t) => /Halfmoon|Northline|Sample|Gristmill/.test(t) && !/Gristmill/.test(t)) ?? ''), items.join(' | '))
check('no dot-like character in the list', !DOTS.test(items.join(' ')))

// the setting itself, in Room settings
await list.locator('[data-list-room]').filter({hasText: 'Sample Co'}).click()
await D2.page.waitForSelector('[data-composer]')
await D2.page.locator('[data-room-header]').getByRole('button', {name: 'Manage', exact: true}).click()
await D2.page.locator('[data-drawer]').getByRole('button', {name: 'Room settings'}).click()
const field = D2.page.locator('[data-drawer]').getByLabel('Update every (days)')
await field.fill('7')
await field.blur()
await D2.page.waitForTimeout(900)
const sample = (await D2.call('/rooms')).find((r) => r.slug === 'sample-co')
check('Update every (days) saves the cadence on the room', sample.cadence_days === 7 && Number.isInteger(sample.dueDays), JSON.stringify([sample.cadence_days, sample.dueDays]))
await field.fill('0')
await field.blur()
await D2.page.waitForTimeout(900)
check('a bad number is refused and the room keeps its cadence', (await D2.call('/rooms')).find((r) => r.slug === 'sample-co').cadence_days === 7)
await field.fill('weekly')
await field.blur()
await D2.page.waitForTimeout(900)
check('and so is a word: typing text never erases the schedule', (await D2.call('/rooms')).find((r) => r.slug === 'sample-co').cadence_days === 7)
await D2.page.close()

// the Weekly kit starts with a weekly cadence
const W = await boot({width: 1440, height: 900})
await W.page.click('#bar [data-view="studio"]')
await W.page.waitForSelector('[data-room-list]')
await W.page.locator('[data-room-list]').getByRole('button', {name: 'New room'}).click()
await W.page.waitForSelector('[data-new-room]')
const nf = W.page.locator('[data-new-room]')
await nf.getByPlaceholder('Halfmoon Coffee').fill('Cadence Weekly Co')
await nf.getByRole('button', {name: /^Weekly/}).click()
await nf.getByRole('button', {name: 'Create room', exact: true}).click()
await W.page.waitForSelector('[data-composer]')
await W.page.waitForTimeout(600)
check('a Weekly room is made with an update every 7 days', (await W.call('/rooms')).find((r) => r.slug === 'cadence-weekly-co').cadence_days === 7)
await W.page.close()

// ---- phone Home
const P = await boot({width: 390, height: 844}, true)
await seed(P)
await P.page.click('#bar [data-view="client"]')
await P.page.click('#bar [data-view="studio"]')
await P.page.waitForSelector('[data-phone-home]')
await P.page.waitForTimeout(800)
const rows = await P.page.locator('[data-home-room]').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
check('phone Home: the most urgent room is first and says when it is due', /^Halfmoon Coffee.*(Overdue|Due)/.test(rows.find((t) => !/Gristmill/.test(t)) ?? ''), rows.join(' | '))
check('phone Home: no dot-like character, no sideways scroll', !DOTS.test(rows.join(' ')) && (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
