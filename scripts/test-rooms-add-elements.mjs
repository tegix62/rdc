/*
  Add a page and Add text (plan 2026-12-18 board), in the Studio demo at 1440px.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-add-elements.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch()
const errors = []
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A\u25B8\u25BE]|\.\.\./
const A = 'https://rumeaudesign.co/api/rooms-admin'

async function boot(viewport, mobile, savedList) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const call = (p, method = 'GET', json) => page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
  let rooms = []
  for (let i = 0; i < 240; i++) { try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const phaseId = (await call(`/rooms/${hm.id}`)).phases.find((p) => p.status === 'current').id
  const draft = await call(`/rooms/${hm.id}/updates`, 'POST', {})
  await call(`/updates/${draft.id}`, 'PATCH', {next: 'We pick a direction next.', words: 'Here are my sketches.'})
  await page.evaluate(async ([A, roomId, phaseId, updateId]) => {
    const png = (i) => new Promise((res) => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.fillStyle = `hsl(${(i * 37) % 360} 50% 60%)`; x.fillRect(0, 0, 64, 48); c.toBlob(res, 'image/png') })
    for (let i = 1; i <= 8; i++) { const b = await png(i); const f = new FormData(); f.set('phaseId', String(phaseId)); f.set('kind', 'sketch'); f.set('updateId', String(updateId)); f.set('original', new File([b], `s${i}.png`, {type: 'image/png'})); f.set('client', new File([b], `c${i}.png`, {type: 'image/png'})); f.set('width', '64'); f.set('height', '48'); await fetch(`${A}/rooms/${roomId}/items`, {method: 'POST', body: f}) }
  }, [A, hm.id, phaseId, draft.id])
  if (savedList) await call(`/updates/${draft.id}`, 'PATCH', {blocks_json: JSON.stringify(['cover', 'words', 'set', 'next'].map((type, i) => ({id: `b${i + 1}`, type})))})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  if (mobile && viewport.width <= 700) { await page.locator('[data-pane-tabs] button:has-text("Preview")').click(); await page.waitForTimeout(1500) }
  return {page, call, hm, draft}
}
const settingsOf = async (S) => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); try { return JSON.parse(r.settings_json || '{}') } catch { return {} } }


const S = await boot({width: 1440, height: 900}, false, true)
const {page} = S
const bar = page.locator('[data-phone-pagebar]')
await bar.getByRole('button', {name: 'Next page'}).waitFor()
const count = async () => Number(((await bar.locator('[data-page-of]').innerText()).match(/of (\d+)/) ?? [])[1])
const before = await count()
check('the cover offers Add a page but not Add text', (await bar.getByRole('button', {name: 'Add text to this page'}).count()) === 0 && (await bar.getByRole('button', {name: 'Add a page after this one'}).count()) === 1)
await bar.getByRole('button', {name: 'Next page'}).click(); await page.waitForTimeout(600)
check('a content page offers both', (await bar.getByRole('button', {name: 'Add text to this page'}).count()) === 1)
await bar.getByRole('button', {name: 'Add a page after this one'}).click()
await page.waitForTimeout(2500)
check('Add a page makes one more page, and shows it', (await count()) === before + 1, `${before} -> ${await count()}`)
check('the new page is made by hand', (await bar.innerText()).includes('Made by hand'))
const blocksOf = async () => JSON.parse((await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id).blocks_json || '[]')
const notes = (await blocksOf()).filter((b) => b.type === 'note')
check('the page is saved as a note block with starting words', notes.length === 1 && notes[0].heading === 'New text' && !!notes[0].text, JSON.stringify(notes))
// a full page says so and changes nothing
await bar.getByRole('button', {name: 'Previous page'}).click(); await page.waitForTimeout(600)
await bar.getByRole('button', {name: 'Add text to this page'}).click()
await page.waitForTimeout(1500)
check('a page with no free cell says so and changes nothing', (await bar.locator('[data-add-note]').count()) === 1 && (await blocksOf()).filter((b) => b.type === 'note').length === 1, await bar.innerText())
// the new page has room: text goes on it
await bar.getByRole('button', {name: 'Next page'}).click(); await page.waitForTimeout(600)
await bar.getByRole('button', {name: 'Add text to this page'}).click()
await page.waitForTimeout(2500)
check('Add text puts a second note in the saved order', (await blocksOf()).filter((b) => b.type === 'note').length === 2)
check('the page count is unchanged by Add text', (await count()) === before + 1)
const layoutHand = JSON.parse((await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id).layout_json || '{}').hand ?? {}
check('one hand page holds both notes', Object.keys(layoutHand).length === 1 && layoutHand[Object.keys(layoutHand)[0]].boxes.length === 2, JSON.stringify(Object.keys(layoutHand)))
check('no dot-like character in the buttons', !DOTS.test(await bar.innerText()))
check('the new buttons are at least 44px', await bar.locator('[data-add-bar] button').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
await page.close()
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
