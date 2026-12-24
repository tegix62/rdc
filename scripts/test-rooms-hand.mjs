/*
  Hand-made pages in the composer (blocks spec section 4), on the clickable demo:
  Take over a dealt page, drag and resize its boxes (snapping, Free, text never
  over text), Push off and Pull on, "continues", the page following its block
  in the running order, Give back, and the published page on the client.

  Usage: node scripts/build-rooms-demo.mjs && BROWSER=chromium|firefox|webkit node scripts/test-rooms-hand.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
const pw = createRequire(import.meta.url)('playwright')
const engine = process.env.BROWSER || 'chromium'
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await pw[engine].launch()
const page = await browser.newPage({viewport: {width: 1500, height: 1000}})
const errors = []
// WebKit announces 'ResizeObserver loop completed with undelivered notifications' as a page error. It is a notice that a
// frame's layout needed another pass, not a failure; every other page error still counts.
page.on('pageerror', (e) => { if (!/^ResizeObserver loop completed with undelivered notifications/.test(e.message)) errors.push(e.message) })
await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
// the demo answers the admin API only once it has swapped in its fetch; asked earlier, the call reaches the real site, and Access's refusal shows as a page error in Firefox and WebKit
await page.waitForFunction(() => !String(window.fetch).includes('[native code]'), null, {polling: 250, timeout: 120000})
const A = 'https://rumeaudesign.co/api/rooms-admin'
const call = (p, method = 'GET', json) =>
  page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
let rooms = []
for (let i = 0; i < 240; i++) {
  try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch {}
  await page.waitForTimeout(500)
}
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
const full = await call(`/rooms/${hm.id}`)
const p2 = full.phases.find((p) => p.name === 'Rough sketches')
const ORDER = defaultOrder(full.room.status === 'closed' ? 'closed' : 'active')
const id = (t) => ORDER.find((b) => b.type === t).id

const para = (i) => `Paragraph ${i}. ` + 'This is a longer sentence that takes up some room on the page so the text needs real space. '.repeat(3)
const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {phaseId: p2.id, dateLabel: 'Dec 21'})
// dealt: this checks pages where sketches share with words and questions (a new update has sketches on pages of their own)
await call(`/updates/${draft.id}`, 'PATCH', {settings_json: '{"inside":"dealt"}'})
const sketches = full.items.filter((i) => i.kind === 'sketch' && i.phase_id === p2.id).slice(0, 8)
for (const it of sketches) await call(`/items/${it.id}/update`, 'POST', {updateId: draft.id})
await call(`/updates/${draft.id}`, 'PATCH', {words: Array.from({length: 3}, (_, i) => para(i + 1)).join('\n\n'), next: 'Tell me your three by Friday.'})
await call(`/rooms/${hm.id}/notes`, 'POST', {kind: 'decision', source: 'call', body: 'Keep the half-moon inside the name?', phaseId: p2.id, updateId: draft.id, isQuestion: true})
const saved = async () => {
  const u = (await call(`/rooms/${hm.id}/updates`)).find((x) => x.id === draft.id)
  return u.layout_json && u.layout_json !== '{}' ? JSON.parse(u.layout_json) : {}
}
const open = async () => {
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.frameLocator('iframe[data-preview]').locator('.fr').first().waitFor()
}
await open()
const prev = page.frameLocator('iframe[data-preview]')
const rail = page.frameLocator('iframe[data-rail]')
const nPages = () => rail.locator('section.fr').count()
const pick = async (sel) => { await rail.locator(sel).first().click(); await page.waitForTimeout(300) }
const settle = () => page.waitForTimeout(700)
const openRearrange = async () => { await page.locator('[data-composer] [data-block]').first().waitFor() }
const unit = async () => (await prev.locator('section.fr:visible').first().boundingBox()).width / 62
// drag the middle of a hand box by (dx, dy) units
const dragBox = async (i, dx, dy) => {
  await prev.locator(`[data-hbox="${i}"]`).scrollIntoViewIfNeeded()
  const b = await prev.locator(`[data-hbox="${i}"]`).boundingBox()
  const u = await unit()
  const x = b.x + b.width / 2, y = b.y + b.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + (dx * u) / 2, y + (dy * u) / 2, {steps: 3})
  await page.mouse.move(x + dx * u, y + dy * u, {steps: 3})
  await page.mouse.up()
  await settle()
}
const dragEdge = async (i, edge, dy, dx = 0) => {
  await prev.locator(`[data-hbox="${i}"] [data-h="${edge}"]`).scrollIntoViewIfNeeded()
  const h = await prev.locator(`[data-hbox="${i}"] [data-h="${edge}"]`).boundingBox()
  const u = await unit()
  const x = h.x + h.width / 2, y = h.y + h.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx * u, y + dy * u, {steps: 6})
  await page.mouse.up()
  await settle()
}
const six = {xs: [0, 10, 20, 30, 40, 50], xe: [8, 18, 28, 38, 48, 58], ys: [0, 10, 20], ye: [8, 18, 28]}

// a dealt page shows its boxes when selected; the first drag makes it a hand page, boxes where the pieces sat
const n0 = await nPages()
const dealtIdx = (await rail.locator('section.fr').evaluateAll((els) => els.map((e) => [e.getAttribute('data-key'), e.className]))).findIndex(([k, c]) => /^\d+:\d+$/.test(k) && !c.includes('loud'))
await rail.locator('section.fr').nth(dealtIdx).click()
await settle()
const shown = await prev.locator('[data-hbox]').count()
check('a selected dealt page shows its boxes', shown >= 1, String(shown))
// the first drag turns the page into a hand page: nothing above the preview or the page rail may move (Chris, 2026-12-09)
const topInScroller = (sel) => page.locator(sel).first().evaluate((el) => {
  let s = el.parentElement
  while (s && !/(auto|scroll)/.test(getComputedStyle(s).overflowY)) s = s.parentElement
  return Math.round(el.getBoundingClientRect().top - s.getBoundingClientRect().top + s.scrollTop)
})
const topsBefore = [await topInScroller('iframe[data-preview]'), await topInScroller('[data-rail-col]')]
await dragEdge(0, 'right', 0, -8)
const topsAfter = [await topInScroller('iframe[data-preview]'), await topInScroller('[data-rail-col]')]
check('the first drag leaves the preview and the page rail where they were', JSON.stringify(topsBefore) === JSON.stringify(topsAfter), JSON.stringify([topsBefore, topsAfter]))
check('and the hand editor is there for the page', (await page.locator('[data-hand-editor]').count()) === 1)
let L = await saved()
const hk = Object.keys(L.hand ?? {})[0]
check('dragging saves a hand page with boxes', !!hk && L.hand[hk].boxes.length === shown, JSON.stringify(L.hand))
const h0 = L.hand[hk]
check('its boxes are all in the field', h0.boxes.every((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= 58 && b.y + b.h <= 28))
check('the boxes show on the preview', (await prev.locator('[data-hbox]').count()) === h0.boxes.length)

// Back to automatic: the page deals as before
await page.getByRole('button', {name: 'Back to automatic'}).first().click()
await settle()
L = await saved()
check('Back to automatic removes the hand page', !L.hand, JSON.stringify(L.hand))
check('and the page deals as before', (await nPages()) === n0)

// a made page: words (long) and the next panel, side by side; then a tall one for continues
const mk = async (hand) => {
  await call(`/updates/${draft.id}`, 'PATCH', {layout_json: JSON.stringify({seed: 5, pages: {}, locks: [], phoneSeed: 5, hand})})
  await page.click('#bar [data-view="studio"]')
  await open()
}
await mk({hq1: {after: null, boxes: [{block: id('words'), part: [0, 3], x: 0, y: 0, w: 18, h: 28}, {block: id('next'), x: 20, y: 0, w: 18, h: 8}]}})
await pick('section.fr[data-key$=":hq1"]')
check('the page being made lists what is on it', (await page.locator('[data-hand-editor] [data-hand-row]').count()) === 2)

// a drag snaps to the lattice, size kept
await dragBox(1, 1.3, 11.4)
L = await saved()
let b1 = L.hand.hq1.boxes[1]
check('a drag moves the saved box onto a column and a module row, size kept',
  (six.xs.includes(b1.x) || six.xe.includes(b1.x + b1.w)) && (six.ys.includes(b1.y) || six.ye.includes(b1.y + b1.h)) && b1.w === 18 && b1.h === 8 && b1.y > 0, JSON.stringify(b1))

// Snap to grid off: by the raw amount
await page.getByLabel('Snap to grid').uncheck()
await settle()
const before = (await saved()).hand.hq1.boxes[1]
await dragBox(1, 0, 3)
b1 = (await saved()).hand.hq1.boxes[1]
check('Snap to grid off is saved', (await saved()).hand.hq1.free === true)
check('and a drag moves by the raw amount, on a half unit', Math.abs(b1.y - before.y - 3) <= 0.5 && b1.y * 2 === Math.round(b1.y * 2) && b1.x === before.x, `${JSON.stringify(before)} -> ${JSON.stringify(b1)}`)
await page.getByLabel('Snap to grid').check()
await settle()

// text over text: the drag stops at the edge (as in the Layouts tool), never on top
const b0 = (await saved()).hand.hq1.boxes[0]
await dragBox(1, -20, -(b1.y))
const tt = (await saved()).hand.hq1.boxes
const lies = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
check('text dragged at text stops at its edge, never over it', !lies(tt[0], tt[1]) && JSON.stringify(tt[0]) === JSON.stringify(b0), JSON.stringify(tt))

// push a block off and pull it back
await page.getByRole('button', {name: /Move (Next|What happens next) off this page/}).click()
await settle()
check('Move off this page leaves the other box in place', (await saved()).hand.hq1.boxes.length === 1 && JSON.stringify((await saved()).hand.hq1.boxes[0]) === JSON.stringify(b0))
await page.getByRole('button', {name: 'Add to this page'}).click()
await page.getByRole('menuitem', {name: /What happens next|^Next/}).first().click()
await settle()
check('Add to this page puts it back on free space', (await saved()).hand.hq1.boxes.length === 2 && (await saved()).hand.hq1.boxes[1].block === id('next'))

// shorten the words box below its text: it continues
const pagesBefore = await nPages()
await dragEdge(0, 'bottom', -22)
const wb = (await saved()).hand.hq1.boxes[0]
check('the box is shorter', wb.h < 28, JSON.stringify(wb))
check('it says it continues, and the preview has another page', (await prev.getByText('continues').count()) >= 1 && (await nPages()) > pagesBefore, `${await nPages()} vs ${pagesBefore}`)

// the page follows its block in the running order
await mk({hq1: {after: id('words'), boxes: [{block: id('next'), x: 0, y: 0, w: 18, h: 8}]}})
const keyOrder = async () => rail.locator('section.fr').evaluateAll((els) => els.map((e) => e.getAttribute('data-key') + (e.querySelector('img') ? '*' : '')))
const k1 = await keyOrder()
await openRearrange()
await page.locator('[data-block][data-type="set"] [data-drag]').dragTo(page.locator('[data-block][data-type="words"]'))
await settle()
const k2 = await keyOrder()
const at = (ks) => ks.findIndex((k) => k.includes(':hq1'))
check('the hand page is drawn right after the cover (the words ride it)', at(k1) === 1, k1.join(','))
check('moving its block moves the page with it', at(k2) > at(k1), `${k1} / ${k2}`)

// Save as setup keeps the hand pages' positions; a new update started from it has them
await mk({hq1: {after: id('words'), boxes: [{block: id('words'), part: [0, 2], x: 0, y: 0, w: 18, h: 18}, {block: id('next'), x: 20, y: 0, w: 18, h: 8}]}})
await openRearrange()
if (!(await page.locator('[data-setups]').evaluate((e) => e.open))) await page.locator('[data-setups] summary').click()
await page.getByRole('button', {name: 'Save as setup'}).click()
await page.locator('form').getByRole('textbox').fill('Hand setup')
await page.getByRole('button', {name: 'OK', exact: true}).click()
await page.waitForTimeout(600)
const su = (await call('/templates/Brand%20identity/setups')).find((x) => x.name === 'Hand setup')
check('the setup keeps the hand page, positions only', !!su?.hand?.hq1 && su.hand.hq1.boxes.length === 2 && su.hand.hq1.boxes.every((b) => !('part' in b)), JSON.stringify(su?.hand))
await page.getByRole('button', {name: 'New update', exact: true}).click()
await page.waitForTimeout(800)
await page.waitForSelector('[data-composer]')
await openRearrange()
if (!(await page.locator('[data-setups]').evaluate((e) => e.open))) await page.locator('[data-setups] summary').click()
await page.getByLabel('Start from').selectOption({label: 'Hand setup'})
await page.waitForTimeout(800)
await prev.locator('section.fr').first().waitFor()
const ups = await call(`/rooms/${hm.id}/updates`)
const fresh = ups.reduce((a, b) => (a.number > b.number ? a : b))
const fl = JSON.parse(fresh.layout_json)
check('the new update has the hand page in its layout', fl.hand?.hq1?.boxes.length === 2, fresh.layout_json)
check('a page with nothing to show is not drawn', (await prev.locator('section.fr[data-key$=":hq1"]').count()) === 0)
await call(`/updates/${fresh.id}`, 'PATCH', {words: para(1), next: 'Soon.'})
await page.getByRole('button', {name: 'Open update 1', exact: true}).click()
await page.waitForTimeout(400)
await page.getByRole('button', {name: `Open update ${fresh.number}`}).click()
await prev.locator('section.fr').first().waitFor()
check('and once there is something to show, the preview draws it', (await prev.locator('section.fr[data-key$=":hq1"]').count()) === 1)

// the client: publish, then the desktop deck draws the hand page and the phone does not
await mk({hq1: {after: null, boxes: [{block: id('next'), x: 0, y: 0, w: 18, h: 8}]}})
await call(`/updates/${draft.id}/publish`, 'POST', {})
await page.click('#bar [data-view="client"]')
await page.click('#bar [data-room="halfmoon-coffee"]')
await page.waitForSelector('#room .fr', {timeout: 20000})
check('the client’s desktop page draws the hand page', (await page.locator(`#room section.fr[data-key$=":hq1"]`).count()) === 1)
await page.setViewportSize({width: 390, height: 844})
await page.click('#bar [data-view="client"]')
await page.waitForSelector('#room .ph', {timeout: 20000})
check('and the phone does not', (await page.locator('#room .ph [data-key$=":hq1"]:visible').count()) === 0)
// back to a desktop window: the rest of this file drives the desktop composer (on a phone only the open pane is mounted, so the preview frame would not exist)
await page.setViewportSize({width: 1500, height: 1000})

// "Try another layout" is never silent: the page changes, or it says there is only one way (Chris, 2026-12-09)
{
  // a bare update: its pages hold one piece each, so some have only one way to be laid out
  const bare = await call(`/rooms/${hm.id}/updates`, 'POST', {phaseId: p2.id})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${bare.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await prev.locator('.fr:visible').first().waitFor() // whichever page is picked (the last update's pick can carry over)
  const sig = () => prev.locator('section.fr:visible').first().evaluate((el) => [...el.querySelectorAll('[data-piece]')].map((e) => `${e.dataset.piece}:${e.getAttribute('style')}`).join('|'))
  const keys = await rail.locator('section.fr').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
  let silent = [], told = 0, changed = 0
  for (let i = 0; i < keys.length; i++) {
    if (!/^\d+:\d+$/.test(keys[i])) continue
    await rail.locator('section.fr').nth(i).click(); await page.waitForTimeout(300)
    const btn = page.getByRole('button', {name: 'Try another layout'})
    if (!(await btn.count()) || !(await btn.isEnabled())) continue
    const before = await sig()
    await btn.click()
    for (let w = 0; w < 20 && (await sig()) === before && !(await page.locator('[data-only-one]').count()); w++) await page.waitForTimeout(150) // a slow machine redraws late
    if ((await sig()) !== before) changed++
    else if (await page.locator('[data-only-one]').count()) told++
    else silent.push(keys[i])
  }
  check('Try another layout either changes the page or says there is only one way', silent.length === 0 && changed + told >= 1, JSON.stringify({silent, told, changed}))
}

check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
