/*
  Starting the clickable Rooms demo (scripts/build-rooms-demo.mjs) in a test
  browser: its address, a call to its admin routes, and the wait for its rooms.
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'

/** The composer with Contents open beside the pages (it opens closed): for a test about the list. Before the page loads. */
export const contentsOpen = (page) => page.addInitScript(() => { try { localStorage.setItem('rooms-contents', '1') } catch { /* no storage */ } })

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))))
export const DEMO = 'file://' + path.join(root, 'dist-demo/rooms-demo.html')
export const A = 'https://rumeaudesign.co/api/rooms-admin'

/** A call to the demo's admin routes, from inside the page. */
export const roomsCall = (page) => (p, method = 'GET', json) =>
  page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])

/** The rooms, once the demo has seeded them (Gristmill is the last one made). */
export async function seededRooms(page, call = roomsCall(page)) {
  let rooms = []
  for (let i = 0; i < 240; i++) {
    try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* the demo is still starting */ }
    await page.waitForTimeout(500)
  }
  return rooms
}

/** A page with the demo open and its rooms seeded. Page errors go into `errors`. `settle` waits, then reads the rooms
    again (the demo is still seeding when the list first has every room); 0 skips both. `contents`: whether the list beside
    the pages is open. Other options go to newPage. */
export async function openDemo(browser, errors, {mobile, timeout, settle = 1500, contents = true, ...options}) {
  const page = await browser.newPage({...options, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  if (timeout) page.setDefaultTimeout(timeout)
  page.on('pageerror', (e) => errors.push(e.message))
  if (contents) await contentsOpen(page)
  await page.goto(DEMO)
  const call = roomsCall(page)
  let rooms = await seededRooms(page, call)
  if (settle) {
    await page.waitForTimeout(settle)
    rooms = await call('/rooms')
  }
  return {page, call, rooms}
}

/** Brings a mood board in, as Chris would: an empty Media, turned into one. Contents (or a phone's list) is open. */
export async function addMoodBoard(page) {
  if (!(await page.locator('[data-mood-board]').count())) {
    await page.getByRole('button', {name: 'Add a block'}).click()
    await page.getByRole('button', {name: 'Media', exact: true}).or(page.getByRole('menuitem', {name: 'Media', exact: true})).first().click()
  }
  await page.locator('[data-mood-board]').first().click()
  await page.waitForTimeout(500)
}

/** A fresh draft update of Halfmoon Coffee, opened in the composer. */
export async function openDraft({page, call, rooms}) {
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  return {hm, draft}
}

/** On a phone: the pages, or everything in the update in their place (Contents in the bar at the foot). */
export async function phoneView(page, view) {
  const b = page.locator('[data-phone-bar] [data-contents]')
  if (((await b.getAttribute('aria-pressed')) === 'true') !== (view === 'list')) await b.click()
}
