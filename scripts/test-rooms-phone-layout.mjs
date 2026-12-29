/*
  Layout on a phone (spec 2026-12-16 rooms UX, section 6; plan 2026-12-17-rooms-phone-layout-slice-2).
  Phone format: Shuffle all layouts and Sets only (they reach the client's phone). 16:9 and 3:2: one page at a time,
  Try another / Keep, and an Arrange sheet that moves boxes with buttons. Desktop is untouched.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-layout.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {defaultOrder} from '../src/lib/rooms/deck/blocks.ts'
import {DEMO, roomsCall, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./

async function boot(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(DEMO)
  const call = roomsCall(page)
  let rooms = await seededRooms(page, call)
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
await page.locator('[data-pane-tabs] button:has-text("Layout")').click()
await page.waitForTimeout(1800)

// ---- Phone format: only what reaches the client's phone
const bar = page.locator('[data-layout-bar]')
// on a phone the grids, sets and looks open from the options button, so the page comes first
check('the options button is closed to begin with: the page comes first', (await bar.getByRole('radiogroup', {name: 'Sets'}).count()) === 0)
await page.locator('[data-layout-more]').click()
await page.waitForTimeout(300)
check('the Phone preview has a layout bar', (await bar.count()) === 1)
check('with Shuffle all layouts and the Sets pictures', (await bar.getByRole('button', {name: 'Shuffle all layouts'}).count()) === 1 && (await bar.getByRole('radiogroup', {name: 'Sets'}).count()) === 1)
check('and no Grid and no Try another layout (those only change the desktop pages)', (await bar.getByRole('radiogroup', {name: 'Grid'}).count()) === 0 && (await page.getByRole('button', {name: 'Try another layout'}).count()) === 0)
await bar.getByRole('button', {name: 'Shuffle all layouts'}).click()
await page.waitForTimeout(1200)
const seed1 = (await layoutOf()).phoneSeed
check('Shuffle reseeds the phone layout (phoneSeed saved)', Number.isInteger(seed1), String(seed1))
await bar.getByRole('button', {name: 'Shuffle all layouts'}).click()
await page.waitForTimeout(1200)
check('and shuffling again changes it', (await layoutOf()).phoneSeed !== seed1)
await bar.getByRole('radio', {name: 'Sets: grid'}).click()
await page.waitForTimeout(1200)
check('choosing Sets: grid is saved', (await settingsOf()).inside === 'grid', JSON.stringify(await settingsOf()))
check('no sideways scroll with the bar', (await overflow(page)) <= 0, `${await overflow(page)}px`)
const text = await bar.innerText()
check('no dot-like character in the bar', !DOTS.test(text), text)

// ---- 16:9: one page at a time
await page.locator('button:has-text("16:9")').first().click()
await page.waitForTimeout(1800)
const pb = page.locator('[data-phone-pagebar]')
const pageText = async () => (await pb.locator('[data-page-of]').innerText()).replace(/\s+/g, ' ').trim()
check('16:9 shows a page bar with "Page 1 of N"', (await pb.count()) === 1 && /^Page 1 of \d+$/.test(await pageText()), await pageText().catch(() => 'no bar'))
const total = Number((await pageText().catch(() => 'Page 1 of 0')).split(' ').pop())
check('the page rail is gone, one page is shown', (await page.locator('[data-rail-col]').count()) === 0)
check('Previous is disabled on the first page', await pb.getByRole('button', {name: 'Previous page'}).isDisabled())
await pb.getByRole('button', {name: 'Next page'}).click()
await page.waitForTimeout(600)
check('Next goes to page 2 of N', (await pageText()) === `Page 2 of ${total}`, await pageText())
check('Previous returns to page 1', await (async () => { await pb.getByRole('button', {name: 'Previous page'}).click(); await page.waitForTimeout(400); return (await pageText()) === `Page 1 of ${total}` })())
for (let i = 1; i < total; i++) { await pb.getByRole('button', {name: 'Next page'}).click(); await page.waitForTimeout(300) }
check('Next is disabled on the last page', await pb.getByRole('button', {name: 'Next page'}).isDisabled(), await pageText())
await pb.getByRole('button', {name: 'Previous page'}).click()
await page.waitForTimeout(500)
const pg = await pageText()
const before = JSON.stringify((await layoutOf()).pages || {})
await pb.getByRole('button', {name: 'Try another layout'}).click()
await page.waitForTimeout(1200)
check('Try another layout reseeds this page, or says it has one layout only', JSON.stringify((await layoutOf()).pages || {}) !== before || (await page.locator('[data-only-one]').count()) === 1, pg)
const keep = pb.getByRole('button', {name: 'Keep this layout'})
await keep.click()
await page.waitForTimeout(1000)
check('Keep this layout locks the page', ((await layoutOf()).locks || []).length === 1 && (await keep.getAttribute('aria-pressed')) === 'true')
await keep.click()
await page.waitForTimeout(1000)
check('and again unlocks it', ((await layoutOf()).locks || []).length === 0)
check('16:9 has the Grid pictures and the Shuffle button too', (await page.locator('[data-layout-bar]').getByRole('radiogroup', {name: 'Grid'}).count()) === 1 && (await page.getByRole('button', {name: 'Shuffle all layouts'}).count()) === 1)
check('no sideways scroll at 16:9', (await overflow(page)) <= 0, `${await overflow(page)}px`)

// ---- Arrange: a draft with a saved running order (a dealt page can be taken over by hand only then)
const d2 = await call(`/rooms/${hm.id}/updates`, 'POST', {})
await call(`/updates/${d2.id}`, 'PATCH', {blocks_json: JSON.stringify(defaultOrder('active'))})
await page.getByRole('button', {name: /Rooms/}).first().click() // the back bar
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: `Open update ${d2.number}`}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(1500)
await page.locator('[data-pane-tabs] button:has-text("Layout")').click()
await page.waitForTimeout(1500)
await page.locator('button:has-text("16:9")').first().click()
await page.waitForTimeout(1800)
const row2 = async () => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === d2.id)
const hand2 = async () => { const r = await row2(); try { return JSON.parse(r.layout_json || '{}').hand || {} } catch { return {} } }
check('the cover page cannot be arranged by hand (no Arrange button)', (await page.getByRole('button', {name: 'Arrange this page by hand'}).count()) === 0)
await page.getByRole('button', {name: 'Next page'}).click()
await page.waitForTimeout(800)
const sheet = page.locator('[data-arrange]')
check('a dealt page opens ready to edit by hand: the panel is already there, with a chip for each box, and no button to press first', (await sheet.count()) === 1 && (await sheet.locator('[data-arrange-box]').count()) >= 1 && (await page.getByRole('button', {name: 'Arrange this page by hand'}).count()) === 0)
await sheet.getByRole('button', {name: 'Done'}).click()
await page.waitForTimeout(500)
check('Done hides the controls for this page and the button to bring them back appears', (await page.locator('[data-arrange]').count()) === 0 && (await page.getByRole('button', {name: 'Arrange this page by hand'}).count()) === 1)
await page.getByRole('button', {name: 'Arrange this page by hand'}).click()
await page.waitForTimeout(800)
check('and pressing it opens them again', (await page.locator('[data-arrange]').count()) === 1)
check('Page earlier is disabled on page 2 (the cover always stays first, so it could not act)', await sheet.getByRole('button', {name: 'Page earlier'}).isDisabled())
await sheet.locator('[data-arrange-box]').first().click()
await sheet.getByRole('button', {name: 'Move right'}).click()
await page.waitForTimeout(1200)
const handKeys = Object.keys(await hand2())
check('the first nudge takes the page over (one hand page saved)', handKeys.length === 1, handKeys.join(','))
const xOf = async () => (await hand2())[handKeys[0]].boxes[0].x
const xr = await xOf()
await sheet.getByRole('button', {name: 'Move left'}).click()
await page.waitForTimeout(1000)
check('Move left undoes a Move right', (await xOf()) < xr, `${xr} -> ${await xOf()}`)
await sheet.getByRole('button', {name: 'Bigger'}).click()
await page.waitForTimeout(800)
await sheet.getByRole('button', {name: 'Smaller'}).click()
await page.waitForTimeout(800)
check('Bigger then Smaller leave the box inside the field', await (async () => { const b = (await hand2())[handKeys[0]].boxes[0]; return b.x + b.w <= 58 && b.y + b.h <= 28 && b.w > 0 && b.h > 0 })())
await sheet.getByRole('checkbox', {name: 'Snap to grid'}).uncheck()
await page.waitForTimeout(1000)
check('Snap to grid off is saved on the hand page', (await hand2())[handKeys[0]].free === true)
// the blue grips are kept on a phone because a finger really does drag them (real touch events, not a mouse)
const cdp = await page.context().newCDPSession(page)
const fingerDrag = async (loc, dx, dy) => {
  await loc.scrollIntoViewIfNeeded()
  const b = await loc.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]})
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: x + (dx * i) / 8, y: y + (dy * i) / 8}]}); await page.waitForTimeout(30) }
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
  await page.waitForTimeout(1200)
}
const chosen = page.frameLocator('[data-composer] iframe').first().locator('.hand-ov .hb.sel')
const box0 = async () => (await hand2())[handKeys[0]].boxes[0]
const was = await box0()
await fingerDrag(chosen.locator('.hd[data-h=right]'), -40, 0)
const narrower = await box0()
check('a finger on a grip resizes the box', narrower.w < was.w, `${was.w} -> ${narrower.w}`)
await fingerDrag(chosen, 40, 0)
check('and a finger on the box moves it', (await box0()).x > narrower.x, `${narrower.x} -> ${(await box0()).x}`)
check('the arrange panel has no sideways scroll and no dots', (await overflow(page)) <= 0 && !DOTS.test(await sheet.innerText()), await sheet.innerText())
await page.setViewportSize({width: 1500, height: 1000})
await page.waitForTimeout(1200)
check('rotating wide closes the panel and the desktop page bar takes over', (await page.locator('[data-arrange]').count()) === 0 && (await page.locator('[data-page-bar]').count()) === 1)
await page.setViewportSize({width: 390, height: 844})
await page.waitForTimeout(1200)
check('rotating back to a phone opens the controls again, as on any page you can edit by hand', (await page.locator('[data-arrange]').count()) === 1)
await page.locator('button:has-text("3:2")').first().click()
await page.waitForTimeout(1500)
check('in 3:2 a hand page is ready to edit too (boxes are kept in 16:9 units and drawn stretched)', (await page.locator('[data-arrange]').count()) === 1)
await page.locator('button:has-text("16:9")').first().click()
await page.waitForTimeout(1500)
await page.waitForTimeout(600)
check('the panel is open again on the hand page', (await page.locator('[data-arrange]').count()) === 1)
await page.getByRole('button', {name: 'Previous page'}).click()
await page.waitForTimeout(800)
check('going to another page closes the panel (its box choice belonged to the other page)', (await page.locator('[data-arrange]').count()) === 0)
await page.getByRole('button', {name: 'Next page'}).click()
await page.waitForTimeout(800)
await page.getByRole('button', {name: 'Back to automatic'}).click()
await page.waitForTimeout(1200)
check('Back to automatic removes the hand page', Object.keys(await hand2()).length === 0)

// ---- a brand new update has no saved running order yet: Arrange must still be there, and saves the order when used
const d3 = await call(`/rooms/${hm.id}/updates`, 'POST', {})
await call(`/updates/${d3.id}`, 'PATCH', {blocks_json: ''}) // as an update made before running orders existed
check('this update has no saved running order (as an update from before running orders)', !(await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === d3.id).blocks_json)
await page.getByRole('button', {name: /Rooms/}).first().click()
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: `Open update ${d3.number}`}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(1500)
await page.locator('[data-pane-tabs] button:has-text("Layout")').click()
await page.waitForTimeout(1500)
await page.locator('button:has-text("16:9")').first().click()
await page.waitForTimeout(1800)
await page.getByRole('button', {name: 'Next page'}).click()
await page.waitForTimeout(800)
await page.waitForTimeout(1500)
check('an update with no saved running order opens ready to edit too', (await page.locator('[data-arrange]').count()) === 1)
// the running order is saved with the first change (the client draws hand pages only from a saved list)
for (const name of ['Move right', 'Move down', 'Move left', 'Move up']) {
  if ((await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === d3.id).blocks_json) break
  await page.locator('[data-arrange]').getByRole('button', {name}).click().catch(() => {})
  await page.waitForTimeout(1500)
}
check('the running order is saved with the first change', !!(await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === d3.id).blocks_json)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
