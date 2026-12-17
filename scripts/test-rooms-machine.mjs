/*
  The layout machine: a roll of other layouts for the page you are on; take one and the page is dealt from it.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-machine.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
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



const S = await boot({width: 1500, height: 1000})
const {page, call} = S
const {hm} = await openDraft(S)
const d2 = await call(`/rooms/${hm.id}/updates`, 'POST', {})
await call(`/updates/${d2.id}`, 'PATCH', {blocks_json: JSON.stringify(defaultOrder('active')), next: 'Pick up to 3.', words: 'Here are the first sketches.'})
await page.getByRole('button', {name: /Rooms/}).first().click().catch(() => {})
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click().catch(() => {})
await page.getByRole('button', {name: `Open update ${d2.number}`}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(2000)
const row = async () => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === d2.id)
const pagesOf = async () => { try { return JSON.parse((await row()).layout_json || '{}').pages || {} } catch { return {} } }

const btn = page.locator('[data-machine-open]')
check('the toolbar has a Machine button', (await btn.count()) === 1)
await page.locator('[data-preview]').first().waitFor()
await page.keyboard.press('ArrowDown').catch(() => {})
await page.waitForTimeout(500)
await btn.click()
await page.waitForTimeout(2500)
check('it opens a roll of other layouts', (await page.locator('[data-machine]').count()) === 1)
const n = await page.locator('[data-machine-option]').count()
check('with more than one to choose from', n >= 2, String(n))
const before = JSON.stringify(await pagesOf())
await page.locator('[data-machine-roll]').click()
await page.waitForTimeout(2000)
check('Roll again shows a roll', (await page.locator('[data-machine-option]').count()) >= 1)
await page.locator('[data-machine-take="0"]').click()
await page.waitForTimeout(1500)
check('taking one deals the page from its seed', JSON.stringify(await pagesOf()) !== before)
await page.locator('[data-machine-close]').click()
await page.waitForTimeout(400)
check('Close puts the machine away', (await page.locator('[data-machine]').count()) === 0)
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
