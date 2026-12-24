/*
  The Rooms tool on its own page (public/rooms-admin/, as it ships): a room fills the window on a computer and the whole page scrolls on
  a phone. In December 2026 every room was blank there above 700px wide: nothing gave the page a height, so the room's own scroller had none.
  The demo and the Studio both have a height of their own, so only this page shows it.
  Usage: node scripts/build-rooms-admin.mjs && node scripts/test-rooms-admin-page.mjs
*/
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const dir = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'public/rooms-admin')
const srv = http.createServer(async (q, r) => {
  const p = q.url.split('?')[0]
  try { const b = await readFile(path.join(dir, p.endsWith('/') ? 'index.html' : path.basename(p))); r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(b) } catch { r.statusCode = 404; r.end() }
})
await new Promise((ok) => srv.listen(0, ok))
const room = {id: 1, slug: 'halfmoon', company: 'Halfmoon', status: 'active', deck_json: '{}', labels_json: '{}'}
const answer = (u) => /\/rooms$/.test(u) ? [{...room, updates: 1, people: 1}]
  : /\/rooms\/1$/.test(u) ? {room, people: [{id: 1, name: 'Sam', email: null, revoked: 0, first_opened_at: null}], phases: [{id: 1, name: 'Sketches', status: 'current', position: 1}], items: [], notes: [], board: [], picks: []}
  : /updates$/.test(u) ? [{id: 1, number: 1, room_id: 1, phase_id: 1, status: 'draft', words: 'Hello', blocks: null, settings_json: '{}'}]
  : /settings/.test(u) ? {value: null} : []
const browser = await chromium.launch()
for (const [width, height] of [[390, 844], [701, 900], [1024, 768], [1280, 800], [1920, 1080]]) {
  const page = await browser.newPage({viewport: {width, height}})
  await page.route('**/api/rooms-admin/**', (r) => r.fulfill({json: answer(new URL(r.request().url()).pathname)}))
  await page.route('**/fonts.googleapis.com/**', (r) => r.abort())
  await page.goto(`http://localhost:${srv.address().port}/rooms-admin/`)
  await page.getByText('Halfmoon').first().click()
  await page.locator('[data-room-scroll]').waitFor({state: 'attached'})
  await page.waitForTimeout(500)
  const top = await page.evaluate(() => document.querySelector('[data-room-scroll]').getBoundingClientRect().top)
  const h = await page.evaluate(() => document.querySelector('[data-room-scroll]').clientHeight)
  if (width > 700) {
    check(`${width}x${height}: the room fills the window under its bar`, Math.abs(top + h - height) <= 1, `from ${top}, ${h} tall`)
    await page.locator('[data-manage]').click()
    check(`${width}x${height}: Manage opens in sight`, await page.evaluate(() => { const b = document.querySelector('[data-drawer] button'); if (!b) return false; const r = b.getBoundingClientRect(); return !!document.elementFromPoint(r.left + 5, r.top + r.height / 2)?.closest('[data-drawer]') }))
    // half way down a room, Manage still opens in sight, and closing it gives the place back
    const scroller = page.locator('[data-room-scroll]'), manage = page.locator('[data-manage]')
    await manage.click()
    await page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'height: 1500px; flex: none'; document.querySelector('[data-room-scroll]').append(d) })
    await scroller.evaluate((e) => { e.scrollTop = 400 })
    const was = await scroller.evaluate((e) => e.scrollTop)
    await manage.click(); await page.waitForTimeout(200)
    const d = await page.locator('[data-drawer]').boundingBox()
    check(`${width}x${height}: Manage opens in sight from half way down the room`, was > 100 && d.y >= top - 1 && d.y < height - 40, `scrolled ${was}, row at ${d.y}, room from ${top}`)
    await manage.click(); await page.waitForTimeout(200)
    check(`${width}x${height}: closing Manage gives the place back`, Math.abs((await scroller.evaluate((e) => e.scrollTop)) - was) <= 2, String(await scroller.evaluate((e) => e.scrollTop)))
    await page.locator('[data-room-header] button').first().click(); await page.waitForTimeout(300)
    check(`${width}x${height}: the list over the room has the room's name`, await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Halfmoon/.test(b.textContent) && !b.closest('[data-room-header]')).some((b) => { const r = b.getBoundingClientRect(); return r.height > 10 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === b })))
  } else {
    check(`${width}x${height}: on a phone nothing scrolls inside the page`, await page.evaluate(() => ![...document.querySelectorAll('#root, #root *')].some((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1 && e.tagName !== 'TEXTAREA')))
  }
  await page.close()
}
await browser.close(); srv.close()
done()
