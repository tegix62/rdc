/*
  Layout on a phone (spec 2026-12-16 rooms UX, section 6; plan 2026-12-17-rooms-phone-layout-slice-2).
  Phone format: Shuffle all layouts and Sets only (they reach the client's phone). 16:9 and 3:2: one page at a time,
  Try another / Keep, and an Arrange sheet that moves boxes with buttons. Desktop is untouched.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-layout.mjs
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
  await page.waitForTimeout(1500) // the demo is still seeding when the list first has every room
  rooms = await call('/rooms')
  return {page, call, rooms}
}
async function openDraft({page, call, rooms}) {
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  return {hm, draft}
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

const S = await boot({width: 390, height: 844}, true)
const {page, call} = S
const {hm, draft} = await openDraft(S)
const row = async () => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id)
const layoutOf = async () => { const r = await row(); try { return JSON.parse(r.layout_json || '{}') } catch { return {} } }
const settingsOf = async () => { const r = await row(); try { return JSON.parse(r.settings_json || '{}') } catch { return {} } }
await page.locator('[data-pane-tabs] button:has-text("Preview")').click()
await page.waitForTimeout(1800)

// ---- Phone format: only what reaches the client's phone
const bar = page.locator('[data-phone-layout]')
check('the Phone preview has a layout bar', (await bar.count()) === 1)
check('with Shuffle all layouts and a Sets select', (await bar.getByRole('button', {name: 'Shuffle all layouts'}).count()) === 1 && (await bar.locator('select[aria-label="Sets"]').count()) === 1)
check('and no Grid select and no Try another layout (those only change the desktop pages)', (await bar.locator('select[aria-label="Grid"]').count()) === 0 && (await page.getByRole('button', {name: 'Try another layout'}).count()) === 0)
await bar.getByRole('button', {name: 'Shuffle all layouts'}).click()
await page.waitForTimeout(1200)
const seed1 = (await layoutOf()).phoneSeed
check('Shuffle reseeds the phone layout (phoneSeed saved)', Number.isInteger(seed1), String(seed1))
await bar.getByRole('button', {name: 'Shuffle all layouts'}).click()
await page.waitForTimeout(1200)
check('and shuffling again changes it', (await layoutOf()).phoneSeed !== seed1)
await bar.locator('select[aria-label="Sets"]').selectOption('grid')
await page.waitForTimeout(1200)
check('choosing Sets: grid is saved', (await settingsOf()).inside === 'grid', JSON.stringify(await settingsOf()))
check('no sideways scroll with the bar', (await overflow(page)) <= 0, `${await overflow(page)}px`)
const text = await bar.innerText()
check('no dot-like character in the bar', !DOTS.test(text), text)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
