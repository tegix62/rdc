/*
  Editing from every view: 3:2 edits the same hand pages as 16:9, and a touch on a block in the phone preview
  moves it or changes its look.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-edit-everywhere.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {FORMATS, stretchIn} from '../src/lib/rooms/deck/grid.ts'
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
const upd = async (id) => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === id)
const parse = (j, d) => { try { return JSON.parse(j || '') } catch { return d } }

// ---- one update with a saved running order
const d2 = await call(`/rooms/${hm.id}/updates`, 'POST', {})
const withNotes = [...defaultOrder('active'), {id: 'nA', type: 'note', heading: 'First note', text: 'One thing to know.'}, {id: 'nB', type: 'note', heading: 'Second note', text: 'Another thing to know.'}]
await call(`/updates/${d2.id}`, 'PATCH', {blocks_json: JSON.stringify(withNotes), next: 'Pick up to 3.'})
await page.getByRole('button', {name: /Rooms/}).first().click()
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: `Open update ${d2.number}`}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(1500)
await page.locator('[data-pane-tabs] button:has-text("Preview")').click()
await page.waitForTimeout(1500)

// ---- 3:2 is edited directly, and the edit is the same hand page 16:9 shows
await page.locator('button:has-text("3:2")').first().click()
await page.waitForTimeout(1800)
await page.getByRole('button', {name: 'Next page'}).click()
await page.waitForTimeout(800)
check('3:2 offers Arrange this page by hand', (await page.getByRole('button', {name: 'Arrange this page by hand'}).count()) === 1)
await page.getByRole('button', {name: 'Arrange this page by hand'}).click()
await page.waitForTimeout(800)
const sheet = page.locator('[data-arrange]')
await sheet.locator('[data-arrange-box]').first().click()
await sheet.getByRole('button', {name: 'Move down'}).click()
await page.waitForTimeout(1200)
const hand = parse((await upd(d2.id)).layout_json, {}).hand || {}
const key = Object.keys(hand)[0]
check('a nudge on 3:2 saves one hand page', Object.keys(hand).length === 1)
const b0 = hand[key].boxes[0]
check('its boxes are in 16:9 units (inside the 58 by 28 field, on a module row line)', b0.y + b0.h <= 28 && [0, 10, 20].includes(b0.y), JSON.stringify(b0))
await page.locator('button:has-text("16:9")').first().click()
await page.waitForTimeout(1800)
await page.getByRole('button', {name: 'Next page'}).click().catch(() => {})
await page.waitForTimeout(600)
check('16:9 shows the same hand page ("Made by hand")', (await page.getByText('Made by hand').count()) >= 1)

// ---- the phone: touch a block in the preview
await page.locator('button:has-text("Phone")').first().click()
await page.waitForTimeout(1800)
const frame = page.frameLocator('iframe[data-preview]')
check('the phone preview marks its blocks', (await frame.locator('[data-pblock]').count()) >= 2)
check('before a touch there is a hint, no bar', (await page.locator('[data-phone-block-bar]').count()) === 0)
const n = await frame.locator('[data-pblock]').count()
let tid = null
for (let i = 1; i < n - 1 && !tid; i++) { // a middle block can go both ways
  const t = frame.locator('[data-pblock]').nth(i)
  await t.locator('> *').first().click({force: true})
  await page.waitForTimeout(500)
  if (await page.locator('[data-pb="later"]').isEnabled().catch(() => false) && await page.locator('[data-pb="earlier"]').isEnabled().catch(() => false)) tid = await t.getAttribute('data-pblock')
}
console.log('blocks drawn', n)
check('a middle block can be touched', !!tid)
check('touching a block opens its bar', (await page.locator('[data-phone-block-bar]').count()) === 1)
const order = async () => parse((await upd(d2.id)).blocks_json, []).map((b) => b.id)
const before = await order()
const pos = before.indexOf(tid)
await page.locator('[data-pb="later"]').click()
await page.waitForTimeout(1200)
const after = await order()
check('Later moves that block down the running order', after.indexOf(tid) > pos || pos === before.length - 1, `${pos} -> ${after.indexOf(tid)}`)
await page.locator('[data-pb="earlier"]').click()
await page.waitForTimeout(1200)
check('Earlier puts it back', JSON.stringify(await order()) === JSON.stringify(before))
check('the bar and the preview have no sideways scroll', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
await page.locator('[data-pb="done"]').click()
await page.waitForTimeout(400)
// two notes to half width: side by side in the preview
for (const id of ['nA', 'nB']) {
  await frame.locator(`[data-pblock="${id}"] > *`).first().click({force: true})
  await page.waitForTimeout(500)
  await page.locator('[data-pb="half"]').click()
  await page.waitForTimeout(1000)
}
const ra = await frame.locator('[data-pblock="nA"] > *').first().boundingBox()
const rb = await frame.locator('[data-pblock="nB"] > *').first().boundingBox()
check('two half width notes sit side by side on the phone', ra && rb && Math.abs(ra.y - rb.y) < 2 && rb.x > ra.x + ra.width - 2, JSON.stringify([ra, rb]))
check('the half width choice is saved', (parse((await upd(d2.id)).layout_json, {}).phoneHalf || []).length === 2)
await page.locator('[data-pb="full"]').click()
await page.waitForTimeout(800)
check('Full width puts one back', (parse((await upd(d2.id)).layout_json, {}).phoneHalf || []).length === 1)
await page.locator('[data-pb="done"]').click()
await page.waitForTimeout(400)
check('Done closes the bar', (await page.locator('[data-phone-block-bar]').count()) === 0)

// ---- desktop: drag a box on 3:2 with the pointer (the handles are drawn in 3:2's taller rows)
await call(`/updates/${d2.id}`, 'PATCH', {layout_json: JSON.stringify({seed: 7, pages: {}, locks: [], phoneSeed: 3, hand: {h1: {after: null, boxes: [{block: 'nA', part: [0, 1], x: 0, y: 0, w: 28, h: 8}]}}})})
await page.setViewportSize({width: 1500, height: 1000})
await page.waitForTimeout(1000)
await page.getByRole('button', {name: /Rooms/}).first().click().catch(() => {})
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click().catch(() => {})
await page.getByRole('button', {name: `Open update ${d2.number}`}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(1500)
await page.locator('button:has-text("3:2")').first().click()
await page.waitForTimeout(2000)
const dframe = page.frameLocator('iframe[data-preview]')
const hb = dframe.locator('[data-hbox]').first()
if ((await hb.count()) === 0) { // the hand page is on another page of the update
  for (let i = 0; i < 6 && (await dframe.locator('[data-hbox]').count()) === 0; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500) }
}
check('3:2 draws drag handles over a hand page', (await dframe.locator('[data-hbox]').count()) >= 1)
const boxRect = await dframe.locator('[data-hbox]').first().boundingBox()
const secRect = await dframe.locator('section.fr:visible').first().boundingBox()
const key2 = 'h1'
const wideBox = {y: 0}
const wantTop = secRect.y + ((5 + stretchIn(FORMATS.standard.rh, wideBox.y)) / FORMATS.standard.frameH) * secRect.height
check('the box sits where 3:2 draws its piece', Math.abs(boxRect.y - wantTop) < 3, `${boxRect.y} vs ${wantTop}`)
const hand0 = JSON.stringify(parse((await upd(d2.id)).layout_json, {}).hand)
const rowPx = (secRect.height / FORMATS.standard.frameH) * (FORMATS.standard.rh + 2)
await page.mouse.move(boxRect.x + boxRect.width / 2, boxRect.y + boxRect.height / 2)
await page.mouse.down()
await page.mouse.move(boxRect.x + boxRect.width / 2, boxRect.y + boxRect.height / 2 + rowPx, {steps: 6})
await page.mouse.up()
await page.waitForTimeout(1500)
const moved = parse((await upd(d2.id)).layout_json, {}).hand
const mb = moved[key2].boxes[0]
check('dragging down one row on 3:2 moves the box down one module row in 16:9 units', JSON.stringify(moved) !== hand0 && [0, 10, 20].includes(mb.y) && mb.y !== wideBox.y, JSON.stringify([wideBox.y, mb.y]))

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
