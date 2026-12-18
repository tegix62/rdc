/*
  Per-block looks on the phone preview, on screen (plan 2026-12-17 slice 13).
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-looks-ui.mjs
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

async function boot(viewport, mobile) {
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
  await call(`/updates/${draft.id}`, 'PATCH', {next: 'We pick a direction next.'})
  await page.evaluate(async ([A, roomId, phaseId, updateId]) => {
    const png = (i) => new Promise((res) => { const c = document.createElement('canvas'); c.width = 32; c.height = 24; const x = c.getContext('2d'); x.fillStyle = `hsl(${(i * 37) % 360} 50% 60%)`; x.fillRect(0, 0, 32, 24); c.toBlob(res, 'image/png') })
    for (let i = 1; i <= 6; i++) { const b = await png(i); const f = new FormData(); f.set('phaseId', String(phaseId)); f.set('kind', 'sketch'); f.set('updateId', String(updateId)); f.set('original', new File([b], `s${i}.png`, {type: 'image/png'})); f.set('client', new File([b], `c${i}.png`, {type: 'image/png'})); f.set('width', '32'); f.set('height', '24'); await fetch(`${A}/rooms/${roomId}/items`, {method: 'POST', body: f}) }
  }, [A, hm.id, phaseId, draft.id])
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  if (mobile) { await page.locator('[data-pane-tabs] button:has-text("Preview")').click(); await page.waitForTimeout(1500) }
  else { await page.locator('button:has-text("Phone")').first().click(); await page.waitForTimeout(1500) }
  return {page, call, hm, draft}
}
const layoutOf = async (S) => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); try { return JSON.parse(r.layout_json || '{}') } catch { return {} } }
const previewHas = async (page, sel) => { for (const f of page.frames()) { if (await f.locator(sel).count().catch(() => 0)) return true } return false }

const D = await boot({width: 1440, height: 900}, false)
const panel = D.page.locator('[data-phone-looks]')
check('the Phone preview has a block looks panel', (await panel.count()) === 1)
const kinds = await panel.locator('[data-look-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-look-block')))
check('with the cover, the sketches and What happens next (no mood board here)', kinds.join() === 'cover,set,next', kinds.join())
check('every block starts on Dealt', await panel.locator('[data-look="dealt"]').evaluateAll((els) => els.every((e) => e.getAttribute('aria-pressed') === 'true')))
check('no dot-like character in the panel', !DOTS.test(await panel.innerText()))
await panel.locator('[data-look-block="cover"] [data-look="1"]').click()
await D.page.waitForTimeout(1200)
check('choosing Ink for the cover saves it in the update layout', (await layoutOf(D)).phoneLooks?.cover === 1, JSON.stringify(await layoutOf(D)))
check('and the preview draws an ink cover', await previewHas(D.page, '.pcover.ink'))
await panel.locator('[data-look-block="cover"] [data-look="0"]').click()
await D.page.waitForTimeout(1200)
check('choosing White draws a plain cover and saves 0 (a choice, not Dealt)', (await layoutOf(D)).phoneLooks?.cover === 0 && !(await previewHas(D.page, '.pcover.ink')))
await panel.locator('[data-look-block="set"] [data-look="2"]').click()
await D.page.waitForTimeout(1000)
await D.page.getByRole('button', {name: 'Shuffle all layouts'}).first().click()
await D.page.waitForTimeout(1200)
const afterShuffle = await layoutOf(D)
check('Shuffle all layouts keeps the looks chosen', afterShuffle.phoneLooks?.cover === 0 && afterShuffle.phoneLooks?.set === 2, JSON.stringify(afterShuffle.phoneLooks))
await panel.locator('[data-look-block="cover"] [data-look="dealt"]').click()
await D.page.waitForTimeout(1000)
check('Dealt hands a block back: its choice is removed, the others stay', (await layoutOf(D)).phoneLooks?.cover === undefined && (await layoutOf(D)).phoneLooks?.set === 2)
await D.page.getByRole('radiogroup', {name: 'Sets'}).getByRole('radio', {name: 'Sets: browse'}).click()
await D.page.waitForTimeout(1200)
check('with Sets: browse the Sketches row says browse decides it, and offers no set looks', (await panel.locator('[data-browse-on]').count()) === 1 && (await panel.locator('[data-look-block="set"] [data-look]').count()) === 0)
check('every look row is a labelled group', await panel.locator('[data-look-block]').evaluateAll((els) => els.every((e) => e.getAttribute('role') === 'group' && !!e.getAttribute('aria-labelledby'))))
await D.page.close()

const P = await boot({width: 390, height: 844}, true)
const pp = P.page.locator('[data-phone-looks]')
check('phone: the page comes first, the looks are behind the options button', (await pp.count()) === 0)
await P.page.locator('[data-layout-more]').click()
await P.page.waitForTimeout(300)
check('phone: the panel is there, no sideways scroll, every button 44px high', (await pp.count()) === 1 && (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && await pp.locator('button').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
await pp.locator('[data-look-block="next"] [data-look="1"]').click()
await P.page.waitForTimeout(1200)
check('phone: choosing a look saves it', (await layoutOf(P)).phoneLooks?.next === 1)
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
