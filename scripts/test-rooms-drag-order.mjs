/*
  Putting an update's sketches and its mood board picks in order by dragging, on a computer: the one dragged takes the
  place of the one it is dropped on, and is faded (sketches) while it is held.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-drag-order.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {DEMO, roomsCall, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []

const page = await browser.newPage({viewport: {width: 1440, height: 1100}})
page.setDefaultTimeout(15000)
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(DEMO)
const call = roomsCall(page)
let rooms = await seededRooms(page, call)
await page.waitForTimeout(1500)
rooms = await call('/rooms')
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
await call(`/updates/${draft.id}`, 'PATCH', {blocks_json: JSON.stringify([{id: 'b1', type: 'cover'}, {id: 'b2', type: 'set'}, {id: 'b3', type: 'board'}]), board_json: '[]'})
await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(1500)
for (const [t, name] of [['set', 'Sketches'], ['board', 'Mood board']]) {
  if (await page.locator(`[data-block][data-type="${t}"]`).count()) continue
  await page.getByRole('button', {name: 'Add a block'}).click()
  await page.getByRole('button', {name}).or(page.getByRole('menuitem', {name})).first().click()
}
await page.evaluate(async () => {
  const dt = new DataTransfer()
  for (const name of ['s1.png', 's2.png', 's3.png']) {
    const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30)
    dt.items.add(new File([await new Promise((r) => c.toBlob(r, 'image/png'))], name, {type: 'image/png'}))
  }
  document.querySelector('[data-sketch-drop]').dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}))
})
await page.locator('[data-upload-go]').click()
await page.waitForSelector('[data-upload="done"]')
await page.waitForTimeout(800)

const ids = async () => (await call(`/rooms/${hm.id}`)).items.filter((i) => i.update_id === draft.id && i.kind === 'sketch' && !i.deleted).sort((a, b) => a.number - b.number).map((i) => i.id)
const tile = (i) => page.locator('[data-sketch]').nth(i)
const before = await ids()
await tile(0).evaluate((el) => el.dispatchEvent(new DragEvent('dragstart', {dataTransfer: new DataTransfer(), bubbles: true})))
await page.waitForTimeout(200)
check('a sketch held is faded', (await tile(0).evaluate((e) => e.style.opacity)) === '0.4' && (await tile(1).evaluate((e) => e.style.opacity)) === '1')
await tile(0).evaluate((el) => el.dispatchEvent(new DragEvent('dragend', {bubbles: true})))
await page.waitForTimeout(200)
check('and not once let go', (await tile(0).evaluate((e) => e.style.opacity)) === '1')
await tile(0).dragTo(tile(2))
await page.waitForTimeout(1500)
check('a sketch dropped on another takes its place', (await ids()).join() === [before[1], before[2], before[0]].join(), `${before} then ${await ids()}`)

const keys = await page.locator('[data-piece-key]').evaluateAll((els) => els.slice(0, 3).map((e) => e.getAttribute('data-piece-key')))
for (const k of keys) { await page.locator(`[data-piece-key="${k}"]`).click(); await page.waitForTimeout(600) }
await page.waitForTimeout(800)
const picked = async () => JSON.parse((await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id).board_json || '[]').map((p) => (p.a != null ? `a${p.a}` : `i${p.i}`)).join()
await page.locator(`[data-pick="${keys[2]}"]`).dragTo(page.locator(`[data-pick="${keys[0]}"]`))
await page.waitForTimeout(1200)
check('a pick dragged earlier goes before the one it is dropped on', (await picked()) === [keys[2], keys[0], keys[1]].join(), await picked())
await page.locator(`[data-pick="${keys[2]}"]`).dragTo(page.locator(`[data-pick="${keys[1]}"]`))
await page.waitForTimeout(1200)
check('and later, after it', (await picked()) === [keys[0], keys[1], keys[2]].join(), await picked())

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
