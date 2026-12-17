/*
  The room on a phone (spec 2026-12-16 rooms UX; plan 2026-12-17-rooms-phone-room-header-slice-3): a clean header
  (name, Copy link, Open as client, one row of update chips, Manage) and a Manage menu (What they said, People, Room
  settings, Close room, Turn off). Desktop keeps its header and drawer.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-room.mjs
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

async function boot(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const A = 'https://rumeaudesign.co/api/rooms-admin'
  const call = (p, method = 'GET', json) =>
    page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
  let rooms = []
  for (let i = 0; i < 240; i++) {
    try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* the demo is still starting */ }
    await page.waitForTimeout(500)
  }
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  return {page, call, rooms}
}
async function openRoom({page}, name = /Halfmoon Coffee/) {
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name}).first().click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

const S = await boot({width: 390, height: 844}, true)
const {page, call, rooms} = S
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
await openRoom(S)

// ---- Task 1: the header
const head = page.locator('[data-phone-room-header]')
const ups = await call(`/rooms/${hm.id}/updates`)
check('the phone room has its own header', (await head.count()) === 1)
check('it names the room and gives its status and update count', (await head.innerText()).includes('Halfmoon Coffee') && new RegExp(`Active, ${ups.length} updates`).test(await head.innerText()), (await head.innerText()).replace(/\s+/g, ' ').slice(0, 120))
check('with Copy link, Open as client and Manage', (await head.getByRole('button', {name: 'Copy link'}).count()) === 1 && (await head.getByRole('button', {name: 'Open as client'}).count()) === 1 && (await head.getByRole('button', {name: 'Manage'}).count()) === 1)
const chips = page.locator('[data-update-chips]')
const box = await chips.evaluate((e) => ({h: e.getBoundingClientRect().height, scrolls: e.scrollWidth >= e.clientWidth}))
check('the updates are one row of chips, not a wrapped strip', box.h < 60 && box.scrolls, JSON.stringify(box))
check('one chip per update, and New update', (await chips.locator('button[aria-label^="Open update"]').count()) === ups.length && (await chips.getByRole('button', {name: 'New update'}).count()) === 1)
await chips.locator('button[aria-label="Open update 1"]').click()
await page.waitForTimeout(1200)
check('tapping a chip opens that update', (await page.locator('[data-composer]').innerText()).includes('Update 1'))
check('the old tab strip is gone on a phone', (await page.locator('[data-drawer]').count()) === 0)
check('no sideways scroll and no dot-like character in the header', (await overflow(page)) <= 0 && !DOTS.test(await head.innerText()), await head.innerText())
const [popup] = await Promise.all([page.waitForEvent('popup', {timeout: 6000}).catch(() => null), head.getByRole('button', {name: 'Open as client'}).click()])
check('Open as client opens the room as the client sees it', !!popup)
if (popup) await popup.close()

// ---- the desktop is untouched
const D = await boot({width: 1500, height: 1000}, false)
await openRoom(D)
check('desktop keeps its drawer and has no phone header', (await D.page.locator('[data-drawer]').count()) === 1 && (await D.page.locator('[data-phone-room-header]').count()) === 0)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
