/*
  The Rooms tool's phone shell (spec 2026-12-16 rooms UX; plan 2026-12-16-rooms-phone-shell-slice-1):
  one block row open at a time, a bottom Edit/Preview + Send bar, a Home grouped by status.
  Desktop stays exactly as it was (the old block list, the old room list).

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-ui.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {openDemo, openDraft, phoneView} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []

async function boot(viewport, mobile) {
  const {page, call, rooms} = await openDemo(browser, errors, {viewport, mobile, timeout: 6000, settle: 0})
  return {page, call, rooms}
}
const order = (page) => page.evaluate(() => [...document.querySelectorAll('[data-phone-blocks] [data-block]')].map((e) => e.getAttribute('data-type')))
const rowOf = (page, type) => page.locator(`[data-phone-blocks] [data-block][data-type="${type}"]`).first()
const head = (page, type) => rowOf(page, type).locator('[data-row-head]')
/** a tap, the way a thumb would: scrolled to the middle of the screen first (the sticky Send bar can sit over a row at the very bottom) */
const tap = async (loc) => { await loc.evaluate((el) => el.scrollIntoView({block: 'center'})); await loc.click() }
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

// ---- the phone, 390 wide
const S = await boot({width: 390, height: 844}, true)
const {page} = S
// ---- Home on a phone: grouped by status, a big New room button, a tap opens the room
await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().waitFor()
const liveRooms = await S.call('/rooms') // read again: the demo is still seeding when the list first has every room
const wantGroups = ['active', 'pitch', 'closed'].filter((s) => liveRooms.some((r) => r.status === s || (s === 'active' && !['active', 'pitch', 'closed'].includes(r.status)))).map((s) => ({active: 'Active', pitch: 'Pitches', closed: 'Closed'}[s]))
const gotGroups = await page.locator('[data-list-group]').allInnerTexts()
check('Home groups the rooms under Active, Pitches and Closed (empty groups left out)', JSON.stringify(gotGroups.map((t) => t.trim())) === JSON.stringify(wantGroups), `${gotGroups} vs ${wantGroups}`)
const nw = await page.locator('[data-room-list] [data-new="room"]').evaluate((e) => ({label: e.getAttribute('aria-label'), plus: !!e.querySelector('[data-plus]'), words: e.innerText.trim(), by: e.parentElement.innerText.trim(), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width}))
check('New room is the plus by Active, 44px, no words, still labelled', nw.label === 'New room' && nw.plus && nw.words === '' && nw.by === 'Active' && nw.h >= 44 && nw.w >= 44, JSON.stringify(nw))
check('every room row is at least 44px', await page.locator('[data-list-room]').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
check('Home has no sideways scroll', (await overflow(page)) <= 0)
// keyboard focus must be visible on the new buttons (spec section 3: the site's 2px ring)
const ringOf = async (sel) => {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate((q) => !!document.activeElement?.matches(q), sel)) break
  }
  return page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return `${cs.outlineStyle} ${cs.outlineWidth}` })
}
check('keyboard focus shows a 2px outline on New room', (await ringOf('[data-room-list] [data-new="room"]')) === 'solid 2px', await ringOf('[data-room-list] [data-new="room"]'))
check('and on a room row', (await ringOf('[data-list-room]')) === 'solid 2px', await ringOf('[data-list-room]'))
check('Settings & templates is still on Home', (await page.getByRole('button', {name: 'Settings & templates'}).count()) === 1)
await openDraft(S)
check('tapping a room opened it, with one bar: back, then the name', (await page.locator('[data-tool-bar]').count()) === 1 && (await page.locator('[data-tool-bar] [data-back]').getAttribute('aria-label')) === 'Rooms' && (await page.locator('[data-tool-bar] [data-room-name]').innerText()).replace(/\s+/g, ' ') === 'Halfmoon Coffee')

const rows = await page.locator('[data-phone-blocks] [data-block]').count()
check('the phone form lists its blocks as rows in [data-phone-blocks]', rows >= 3, `rows=${rows}`)
check('each row keeps the desktop attributes (data-block-id and data-type)', await page.evaluate(() => { const rs = [...document.querySelectorAll('[data-phone-blocks] [data-block]')]; return rs.length > 0 && rs.every((e) => e.getAttribute('data-block-id') && e.getAttribute('data-type')) }))
check('the cover is listed first', (await order(page))[0] === 'cover')
check('no row is open at first', (await page.locator('[data-phone-blocks] [data-row-open]').count()) === 0)

await head(page, 'set').click()
check('tapping Sketches opens exactly that row', (await page.locator('[data-phone-blocks] [data-row-open]').count()) === 1 && (await rowOf(page, 'set').getAttribute('data-row-open')) !== null)
await head(page, 'words').click()
check('tapping Text closes Media and opens only Text', (await page.locator('[data-phone-blocks] [data-row-open]').count()) === 1 && (await rowOf(page, 'words').getAttribute('data-row-open')) !== null && (await rowOf(page, 'set').getAttribute('data-row-open')) === null)

const w = rowOf(page, 'words')
check('an open row shows its editor and its controls', (await w.locator('textarea').count()) === 1
  && (await w.getByRole('checkbox', {name: 'Starts a new page'}).count()) === 1
  && (await w.getByRole('button', {name: 'Move up'}).count()) === 1 && (await w.getByRole('button', {name: 'Move down'}).count()) === 1
  && (await w.getByRole('button', {name: 'Wording'}).count()) === 1 && (await w.getByRole('button', {name: 'Remove'}).count()) === 1)
check('a closed row shows no controls', (await rowOf(page, 'set').getByRole('button', {name: 'Move up'}).count()) === 0 && (await rowOf(page, 'set').locator('textarea').count()) === 0)

const before = await order(page)
await w.getByRole('button', {name: 'Move down'}).click()
await page.waitForTimeout(500)
const after = await order(page)
const expected = [...before]; const wi = expected.indexOf('words'); if (wi >= 0 && wi < expected.length - 1) [expected[wi], expected[wi + 1]] = [expected[wi + 1], expected[wi]]
check('Move down swaps Text with the row below it', JSON.stringify(after) === JSON.stringify(expected), `${before} -> ${after}`)

// a long summary must wrap, never scroll the page sideways or end in dots (Review Focus 2)
await w.locator('textarea').fill('Here are my first sketches, they build on the coffee tins you liked. '.repeat(7))
await w.locator('textarea').blur()
await page.waitForTimeout(800)
await tap(head(page, 'words')) // close it so its summary shows
for (const width of [390, 360]) {
  await page.setViewportSize({width, height: 800})
  await page.waitForTimeout(300)
  check(`no sideways scroll at ${width}px with a 400-character summary`, (await overflow(page)) <= 0, `${await overflow(page)}px`)
}
await page.setViewportSize({width: 390, height: 844})
const bad = await page.evaluate(() => {
  const out = []
  for (const e of document.querySelectorAll('[data-phone-blocks] *')) {
    if (e instanceof HTMLInputElement) continue
    const cs = getComputedStyle(e)
    if (cs.textOverflow === 'ellipsis') out.push('ellipsis ' + e.tagName)
    if (parseFloat(cs.opacity) < 1) out.push('opacity ' + e.tagName)
    if (e.tagName !== 'svg' && e.tagName !== 'path' && parseFloat(cs.borderTopLeftRadius) > 0) out.push('radius ' + e.tagName)
  }
  return out.slice(0, 5)
})
check('the rows use no ellipsis truncation, no transparency, no rounded corners', bad.length === 0, bad.join(', '))

// the bottom bar: Contents and Send, over the list and over the pages, pinned to the bottom of the screen
const barBottom = () => page.evaluate(() => { const b = document.querySelector('[data-phone-bar]'); return b ? Math.round(b.getBoundingClientRect().bottom) - innerHeight : null })
const barInfo = () => page.evaluate(() => { const b = document.querySelector('[data-phone-bar]'); return b ? {contents: b.querySelector('[data-contents]')?.getAttribute('aria-pressed'), plus: !!b.querySelector('[data-add]'), send: [...b.querySelectorAll('button')].some((x) => /^Send/.test(x.textContent || ''))} : null })
await page.evaluate(() => scrollTo(0, 0))
const info1 = await barInfo()
check('a bottom bar holds Contents and Send over the list', !!info1 && info1.contents === 'true' && info1.send, JSON.stringify(info1))
check('the bar sits on the bottom edge of the screen at the top of the page', (await barBottom()) === 0, String(await barBottom()))
await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
check('and at the bottom of the page', (await barBottom()) === 0, String(await barBottom()))
check('there are no Content and Layout tabs', (await page.locator('[data-pane-tabs]').count()) === 0)
await page.evaluate(() => scrollTo(0, 0))
await phoneView(page, 'pages')
await page.waitForTimeout(1500)
const info2 = await barInfo()
check('the pages show the same bar, with the plus', !!info2 && info2.contents === 'false' && info2.plus && info2.send && (await barBottom()) === 0, JSON.stringify(info2) + ' ' + (await barBottom()))
check('no sideways scroll in Preview', (await overflow(page)) <= 0, `${await overflow(page)}px`)
await phoneView(page, 'list')
await page.waitForTimeout(800)
check('back in Edit the rows are there again', (await page.locator('[data-phone-blocks] [data-block]').count()) >= 3)

// editing on the page: the plus adds, and what is added opens in a sheet from the bottom
await phoneView(page, 'pages')
await page.waitForTimeout(800)
await page.locator('[data-phone-bar] [data-add]').click()
await page.locator('[data-element-chooser] [data-choose="note"]').click()
await page.waitForTimeout(800)
const sheet = await page.locator('[data-block-panel]').boundingBox()
check('the plus on the pages adds Text and opens it in a sheet at the bottom, full width', !!sheet && sheet.width === 390 && Math.round(sheet.y + sheet.height) === 844, JSON.stringify(sheet))
await page.locator('[data-block-panel] textarea').first().fill('Typed on the page')
await page.locator('[data-block-panel] textarea').first().blur()
await page.waitForTimeout(900)
check('its words show on the page', await page.frameLocator('iframe[data-preview]').getByText('Typed on the page').first().isVisible())
check('no sideways scroll with the sheet open', (await overflow(page)) <= 0, `${await overflow(page)}px`)
await page.locator('[data-panel-close]').click()
// a finger on the block (its edge, not the words, which are typed in)
await page.frameLocator('iframe[data-preview]').locator('[data-bid]', {hasText: 'Typed on the page'}).first().evaluate((e) => { const r = e.getBoundingClientRect(); for (const type of ['pointerdown', 'pointerup']) e.dispatchEvent(new PointerEvent(type, {pointerId: 5, pointerType: 'touch', bubbles: true, clientX: r.left + 2, clientY: r.top + 2})) })
await page.waitForTimeout(500)
await page.locator('[data-edit-block]').click()
check('a piece tapped on the page has Edit, which opens its settings', (await page.locator('[data-block-panel][data-type="note"]').count()) === 1)
await page.locator('[data-block-panel] [data-remove-block]').click()
await page.getByRole('button', {name: 'Remove', exact: true}).last().click({timeout: 2000}).catch(() => {})
await page.waitForTimeout(600)
check('and Remove takes it away', (await page.locator('[data-block-panel]').count()) === 0)
await page.waitForTimeout(400)
const put = page.locator('[data-phone-blockbar]')
if (await put.count()) { await page.mouse.click(5, 300); await page.waitForTimeout(300) }
await phoneView(page, 'list')
await page.waitForTimeout(800)

// Add brings in a block that is in the order but hidden (empty) and opens it, as it does for a brand new one
await page.getByRole('button', {name: 'Add a block'}).click()
await page.getByRole('button', {name: 'Next steps', exact: true}).click()
await page.waitForTimeout(600)
check('Add on a hidden block type (Next steps) shows it and opens its row', (await order(page)).includes('next') && (await rowOf(page, 'next').getAttribute('data-row-open')) !== null, String(await order(page)))
const openRows = await page.locator('[data-phone-blocks] [data-row-open]').count()
check('and only that row is open', openRows === 1, `open=${openRows}`)

// Remove: one tap, and Undo
await page.getByRole('button', {name: 'Add a block'}).click()
await page.getByRole('button', {name: 'Text', exact: true}).click()
await page.waitForTimeout(500)
check('a note block was added as a row', (await order(page)).includes('note'))
check('a block brought in with Add opens at once', (await rowOf(page, 'note').getAttribute('data-row-open')) !== null)
await rowOf(page, 'note').getByRole('button', {name: 'Remove', exact: true}).click()
await page.waitForTimeout(500)
check('one tap on Remove takes the block away', !(await order(page)).includes('note'), String(await order(page)))
const bar = await page.locator('[data-tool-bar] [data-undo]').boundingBox()
check('Undo is in the bar at the top, 44px', !!bar && bar.width >= 44 && bar.height >= 44 && bar.y >= 0 && bar.y < 120, JSON.stringify(bar))
await page.locator('[data-undo]').click(); await page.waitForTimeout(500)
check('and Undo brings it back', (await order(page)).includes('note'), String(await order(page)))
await page.locator('[data-redo]').click(); await page.waitForTimeout(500)
check('Redo takes it away again', !(await order(page)).includes('note'))

// "What they said": the decision checkbox is a plain, small native box (a Sanity UI one sat in an invisible full-size input on a real iPhone,
// where taps anywhere kept toggling it), and only the box and its own label toggle it
await page.evaluate(() => scrollTo(0, 0))
await page.getByRole('button', {name: 'Manage'}).first().click()
await page.waitForTimeout(600)
await page.locator('[data-phone-manage]').getByRole('button', {name: /What they said/}).click()
await page.waitForTimeout(800)
const dec = page.locator('label', {hasText: 'This is a decision'}).first()
const decInfo = await dec.evaluate((l) => { const i = l.querySelector('input[type=checkbox]'); const r = i ? i.getBoundingClientRect() : null; return {plain: !!i && !l.querySelector('[data-ui="Checkbox"]'), w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0, pos: i ? getComputedStyle(i).position : '', opacity: i ? getComputedStyle(i).opacity : ''} })
check('the decision checkbox is a plain native box, 20 to 44px, in the flow, fully opaque', decInfo.plain && decInfo.w >= 20 && decInfo.w <= 44 && decInfo.h >= 20 && decInfo.h <= 44 && decInfo.pos === 'static' && decInfo.opacity === '1', JSON.stringify(decInfo))
const decChecked = () => dec.locator('input[type=checkbox]').isChecked()
await page.locator('textarea[aria-label="What they said"]').tap()
const startChecked = await decChecked()
for (const target of [page.locator('textarea[aria-label="What they said"]'), page.locator('[data-sheet-title]'), page.locator('[data-tool-bar]')]) {
  await target.tap()
  await page.waitForTimeout(200)
}
check('tapping the box, the screen title and the bar leaves the decision as it was', (await decChecked()) === startChecked)
await dec.locator('span, p, div').filter({hasText: 'This is a decision'}).last().tap()
check('tapping its own label toggles it', (await decChecked()) === !startChecked)
// back to the room: Manage is a screen of its own now
await page.locator('[data-sheet-back]').click()
await page.locator('[data-phone-manage]').getByRole('button', {name: 'Done'}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(1200)

// rotating past 700px with a row open: the desktop list takes over, no crash (Review Focus 4)
await tap(head(page, 'words'))
await page.setViewportSize({width: 1500, height: 1000})
await page.waitForTimeout(800)
check('wide again: the desktop block list is back and the phone rows are gone', (await page.locator('[data-composer] [data-bar]').count()) > 0 && (await page.locator('[data-phone-blocks]').count()) === 0)

// ---- desktop guard: the same list, over the room from the bar's back arrow
const D = await boot({width: 1500, height: 1000}, false)
await openDraft(D)
await D.page.locator('[data-tool-bar] [data-back]').click()
check('on a computer the same list opens over the room, with New room and Settings & templates', (await D.page.locator('[data-list-away] [data-room-list] [data-new="room"]').count()) === 1 && (await D.page.getByRole('button', {name: 'Settings & templates'}).count()) === 1 && (await D.page.locator('[data-composer]').count()) === 1)
await D.page.keyboard.press('Escape')
check('desktop keeps the old block list (data-bar rows) and no phone rows', (await D.page.locator('[data-composer] [data-bar]').count()) > 0 && (await D.page.locator('[data-phone-blocks]').count()) === 0)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
