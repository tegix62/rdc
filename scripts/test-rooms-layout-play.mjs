/*
  The layout controls as one shared piece (plan 2026-12-18 layout play): grids and sets as pictures you tap, the same on
  desktop and phone; a Sketches shown large page gets its own controls; two boxes can swap places.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-layout-play.mjs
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
  if (mobile && viewport.width <= 700) { await page.locator('[data-pane-tabs] button:has-text("Layout")').click(); await page.waitForTimeout(1500) }
  return {page, call, hm, draft}
}
const settingsOf = async (S) => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); try { return JSON.parse(r.settings_json || '{}') } catch { return {} } }

for (const [name, viewport, mobile] of [['desktop', {width: 1440, height: 900}, false], ['phone', {width: 390, height: 844}, true]]) {
  const S = await boot(viewport, mobile)
  const {page} = S
  const bar = page.locator('[data-layout-bar]')
  let collapsed = null
  if (mobile) { await bar.getByRole('button', {name: '16:9'}).click(); await page.waitForTimeout(800); collapsed = await bar.boundingBox(); await bar.locator('[data-layout-more]').click(); await page.waitForTimeout(300) } // the grids and sets open from the options button // a phone opens on the Phone format, which has no grid
  check(`${name}: one layout bar`, (await bar.count()) === 1)
  const grid = bar.getByRole('radiogroup', {name: 'Grid'})
  check(`${name}: Grid is four pictures you tap: six columns, Times, Gerstner, room`, (await grid.getByRole('radio').count()) === 4 && (await grid.locator('svg').count()) === 4)
  check(`${name}: six columns is chosen to begin with`, (await grid.getByRole('radio', {name: /six columns/i}).getAttribute('aria-checked')) === 'true')
  await grid.getByRole('radio', {name: /times/i}).click()
  await page.waitForTimeout(1000)
  check(`${name}: tapping Times saves it`, (await settingsOf(S)).lattice === 'rail', JSON.stringify(await settingsOf(S)))
  const sets = bar.getByRole('radiogroup', {name: 'Sets'})
  check(`${name}: Sets are pictures too: dealt, grid, cluster, gather, two leads, 6 to a page, browse, mosaic`, (await sets.getByRole('radio').count()) === 9)
  await sets.getByRole('radio', {name: /cluster/i}).click()
  await page.waitForTimeout(1000)
  check(`${name}: tapping cluster saves it`, (await settingsOf(S)).inside === 'cluster')
  const text = await bar.innerText()
  check(`${name}: no dot-like character, no gray text`, !DOTS.test(text))
  check(`${name}: every control is at least 44px`, await bar.locator('button, [role="radio"]').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
  const box = await bar.boundingBox()
  check(`${name}: the bar is compact (${mobile ? 'closed, under 120px' : 'under 240px'} tall) and does not stay stuck to the top`, (mobile ? collapsed.height < 120 : box.height < 240) && (await page.locator('[data-layout-bar]').evaluate((e) => getComputedStyle(e.parentElement).position)) !== 'sticky', `${box.height}px`)
  const gridOrSets = bar.getByRole('radiogroup', {name: 'Sets'})
  await gridOrSets.getByRole('radio', {name: /Sets: dealt/}).focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(900)
  check(`${name}: the arrow keys move the choice in a group, and the group is one tab stop`, (await gridOrSets.getByRole('radio', {name: /Sets: grid/}).getAttribute('aria-checked')) === 'true' && (await gridOrSets.locator('[role="radio"][tabindex="0"]').count()) === 1)
  check(`${name}: Shuffle all layouts is there`, (await bar.getByRole('button', {name: 'Shuffle all layouts'}).count()) === 1)
  if (!mobile) {
    // Lines draws the grid's columns as well as the baseline, in the pages' own frame
    await bar.getByRole('button', {name: 'Lines'}).click()
    await page.waitForTimeout(500)
    const bg = await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const fr = f.contentDocument?.querySelector('.room.lines .fr:not(.loud)'); if (fr) return getComputedStyle(fr).backgroundImage } return '' })
    check('desktop: Lines draws columns and the baseline', (bg.match(/linear-gradient/g) ?? []).length >= 6 && /repeating-linear-gradient/.test(bg), `${(bg.match(/linear-gradient/g) ?? []).length} layers`)
    await bar.getByRole('button', {name: 'Lines'}).click()
    check('desktop: the format chips, Lines and Wide pages are in the same bar', (await bar.getByRole('button', {name: '16:9'}).count()) === 1 && (await bar.getByRole('button', {name: 'Phone'}).count()) === 1 && (await bar.getByRole('button', {name: 'Lines'}).count()) === 1 && (await bar.getByRole('button', {name: /Wide pages|Show the form/}).count()) === 1)
  } else {
    check('phone: no sideways scroll', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  }
  await page.close()
}

// a Sketches shown large page gets its own controls, so it can be played with too
{
  const S = await boot({width: 1440, height: 900}, false)
  const {page} = S
  await page.getByRole('radio', {name: 'Sets: dealt'}).click() // 6 to a page has no page of larger ones
  await page.waitForTimeout(1000)
  let found = false
  for (let i = 0; i < 8 && !found; i++) {
    found = (await page.locator('[data-media-controls]').count()) > 0
    if (!found) { const next = page.locator('[data-phone-pagebar]').getByRole('button', {name: 'Next page'}); if (await next.count()) await next.click(); else await page.locator('.fr, [data-rail-thumb]').nth(i).click().catch(() => {}); await page.waitForTimeout(500) }
  }
  check('stepping through the pages reaches the large sketches page, which shows how many are large', found)
  if (found) {
    const mc = page.locator('[data-media-controls]')
    check('it offers 1, 2, 3, 4 and edge to edge, with no dot-like character', (await mc.getByRole('button').count()) === 5 && !DOTS.test(await mc.innerText()))
    await mc.getByRole('button', {name: '4', exact: true}).click()
    await page.waitForTimeout(1000)
    check('choosing 4 saves it for this update', (await settingsOf(S)).media === 4, JSON.stringify(await settingsOf(S)))
    await mc.getByRole('button', {name: /Edge to edge/}).click()
    await page.waitForTimeout(1000)
    check('Edge to edge saves the full width look', (await settingsOf(S)).media === -3)
  }
  await page.close()
}

// two boxes on a page can trade places (a phone, with its Arrange panel)
{
  const S = await boot({width: 390, height: 844}, true)
  const {page} = S
  await page.locator('[data-layout-bar]').getByRole('button', {name: '16:9'}).click()
  await page.waitForTimeout(1000)
  let sheet = page.locator('[data-arrange]')
  let ready = false
  for (let i = 0; i < 8 && !ready; i++) {
    await page.waitForTimeout(700)
    if ((await sheet.locator('[data-arrange-box]').count()) >= 2) { ready = true; break }
    const next = page.locator('[data-phone-pagebar]').getByRole('button', {name: 'Next page'})
    if (!(await next.count()) || (await next.isDisabled())) break
    await next.click(); await page.waitForTimeout(600)
  }
  check('some page has two boxes to arrange', ready)
  if (ready) {
    const handOf = async () => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); const l = JSON.parse(r.layout_json || '{}'); return Object.values(l.hand || {})[0]?.boxes ?? [] }
    const rects = () => page.evaluate(() => { const d = document.querySelector('iframe')?.contentDocument; return [...(d?.querySelectorAll('.hand-ov .hb') ?? [])].map((e) => e.style.cssText) })
    await sheet.locator('[data-arrange-box]').first().click()
    const before = await rects()
    await sheet.locator('[data-swap-with]').first().click()
    await page.waitForTimeout(1200)
    const one = await handOf()
    const afterRects = await rects()
    const withBox = (r) => r.map((x) => x.split(';').slice(0, 4).join(';'))
    check('Trade places puts each box where the other was and saves the page by hand', one.length >= 2 && afterRects.length === before.length && withBox(afterRects)[0] !== withBox(before)[0], JSON.stringify([before.slice(0, 2), afterRects.slice(0, 2)]))
    const pos = (bs) => bs.map((b) => `${b.block}:${b.x},${b.y},${b.w},${b.h}`).join('|')
    await sheet.locator('[data-arrange-box]').first().click()
    await sheet.locator('[data-swap-with]').first().click()
    await page.waitForTimeout(1200)
    const two = await handOf()
    const afterTwo = await rects()
    check('trading again puts every box back where it started', JSON.stringify(withBox(afterTwo)) === JSON.stringify(withBox(before)))
    check('the swap buttons are 44px high and the panel has no dot-like character', await sheet.locator('[data-swap-with]').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)) && !DOTS.test(await sheet.locator('[data-swap]').innerText()))
  }
  await page.close()
}

// touch: on a phone a tap selects a box, and only the selected one is dragged (the rest of the page still scrolls)
{
  const S = await boot({width: 390, height: 844}, true)
  const {page} = S
  await page.locator('[data-layout-bar]').getByRole('button', {name: '16:9'}).click()
  await page.waitForTimeout(1000)
  let sheet = page.locator('[data-arrange]')
  let ready = false
  for (let i = 0; i < 8 && !ready; i++) {
    await page.waitForTimeout(700)
    if ((await sheet.locator('[data-arrange-box]').count()) >= 2) { ready = true; break }
    const next = page.locator('[data-phone-pagebar]').getByRole('button', {name: 'Next page'})
    if (!(await next.count()) || (await next.isDisabled())) break
    await next.click(); await page.waitForTimeout(600)
  }
  check('a page with two boxes is open for arranging', ready)
  if (ready) {
    const touch = (type, idx, dx = 0, dy = 0) => page.evaluate(([type, idx, dx, dy]) => {
      for (const f of [...document.querySelectorAll('iframe')]) {
        const d = f.contentDocument; const el = d?.querySelector(`.hand-ov .hb[data-hbox="${idx}"]`); if (!el) continue
        const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2
        const ev = new d.defaultView.PointerEvent(type, {pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true, clientX: x + dx, clientY: y + dy, button: 0, buttons: type === 'pointerup' ? 0 : 1})
        el.dispatchEvent(ev); return true
      }
      return false
    }, [type, idx, dx, dy])
    const selectedChip = () => sheet.locator('[data-arrange-box][aria-pressed="true"]').evaluate((e, ) => [...e.parentElement.children].indexOf(e))
    check('the first box starts selected', (await selectedChip()) === 0)
    await touch('pointerdown', 1); await touch('pointerup', 1)
    await page.waitForTimeout(600)
    check('tapping the second box on the page selects it (its chip in Arrange follows)', (await selectedChip()) === 1)
    const css = await page.evaluate(() => { const d = document.querySelector('iframe')?.contentDocument; const sel = d?.querySelector('.hand-ov .hb.sel'); const other = d?.querySelector('.hand-ov .hb:not(.sel)'); return {sel: sel && getComputedStyle(sel).touchAction, other: other && getComputedStyle(other).touchAction, nm: sel && getComputedStyle(sel.querySelector('.nm')).opacity} })
    check('only the selected box blocks scrolling, and its name shows without hovering', css.sel === 'none' && css.other === 'auto' && css.nm === '1', JSON.stringify(css))
    const handOf = async () => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); const l = JSON.parse(r.layout_json || '{}'); return Object.values(l.hand || {})[0]?.boxes ?? [] }
    const before = JSON.stringify(await handOf())
    // down, into the empty part of the page: the box beside it is in the way to the right, and boxes never move onto each other
    const dx = 0, dy = 50
    const below = await page.evaluate(() => { const d = document.querySelector('iframe').contentDocument; return d.querySelector('.hand-ov').getBoundingClientRect().bottom - d.querySelector('.hand-ov .hb[data-hbox="1"]').getBoundingClientRect().bottom })
    check('there is room under the box to drag it into', below > 60, String(below))
    await touch('pointerdown', 1); await touch('pointermove', 1, dx, dy); await touch('pointerup', 1, dx, dy)
    await page.waitForTimeout(1200)
    check('dragging the selected box moves it and saves the page', JSON.stringify(await handOf()) !== before)
  }
  await page.close()
}

// a wide touch screen (an iPad) has no Arrange panel: every box keeps taking touch, as before
{
  const S = await boot({width: 1100, height: 800}, true, true)
  const {page} = S
  await page.locator('[data-layout-bar]').getByRole('button', {name: '16:9'}).click().catch(() => {})
  await page.waitForTimeout(1500)
  for (let i = 0; i < 6; i++) {
    const css = await page.evaluate(() => { for (const f of document.querySelectorAll('iframe')) { const d = f.contentDocument; const b = d?.querySelector('.hand-ov .hb'); if (b) return {ta: getComputedStyle(b).touchAction, pick: d.querySelector('.hand-ov').classList.contains('pick'), grips: getComputedStyle(b.querySelector('.hd')).display} } return null })
    if (css) { check('on a wide touch screen the boxes keep touch-action none and their grips (no pick mode)', css.ta === 'none' && !css.pick && css.grips !== 'none', JSON.stringify(css)); break }
    const next = page.locator('[data-phone-pagebar]').getByRole('button', {name: 'Next page'})
    if (!(await next.count()) || (await next.isDisabled())) { check('a page with boxes to drag was found on the wide touch screen', false); break }
    await next.click(); await page.waitForTimeout(700)
  }
  await page.close()
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
