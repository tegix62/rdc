/*
  A sketch upload goes on when its panel leaves the screen (another tab, another block, another update), and the same
  batch never runs twice: every file is sent once, and each sketch is in the room once.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-upload-leave.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {DEMO, roomsCall, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []

async function boot(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(DEMO)
  const call = roomsCall(page)
  let rooms = await seededRooms(page, call)
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const other = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  await call(`/updates/${other.id}/publish`, 'POST', {})
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  // every file sent, counted, and the originals made slow so there is time to leave
  await page.evaluate(() => {
    const real = window.fetch
    window.__sent = {copies: 0, originals: 0}
    window.__slow = 1200
    window.fetch = (u, init) => {
      const post = init?.method === 'POST'
      if (post && /\/rooms\/\d+\/items$/.test(String(u)) && init.body.get('kind') === 'sketch') window.__sent.copies++
      if (post && /\/original$/.test(String(u))) { window.__sent.originals++; return new Promise((r) => setTimeout(r, window.__slow)).then(() => real(u, init)) }
      return real(u, init)
    }
  })
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  return {page, call, hm, draft, other}
}
const choose = (page, names) => page.evaluate(async (names) => {
  const dt = new DataTransfer()
  for (const name of names) {
    const c = document.createElement('canvas'); c.width = 120; c.height = 90
    const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 120, 90)
    const b = await new Promise((r) => c.toBlob(r, 'image/png'))
    dt.items.add(new File([b], name, {type: 'image/png'}))
  }
  document.querySelector('[data-sketch-drop]').dispatchEvent(new DragEvent('drop', {dataTransfer: dt, bubbles: true, cancelable: true}))
}, names)
const state = (page, s) => page.waitForSelector(`[data-upload="${s}"]`, {timeout: 30000})
const items = async (S) => (await S.call(`/rooms/${S.hm.id}`)).items.filter((i) => i.update_id === S.draft.id && i.kind === 'sketch' && !i.deleted)
const sent = (page) => page.evaluate(() => window.__sent)
const hide = (page, hidden) => page.evaluate((h) => { Object.defineProperty(document, 'visibilityState', {get: () => (h ? 'hidden' : 'visible'), configurable: true}); document.dispatchEvent(new Event('visibilitychange')) }, hidden)
/** all in the room with their originals, each once, each sent once */
async function whole(S, label, n, {paused = false} = {}) {
  const {page} = S
  await page.waitForFunction(([u, k]) => window.__sent.originals >= k && u, [true, n], {timeout: 20000}).catch(() => {})
  await page.waitForTimeout(2000)
  const l = await items(S)
  const s = await sent(page)
  check(`${label}: ${n} sketches in the room, every original saved`, l.length === n && l.every((i) => i.originalSaved), `${l.length} sketches, ${l.filter((i) => i.originalSaved).length} originals`)
  // after a pause the small copy of an unfinished file is sent again under its own key (the server keeps one)
  check(`${label}: every original was sent once`, s.originals === n && (paused || s.copies === n), JSON.stringify(s))
}
const start = async (S, names) => {
  await choose(S.page, names)
  await state(S.page, 'preflight')
  await S.page.locator('[data-upload-go]').click()
  await state(S.page, 'running')
}
const row = (page, type) => page.locator(`[data-phone-blocks] [data-type="${type}"] [data-row-head]`)
const openRow = async (page, type) => { if ((await row(page, type).getAttribute('aria-expanded')) !== 'true') await row(page, type).click() }
const tab = (page, i) => page.locator('[data-pane-tabs] button').nth(i).click()

{ // phone: the Preview tab
  const S = await boot({width: 390, height: 844}, true)
  const {page} = S
  await openRow(page, 'set')
  await start(S, ['a1.png', 'a2.png', 'a3.png'])
  await tab(page, 1)
  await whole(S, 'on Preview', 3)
  await tab(page, 0)
  await openRow(page, 'set')
  await state(page, 'done')
  check('back on Edit the panel says it finished, with no banner offering it again', /3 of 3 originals saved/.test(await page.locator('[data-upload="done"]').innerText()) && (await page.locator('[data-upload-return]').count()) === 0)
  await page.close()
}

{ // phone: another block opened, and back while it still runs
  const S = await boot({width: 390, height: 844}, true)
  const {page} = S
  await openRow(page, 'set')
  await start(S, ['b1.png', 'b2.png', 'b3.png', 'b4.png'])
  await openRow(page, 'words')
  await page.waitForTimeout(300)
  await openRow(page, 'set')
  await state(page, 'running')
  check('back on the block the same upload is running, with no banner', (await page.locator('[data-upload-return]').count()) === 0 && (await page.locator('[data-upload]').count()) === 1)
  await openRow(page, 'words')
  await whole(S, 'another block open', 4)
  await page.close()
}

{ // another update and back; and Pause holds while away
  const S = await boot({width: 1440, height: 900})
  const {page} = S
  const go = async (u) => { await page.getByRole('button', {name: `Open update ${u.number}`}).click(); await page.waitForTimeout(1200) }
  await start(S, ['c1.png', 'c2.png', 'c3.png'])
  await go(S.other)
  check('the other update shows none of it', (await page.locator('[data-upload], [data-upload-return]').count()) === 0)
  await go(S.draft)
  check('back while it runs: the same upload, no banner', (await page.locator('[data-upload-return]').count()) === 0 && (await page.locator('[data-upload]').count()) === 1)
  await go(S.other)
  await whole(S, 'another update open', 3)
  await go(S.draft)
  await state(page, 'done')
  await page.locator('[data-upload-see]').click()

  await start(S, ['d1.png', 'd2.png', 'd3.png'])
  await page.locator('[data-upload-pause]').click()
  await state(page, 'paused')
  const was = await sent(page)
  await go(S.other)
  await page.waitForTimeout(1500)
  await go(S.draft)
  await state(page, 'paused')
  check('paused stays paused while away: nothing more was sent', JSON.stringify(await sent(page)) === JSON.stringify(was), JSON.stringify(await sent(page)))
  await page.locator('[data-upload-resume]').click()
  await whole(S, 'Resume after coming back', 6, {paused: true})
  await state(page, 'done')
  await page.locator('[data-upload-see]').click()

  // the screen sleeps while the panel is not on it: it pauses, and picks up by itself
  await start(S, ['e1.png', 'e2.png', 'e3.png'])
  await go(S.other)
  await hide(page, true)
  await page.waitForTimeout(3000)
  const asleep = await sent(page)
  await page.waitForTimeout(2000)
  check('hidden while away, it stops sending', JSON.stringify(await sent(page)) === JSON.stringify(asleep))
  await hide(page, false)
  await whole(S, 'and picks up by itself on return', 9, {paused: true})
  await page.close()
}

{ // pictures added as an image on the page, then another update
  const S = await boot({width: 1440, height: 900})
  const {page} = S
  await page.evaluate(() => { window.__slow = 2500 })
  await page.locator('[data-image-input]').setInputFiles({name: 'f1.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')})
  await state(page, 'preflight')
  await page.locator('[data-upload-go]').click()
  await state(page, 'running')
  await page.getByRole('button', {name: `Open update ${S.other.number}`}).click()
  await page.waitForTimeout(500)
  await page.getByRole('button', {name: `Open update ${S.draft.number}`}).click()
  await page.waitForTimeout(800)
  check('an image going up is shown again on return, and not offered as a batch to resume', (await page.locator('[data-upload="running"]').count()) === 1 && (await page.locator('[data-upload-return]').count()) === 0)
  await whole(S, 'image on the page', 1)
  check('its panel closes when it is in', (await page.locator('[data-upload]').count()) === 0)
  await page.close()
}

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
