/*
  The update form (one-screen spec): stage, words, Loom, sketches, mood board,
  For you, and Rearrange, on the clickable demo. Each section's work shows in
  the live preview, drawn by the client's own code.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-screen.mjs
*/
import path from 'node:path'
import {readFileSync} from 'node:fs'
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
const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
const upd = async () => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id)

await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
await page.waitForSelector('[data-composer]')
const rail = page.frameLocator('iframe[data-rail]')
await rail.locator('.fr').first().waitFor()
const textOf = async () => (await rail.locator('.room').first().innerText()).replace(/\s+/g, ' ')
const settle = (ms = 600) => page.waitForTimeout(ms)
/** Brings a block into the form with Add a block, as Chris would, unless it is already there */
const addBlockUi = async (type, label) => { if (await page.locator(`[data-composer] [data-block][data-type="${type}"]`).count()) return; await page.getByRole('button', {name: 'Add a block'}).click(); await page.getByRole('menuitem', {name: label, exact: true}).click(); await page.waitForTimeout(500); if (type === 'board') { await page.locator('[data-composer] [data-block][data-type="pictures"] [data-use-board]').click(); await page.waitForTimeout(500) } }
/** New room is the plus in the rooms list, which the bar's back arrow opens */
const newRoom = async () => { if (!(await page.locator('[data-room-list]').count())) await page.locator('[data-tool-bar] [data-back]').click(); await page.locator('[data-room-list] [data-new="room"]').click() }
const manage = async () => { if (!(await page.locator('[data-drawer]').count())) await page.locator('[data-room-header]').getByRole('button', {name: 'Manage', exact: true}).click() }
const dtab = async (name) => { await manage(); const D = page.locator('[data-drawer]'); if (!(await D.getByRole('button', {name}).count())) await D.getByRole('button', {name: /^Room settings/}).click(); const b = D.getByRole('button', {name}).first(); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click() }

// Rearrange: closed, and when opened it lists only blocks with something to show
const rearrange = page.locator('[data-setups]')
check('a new update’s form lists its blocks: cover, words and sketches show, empty extras stay out', (await page.locator('[data-composer] [data-block][data-type="set"]').count()) === 1 && (await page.locator('[data-composer] [data-block][data-type="words"]').count()) === 1 && (await page.locator('[data-composer] [data-block][data-type="questions"]').count()) === 0)

/** Drops n generated pictures, named s<i>.png, in reverse order, on a drop zone. */
const dropPictures = (sel, names) => page.evaluate(async ([sel, names]) => {
  const dt = new DataTransfer()
  for (const name of names) {
    const c = document.createElement('canvas')
    c.width = 120; c.height = 90
    const x = c.getContext('2d')
    x.fillStyle = `hsl(${(name.length * 37 + name.charCodeAt(1) * 11) % 360} 60% 50%)`; x.fillRect(0, 0, 120, 90)
    x.fillStyle = '#fff'; x.font = '30px sans-serif'; x.fillText(name, 10, 55)
    const b = await new Promise((r) => c.toBlob(r, 'image/png'))
    dt.items.add(new File([b], name, {type: 'image/png'}))
  }
  document.querySelector(sel).dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}))
}, [sel, names])

// Sketches: 40 at once, numbered in filename order
// numbers are given in the order the uploads arrive: record that order
await page.evaluate(() => {
  const real = window.fetch
  window.__sent = []
  window.fetch = (u, init) => {
    if (/\/items\/\d+\/original$/.test(String(u)) && init?.method === 'POST' && init.body instanceof FormData) window.__sent.push(init.body.get('original')?.name)
    return real(u, init)
  }
})
const forty = Array.from({length: 40}, (_, i) => `s${i + 1}.png`).reverse()
await dropPictures('[data-sketch-drop]', forty)
await page.locator('[data-upload-go]').click()
await page.waitForSelector('[data-upload="done"]', {timeout: 120000})
await page.waitForFunction(() => document.querySelectorAll('[data-sketch-grid] [data-sketch]').length === 40, null, {timeout: 120000})
await settle(1200)
const nums = await page.locator('[data-sketch-grid] [data-sketch]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-number'))))
const sent = await page.evaluate(() => window.__sent)
check('dropping 40 sketches numbers them in filename order', nums.length === 40 && nums.every((n, i) => i === 0 || n === nums[i - 1] + 1) && sent.join() === forty.slice().reverse().join(), sent.slice(0, 4).join(','))
await page.locator('[data-upload-see]').click()
check('and shows them in the preview', (await rail.locator('[data-tile]').count()) >= 40, String(await rail.locator('[data-tile]').count()))

// a failed sketch no longer stops the run: the others go up, the failed one is named, and Retry sends only it
await page.evaluate(() => {
  const real = window.fetch
  let n = 0
  window.fetch = (u, init) => (String(u).endsWith('/items') && init?.method === 'POST' && (++n >= 2 && n <= 4) ? Promise.resolve(new Response('{"error":"disk full"}', {status: 500})) : real(u, init))
})
await dropPictures('[data-sketch-drop]', ['t1.png', 't2.png', 't3.png', 't4.png', 't5.png'])
await page.locator('[data-upload-go]').click()
await page.waitForSelector('[data-upload="done"]', {timeout: 60000})
await settle()
const stopped = await page.locator('[data-upload-problem]').first().innerText().catch(() => '')
check('a failed sketch is named and the other four went up', /t2\.png/.test(stopped) && (await page.locator('[data-sketch-grid] [data-sketch]').count()) === 44, stopped)
await page.locator('[data-upload-retry]').click()
await page.waitForFunction(() => document.querySelectorAll('[data-sketch-grid] [data-sketch]').length === 45, null, {timeout: 60000})
await page.waitForSelector('[data-upload="done"]')
await settle()
const numsAfter = await page.locator('[data-sketch-grid] [data-sketch]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-number'))))
check('Retry sends only the failed one, and the numbers stay in filename order', numsAfter.every((n, i) => i === 0 || n === numsAfter[i - 1] + 1), numsAfter.slice(-6).join())
await page.locator('[data-upload-see]').click()

// Loom
await addBlockUi('video', 'Video')
await page.getByLabel('Loom link').fill('https://www.loom.com/share/0123456789abcdef0123456789abcdef')
await page.getByLabel('Loom link').press('Enter')
await settle(900)
check('a Loom link appears in the preview', (await rail.locator('[data-piece="video"]').count()) === 1 && !!(await upd()).loom_item_id)

// Clicking a piece of the page goes to its block in the form
{
  await rail.locator('section.fr:has([data-piece="video"])').first().click(); await settle(500)
  const btn = page.locator('[data-block][data-type="video"] [data-open]')
  if ((await btn.textContent()) === 'Close') { await btn.click(); await settle(200) }
  check('the video block is closed before the click', (await btn.textContent()) === 'Wording')
  await page.frameLocator('iframe[data-preview]').locator('[data-piece="video"]').first().click({position: {x: 4, y: 4}, force: true}); await settle(500)
  check('clicking the video on the page opens its block in the form', (await btn.textContent()) === 'Close')
}

// ...and the other way: a block's bar shows the page it is on
{
  await rail.locator('section.fr').first().click(); await settle(400)
  check('the cover is shown before the bar click', (await page.frameLocator('iframe[data-preview]').locator('.fr:visible [data-piece="video"]').count()) === 0)
  await page.locator('[data-block][data-type="video"] [data-bar]').click({position: {x: 60, y: 8}}); await settle(500)
  check('clicking a block bar shows the page that has it', (await page.frameLocator('iframe[data-preview]').locator('.fr:visible [data-piece="video"]').count()) === 1)
}

// Dragging a thumbnail reorders the pages: the page's blocks move as one
{
  const order = () => rail.locator('section.fr').evaluateAll((els) => els.map((e) => e.getAttribute('data-key') + ':' + (e.textContent || '').replace(/\s+/g, ' ').slice(0, 60)))
  const before = await order()
  if (before.length >= 3) {
    const last = before.length - 1
    // pick up the last page, drop it right after the cover
    await rail.locator('section.fr').evaluateAll((els, [from]) => {
      const doc = els[0].ownerDocument
      const dt = new DataTransfer()
      els[from].dispatchEvent(new DragEvent('dragstart', {dataTransfer: dt, bubbles: true}))
      const r = els[0].getBoundingClientRect()
      els[0].dispatchEvent(new DragEvent('dragover', {dataTransfer: dt, bubbles: true, cancelable: true, clientY: r.bottom - 1}))
      els[0].dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true, clientY: r.bottom - 1}))
    }, [last])
    await settle(1200)
    const blocks = JSON.parse((await upd()).blocks_json || '[]')
    const lastKind = before[last].match(/^\d+:[^:]*/)[0] // the page that was dragged; there may be fewer pages now
    check('dragging the last thumbnail up behind the cover moves its block right after the cover, which stays first', blocks[0]?.type === 'cover' && (lastKind.endsWith(':m') ? blocks[1]?.type === 'media' : blocks.length > 3), JSON.stringify(blocks.slice(0, 3).map((b) => b.type)))
  }
}
// the same with a real mouse: pick the second thumbnail up and let go at the foot of the rail
{
  const secs = rail.locator('section.fr')
  const n = await secs.count()
  if (n >= 3) {
    const keys = () => secs.evaluateAll((els) => els.map((e) => e.getAttribute('data-key')))
    const before = await keys()
    const ib = await page.locator('iframe[data-rail]').boundingBox()
    const rects = await secs.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height} }))
    await page.locator('iframe[data-rail]').scrollIntoViewIfNeeded()
    const ib2 = await page.locator('iframe[data-rail]').boundingBox()
    const from = rects[1], to = rects.filter((r) => ib2.y + r.y + r.h < page.viewportSize().height).pop() // the last thumbnail in sight
    const sx = ib2.x + from.x + from.w / 2, sy = ib2.y + from.y + from.h / 2
    const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '.' + (e.getAttribute('data-rail') ?? '') : null }, [sx, sy])
    await secs.first().evaluate((e) => { const d = e.ownerDocument; d.__log = []; for (const t of ['dragstart', 'dragover', 'drop', 'dragend']) d.addEventListener(t, (ev) => { if (d.__log.length < 40 && d.__log[d.__log.length - 1] !== t) d.__log.push(t) }, true) })
    await page.mouse.move(sx, sy)
    await page.mouse.down()
    await page.mouse.move(sx, sy - 10, {steps: 4})
    await page.mouse.move(ib2.x + to.x + to.w / 2, ib2.y + to.y + to.h - 3, {steps: 12})
    await page.mouse.up()
    await settle(1200)
    const after = await keys()
    const log = await secs.first().evaluate((e) => e.ownerDocument.__log)
    check('a real mouse drag from a thumbnail to the foot of the rail starts, passes over and drops there', ['dragstart', 'dragover', 'drop'].every((t) => log.includes(t)), JSON.stringify([hit, log, before, after]))
  }
}
// the grid and what happens inside a set are chosen for this update, right beside the preview
{
  const bar = page.locator('[data-composer]')
  await bar.getByRole('radio', {name: 'Grid: Times'}).click()
  await bar.getByRole('radio', {name: 'Sets: cluster'}).click()
  await settle(1200)
  const saved = JSON.parse((await upd()).settings_json || '{}')
  check('Grid and Sets pictures save for this update', saved.lattice === 'rail' && saved.inside === 'cluster', JSON.stringify(saved))
  check('and the pictures show them chosen', (await bar.getByRole('radio', {name: 'Grid: Times'}).getAttribute('aria-checked')) === 'true')
  await bar.getByRole('radio', {name: 'Grid: six columns'}).click()
  await bar.getByRole('radio', {name: 'Sets: dealt'}).click()
  await settle(900)
}
// Wide pages: the form steps aside so the grid has room
{
  const wOf = () => page.locator('iframe[data-preview]').evaluate((e) => e.getBoundingClientRect().width).catch(() => 0)
  const narrow = await wOf()
  if (narrow) {
    await page.locator('[data-wide]').click(); await settle(500)
    const wide = await wOf()
    check('Wide pages gives the page much more room and hides the form', wide > narrow * 1.3 && !(await page.locator('[data-form]').isVisible()), `${Math.round(narrow)} -> ${Math.round(wide)}`)
    await page.locator('[data-wide]').click(); await settle(300)
    check('and Show the form brings it back', await page.locator('[data-form]').isVisible())
  }
}
// Mood board: two Are.na pieces and a dropped picture, in the order picked
await addBlockUi('board', 'Image')
await dropPictures('[data-board-drop]', ['mood-a.png'])
await page.waitForFunction(() => [...document.querySelectorAll('[data-pool] [data-piece-key]')].some((e) => e.getAttribute('data-piece-key').startsWith('i')), null, {timeout: 30000})
// a file that is not a picture is named, not skipped without a word
await page.evaluate(() => {
  const dt = new DataTransfer()
  dt.items.add(new File(['x'], 'brief.pdf', {type: 'application/pdf'}))
  document.querySelector('[data-board-drop]').dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}))
})
await settle(500)
check('a PDF dropped on the mood board is named as skipped', /brief\.pdf/.test(await page.locator('[data-upload-problem]').last().innerText().catch(() => '')))

// a picture dropped on the mood board goes straight onto this update's board, no extra click
check('a dropped picture is picked for the update at once', (JSON.parse((await upd()).board_json || '[]')).some((e) => e.i != null) && (await page.locator('[data-picked] [data-pick^="i"]').count()) === 1)

const pool = page.locator('[data-pool] [data-piece-key]')
const keys = await pool.evaluateAll((els) => els.map((e) => e.getAttribute('data-piece-key')))
const aKeys = keys.filter((k) => k.startsWith('a')).slice(0, 2)
const iKey = keys.find((k) => k.startsWith('i'))
for (const k of [aKeys[1], aKeys[0]]) { await page.locator(`[data-pool] [data-piece-key="${k}"]`).click(); await settle(300) }
await settle()
const board = JSON.parse((await upd()).board_json)
const want = [iKey, aKeys[1], aKeys[0]].map((k) => (k[0] === 'a' ? `M${k.slice(1)}` : `P${Number(k.slice(1)) - 1000}`))
const shown = await rail.locator('[data-tile^="board:"], [data-tile*=":"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || ''))
const order = want.map((w) => shown.findIndex((s) => new RegExp(`\\b${w}\\b`).test(s)))
check('a dropped image then two Are.na pieces show in that order on the Mood board page', board.length === 3 && order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), `${JSON.stringify(board)} ${order}`)

// Show large: three at most
const k4 = keys.filter((k) => k.startsWith('a'))[2]
await page.locator(`[data-pool] [data-piece-key="${k4}"]`).click()
await settle(300)
const larges = page.locator('[data-picked] [data-large]')
for (let i = 0; i < 4; i++) { await larges.nth(i).click(); await settle(300) }
check('a fourth Show large is refused with a message', JSON.parse((await upd()).board_json).filter((e) => e.big).length === 3 && await page.getByText(/three at most/i).first().isVisible())

// For you: a question, then the answer Chris was texted
await addBlockUi('questions', 'Question')
await page.getByLabel('New question').fill('Keep the half-moon inside the name?')
await page.getByRole('button', {name: 'Add question'}).click()
await settle(900)
check('adding a question shows it under For you in the preview', (await textOf()).includes('Keep the half-moon inside the name?'))
await page.locator('[data-for-you] [data-question]').first().getByRole('button', {name: 'They answered: Yes'}).click()
await settle(900)
check('logging "They answered: Yes" shows the question answered', (await textOf()).includes('You said yes.'))

// Rearrange lists only what has content
await settle()
const rows = page.locator('[data-composer] [data-block]')
const types = await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-type')))
check('Rearrange lists only blocks with content', types.length >= 4 && types.includes('set') && types.includes('board') && types.includes('questions') && !types.includes('quote') && (await page.locator('[data-composer] [data-block]:not([data-type="words"]):not([data-type="set"])').getByText('empty, not shown').count()) === 0, types.join(','))
check('Rearrange is set in the Studio typeface, not the browser serif', await rearrange.locator('summary b').first().evaluate((el) => getComputedStyle(el).fontFamily === getComputedStyle(document.querySelector('[data-send] button span, [data-send] span') || el.closest('[data-composer]')).fontFamily && !/^"?Times/i.test(getComputedStyle(el).fontFamily)))
await page.locator('[data-composer] textarea').first().fill('A long first paragraph that runs well past the width of the row, so it has to stop short of the checkbox beside it.')
await settle(900)
check('a long summary stops short of the checkbox beside it', await rows.evaluateAll((els) => els.every((row) => {
  const box = row.querySelector('input[type="checkbox"]')
  if (!box) return true
  const edge = box.getBoundingClientRect().left
  return [...row.querySelectorAll('[data-summary]')].every((t) => t.getBoundingClientRect().right <= edge)
})))
const media = await rows.evaluateAll((els) => els.filter((e) => e.getAttribute('data-type') === 'media').map((e) => e.textContent))
check('the few shown large are not a row of their own (a tick on Sketches instead)', media.length === 0, media.join(' | '))
check('the footer offers Send to client', await page.getByRole('button', {name: 'Send to client'}).isVisible())
// ---- the room screen: header, the updates in a strip, the drawer below ----
await page.click('#bar [data-view="client"]')
await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.waitForSelector('[data-composer]')
const heading = async () => (await page.locator('[data-composer]').getByText(/^Update \d+$/).first().innerText()).trim()
check('opening a room lands in its draft update with no phase column', (await heading()) === `Update ${draft.number}` && (await page.locator('[data-strip]').count()) === 1 &&
  (await page.getByRole('button', {name: 'Add phase'}).count()) === 0 && (await page.locator('[data-phase]').count()) === 0, await heading())

const before8 = await upd()
await page.getByRole('button', {name: 'New update', exact: true}).click()
await page.waitForFunction((n) => [...document.querySelectorAll('[data-composer] *')].some((e) => e.textContent === `Update ${n}`), before8.number + 1, {timeout: 20000})
const ups8 = await call(`/rooms/${hm.id}/updates`)
const fresh8 = ups8.reduce((a, b) => (a.number > b.number ? a : b))
check('New update copies the stage and mood board', fresh8.number === before8.number + 1 && fresh8.phase_id === before8.phase_id && fresh8.board_json === before8.board_json && fresh8.board_json !== '[]', `${fresh8.phase_id}/${before8.phase_id} ${fresh8.board_json}`)

await dtab('What they said')
await page.getByLabel('What they said').fill('Texted: loves number 12, not sold on the green.')
check('Text is the default source', await page.getByRole('radio', {name: 'Text'}).isChecked())
await page.getByRole('button', {name: 'Save', exact: true}).click()
await settle(800)
const said = (await call(`/rooms/${hm.id}/notes`)).find((n) => n.body.startsWith('Texted: loves number 12'))
check('What they said saves a texted note with one click', !!said && said.source === 'text' && said.kind === 'note' && said.update_id === fresh8.id && await page.getByText('Texted: loves number 12').first().isVisible(), JSON.stringify(said))

check('Close room is in the bottom row, not the header', (await page.locator('[data-room-header]').getByRole('button', {name: 'Close room'}).count()) === 0)
await dtab('Close / turn off')
check('and the bottom row has it', await page.locator('[data-drawer]').getByRole('button', {name: 'Close room'}).isVisible())

await newRoom()
check('new room form has no status choice', (await page.getByText('Starts as').count()) === 0)
await page.getByRole('textbox', {name: 'Company'}).fill('Test Bakery')
await page.getByRole('button', {name: 'Create room', exact: true}).click()
await page.waitForSelector('[data-composer]', {timeout: 20000})
check('and opens on Update 1', (await heading()) === 'Update 1')

// ---- Send and links ----
await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: (t) => { window.__copied = t; return Promise.resolve() }}}))
/** a room link opens the room: the server lets it in (302 to the room, with its cookie) rather than "This link isn't valid." (404) */
const opens = (link) => page.evaluate(async (u) => (await fetch(u, {redirect: 'manual'})).status === 302, link)
await page.getByRole('button', {name: 'Send to client'}).click()
check('first Send asks who it is for', await page.getByText('Who is this for?').waitFor({timeout: 5000}).then(() => true, () => false))
check('and the question sits on top of everything', await page.evaluate(() => {
  // inside the sticky form column it draws under the preview at wide widths
  const d = document.querySelector('[role="dialog"]')
  let el = d.parentElement
  while (el && el !== document.body) { if (getComputedStyle(el).position === 'sticky') return false; el = el.parentElement }
  return true
}))
await page.getByLabel('Their name').fill('Jordan')
await page.getByRole('button', {name: 'Add and send'}).click()
await page.locator('[data-new-link] input').waitFor({timeout: 10000})
const firstLink = await page.locator('[data-new-link] input').inputValue()
const bakery = (await call('/rooms')).find((r) => r.slug === 'test-bakery')
const sent9 = (await call(`/rooms/${bakery.id}/updates`)).find((u) => u.number === 1)
check('and shows the link, then sends', /\/for\/test-bakery\?k=/.test(firstLink) && sent9.status === 'published' && await opens(firstLink), firstLink)
await page.locator('[data-new-link]').getByRole('button', {name: 'Copy'}).click()
check('the link can be copied from there', (await page.evaluate(() => window.__copied)) === firstLink)
await page.locator('[data-new-link]').getByRole('button', {name: 'Done'}).click()

// the address in the header is a link that opens the room as a client (a working, tokened link; never the bare address)
{
  const addr = page.locator('[data-room-status] a[data-room-address]')
  check('the room address is a link', (await addr.count()) === 1 && /\/for\//.test((await addr.getAttribute('href')) || ''))
  const [tab] = await Promise.all([page.context().waitForEvent('page', {timeout: 15000}).catch(() => null), addr.click()])
  const url = tab ? await tab.waitForURL(/\?k=/, {timeout: 15000}).then(() => tab.url(), () => tab.url()) : ''
  check('clicking it opens the room with a personal link', /\/for\/.+\?k=.{20,}/.test(url), url)
  if (tab) await tab.close()
}
await page.locator('[data-room-header]').getByRole('button', {name: 'Copy link'}).click()
check('without a link secret, Copy link says the old link stops', await page.getByText('Make a new link for Jordan? Their old link stops working.').waitFor({timeout: 10000}).then(() => true, () => false))
await page.getByRole('button', {name: 'Make a new link'}).click()
await page.waitForFunction((old) => window.__copied && window.__copied !== old, firstLink, {timeout: 10000})
const copied = await page.evaluate(() => window.__copied)
check('Copy link copies a working link', await opens(copied) && await page.locator('[data-room-status]').getByText('Copied').isVisible(), copied)
check('and the old one stops working', !(await opens(firstLink)))

// someone added under People first: Send names them, it doesn't ask who it's for (final review)
await newRoom()
await page.getByRole('textbox', {name: 'Company'}).fill('Pie Shop')
await page.getByRole('button', {name: 'Create room', exact: true}).click()
await page.waitForSelector('[data-composer]', {timeout: 20000})
await dtab(/^People/)
await manage()
await page.locator('[data-drawer]').getByLabel('Name', {exact: true}).fill('Sam')
await page.locator('[data-drawer]').getByRole('button', {name: 'Add person'}).click()
await page.getByText('Sam’s personal link', {exact: false}).waitFor({timeout: 10000})
await dtab(/^People/)
await page.getByRole('button', {name: 'Send to client'}).click()
await settle(600)
check('a person added under People is who Send names', (await page.getByText('Send Update 1 to Sam?', {exact: false}).count()) === 1 && (await page.getByText('Who is this for?').count()) === 0)
await page.getByRole('button', {name: 'Cancel'}).click()

// scope, real weeks and links (2026-12-09): start date, pay link, stage weeks, a contract link for one person, and the paste screen
{
  const pie = (await call('/rooms')).find((r) => r.company === 'Pie Shop')
  await manage()
  const D = page.locator('[data-drawer]')
  await dtab('Room details')
  await D.getByLabel('Project starts', {exact: true}).fill('mar 2 2026'); await D.getByLabel('Project starts', {exact: true}).blur()
  await D.getByLabel(/own payment link/).fill('javascript:alert(1)'); await D.getByLabel(/own payment link/).blur()
  await settle(700)
  let full = await call(`/rooms/${pie.id}`)
  check('a start date typed as “mar 2 2026” saves as 2026-03-02 and a javascript: payment link saves nothing', full.room.project_start === '2026-03-02' && full.room.pay_url === null, JSON.stringify([full.room.project_start, full.room.pay_url]))
  await D.getByLabel(/own payment link/).fill('https://pay.example.com/x'); await D.getByLabel(/own payment link/).blur()
  await settle(700)
  check('a web payment link saves', (await call(`/rooms/${pie.id}`)).room.pay_url === 'https://pay.example.com/x')
  // a change that went through says so, and buttons answer the pointer
  await D.getByLabel(/own payment link/).fill('https://pay.example.com/y'); await D.getByLabel(/own payment link/).blur()
  const toast = await page.waitForFunction(() => /Saved/.test(document.querySelector('[data-saved]')?.textContent || ''), null, {timeout: 3000}).then(() => true, () => false)
  check('a saved change flashes "Saved"', toast)
  await D.getByRole('button', {name: /^Room settings/}).hover()
  check('a button answers the pointer, without drawing a box', await D.getByRole('button', {name: /^Room settings/}).evaluate((e) => { const c = getComputedStyle(e); return c.filter === 'brightness(0.93)' && c.borderTopStyle === 'none' }))
  await D.getByLabel('Room turns off on (optional)', {exact: true}).fill('12/31/2027'); await D.getByLabel('Room turns off on (optional)', {exact: true}).blur()
  await D.getByLabel('Project starts', {exact: true}).fill('soon'); await D.getByLabel('Project starts', {exact: true}).blur()
  await settle(700)
  full = await call(`/rooms/${pie.id}`)
  check('a turn-off date typed 12/31/2027 saves; “soon” is refused with a hint and changes nothing', (full.room.expires_at || '').startsWith('2027-12-31') && full.room.project_start === '2026-03-02' && await page.getByText(/doesn’t read as a date/).first().isVisible())
  await D.getByLabel('Project starts', {exact: true}).fill('mar 2 2026'); await D.getByLabel('Project starts', {exact: true}).blur()
  await D.getByLabel('Rough sketches first week').fill('2'); await D.getByLabel('Rough sketches first week').blur()
  await D.getByLabel('Rough sketches last week').fill('3'); await D.getByLabel('Rough sketches last week').blur()
  await D.getByLabel('Rough sketches what happens').fill('Sketching'); await D.getByLabel('Rough sketches what happens').blur()
  await settle(900)
  full = await call(`/rooms/${pie.id}`)
  const rs = full.phases.find((x) => x.name === 'Rough sketches')
  check('a stage takes its weeks and a line', rs.plan_from_week === 2 && rs.plan_to_week === 3 && rs.plan_note === 'Sketching', JSON.stringify(rs))

  await D.getByLabel('Rough sketches first week').fill('1-2'); await D.getByLabel('Rough sketches first week').blur()
  await D.getByLabel('Rough sketches last week').fill('3'); await D.getByLabel('Rough sketches last week').blur()
  await settle(700)
  const rs2 = (await call(`/rooms/${pie.id}`)).phases.find((x) => x.name === 'Rough sketches')
  check('weeks that are not whole numbers save nothing', rs2.plan_from_week === 2 && rs2.plan_to_week === 3, JSON.stringify(rs2))
  await D.getByLabel('Rough sketches first week').fill('2'); await D.getByLabel('Rough sketches first week').blur()

  // the paste screen
  const SAMPLE = readFileSync(path.join(root, 'scripts/fixtures/scope-sample.txt'), 'utf8')
  const stagesBefore = full.phases.length
  await D.getByRole('button', {name: 'Paste scope from contract'}).click()
  const dlg = page.getByRole('dialog', {name: 'Paste scope from contract'})
  await dlg.getByLabel('Contract scope').fill(SAMPLE)
  await dlg.getByRole('button', {name: 'Read it'}).click()
  await dlg.locator('[data-proposed-stage]').first().waitFor()
  check('the review proposes four stages and lists three money items as left out', (await dlg.locator('[data-proposed-stage]').count()) === 4 && (await dlg.locator('[data-left-out] li').count()) === 3)
  await dlg.getByLabel('Use stage Final Deliverables').uncheck()
  const dv = dlg.getByLabel('Final deliverables', {exact: true})
  await dv.fill((await dv.inputValue()) + ' (edited)')
  await dlg.getByRole('button', {name: 'Use this'}).click()
  await dlg.waitFor({state: 'detached'})
  await settle(700)
  full = await call(`/rooms/${pie.id}`)
  check('Use this saves the edited fields and three stages', full.room.scope_deliverables.endsWith('(edited)') && full.room.scope_revisions === 'Minor revisions included' && full.phases.length === stagesBefore + 3 && !full.phases.some((x) => x.name === 'Final Deliverables'), JSON.stringify(full.phases.map((x) => x.name)))
  check('pasted stages carry their weeks', full.phases.find((x) => x.name === 'Strategy / Dev')?.plan_from_week === 2)
  await D.getByRole('button', {name: 'Paste scope from contract'}).click()
  await dlg.getByLabel('Contract scope').fill(SAMPLE)
  await dlg.getByRole('button', {name: 'Read it'}).click()
  await dlg.locator('[data-proposed-stage]').first().waitFor()
  check('pasting again shows what the room has now', (await dlg.locator('[data-now]').count()) >= 1)
  await dlg.getByLabel('Use stage Final Deliverables').uncheck()
  await dlg.getByRole('button', {name: 'Use this'}).click()
  await dlg.waitFor({state: 'detached'})
  await settle(700)
  check('pasting the same scope again adds no second copy of a stage', (await call(`/rooms/${pie.id}`)).phases.length === stagesBefore + 3)

  await call(`/rooms/${pie.id}`, 'PATCH', {pay_url: 'https://pay.example.com/pie'})
  // one person's contract link
  await D.getByRole('button', {name: /^People/}).click()
  await D.getByLabel('Contract link for Sam').fill('https://sign.example.com/sam'); await D.getByLabel('Contract link for Sam').blur()
  await settle(700)
  const people = (await call(`/rooms/${pie.id}`)).people
  check('a contract link sits on that person', people.find((x) => x.name === 'Sam').contract_url === 'https://sign.example.com/sam')
  const top = () => page.frameLocator('iframe[data-preview]').locator('.fr:visible .strip').first().innerText()
  check('the page preview shows Review and sign at once, and the Menu', /Review and sign/.test(await top()) && /Menu/.test(await top()), await top())
  check('with a link the People list says Waiting for signature and offers Mark signed', /Waiting for signature/.test(await D.locator('[data-contract-row]').first().innerText()) && (await D.getByRole('button', {name: 'Mark signed'}).count()) >= 1)
  await D.getByRole('button', {name: 'Mark signed'}).first().click()
  await settle(700)
  check('once marked signed, the page preview has no Review and sign', !/Review and sign/.test(await top()), await top())
  check('Mark signed stamps the date and the row says Signed with it', !!(await call(`/rooms/${pie.id}`)).people.find((x) => x.name === 'Sam').contract_signed_at && /Signed [A-Z][a-z]{2} \d+/.test(await D.locator('[data-contract-row]').first().innerText()))
  await D.getByRole('button', {name: 'Undo'}).first().click()
  await settle(700)
  check('Undo takes it back', !(await call(`/rooms/${pie.id}`)).people.find((x) => x.name === 'Sam').contract_signed_at && /Waiting for signature/.test(await D.locator('[data-contract-row]').first().innerText()))
  // the room's payment, beside the signatures
  const payRow = D.locator('[data-pay-row]'), paidAt = async () => (await call(`/rooms/${pie.id}`)).payment.paidAt
  check('with a payment link the People list says Waiting for payment', /Waiting for payment/.test(await payRow.innerText()))
  await payRow.getByRole('button', {name: 'Mark paid'}).click()
  await settle(700)
  check('Mark paid stamps the day and the row says Paid with it', !!(await paidAt()) && /Paid [A-Z][a-z]{2} \d+/.test(await payRow.innerText()))
  await payRow.getByRole('button', {name: 'Undo'}).click()
  await settle(700)
  check('Undo takes the payment back', !(await paidAt()) && /Waiting for payment/.test(await payRow.innerText()))
}

// a 300-image Are.na channel (the size Chris keeps): Refresh copies it all, saying how far it has got; thumbnails load as they scroll into view
await addBlockUi('board', 'Image')
const chan = page.getByLabel('Are.na channel link')
await chan.fill('https://www.are.na/rumeau/big-moodboard')
await chan.blur()
await settle(900)
await page.getByRole('button', {name: 'Refresh from Are.na'}).click()
const sawProgress = await page.getByText(/Copying from Are\.na: \d+ of 300/).first().waitFor({timeout: 30000}).then(() => true, () => false)
const total = await page.getByText(/To choose from \((\d+)\)/).first().waitFor({timeout: 120000}).then(async () => Number(((await page.getByText(/To choose from \(\d+\)/).first().textContent()) || '').match(/\((\d+)\)/)?.[1]), () => 0)
check('Refresh says how far a big channel has got', sawProgress)
check('and brings in all 300 pieces', total >= 300, String(total))
const poolEls = page.locator('[data-pool] [data-piece-key]')
check('the pool shows 24 at a time, not all 300', (await poolEls.count()) === 24, String(await poolEls.count()))
await page.getByRole('button', {name: /^Show 24 more/}).click()
await settle(300)
check('Show more brings 24 more', (await poolEls.count()) === 48, String(await poolEls.count()))
await settle(900)
const loaded = await page.locator('[data-pool] img').count()
check('only the thumbnails in view load', loaded > 0 && loaded < 150, String(loaded))
// choosing a chunk: shift-click takes a run, and the newest 12 is one click
const boardLen = () => page.locator('[data-picked] [data-pick]').count()
const b0 = await boardLen()
await poolEls.nth(2).click()
await settle(1200)
await poolEls.nth(6).click({modifiers: ['Shift']})
await settle(900)
check('shift-click picks the run between two clicks', (await boardLen()) === b0 + 5, `${b0} -> ${await boardLen()}`)
await page.getByRole('button', {name: 'Pick the newest 12'}).click()
await settle(900)
check('Pick the newest 12 adds up to 12 more', (await boardLen()) >= b0 + 5 + 7 && (await boardLen()) <= b0 + 5 + 12, `${b0} -> ${await boardLen()}`)

// removing a sketch from a sent update says the client sees it at once (final review)
await page.locator('[data-sketch-drop]').scrollIntoViewIfNeeded()
await dropPictures('[data-sketch-drop]', ['p1.png'])
await page.locator('[data-upload-go]').click()
await page.waitForSelector('[data-upload="done"]', {timeout: 30000})
await page.locator('[data-upload-see]').click()
await page.waitForSelector('[data-sketch-grid] [data-sketch]', {timeout: 30000})
await page.getByRole('button', {name: 'Send to client'}).click()
await page.getByRole('button', {name: 'Send', exact: true}).click()
await page.getByText(/^Sent /).first().waitFor({timeout: 15000})
await page.locator('[data-sketch-grid] button[aria-label^="Remove sketch"]').first().click()
await settle(500)
check('removing a sketch from a sent update says the client sees it at once', await page.getByText(/client sees (it|the change) at once|sees it at once/i).first().isVisible())
await page.getByRole('button', {name: 'Cancel'}).click()

// adding the person works but sending fails: trying again must not add them twice (final review)
await newRoom()
await page.getByRole('textbox', {name: 'Company'}).fill('Tart Co')
await page.getByRole('button', {name: 'Create room', exact: true}).click()
await page.waitForSelector('[data-composer]', {timeout: 20000})
await page.evaluate(() => {
  const real = window.fetch
  let failed = false
  window.fetch = (u, init) => (!failed && /\/updates\/\d+\/publish$/.test(String(u)) && init?.method === 'POST' && (failed = true) ? Promise.resolve(new Response('{"error":"try again"}', {status: 500})) : real(u, init))
})
await page.getByRole('button', {name: 'Send to client'}).click()
await page.getByLabel('Their name').fill('Rae')
await page.getByRole('button', {name: 'Add and send'}).click()
await settle(1200)
await page.getByRole('button', {name: 'Add and send'}).click()
await page.locator('[data-new-link] input').waitFor({timeout: 10000})
const tart = (await call('/rooms')).find((r) => r.slug === 'tart-co')
const tartFull = await call(`/rooms/${tart.id}`)
check('adding then failing to send leaves one Rae, not two', tartFull.people.filter((x) => x.name === 'Rae').length === 1, JSON.stringify(tartFull.people.map((x) => x.name)))

await page.click('#bar [data-view="studio"]')
await page.getByText('Settings & templates').first().click()
await page.locator('[data-storage]').waitFor({timeout: 10000})
check('Settings shows a Storage panel with both clean-up buttons', (await page.locator('[data-storage]').innerText()).includes('Storage') && (await page.locator('[data-clear-removed]').count()) === 1 && (await page.locator('[data-remove-unused]').count()) === 1)

check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
