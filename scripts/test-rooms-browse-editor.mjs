/*
  The editor offers Sets: browse (desktop and phone) and suggests it above 60 sketches
  (plan 2026-12-17-rooms-browse-big-sets-slice-4, task 4).
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-browse-editor.mjs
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
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./
const A = 'https://rumeaudesign.co/api/rooms-admin'

async function boot(viewport, mobile) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const call = (p, method = 'GET', json) =>
    page.evaluate(async ([u, m, j]) => { const r = await fetch(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})}); return r.json() }, [A + p, method, json])
  let rooms = []
  for (let i = 0; i < 240; i++) { try { rooms = await call('/rooms'); if (rooms.some((r) => r.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1500)
  rooms = await call('/rooms')
  const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
  const phaseId = (await call(`/rooms/${hm.id}`)).phases.find((p) => p.status === 'current').id
  return {page, call, hm, phaseId}
}
const seed = (page, hm, phaseId, updateId, n) => page.evaluate(async ([A, roomId, phaseId, updateId, n]) => {
  const png = (i) => new Promise((res) => { const c = document.createElement('canvas'); c.width = 32; c.height = 24; const x = c.getContext('2d'); x.fillStyle = `hsl(${(i * 37) % 360} 50% 60%)`; x.fillRect(0, 0, 32, 24); c.toBlob(res, 'image/png') })
  for (let i = 1; i <= n; i++) {
    const b = await png(i)
    const f = new FormData()
    f.set('phaseId', String(phaseId)); f.set('kind', 'sketch'); f.set('updateId', String(updateId))
    f.set('original', new File([b], `s${i}.png`, {type: 'image/png'}))
    f.set('client', new File([b], `c${i}.png`, {type: 'image/png'})); f.set('width', '32'); f.set('height', '24')
    const r = await fetch(`${A}/rooms/${roomId}/items`, {method: 'POST', body: f})
    if (!r.ok) throw new Error('upload ' + i + ' ' + (await r.text()))
  }
}, [A, hm.id, phaseId, updateId, n])
async function open(S, draft) {
  const {page, hm} = S
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
}

// ---- desktop: 61 sketches
const D = await boot({width: 1440, height: 900})
const d61 = await D.call(`/rooms/${D.hm.id}/updates`, 'POST', {})
await seed(D.page, D.hm, D.phaseId, d61.id, 61)
const settingsOf = async (S, id) => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === id); try { return JSON.parse(r.settings_json || '{}') } catch { return {} } }
await open(D, d61)
const sel = D.page.getByRole('radiogroup', {name: 'Sets'})
check('a new update opens on Sets: 6 to a page', (await sel.getByRole('radio', {name: 'Sets: 6 to a page'}).getAttribute('aria-checked')) === 'true')
check('61 sketches at 6 to a page show the hint, naming the pages', /61 sketches, 6 to a page, make 11 pages/.test(await D.page.locator('[data-browse-hint]').innerText()))
await sel.getByRole('radio', {name: 'Sets: dealt'}).click()
await D.page.waitForTimeout(1200)
check('desktop Sets pictures include Sets: browse', (await sel.getByRole('radio', {name: 'Sets: browse'}).count()) === 1)
check('61 sketches on a dealt update show the hint, naming the count', (await D.page.locator('[data-browse-hint]').count()) === 1 && (await D.page.locator('[data-browse-hint]').innerText()).includes('61 sketches are hard to see on one page. Sets: browse shows them 24 to a page'), await D.page.locator('[data-browse-hint]').innerText().catch(() => 'none'))
check('no dot-like character in the hint', !DOTS.test(await D.page.locator('[data-browse-hint]').innerText()))
await D.page.locator('[data-browse-hint]').getByRole('button', {name: 'Use Browse'}).click()
await D.page.waitForTimeout(1500)
check('Use Browse saves inside = browse', (await settingsOf(D, d61.id)).inside === 'browse', JSON.stringify(await settingsOf(D, d61.id)))
check('and the hint goes', (await D.page.locator('[data-browse-hint]').count()) === 0)
check('and the picture shows Sets: browse chosen', (await sel.getByRole('radio', {name: 'Sets: browse'}).getAttribute('aria-checked')) === 'true')

// ---- desktop: 60 sketches, no hint; choosing browse from the select saves it
const E = await boot({width: 1440, height: 900})
const d60 = await E.call(`/rooms/${E.hm.id}/updates`, 'POST', {})
await seed(E.page, E.hm, E.phaseId, d60.id, 60)
await open(E, d60)
check('60 sketches show no hint', (await E.page.locator('[data-browse-hint]').count()) === 0)
await E.page.getByRole('radiogroup', {name: 'Sets'}).getByRole('radio', {name: 'Sets: browse'}).click()
await E.page.waitForTimeout(1500)
check('choosing Sets: browse in the select is saved', (await settingsOf(E, d60.id)).inside === 'browse')

// ---- phone: the Sets select has browse
const P = await boot({width: 390, height: 844}, true)
const dp = await P.call(`/rooms/${P.hm.id}/updates`, 'POST', {})
await open(P, dp)
await P.page.locator('[data-pane-tabs] button:has-text("Layout")').click()
await P.page.waitForTimeout(1800)
// on a phone the grids, sets and looks open from the options button
if (await P.page.locator('[data-layout-more]').count()) await P.page.locator('[data-layout-more]').click()
await P.page.waitForTimeout(300)
const psel = P.page.locator('[data-layout-bar]').getByRole('radiogroup', {name: 'Sets'})
check('phone Sets pictures include Sets: browse', (await psel.getByRole('radio', {name: 'Sets: browse'}).count()) === 1)
await psel.getByRole('radio', {name: 'Sets: browse'}).click()
await P.page.waitForTimeout(1200)
check('and choosing it is saved', (await settingsOf(P, dp.id)).inside === 'browse')
check('a small set on the phone shows no hint', (await P.page.locator('[data-browse-hint]').count()) === 0)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
