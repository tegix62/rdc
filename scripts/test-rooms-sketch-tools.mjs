/*
  Editor tools for long sketch sets (plan 2026-12-17 slice 12): Select, select by number, Move to front, end or a
  position, Reverse, Remove selected, Jump to sketch; a sent update keeps its order but can still remove.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-sketch-tools.mjs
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

async function boot(viewport, mobile, publish) {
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
  await page.evaluate(async ([A, roomId, phaseId, updateId]) => {
    const png = (i) => new Promise((res) => { const c = document.createElement('canvas'); c.width = 32; c.height = 24; const x = c.getContext('2d'); x.fillStyle = `hsl(${(i * 37) % 360} 50% 60%)`; x.fillRect(0, 0, 32, 24); c.toBlob(res, 'image/png') })
    for (let i = 1; i <= 30; i++) {
      const b = await png(i); const f = new FormData()
      f.set('phaseId', String(phaseId)); f.set('kind', 'sketch'); f.set('updateId', String(updateId))
      f.set('original', new File([b], `s${i}.png`, {type: 'image/png'})); f.set('client', new File([b], `c${i}.png`, {type: 'image/png'})); f.set('width', '32'); f.set('height', '24')
      const r = await fetch(`${A}/rooms/${roomId}/items`, {method: 'POST', body: f}); if (!r.ok) throw new Error('upload ' + i)
    }
  }, [A, hm.id, phaseId, draft.id])
  if (publish) await call(`/updates/${draft.id}/publish`, 'POST', {})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  if (mobile && !(await page.locator('[data-sketch-grid]').count())) { await page.locator('[data-block][data-type="set"]').first().click().catch(() => {}); await page.waitForTimeout(500) }
  return {page, call, hm, draft}
}
const items = async (S) => (await S.call(`/rooms/${S.hm.id}`)).items.filter((i) => i.update_id === S.draft.id && i.kind === 'sketch' && !i.deleted).sort((a, b) => a.number - b.number)
const selected = (page) => page.locator('[data-sketch-grid] [data-sketch][data-selected]').count()

const S = await boot({width: 1440, height: 900})
const {page} = S
const base = await items(S)
check('30 sketches are in the draft', base.length === 30)
const first = base[0].number
await page.locator('[data-select-toggle]').click()
const bar = page.locator('[data-select-bar]')
check('Select opens a bar with number entry, Jump, and no move buttons until something is chosen', (await bar.count()) === 1 && (await bar.getByLabel('Select by number').count()) === 1 && (await bar.getByLabel('Jump to sketch').count()) === 1 && (await bar.getByRole('button', {name: 'Move to front'}).count()) === 0)
check('no dot-like character in the bar', !DOTS.test(await bar.innerText()))
await bar.getByLabel('Select by number').fill(`${first + 4} to ${first + 7}`)
await bar.getByRole('button', {name: 'Select', exact: true}).click()
check('"N to M" selects that run and says how many', (await selected(page)) === 4 && /4 selected/.test(await bar.innerText()))
await page.locator(`[data-sketch][data-number="${first + 5}"]`).click()
check('tapping a sketch toggles it', (await selected(page)) === 3)
await page.locator(`[data-sketch][data-number="${first + 5}"]`).click()
const ids = (await items(S)).map((i) => i.id)
const four = ids.slice(4, 8)
await bar.getByRole('button', {name: 'Move to front'}).click()
await page.waitForTimeout(900)
let now = await items(S)
// the pictures follow the sketches: each tile shows what the server serves for its own number
const pixelOf = (url) => page.evaluate(async (u) => { const b = await (await fetch(u)).blob(); const bmp = await createImageBitmap(b); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0); return Array.from(x.getImageData(4, 4, 1, 1).data).join() }, url)
const tilePicturesMatch = async (numbers) => {
  for (const n of numbers) {
    const tileSrc = await page.locator(`[data-sketch][data-number="${n}"] img`).getAttribute('src')
    const served = await page.evaluate(async ([A, roomId, n]) => URL.createObjectURL(await (await fetch(`${A}/rooms/${roomId}/files/${n}`)).blob()), [A, S.hm.id, n])
    if ((await pixelOf(tileSrc)) !== (await pixelOf(served))) return false
  }
  return true
}
check('Move to front puts the four first, in their own order, with the same numbers', now.slice(0, 4).map((i) => i.id).join() === four.join() && now.map((i) => i.number).join() === base.map((i) => i.number).join())
await page.waitForTimeout(500)
check('after Move to front every tile shows the picture for its own number, not the one that used to sit there', await tilePicturesMatch([first, first + 1, first + 2, first + 3, first + 9]))
check('the selection survives the move', (await selected(page)) === 4)
await bar.getByRole('button', {name: 'Move to end'}).click()
await page.waitForTimeout(900)
now = await items(S)
check('Move to end', now.slice(-4).map((i) => i.id).join() === four.join())
await bar.getByLabel('Move to place').fill('10')
await bar.getByRole('button', {name: 'Move', exact: true}).click()
await page.waitForTimeout(900)
now = await items(S)
check('Move to place 10 starts them there', now.slice(9, 13).map((i) => i.id).join() === four.join())
await bar.getByRole('button', {name: 'Reverse selected'}).click()
await page.waitForTimeout(900)
now = await items(S)
check('Reverse swaps the selected end for end', now.slice(9, 13).map((i) => i.id).join() === [...four].reverse().join())
await bar.getByRole('button', {name: 'Clear', exact: true}).click()
check('Clear unselects everything and the move buttons go', (await selected(page)) === 0 && (await bar.getByRole('button', {name: 'Move to front'}).count()) === 0)

await page.locator(`[data-sketch][data-number="${first + 12}"] button[aria-label^="Remove sketch"]`).click()
await page.getByRole('button', {name: 'Cancel'}).click()
await page.waitForTimeout(300)
check('tapping a tile\'s x in select mode does not also toggle it', (await selected(page)) === 0)
await bar.getByLabel('Jump to sketch').fill(String(first + 25))
await bar.getByRole('button', {name: 'Go', exact: true}).click()
await page.waitForTimeout(500)
check('Jump brings that sketch into view and marks it', await page.evaluate((n) => { const e = document.querySelector(`[data-sketch][data-number="${n}"]`); const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && e.hasAttribute('data-found') }, first + 25))
await bar.getByLabel('Select by number').fill(`${first} to ${first + 2}`)
await bar.getByRole('button', {name: 'Select', exact: true}).click()
await bar.getByRole('button', {name: 'Remove selected'}).click()
await page.getByRole('button', {name: 'Remove', exact: true}).last().click()
await page.waitForTimeout(1200)
now = await items(S)
check('Remove selected takes out the chosen sketches and keeps the rest in order', now.length === 27, String(now.length))
await page.locator('[data-select-toggle]').click()
check('Done closes the bar', (await page.locator('[data-select-bar]').count()) === 0)

// a sent update keeps its order but can still remove
await page.close()
const T = await boot({width: 1440, height: 900}, false, true)
await T.page.locator('[data-select-toggle]').click()
const tb = T.page.locator('[data-select-bar]')
await tb.getByRole('button', {name: 'Select all'}).click()
check('on a sent update moving is switched off with the reason, and Remove stays', (await tb.getByRole('button', {name: 'Move to front'}).count()) === 0 && /order stays/.test(await tb.innerText()) && (await tb.getByRole('button', {name: 'Remove selected'}).count()) === 1, await tb.innerText())
await T.page.close()

// the phone
const P = await boot({width: 390, height: 844}, true)
await P.page.locator('[data-select-toggle]').scrollIntoViewIfNeeded()
await P.page.locator('[data-select-toggle]').click()
const pb = P.page.locator('[data-select-bar]')
await pb.getByRole('button', {name: 'Select all'}).click()
check('phone: no sideways scroll, every button and field 44px high', (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && await pb.locator('button, input').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
check('phone: selecting works and says how many', /\d+ selected/.test(await pb.innerText()))

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
