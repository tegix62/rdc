/*
  Typed words are not lost: turning the phone while typing, "What they said" left and come back to, and a draft save
  that fails followed by a reload. Words kept on the device never overwrite newer saved ones.
  The demo's server starts over on a reload and gives the same numbers again, so it stands in for a server that never
  got the words (nothing newer), or one that has newer ones (written before the update is opened).
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-typed-kept.mjs
*/
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {checker} from './lib/fake-d1.mjs'
import {contentsOpen, DEMO, roomsCall, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []

async function boot(page, {publish, words} = {}) {
  const call = roomsCall(page)
  let rooms = await seededRooms(page, call)
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  if (publish) await call(`/updates/${draft.id}/publish`, 'POST', {})
  if (words) await call(`/updates/${draft.id}`, 'PATCH', {words})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  const saved = async () => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id)
  return {page, call, hm, draft, saved}
}
async function fresh(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await contentsOpen(page)
  // from a web address, as the Studio is: a file reloaded in Chromium now and then starts with its storage empty
  await page.route('http://localhost:4999/', (r) => r.fulfill({path: fileURLToPath(DEMO), contentType: 'text/html'}))
  await page.goto('http://localhost:4999/')
  return page
}
const UP = {width: 390, height: 844}
const SIDE = {width: 844, height: 390}
const openRow = async (page, type) => { const h = page.locator(`[data-phone-blocks] [data-type="${type}"] [data-row-head]`); if ((await h.getAttribute('aria-expanded')) !== 'true') await h.click() }

{ // turning the phone while typing
  const S = await boot(await fresh(UP, true))
  const {page} = S
  await openRow(page, 'words')
  await page.locator('[data-phone-blocks] [data-type="words"] textarea').fill('Typed while the phone is upright')
  await page.setViewportSize(SIDE)
  await page.waitForTimeout(1500)
  check('turning the phone while typing keeps the words, and saves them', (await S.saved()).words === 'Typed while the phone is upright', String((await S.saved()).words))
  await page.setViewportSize(UP)
  await page.waitForTimeout(800)

  // wording, the same way
  await openRow(page, 'cover')
  await page.locator('[data-phone-blocks] [data-type="cover"] [data-row-head]').scrollIntoViewIfNeeded()

  // What they said
  const said = page.locator('textarea[aria-label="What they said"]')
  await page.locator('[data-manage]').click()
  await page.locator('[data-manage-row="said"]').click()
  await said.fill('She said the cup is too busy')
  await page.locator('[data-sheet-back]').click()
  await page.locator('[data-manage-row="said"]').click()
  check('"What they said" is still there after going back and returning', (await said.inputValue()) === 'She said the cup is too busy', await said.inputValue())
  await page.setViewportSize(SIDE)
  await page.waitForTimeout(800)
  await page.locator('[data-manage]').click()
  await page.getByRole('button', {name: 'What they said'}).click()
  check('and after turning the phone', (await said.inputValue()) === 'She said the cup is too busy', await said.inputValue())
  await page.getByRole('button', {name: 'Save', exact: true}).click()
  await page.waitForTimeout(1000)
  await page.getByRole('button', {name: 'What they said'}).click()
  await page.getByRole('button', {name: 'What they said'}).click()
  check('once saved, the box is empty again', (await said.inputValue()) === '', await said.inputValue())
  await page.close()
}

/** typed, and the save fails; then the page is loaded again */
async function failThenReload(words, {publish} = {}) {
  const page = await fresh({width: 1440, height: 900})
  const S = await boot(page, {publish})
  await page.evaluate(() => { const real = window.fetch; window.fetch = (u, init) => (init?.method === 'PATCH' ? Promise.reject(new Error('offline')) : real(u, init)) })
  const box = page.locator('[data-type="words"] textarea').first()
  await box.fill(words)
  await box.blur()
  await page.waitForTimeout(800)
  await page.reload()
  return page
}
const wordsBlock = async (page) => { // an empty block is not listed: bring it in
  if (await page.locator('[data-type="words"] textarea').first().count()) return
  await page.getByRole('button', {name: 'Add a block'}).click()
  await page.getByRole('button', {name: 'Text', exact: true}).or(page.getByRole('menuitem', {name: 'Text', exact: true})).first().click()
}

{ // nothing newer on the server: the words come back and are saved
  const page = await failThenReload('Kept through a reload')
  const S = await boot(page)
  await wordsBlock(page)
  check('a failed save then a reload: the words are still there', (await page.locator('[data-type="words"] textarea').first().inputValue()) === 'Kept through a reload', await page.locator('[data-type="words"] textarea').first().inputValue())
  check('and they are saved now', (await S.saved()).words === 'Kept through a reload', String((await S.saved()).words))
  await page.reload()
  const T = await boot(page)
  await wordsBlock(page)
  check('once saved they are not kept any more', (await T.saved()).words == null && (await page.locator('[data-type="words"] textarea').first().inputValue()) === '', await page.locator('[data-type="words"] textarea').first().inputValue())
  await page.close()
}

{ // newer words were saved meanwhile (another device)
  const page = await failThenReload('Older words held on this device')
  const S = await boot(page, {words: 'Newer words from the computer'})
  await wordsBlock(page)
  check('newer saved words are never overwritten by ones kept here', (await S.saved()).words === 'Newer words from the computer' && (await page.locator('[data-type="words"] textarea').first().inputValue()) === 'Newer words from the computer', String((await S.saved()).words))
  await page.close()
}

{ // the update was sent meanwhile: kept words must not reach the client by themselves
  const page = await failThenReload('Held words, update sent elsewhere')
  const S = await boot(page, {publish: true})
  await wordsBlock(page)
  check('an update sent meanwhile is not changed by itself', !(await S.saved()).words, String((await S.saved()).words))
  check('the kept words wait for Send changes', (await page.locator('[data-type="words"] textarea').first().inputValue()) === 'Held words, update sent elsewhere' && (await page.getByRole('button', {name: 'Send changes'}).count()) === 1)
  await page.close()
}

{ // changes waiting on a sent update, and newer words sent from elsewhere
  const page = await fresh({width: 1440, height: 900})
  await boot(page, {publish: true})
  await wordsBlock(page)
  await page.locator('[data-type="words"] textarea').first().fill('Waiting on this device')
  await page.locator('[data-type="words"] textarea').first().blur()
  await page.reload()
  const S = await boot(page, {publish: true, words: 'Sent from the computer since'})
  await wordsBlock(page)
  check('waiting words do not cover newer sent ones', (await page.locator('[data-type="words"] textarea').first().inputValue()) === 'Sent from the computer since' && (await page.getByRole('button', {name: 'Send changes'}).count()) === 0, await page.locator('[data-type="words"] textarea').first().inputValue())
  await page.close()
}

{ // left open here, edited on the other device, then come back to
  const page = await fresh({width: 1440, height: 900})
  const S = await boot(page, {words: 'Words as this screen first had them'})
  await wordsBlock(page)
  await S.call(`/updates/${S.draft.id}`, 'PATCH', {words: 'Written on the phone meanwhile'})
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.waitForTimeout(1500)
  const box = page.locator('[data-type="words"] textarea').first()
  check('coming back to an open draft shows what the other device saved', (await box.inputValue()) === 'Written on the phone meanwhile', await box.inputValue())
  await box.fill(`${await box.inputValue()}, then more here`)
  await box.blur()
  await page.waitForTimeout(800)
  check('typing after that builds on it, nothing is overwritten', (await S.saved()).words === 'Written on the phone meanwhile, then more here', String((await S.saved()).words))
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(800)
  check('Undo never brings back what the other device replaced', (await S.saved()).words === 'Written on the phone meanwhile', String((await S.saved()).words))
  await page.close()
}

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
