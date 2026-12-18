/*
  Editing the phone's layout by touching the Phone preview (Chris, 2026-12-18: "when I click Phone I can't drag anything").
  Tap a block to select it, drag it to a new place in the scroll, or Move up and Move down; pick its look; no button to
  press first. Phone and desktop.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-edit-ui.mjs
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
  await call(`/updates/${draft.id}`, 'PATCH', {next: 'We pick a direction next.', words: 'Here are my sketches.', blocks_json: JSON.stringify(['cover', 'words', 'set', 'next'].map((type, i) => ({id: `b${i + 1}`, type})))})
  await page.evaluate(async ([A, roomId, phaseId, updateId]) => {
    for (let i = 1; i <= 6; i++) { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.fillStyle = `hsl(${i * 37},50%,60%)`; x.fillRect(0, 0, 64, 48); const b = await new Promise((r) => c.toBlob(r, 'image/png')); const f = new FormData(); f.set('phaseId', String(phaseId)); f.set('kind', 'sketch'); f.set('updateId', String(updateId)); f.set('original', new File([b], `s${i}.png`, {type: 'image/png'})); f.set('client', new File([b], `c${i}.png`, {type: 'image/png'})); f.set('width', '64'); f.set('height', '48'); await fetch(`${A}/rooms/${roomId}/items`, {method: 'POST', body: f}) }
  }, [A, hm.id, phaseId, draft.id])
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  if (mobile) { await page.locator('[data-pane-tabs] button:has-text("Preview")').click(); await page.waitForTimeout(1500) }
  else { await page.locator('[data-layout-bar]').getByRole('button', {name: 'Phone'}).click(); await page.waitForTimeout(1500) }
  return {page, call, hm, draft}
}
const orderOf = async (S) => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); try { return JSON.parse(r.blocks_json || '[]').map((b) => b.type) } catch { return [] } }
// the blocks as drawn in the phone preview, top to bottom
const drawn = (page) => page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const d = f.contentDocument; const els = [...(d?.querySelectorAll('[data-bid]') ?? [])]; if (els.length) return els.map((e) => e.getAttribute('data-bid')) } return [] })
const sendPointer = (page, bid, type, dy = 0) => page.evaluate(([bid, type, dy]) => {
  for (const f of document.querySelectorAll('iframe')) {
    const d = f.contentDocument; const w = d?.querySelector(`[data-bid="${bid}"]`); if (!w) continue
    const kid = w.firstElementChild; const r = kid.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2
    kid.dispatchEvent(new d.defaultView.PointerEvent(type, {pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y + dy, button: 0, buttons: type === 'pointerup' ? 0 : 1}))
    return true
  }
  return false
}, [bid, type, dy])
const tap = async (page, bid) => { await sendPointer(page, bid, 'pointerdown'); await sendPointer(page, bid, 'pointerup'); await page.evaluate((bid) => { for (const f of document.querySelectorAll('iframe')) { const w = f.contentDocument?.querySelector(`[data-bid="${bid}"]`); if (w) { w.firstElementChild.dispatchEvent(new f.contentWindow.MouseEvent('click', {bubbles: true})); return } } }, bid); await page.waitForTimeout(500) }

for (const [name, viewport, mobile] of [['phone', {width: 390, height: 844}, true], ['desktop', {width: 1440, height: 900}, false]]) {
  const S = await boot(viewport, mobile)
  const {page} = S
  check(`${name}: the Phone preview marks its blocks for editing`, (await drawn(page)).join() === 'b1,b3,b4', (await drawn(page)).join())
  check(`${name}: nothing to press first: no Edit by hand button, and no selection yet`, (await page.getByRole('button', {name: /by hand/}).count()) === 0 && (await page.locator('[data-phone-blockbar]').count()) === 0)
  await tap(page, 'b3')
  const bar = page.locator('[data-phone-blockbar]')
  check(`${name}: tapping a block selects it and shows what you can do with it`, (await bar.count()) === 1 && /Sketches/.test(await bar.innerText()) && (await bar.getByRole('button', {name: 'Move up'}).count()) === 1 && (await bar.getByRole('button', {name: 'Move down'}).count()) === 1, await bar.innerText().catch(() => 'no bar'))
  check(`${name}: the cover cannot move, and the selected block is outlined`, await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const k = f.contentDocument?.querySelector('[data-bid="b3"]')?.firstElementChild; if (k) return getComputedStyle(k).outlineStyle !== 'none' } return false }))
  check(`${name}: no dot-like character in the bar`, !DOTS.test(await bar.innerText()))
  check(`${name}: every button in the bar is at least 44px high`, await bar.locator('button').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
  await bar.getByRole('button', {name: 'Move down'}).click()
  await page.waitForTimeout(1200)
  check(`${name}: Move down puts the sketches after the next panel, in the saved running order`, (await orderOf(S)).join() === 'cover,words,next,set', (await orderOf(S)).join())
  check(`${name}: and the preview follows`, (await drawn(page)).join() === 'b1,b4,b3', (await drawn(page)).join())
  await bar.getByRole('button', {name: 'Move up'}).click()
  await page.waitForTimeout(1200)
  check(`${name}: Move up puts it back`, (await orderOf(S)).join() === 'cover,words,set,next')
  // dragging the selected block down past the next panel
  await sendPointer(page, 'b3', 'pointerdown'); await sendPointer(page, 'b3', 'pointermove', 400); await sendPointer(page, 'b3', 'pointerup', 400)
  await page.waitForTimeout(1200)
  check(`${name}: dragging the selected block down moves it after the next panel`, (await orderOf(S)).join() === 'cover,words,next,set', (await orderOf(S)).join())
  // a block's look can be chosen right there
  await tap(page, 'b4')
  check(`${name}: the next panel offers its looks, white and ink`, (await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Ink'}).count()) === 1)
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Ink'}).click()
  await page.waitForTimeout(1000)
  const lay = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id)
  check(`${name}: choosing Ink saves it`, JSON.parse(lay.layout_json || '{}').phoneLooks?.next === 1)
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Done'}).click()
  check(`${name}: Done unselects`, (await page.locator('[data-phone-blockbar]').count()) === 0)
  await tap(page, 'b1')
  check(`${name}: the cover offers its looks but no Move buttons`, (await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Move up'}).count()) === 0 && (await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Ink'}).count()) >= 1)
  if (mobile) check('phone: no sideways scroll', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  await page.close()
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
