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
  if (mobile) { await page.locator('[data-pane-tabs] button:has-text("Layout")').click(); await page.waitForTimeout(1500) }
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
// a finger tap as iOS gives it: a pointerdown and a pointerup, and NO click (iOS sends none for text and pictures)
// the handle drag: the finger goes down on the handle drawn on the selected block
const sendGrip = (page, type, dy = 0) => page.evaluate(([type, dy]) => {
  for (const f of document.querySelectorAll('iframe')) {
    const d = f.contentDocument; const g = d?.querySelector('[data-grip]'); if (!g) continue
    const r = g.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2
    g.dispatchEvent(new d.defaultView.PointerEvent(type, {pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: y + dy, button: 0, buttons: type === 'pointerup' ? 0 : 1}))
    return true
  }
  return false
}, [type, dy])
const tap = async (page, bid) => { await sendPointer(page, bid, 'pointerdown'); await sendPointer(page, bid, 'pointerup'); await page.waitForTimeout(500) }

for (const [name, viewport, mobile] of [['phone', {width: 390, height: 844}, true], ['desktop', {width: 1440, height: 900}, false]]) {
  const S = await boot(viewport, mobile)
  const {page} = S
  check(`${name}: the Phone preview marks its blocks for editing`, (await drawn(page)).join() === 'b1,b3,b4', (await drawn(page)).join())
  check(`${name}: nothing selected to begin with`, (await page.locator('[data-phone-blockbar]').count()) === 0)
  await tap(page, 'b1')
  const barInView = () => page.evaluate(() => { const b = document.querySelector('[data-phone-blockbar]'); if (!b) return false; const r = b.getBoundingClientRect(); const bottom = document.querySelector('[data-phone-bar]')?.getBoundingClientRect().top ?? innerHeight; return r.top >= 0 && r.bottom <= Math.min(innerHeight, bottom + 2) })
  check(`${name}: the tap alone (no click) selects the cover${mobile ? ', and the bar is on screen without scrolling to it' : ''}`, (await page.locator('[data-phone-blockbar]').count()) === 1 && (!mobile || (await barInView())), `count=${await page.locator('[data-phone-blockbar]').count()} rect=${JSON.stringify(await page.evaluate(() => { const b = document.querySelector('[data-phone-blockbar]'); const r = b?.getBoundingClientRect(); return r && [Math.round(r.top), Math.round(r.bottom), innerHeight] }))}`)
  check(`${name}: the cover is outlined`, await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const k = f.contentDocument?.querySelector('[data-bid="b1"]')?.firstElementChild; if (k) return getComputedStyle(k).outlineStyle !== 'none' } return false }))
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Done'}).click()
  check(`${name}: pictures cannot be picked up as images and nothing is selectable text in the preview`, await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const w = f.contentDocument?.querySelector('[data-bid="b3"]'); if (w) { const k = w.firstElementChild; const img = w.querySelector('img'); return getComputedStyle(k).userSelect === 'none' && (!img || getComputedStyle(img).webkitUserDrag === 'none' || img.draggable === false) } } return false }))
  await tap(page, 'b3')
  const bar = page.locator('[data-phone-blockbar]')
  check(`${name}: tapping a block selects it and shows what you can do with it`, (await bar.count()) === 1 && /Sketches/.test(await bar.innerText()) && (await bar.getByRole('button', {name: 'Move up'}).count()) === 1 && (await bar.getByRole('button', {name: 'Move down'}).count()) === 1, await bar.innerText().catch(() => 'no bar'))
  check(`${name}: the selected block is outlined`, await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const k = f.contentDocument?.querySelector('[data-bid="b3"]')?.firstElementChild; if (k) return getComputedStyle(k).outlineStyle !== 'none' } return false }))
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
  check(`${name}: the selected block has a handle, and it alone takes touch (the block itself scrolls)`, await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const d = f.contentDocument; const g = d?.querySelector('[data-grip]'); const k = d?.querySelector('[data-bid="b3"]')?.firstElementChild; if (g && k) return getComputedStyle(g).touchAction === 'none' && getComputedStyle(k).touchAction !== 'none' && g.getBoundingClientRect().width >= 44 } return false }))
  await sendGrip(page, 'pointerdown'); await sendGrip(page, 'pointermove', 400); await sendGrip(page, 'pointerup', 400)
  await page.waitForTimeout(1200)
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Done'}).click().catch(() => {})
  check(`${name}: dragging the selected block down moves it after the next panel`, (await orderOf(S)).join() === 'cover,words,next,set', (await orderOf(S)).join())
  // a block's look can be chosen right there
  // a drag must not leave the picture behind: the frame is not redrawn while a finger is down
  const imgsBefore = await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const i = f.contentDocument?.querySelector('[data-bid="b3"] img'); if (i) return i.getAttribute('data-test-mark') ?? (i.setAttribute('data-test-mark', 'x'), 'set') } return null })
  await tap(page, 'b4')
  check(`${name}: selecting a block does not redraw the whole preview (a picture keeps the mark put on it)`, await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const i = f.contentDocument?.querySelector('[data-bid="b3"] img'); if (i) return i.getAttribute('data-test-mark') === 'x' } return false }) || imgsBefore === null)
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Looks'}).click()
  check(`${name}: the next panel offers its looks, white and ink`, (await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Ink'}).count()) === 1)
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Ink'}).click()
  await page.waitForTimeout(1000)
  const lay = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id)
  check(`${name}: choosing Ink saves it`, JSON.parse(lay.layout_json || '{}').phoneLooks?.next === 1)
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Done'}).click()
  check(`${name}: Done unselects`, (await page.locator('[data-phone-blockbar]').count()) === 0)
  await tap(page, 'b1')
  await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Looks'}).click()
  check(`${name}: the cover offers its looks but no Move buttons`, (await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Move up'}).count()) === 0 && (await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Ink'}).count()) >= 1)
  if (mobile) {
    await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Words'}).click()
    await page.waitForTimeout(800)
    check('phone: Words on the tray opens the Content tab with that block open', (await page.locator('[data-phone-blocks] [data-row-open][data-type="cover"]').count()) === 1)
  }
  if (!mobile) {
    await page.locator('[data-phone-blockbar]').getByRole('button', {name: 'Words'}).click()
    await page.waitForTimeout(800)
    check('desktop: Words on the tray opens that block in the form beside the preview', (await page.locator('[data-composer] [data-block-id]').count()) > 0 && await page.evaluate(() => !!document.querySelector('[data-block-id="b1"]')))
  }
  if (mobile) check('phone: no sideways scroll', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  await page.close()
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
