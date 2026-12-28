/*
  The composer (blocks spec §3, mockups A and B), on the clickable demo: the
  running order as a list, one live preview drawn by the client's own code,
  wording with suggestions, own pages, a note block, and words kept when Chris
  leaves mid-typing.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-composer.mjs
  (local check, like test-rooms-demo.mjs: build-check has no browser; test-rooms-deck.yml runs it.)
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1500, height: 1000}})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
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

// A draft with something in it: eight sketches, words, one question.
const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {phaseId: p2.id, dateLabel: 'Dec 20'})
const sketches = full.items.filter((i) => i.kind === 'sketch' && i.phase_id === p2.id).slice(0, 8)
for (const it of sketches) await call(`/items/${it.id}/update`, 'POST', {updateId: draft.id})
await call(`/updates/${draft.id}`, 'PATCH', {words: 'Round two: three of your picks, developed.', next: 'Tell me your three by Friday.'})
await call(`/rooms/${hm.id}/notes`, 'POST', {kind: 'decision', source: 'call', body: 'Keep the half-moon inside the name?', phaseId: p2.id, updateId: draft.id, isQuestion: true})
await call('/templates/Brand%20identity/suggestions', 'PUT', {suggestions: {yes: ['Sounds right']}})

await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
await page.waitForSelector('[data-composer]')

const rows = page.locator('[data-composer] [data-block]')
const openRearrange = async () => { await rows.first().waitFor() }
await openRearrange()
check('Rearrange lists the update’s blocks with something to show, cover first', (await rows.count()) >= 4 && (await rows.first().getAttribute('data-type')) === 'cover', String(await rows.count()))
const prev = page.frameLocator('iframe[data-preview]')
// the rail draws every page small; the big preview shows the selected one
const rail = page.frameLocator('iframe[data-rail]')
await rail.locator('.fr').first().waitFor()
const pagesOf = () => rail.locator('.fr').count()
const textOf = async () => (await rail.locator('.room').first().innerText()).replace(/\s+/g, ' ')
const n0 = await pagesOf()
check('the preview draws the update’s pages', n0 >= 3, String(n0))
check('the draft’s words are in the preview', (await textOf()).includes('three of your picks'))

// a block with nothing to show is left out of the list
check('a block with nothing to show is not listed', (await page.locator('[data-block][data-type="video"]').count()) === 0 && (await page.locator('[data-block][data-type="questions"]').count()) === 1)

// drag the last block up: the preview changes
const before = await textOf()
await page.locator('[data-block][data-type="next"] [data-drag]').dragTo(page.locator('[data-block][data-type="set"]'))
await page.waitForTimeout(500)
const order = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-type')))
check('dragging moves the block', order.indexOf('next') < order.indexOf('set'), order.join(','))
check('and the preview follows', (await textOf()) !== before)

// add a note
await page.getByRole('button', {name: 'Add a block'}).click()
await page.getByRole('menuitem', {name: 'Text', exact: true}).click()
const note = page.locator('[data-block][data-type="note"]')
await note.getByLabel('Heading').fill('About the colours')
await note.getByLabel('Text').fill('These are first thoughts, not a palette.')
await note.getByLabel('Text').blur()
await page.waitForTimeout(500)
check('a note shows in the preview', (await textOf()).includes('About the colours') && (await textOf()).includes('first thoughts'))

// reword Yes through a suggestion
await page.locator('[data-block][data-type="questions"] [data-open]').click()
const yes = page.locator('[data-wording="yes"]')
await yes.getByRole('button', {name: 'Suggestions'}).click()
await page.getByRole('menuitem', {name: 'Sounds right'}).click()
await page.waitForTimeout(300)
check('the Yes button in the preview takes the suggestion', (await rail.locator('button[data-answer][data-v="yes"]').first().innerText()).trim() === 'Sounds right')

// starts a new page
const pagesBefore = await pagesOf()
await page.locator('[data-block][data-type="questions"]').getByRole('checkbox', {name: 'Starts a new page'}).click()
await page.waitForTimeout(500)
check('turning on Starts a new page adds a page', (await pagesOf()) > pagesBefore, `${pagesBefore} -> ${await pagesOf()}`)

// removing a block asks nothing: Undo brings it back, with its place and its words
await page.locator('[data-block][data-type="words"] [data-open]').click()
await page.locator('[data-block][data-type="words"]').getByRole('button', {name: 'Remove'}).click()
await page.waitForTimeout(400)
const orderNow = () => page.locator('[data-composer] [data-block]').evaluateAll((els) => els.map((e) => e.dataset.type).join())
const savedOrder = async () => JSON.parse((await call(`/updates/${draft.id}`, 'PATCH', {})).blocks_json).map((b) => b.type).join()
const without = await orderNow()
check('removing a block takes it away at once, with no question', !without.includes('words') && (await page.getByRole('dialog').count()) === 0, without)
await page.locator('[data-undo]').click(); await page.waitForTimeout(500)
check('Undo brings it back, on the page and in what is saved', (await orderNow()).includes('words') && (await savedOrder()).includes('words'), await orderNow())
await page.locator('[data-redo]').click(); await page.waitForTimeout(400)
check('Redo takes it away again', (await orderNow()) === without)
await page.locator('[data-room-header]').click({position: {x: 5, y: 5}})
await page.keyboard.press('Control+z'); await page.waitForTimeout(500)
check('Ctrl+Z is Undo too', (await orderNow()).includes('words') && (await savedOrder()).includes('words'))
{ // the keys work wherever the last press was: on the pages, on a tick, in a box nothing was typed in
  const start = await orderNow(), move = async () => { await page.locator('[data-composer] [data-block][data-type="words"]').getByRole('button', {name: 'Move down'}).click(); await page.waitForTimeout(350) }
  const back = async () => { await page.keyboard.press('Control+z'); await page.waitForTimeout(400); return (await orderNow()) === start }
  for (const [name, frame] of [['the list of pages', rail], ['the page', prev]]) {
    await move()
    await frame.locator('.fr:visible').first().click({position: {x: 5, y: 5}}); await page.waitForTimeout(200)
    check(`Ctrl+Z works after a press on ${name}`, (await orderNow()) !== start && await back())
  }
  await move(); await page.getByLabel('Your words', {exact: true}).focus()
  check('and with the cursor in a box nothing was typed in', await back())
  const tick = page.getByRole('checkbox', {name: 'Starts a new page'}).first(), was = await tick.isChecked()
  await tick.click(); await page.waitForTimeout(300); await page.keyboard.press('Control+z'); await page.waitForTimeout(400)
  check('and after a tick', (await tick.isChecked()) === was)
}
{ // pressed quickly: what is saved ends as what is shown
  const start = await orderNow()
  await page.evaluate(async () => { for (let i = 0; i < 6; i++) { document.querySelector(i % 2 ? '[data-undo]' : '[data-redo]').click(); await new Promise((r) => setTimeout(r, 15)) } })
  await page.waitForTimeout(700)
  check('Undo and Redo pressed quickly save what is shown', (await orderNow()) === start && (await savedOrder()).split(',').includes('words'), await orderNow())
}
// the menu at the foot of the form is whole on the screen
await page.getByRole('button', {name: 'Add a block'}).scrollIntoViewIfNeeded()
await page.getByRole('button', {name: 'Add a block'}).click(); await page.waitForTimeout(200)
{ const m = await page.locator('[role="menu"]').evaluate((e) => { const r = e.getBoundingClientRect(), foot = document.querySelector('[data-form] [data-send]').getBoundingClientRect(); return {top: r.top, bottom: r.bottom, foot: foot.top} })
  check('Add a block opens where all of it can be seen', m.top >= 0 && m.bottom <= m.foot + 1, JSON.stringify(m)) }
await page.keyboard.press('Escape')

// phone
await page.getByRole('button', {name: 'Phone'}).click()
await prev.locator('.ph').first().waitFor()
check('the phone preview is the phone column', (await prev.locator('.ph').count()) === 1)
check('and shows the one update being edited, not all of them', (await prev.locator('section.prep').count()) === 1)
await page.getByRole('button', {name: '16:9'}).click()
await rail.locator('.fr').first().waitFor()

// 3:2: the same pages on taller frames
await page.getByRole('button', {name: '3:2'}).click()
await page.waitForTimeout(400)
check('3:2 draws the pages taller', await prev.locator('.fr.std:visible').first().evaluate((el) => { const r = el.getBoundingClientRect(); return Math.abs(r.width / r.height - 62 / 41) < 0.03 }))
await page.getByRole('button', {name: '16:9'}).click()
await page.waitForTimeout(300)
check('and 16:9 is back to the wide frames', (await prev.locator('.fr.std').count()) === 0)

// the rail: click a page to select it
const keys = await rail.locator('.fr').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
const shownKey = () => prev.locator('.fr:visible').first().getAttribute('data-key')
await rail.locator('.fr').nth(2).click()
await page.waitForTimeout(300)
check('clicking a rail thumbnail selects that page', (await shownKey()) === keys[2] && (await prev.locator('.fr:visible').count()) === 1, `${await shownKey()} vs ${keys[2]}`)
await page.keyboard.press('ArrowUp')
await page.waitForTimeout(300)
check('the up key selects the page before', (await shownKey()) === keys[1], String(await shownKey()))

// words kept when leaving mid-typing
const words = page.getByLabel('Your words', {exact: true})
await words.fill('Typed and walked away.')
await page.getByRole('button', {name: 'Open update 1', exact: true}).click()
await page.waitForTimeout(500)
check('the words were kept after leaving mid-typing', (await call(`/updates/${draft.id}`, 'PATCH', {})).words === 'Typed and walked away.')
await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
await page.waitForSelector('[data-composer]')
check('and show again on reopening', (await words.inputValue()) === 'Typed and walked away.')
await openRearrange()

const saved = await call(`/updates/${draft.id}`, 'PATCH', {})
const kept = JSON.parse(saved.blocks_json)
check('the order, the note, the wording and Starts a new page were saved', kept.findIndex((b) => b.type === 'next') < kept.findIndex((b) => b.type === 'set') &&
  kept.some((b) => b.type === 'note' && b.heading === 'About the colours') && kept.some((b) => b.type === 'questions' && b.words?.yes === 'Sounds right' && b.own === true), saved.blocks_json)

// steering, setups, the room's order
await page.getByRole('button', {name: 'Shuffle all layouts'}).click()
await page.waitForTimeout(500)
check('Shuffle all layouts saves a layout', JSON.parse((await call(`/updates/${draft.id}`, 'PATCH', {})).layout_json || '{}').seed > 0)
const layoutNow = async () => JSON.parse((await call(`/updates/${draft.id}`, 'PATCH', {})).layout_json || '{}')
// a dealt content page: select it, try another layout, keep it
const dealtAll = (await rail.locator('.fr').evaluateAll((els) => els.map((e, i) => [i, e.getAttribute('data-key'), e.className]))).filter(([, k, c]) => /^\d+:\d+$/.test(k) && !c.includes('loud'))
// a page with only one way to be laid out says so and saves nothing, so look for one that has several
let before2 = ''
for (const [i] of dealtAll) {
  await rail.locator('.fr').nth(i).click()
  await page.waitForTimeout(300)
  before2 = JSON.stringify(await layoutNow())
  await page.getByRole('button', {name: 'Try another layout'}).click()
  await page.waitForTimeout(500)
  if (JSON.stringify(await layoutNow()) !== before2) break
}
check('Try another layout changes the page', JSON.stringify(await layoutNow()) !== before2)
await page.getByRole('button', {name: 'Keep this layout'}).click()
await page.waitForTimeout(500)
check('Keep this layout keeps the page', (await layoutNow()).locks.length === 1)
await page.getByRole('button', {name: 'Keep this layout'}).click()
await page.waitForTimeout(500)

// drag a box on the dealt page: it becomes a page made by hand, no "take over" step
const box = prev.locator('[data-hbox]').first()
await box.waitFor()
// the page here is one full-width box: pull its right edge in
const grip = box.locator('[data-h="right"]')
const b0 = await grip.boundingBox()
const css0 = await box.evaluate((e) => e.style.cssText)
await page.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2)
await page.mouse.down()
await page.mouse.move(b0.x - 250, b0.y + b0.height / 2, {steps: 6})
await page.mouse.up()
await page.waitForTimeout(600)
const handKeys = Object.keys((await layoutNow()).hand || {})
check('dragging a box edge on a dealt page makes it hand-made', handKeys.length === 1 && await page.getByText('Made by hand').first().isVisible(), JSON.stringify(handKeys))
check('and changes the box', (await prev.locator('[data-hbox]').first().evaluate((e) => e.style.cssText)) !== css0, css0)
await page.getByRole('button', {name: 'Back to automatic'}).first().click()
await page.waitForTimeout(600)
check('Back to automatic restores the dealt page', !Object.keys((await layoutNow()).hand || {}).length && (await page.getByText('Made by hand').count()) === 0)
const words6 = (await page.locator('[data-composer]').innerText())
check('no old words in the composer', !/\b(Take over|Pull on|Push off|Free|Reshape|Lock|Give back)\b/.test(words6), (words6.match(/\b(Take over|Pull on|Push off|Free|Reshape|Lock|Give back)\b/) || [''])[0])
if (!(await page.locator('[data-setups]').evaluate((e) => e.open))) await page.locator('[data-setups] summary').click()
await page.getByRole('button', {name: 'Save as setup'}).click()
await page.locator('form').getByRole('textbox').fill('With a note')
await page.getByRole('button', {name: 'OK', exact: true}).click()
await page.waitForTimeout(500)
check('Save as setup keeps the order in the template', (await call('/templates/Brand%20identity/setups')).some((x) => x.name === 'With a note' && x.blocks.some((b) => b.type === 'note')))
await page.getByRole('button', {name: 'Use this layout for future updates'}).click()
await page.getByRole('button', {name: 'Use for future updates'}).click()
await page.waitForTimeout(500)
check('Use this layout for future updates saves the room’s order', JSON.parse((await call(`/rooms/${hm.id}`)).room.order_json).some((b) => b.type === 'note'))

{ // two blocks brought in and still empty both stay, and each row has its own Remove, which Undo takes back
  const has = (t) => page.locator(`[data-composer] [data-block][data-type="${t}"]`).count(), add = async (n) => { await page.getByRole('button', {name: 'Add a block'}).click(); const i = page.getByRole('menuitem', {name: n, exact: true}); if (await i.count()) await i.click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(400) }
  await add('Files'); await add('Review and referral')
  check('two empty blocks added one after the other both stay', (await has('files')) === 1 && (await has('ask')) === 1)
  const n = await page.locator('[data-composer] [data-block]').count(), row = page.locator('[data-composer] [data-block][data-type="words"]')
  await row.hover(); await row.locator('[data-remove-block]').click(); await page.waitForTimeout(400)
  check('Remove on the row takes just that block', (await has('words')) === 0 && (await page.locator('[data-composer] [data-block]').count()) === n - 1)
  await page.locator('[data-undo]').click(); await page.waitForTimeout(500)
  check('and Undo brings it back', (await has('words')) === 1)
  { const rows = await page.locator('[data-composer] [data-block]').count(), at = await row.locator('[data-remove-block]').boundingBox()
    await page.mouse.dblclick(at.x + 6, at.y + 6, {delay: 20}); await page.waitForTimeout(500)
    check('a double press on Remove takes one block, not the next one too', (await page.locator('[data-composer] [data-block]').count()) === rows - 1)
    await page.locator('[data-undo]').click(); await page.waitForTimeout(500) }
}

{ // with Manage open the foot of the panel, where Send is, stays on the screen
  await page.locator('[data-manage]').click(); await page.waitForTimeout(400)
  const f = await page.locator('[data-send]').boundingBox(), h = page.viewportSize().height
  check('Send stays on the screen with Manage open', !!f && f.y + f.height <= h + 1, JSON.stringify([f, h]))
  await page.locator('[data-manage]').click(); await page.waitForTimeout(300)
}

// a published update waits for "Publish changes"
await page.getByRole('button', {name: 'Send to client'}).click()
await page.getByRole('button', {name: 'Send', exact: true}).click()
await page.waitForTimeout(500)
check('Send to client publishes', (await call(`/updates/${draft.id}`, 'PATCH', {})).status === 'published')
await words.fill('Changed after publishing.')
await words.blur()
await page.waitForTimeout(500)
check('a sent update does not change until Send changes', (await call(`/updates/${draft.id}`, 'PATCH', {})).words === 'Typed and walked away.' && (await textOf()).includes('Changed after publishing.'))

await page.locator('[data-undo]').click(); await page.waitForTimeout(300)
check('Undo on a sent update: back as the client has it, with nothing to send', (await words.inputValue()) === 'Typed and walked away.' && (await page.getByRole('button', {name: 'Send changes'}).count()) === 0 && (await page.evaluate((id) => localStorage.getItem(`rooms.waiting.${id}`), draft.id)) === null)
await page.locator('[data-redo]').click(); await page.waitForTimeout(300)
check('and Redo makes it wait again', (await words.inputValue()) === 'Changed after publishing.' && (await page.getByRole('button', {name: 'Send changes'}).count()) === 1)

// final review: held edits survive a reload of the Studio; a change that reaches the client at once asks first; one block of each kind
check('held changes to a published update are kept in the browser', await page.evaluate((id) => (JSON.parse(localStorage.getItem(`rooms.waiting.${id}`) || '{}').words || '').includes('Changed after publishing'), draft.id))
await page.getByLabel('Stage').selectOption({index: 0})
check('a change that is live at once asks first', await page.getByRole('button', {name: 'Change it now'}).isVisible())
await page.getByRole('button', {name: 'Cancel'}).click()
await page.getByRole('button', {name: 'Add a block'}).click()
check('the Add menu leaves out kinds already in the list', (await page.getByRole('menuitem', {name: 'Question', exact: true}).count()) === 0 && (await page.getByRole('menuitem', {name: 'Text', exact: true}).count()) === 1)
await page.keyboard.press('Escape')
await page.getByRole('button', {name: 'Send changes'}).click()
await page.waitForTimeout(500)
check('Send changes applies them', (await call(`/updates/${draft.id}`, 'PATCH', {})).words === 'Changed after publishing.')
check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
