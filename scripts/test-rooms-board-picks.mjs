/*
  Mood board picks on a slow connection: quick taps all count, pictures finishing their upload are added to what is
  picked by then, and Undo takes back one pick at a time.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-board-picks.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {DEMO, roomsCall, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []

const page = await browser.newPage({viewport: {width: 1440, height: 900}})
page.setDefaultTimeout(15000)
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(DEMO)
const call = roomsCall(page)
let rooms = await seededRooms(page, call)
await page.waitForTimeout(1500)
rooms = await call('/rooms')
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
await call(`/updates/${draft.id}`, 'PATCH', {blocks_json: JSON.stringify([{id: 'b1', type: 'cover'}, {id: 'b2', type: 'board'}]), board_json: '[]'})
await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
await page.getByRole('button', {name: 'Add a block'}).click()
await page.getByRole('button', {name: 'Mood board'}).or(page.getByRole('menuitem', {name: 'Mood board'})).first().click()
await page.waitForSelector('[data-piece-key]')
await page.waitForTimeout(1500)

const stored = async () => JSON.parse((await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id).board_json || '[]')
const key = (p) => (p.a != null ? `a${p.a}` : `i${p.i}`)
const shown = () => page.locator('[data-pick]').evaluateAll((els) => els.map((e) => e.getAttribute('data-pick')))
const pool = await page.locator('[data-piece-key]').evaluateAll((els) => els.map((e) => e.getAttribute('data-piece-key')))
const tap = async (k) => { await page.locator(`[data-piece-key="${k}"]`).click(); await page.waitForTimeout(250) }
const settle = () => page.waitForTimeout(6000)
await page.evaluate(() => {
  const real = window.fetch
  window.__slowPictures = 0
  window.fetch = async (u, init) => {
    if (init?.method === 'PATCH') await new Promise((r) => setTimeout(r, 1200))
    if (init?.method === 'POST' && /\/items$/.test(String(u))) await new Promise((r) => setTimeout(r, window.__slowPictures))
    return real(u, init)
  }
})

const [a, b, c, d, e] = pool
await tap(a); await tap(b); await tap(c)
check('three quick taps show three picks at once, before anything is saved', (await shown()).join() === [a, b, c].join(), (await shown()).join())
await settle()
check('and all three are saved, in the order tapped', (await stored()).map(key).join() === [a, b, c].join(), JSON.stringify(await stored()))
check('and still shown', (await shown()).join() === [a, b, c].join(), (await shown()).join())

await tap(b); await tap(d)
await settle()
check('a quick take off and another pick both count', (await stored()).map(key).join() === [a, c, d].join(), JSON.stringify(await stored()))

await page.locator('[data-undo]').click(); await page.waitForTimeout(150); await page.locator('[data-undo]').click()
await settle()
check('two quick Undos take back the two last changes', (await stored()).map(key).join() === [a, b, c].join(), JSON.stringify(await stored()))
await page.locator('[data-redo]').click()
await settle()
check('Redo brings one back', (await stored()).map(key).join() === [a, c].join(), JSON.stringify(await stored()))

// a picture going up while pieces are picked
await page.evaluate(() => { window.__slowPictures = 5000 })
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30); return c.toDataURL('image/png').split(',')[1] })
await page.locator('[data-block][data-type="board"] input[type="file"]').setInputFiles({name: 'new.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64')})
await page.waitForTimeout(500)
await tap(e); await tap(a) // one on, one off, while it uploads
await page.waitForTimeout(12000)
const after = (await stored()).map(key)
check('a picture finishing its upload is added to the picks as they are by then', after.length === 3 && after[0] === c && after[1] === e && /^i\d+$/.test(after[2]), after.join())
check('and the screen shows the same', (await shown()).join() === after.join(), (await shown()).join())

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
