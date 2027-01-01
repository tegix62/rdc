/*
  Add a page and Add text (plan 2026-12-18 board), in the Studio demo at 1440px.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-add-elements.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {A, openDemo, phoneView} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A\u25B8\u25BE]|\.\.\./

async function boot(viewport, mobile, savedList) {
  const {page, call, rooms} = await openDemo(browser, errors, {viewport, mobile, timeout: 15000})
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
  if (mobile && viewport.width <= 700) { await phoneView(page, 'pages'); await page.waitForTimeout(1500) }
  return {page, call, hm, draft}
}
const settingsOf = async (S) => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); try { return JSON.parse(r.settings_json || '{}') } catch { return {} } }


const S = await boot({width: 1440, height: 900}, false, true)
const {page} = S
const bar = page.locator('[data-phone-pagebar]')
await bar.getByRole('button', {name: 'Next page'}).waitFor()
const count = async () => Number(((await bar.locator('[data-page-of]').innerText()).match(/of (\d+)/) ?? [])[1])
const upd = async () => (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id)
const blocksOf = async () => JSON.parse((await upd()).blocks_json || '[]')
const handOf = async () => JSON.parse((await upd()).layout_json || '{}').hand ?? {}
const chooser = page.locator('[data-element-chooser]')
const before = await count()

// the page bar is icons: every control has a name and none prints a word
const names = await bar.locator('button').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label') ?? '', e.innerText.trim()]))
check('every page bar button is an icon with a name; only Try another and Keep print it', names.every(([n, t]) => n && (t === '' || t === 'Try another' || t === 'Keep')), JSON.stringify(names))
check('the page bar has a plus', (await bar.locator('[data-add]').count()) === 1)

// from the cover, Page makes one right after it
await bar.locator('[data-add]').click(); await chooser.locator('[data-choose="newpage"]').click(); await page.waitForTimeout(2500)
check('Page, from the cover, adds a page after it', (await count()) === before + 1 && !(await chooser.count()) && /Page 2 /.test(await bar.locator('[data-page-of]').innerText()))
await bar.getByRole('button', {name: 'Previous page'}).click(); await page.waitForTimeout(500)

// the plus asks what: Pages' words first, each drawn with its name
await bar.getByRole('button', {name: 'Next page'}).click(); await page.waitForTimeout(600)
await bar.locator('[data-add]').click()
check('the plus opens drawings with their names', (await chooser.locator('button svg').count()) === (await chooser.locator('button').count()) && (await chooser.locator('button').allInnerTexts()).slice(0, 3).join() === 'Text,Media,Page', (await chooser.locator('button').allInnerTexts()).join())
await page.keyboard.press('Escape'); await page.waitForTimeout(300)
check('Escape closes the choices', !(await chooser.count()))
await bar.locator('[data-add]').click(); await chooser.waitFor()
await page.mouse.click(4, 4); await page.waitForTimeout(300)
check('a press elsewhere closes them', !(await chooser.count()))
await bar.locator('[data-add]').click(); await chooser.waitFor()
await chooser.locator('[data-choose="note"]').click(); await page.waitForTimeout(2500)
{ const prev = page.frameLocator('iframe[data-preview]'), typing = prev.locator('[data-typing]')
  check('a new text has the cursor at once', (await typing.count()) === 1 && (await typing.innerText()).trim() === 'New text')
  await page.keyboard.type('Colours'); await page.waitForTimeout(300)
  check('and typing goes over what it said', (await typing.innerText()).trim() === 'Colours', await typing.innerText())
  const body = await prev.getByText('Write here.').first().boundingBox()
  await page.mouse.click(body.x + 10, body.y + body.height / 2); await page.waitForTimeout(400); await page.keyboard.type('Warm ones.'); await page.waitForTimeout(300)
  check('one click goes on into its words', (await typing.innerText()).trim() === 'Warm ones.', await typing.innerText().catch(() => 'no typing'))
  await page.keyboard.press('Escape'); await page.waitForTimeout(800)
  check('and both are kept', await prev.getByText('Colours').first().isVisible() && await prev.getByText('Warm ones.').first().isVisible()) }
check('the text icon adds a note to a page that is full (it says so) or to the page', (await blocksOf()).filter((b) => b.type === 'note').length >= 1)

// rubber band: drag out an area on the same page and choose text
const frame = page.frameLocator('iframe[data-preview]')
const ov = frame.locator('.hand-ov')
await ov.waitFor()
const fbox = await page.locator('iframe[data-preview]').boundingBox()
// an empty stretch of the page: a rectangle whose corners and middle are the overlay itself, not a box
const spot = await page.evaluate(() => {
  const d = document.querySelector('iframe[data-preview]').contentDocument
  const ov = d.querySelector('.hand-ov'), r = ov.getBoundingClientRect()
  const at = (x, y) => d.elementFromPoint(x, y) === ov
  for (const fy of [0.15, 0.4, 0.6, 0.75]) for (const fx of [0.05, 0.3, 0.55, 0.7]) {
    const x = r.left + r.width * fx, y = r.top + r.height * fy, w = r.width * 0.2, h = r.height * 0.2
    if ([[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]].every(([dx, dy]) => at(x + dx, y + dy))) return {x, y, w, h}
  }
  return null
})
check('there is an empty stretch of page to draw in', !!spot)
const x0 = fbox.x + spot.x, y0 = fbox.y + spot.y
await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 + spot.w, y0 + spot.h, {steps: 6}); await page.mouse.up()
await chooser.waitFor()
check('drawing out an area opens the icons, three of them (no new page)', (await chooser.locator('button').count()) === 3)
const nBefore = Object.values(await handOf()).reduce((n, h) => n + h.boxes.length, 0)
await chooser.locator('[data-choose="text"]').click(); await page.waitForTimeout(2500)
const nAfter = Object.values(await handOf()).reduce((n, h) => n + h.boxes.length, 0)
check('choosing text puts a box where the area was drawn', nAfter === nBefore + 1, `${nBefore} -> ${nAfter}`)
const newest = Object.values(await handOf()).flatMap((h) => h.boxes).at(-1)
check('the box sits in a module row, not off the page', [0, 10, 20].includes(newest.y) && newest.x >= 0 && newest.x + newest.w <= 58, JSON.stringify(newest))

// a plain click on empty page asks too, and puts one cell-sized box where it landed
await page.keyboard.press('Escape')
const spot2 = await page.evaluate(() => {
  const d = document.querySelector('iframe[data-preview]').contentDocument
  const ov = d.querySelector('.hand-ov'), r = ov.getBoundingClientRect()
  for (const fy of [0.15, 0.4, 0.6, 0.75, 0.9]) for (const fx of [0.05, 0.3, 0.55, 0.8]) { const x = r.left + r.width * fx, y = r.top + r.height * fy; if (d.elementFromPoint(x, y) === ov) return {x, y} }
  return null
})
if (spot2) {
  const fb2 = await page.locator('iframe[data-preview]').boundingBox()
  await page.mouse.click(fb2.x + spot2.x, fb2.y + spot2.y)
  await chooser.waitFor()
  const k0 = (await handOf())
  const n0 = Object.values(k0).reduce((n, h) => n + h.boxes.length, 0)
  await chooser.locator('[data-choose="text"]').click(); await page.waitForTimeout(2500)
  const nb = Object.values(await handOf()).flatMap((h) => h.boxes)
  check('a click on empty page adds a text box there, one cell', nb.length === n0 + 1 && nb.at(-1).h === 8 && nb.at(-1).w >= 8, JSON.stringify(nb) + ' n0=' + n0 + ' ' + JSON.stringify(spot2))
} else check('there is an empty spot to click', false)

// sketches: draw another area and choose the grid icon; then an image: choose files, they go up, and sit in the area
const drawOut = async () => {
  const spot = await page.evaluate(() => {
    const d = document.querySelector('iframe[data-preview]').contentDocument
    const ov = d.querySelector('.hand-ov'), r = ov.getBoundingClientRect()
    const at = (x, y) => d.elementFromPoint(x, y) === ov
    for (const fy of [0.15, 0.4, 0.6, 0.75]) for (const fx of [0.05, 0.3, 0.55, 0.7]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy, w = r.width * 0.2, h = r.height * 0.2
      if ([[0, 0], [w, 0], [0, h], [w, h], [w / 2, h / 2]].every(([dx, dy]) => at(x + dx, y + dy))) return {x, y, w, h}
    }
    return null
  })
  if (!spot) return false
  const fb = await page.locator('iframe[data-preview]').boundingBox()
  await page.mouse.move(fb.x + spot.x, fb.y + spot.y); await page.mouse.down(); await page.mouse.move(fb.x + spot.x + spot.w, fb.y + spot.y + spot.h, {steps: 6}); await page.mouse.up()
  await chooser.waitFor()
  return true
}
const boxesNow = async () => Object.values(await handOf()).flatMap((h) => h.boxes)
if (await drawOut()) {
  const n0 = (await boxesNow()).length
  await chooser.locator('[data-choose="sketches"]').click(); await page.waitForTimeout(2500)
  const last = (await boxesNow()).at(-1)
  check('the grid icon puts a run of sketches in the area', (await boxesNow()).length === n0 + 1 && !!last.part && last.part[1] > last.part[0], JSON.stringify(last))
}
if (await drawOut()) {
  const n0 = (await boxesNow()).length
  const sketchCount = (await S.call(`/rooms/${S.hm.id}`)).items?.filter?.((i) => i.update_id === S.draft.id && i.kind === 'sketch').length
  await chooser.locator('[data-choose="image"]').click()
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; c.getContext('2d').fillRect(0, 0, 64, 48); const b = await new Promise((r) => c.toBlob(r, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())] })
  await page.locator('[data-image-input]').setInputFiles({name: 'pic.png', mimeType: 'image/png', buffer: Buffer.from(png)})
  await page.locator('[data-upload-go]').click()
  await page.waitForTimeout(5000)
  const items = (await S.call(`/rooms/${S.hm.id}`)).items?.filter?.((i) => i.update_id === S.draft.id && i.kind === 'sketch') ?? []
  const last = (await boxesNow()).at(-1)
  check('an image goes up as a sketch and sits in the area as that one sketch', (await boxesNow()).length === n0 + 1 && last.part && last.part[1] - last.part[0] === 1 && last.part[0] === items.length - 1, JSON.stringify({last, n: items.length, sketchCount}))
}

// the plus under a thumbnail
const rail = page.frameLocator('iframe[data-rail]')
const plus = rail.locator('[data-add-after]')
check('the rail has a plus under every thumbnail', (await plus.count()) === (await count()))
const c0 = await count()
await plus.first().click(); await page.waitForTimeout(2500)
check('the plus under a thumbnail adds a page after it', (await count()) === c0 + 1)

// 3:2: the same, in the taller frame
await page.getByRole('button', {name: '3:2'}).click(); await page.waitForTimeout(1200)
check('3:2: pages can be edited by hand too (the page has handles)', (await frame.locator('.hand-ov').count()) >= 1)
await page.getByRole('button', {name: '16:9'}).click(); await page.waitForTimeout(800)

const rowTops = [await bar.locator('[data-page-of]').boundingBox(), await bar.locator('[data-icon-row]').boundingBox()]
check('on a desktop the page number and the icons share one row', Math.abs(rowTops[0].y + rowTops[0].height / 2 - (rowTops[1].y + rowTops[1].height / 2)) < 10, JSON.stringify(rowTops.map((r) => r.y)))
check('a block whose editor is on show does not repeat its words in its row', (await page.locator('[data-block][data-type="words"] [data-summary]').count()) === 0)
check('no block row truncates with dots', !(await page.locator('[data-block] [data-bar]').evaluateAll((els) => els.some((e) => /\u2026|\.\.\./.test(e.innerText)))))
await page.locator('[data-block][data-type="words"] [data-row-head]').click()
check('an opened row has its controls', (await page.locator('[data-block][data-type="words"]').getByRole('button', {name: 'Move up'}).count()) === 1 && (await page.locator('[data-block][data-type="words"] [data-remove-block]').count()) === 1)
check('the Starts a new page checkbox has a 44px target', (await page.locator('[data-block][data-type="words"]').getByRole('checkbox', {name: 'Starts a new page'}).evaluate((e) => (e.closest('label') ?? e).getBoundingClientRect().height)) >= 44)
check('the layout bar has one primary button at most (Shuffle is not it)', (await page.locator('[data-layout-bar] [data-rbutton="primary"]').count()) <= 1 && (await page.locator('[data-layout-bar] [data-shuffle]').getAttribute('data-rbutton')) !== 'primary')
check('no dot-like character in the page bar', !DOTS.test(await bar.innerText()))
check('the icon buttons are at least 44px', await bar.locator('button').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44 && e.getBoundingClientRect().width >= 44)))
await page.close()
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
