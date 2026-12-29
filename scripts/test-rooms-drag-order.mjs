/*
  Putting an update's blocks, sketches and mood board picks in order by dragging (studio/tools/useDrag.ts): the one
  dragged follows the pointer and takes the place of the one it is dropped on. With a mouse at once; with a finger held
  still a moment, by real touch events, while a swipe still scrolls. A press on a button or checkbox drags nothing.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-drag-order.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {DEMO, roomsCall, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []

const page = await browser.newPage({viewport: {width: 1440, height: 1100}, hasTouch: true})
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
const mid = async (loc) => { const b = await loc.boundingBox(); return {x: b.x + b.width / 2, y: b.y + b.height / 2} }
/** a mouse drag from the middle of one thing to the middle of another */
const drag = async (from, to) => {
  await from.scrollIntoViewIfNeeded()
  const a = await mid(from), z = await mid(to)
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(z.x, z.y, {steps: 8}); await page.mouse.up()
  await page.waitForTimeout(1500)
}
const cdp = await page.context().newCDPSession(page)
/** near the top of a tile: with a finger its Remove button is 44px and covers the middle of a small one */
const upper = async (loc) => { const b = await loc.boundingBox(); return {x: b.x + b.width / 2, y: b.y + 8} }
/** a real finger: down, held still or not, moved, lifted */
const finger = async (from, dx, dy, held) => {
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [from]})
  if (held) await page.waitForTimeout(450)
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: from.x + (dx * i) / 8, y: from.y + (dy * i) / 8}]}); await page.waitForTimeout(30) }
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
  await page.waitForTimeout(1500)
}
const scrolled = () => page.evaluate(() => [...document.querySelectorAll('*')].reduce((n, e) => n + e.scrollTop, scrollY))

await tile(0).scrollIntoViewIfNeeded()
const before = await ids()
const a = await mid(tile(0)), z = await mid(tile(2))
await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(z.x, z.y, {steps: 8})
await page.waitForTimeout(300)
const carried = await mid(tile(0))
check('a sketch held follows the pointer', Math.abs(carried.x - z.x) < 3 && Math.abs(carried.y - z.y) < 3, `${carried.x},${carried.y} not ${z.x},${z.y}`)
check('and the ones it passes make room', Math.abs((await mid(tile(1))).x - a.x) < 3)
await page.keyboard.press('Escape'); await page.mouse.up()
await page.waitForTimeout(800)
check('Escape puts it back, saving nothing', (await ids()).join() === before.join() && Math.abs((await mid(tile(0))).x - a.x) < 3)
await drag(tile(0), tile(2))
check('a sketch dropped on another takes its place', (await ids()).join() === [before[1], before[2], before[0]].join(), `${before} then ${await ids()}`)

let was = await ids()
await drag(tile(0).getByRole('button', {name: /^Remove sketch/}), tile(2))
check('a press that starts on a tile’s button drags nothing', (await ids()).join() === was.join())
await tile(0).scrollIntoViewIfNeeded()
await finger(await upper(tile(0)), (await mid(tile(2))).x - (await mid(tile(0))).x, 0, true)
check('a finger held on a sketch carries it', (await ids()).join() === [was[1], was[2], was[0]].join(), `${was} then ${await ids()}`)
was = await ids()
const s0 = await scrolled()
await finger(await upper(tile(0)), 0, -200, false)
check('a swipe over a sketch scrolls and moves nothing', (await ids()).join() === was.join() && (await scrolled()) !== s0, `${s0} then ${await scrolled()}`)
await tile(0).scrollIntoViewIfNeeded()
await finger(await upper(tile(0)), 0, 0, false)
check('a tap moves nothing', (await ids()).join() === was.join())

const keys = await page.locator('[data-piece-key]').evaluateAll((els) => els.slice(0, 3).map((e) => e.getAttribute('data-piece-key')))
for (const k of keys) { await page.locator(`[data-piece-key="${k}"]`).click(); await page.waitForTimeout(600) }
await page.waitForTimeout(800)
const picked = async () => JSON.parse((await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id).board_json || '[]').map((p) => (p.a != null ? `a${p.a}` : `i${p.i}`)).join()
const pick = (k) => page.locator(`[data-pick="${k}"]`)
await drag(pick(keys[2]), pick(keys[0]))
check('a pick dragged earlier goes before the one it is dropped on', (await picked()) === [keys[2], keys[0], keys[1]].join(), await picked())
await drag(pick(keys[2]), pick(keys[1]))
check('and later, after it', (await picked()) === [keys[0], keys[1], keys[2]].join(), await picked())
await pick(keys[0]).scrollIntoViewIfNeeded()
await finger(await upper(pick(keys[0])), (await mid(pick(keys[1]))).x - (await mid(pick(keys[0]))).x, 0, true)
check('and by finger', (await picked()) === [keys[1], keys[0], keys[2]].join(), await picked())

const order = async () => JSON.parse((await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id).blocks_json).map((b) => b.type)
const block = (t) => page.locator(`[data-composer] [data-block][data-type="${t}"]`).first()
const grip = (t) => block(t).locator('[data-drag]')
const shown = () => page.locator('[data-composer] [data-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-type')))
const [, first, second] = await shown()
await grip(second).scrollIntoViewIfNeeded()
const g = await mid(grip(second))
const firstTop = (await block(first).boundingBox()).y
await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x, g.y - (g.y - firstTop) - 80, {steps: 12}); await page.mouse.up()
await page.waitForTimeout(1500)
check('a block dragged by its grip takes the place it is carried to', (await order()).indexOf(second) < (await order()).indexOf(first), (await order()).join())
was = await order()
const bar = block(second).locator('[data-bar]')
const bb = await bar.boundingBox()
await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2, bb.y + 400, {steps: 8}); await page.mouse.up()
/* with a finger the checkbox is in the opened row */
await block(second).locator('[data-open]').click()
await page.waitForTimeout(400)
await block(second).getByRole('checkbox', {name: 'Starts a new page'}).first().scrollIntoViewIfNeeded()
const cb = await mid(block(second).getByRole('checkbox', {name: 'Starts a new page'}).first())
await page.mouse.move(cb.x, cb.y); await page.mouse.down(); await page.mouse.move(cb.x, cb.y + 400, {steps: 8}); await page.mouse.up()
await page.waitForTimeout(1200)
check('a block is picked up by its grip only, not its bar or checkbox', (await order()).join() === was.join(), (await order()).join())
await grip(second).scrollIntoViewIfNeeded()
await grip(second).scrollIntoViewIfNeeded()
const under = await block(was[was.indexOf(second) + 1]).boundingBox()
await finger(await mid(grip(second)), 0, under.y + 20 - (await mid(grip(second))).y, true) // just into the next card
check('a finger held on the grip carries a block', (await order()).indexOf(second) > (await order()).indexOf(was[was.indexOf(second) + 1]), (await order()).join())

/* held at the foot of the list, the list scrolls, so a block can be carried further than the screen shows */
await grip(second).scrollIntoViewIfNeeded()
const h = await mid(grip(second))
const s1 = await scrolled()
await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x, 1095, {steps: 8})
await page.waitForTimeout(700)
check('held near the foot, what scrolls moves on', (await scrolled()) > s1, `${s1} then ${await scrolled()}`)
await page.keyboard.press('Escape'); await page.mouse.up()

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
