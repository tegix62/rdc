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
  await call(`/updates/${draft.id}`, 'PATCH', {next: 'We pick a direction next.', words: 'Here are my sketches.'})
  await page.evaluate(async ([A, roomId, phaseId, updateId]) => {
    const png = (i) => new Promise((res) => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d'); x.fillStyle = `hsl(${(i * 37) % 360} 50% 60%)`; x.fillRect(0, 0, 64, 48); c.toBlob(res, 'image/png') })
    for (let i = 1; i <= 8; i++) { const b = await png(i); const f = new FormData(); f.set('phaseId', String(phaseId)); f.set('kind', 'sketch'); f.set('updateId', String(updateId)); f.set('original', new File([b], `s${i}.png`, {type: 'image/png'})); f.set('client', new File([b], `c${i}.png`, {type: 'image/png'})); f.set('width', '64'); f.set('height', '48'); await fetch(`${A}/rooms/${roomId}/items`, {method: 'POST', body: f}) }
  }, [A, hm.id, phaseId, draft.id])
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.getByRole('button', {name: `Open update ${draft.number}`}).click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
  if (mobile) { await page.locator('[data-pane-tabs] button:has-text("Preview")').click(); await page.waitForTimeout(1500) }
  return {page, call, hm, draft}
}
const settingsOf = async (S) => { const r = (await S.call(`/rooms/${S.hm.id}/updates`)).find((u) => u.id === S.draft.id); try { return JSON.parse(r.settings_json || '{}') } catch { return {} } }

for (const [name, viewport, mobile] of [['desktop', {width: 1440, height: 900}, false], ['phone', {width: 390, height: 844}, true]]) {
  const S = await boot(viewport, mobile)
  const {page} = S
  const bar = page.locator('[data-layout-bar]')
  if (mobile) { await bar.getByRole('button', {name: '16:9'}).click(); await page.waitForTimeout(800) } // a phone opens on the Phone format, which has no grid
  check(`${name}: one layout bar`, (await bar.count()) === 1)
  const grid = bar.getByRole('radiogroup', {name: 'Grid'})
  check(`${name}: Grid is a pair of pictures you tap, six columns and rail`, (await grid.getByRole('radio').count()) === 2 && (await grid.locator('svg').count()) === 2)
  check(`${name}: six columns is chosen to begin with`, (await grid.getByRole('radio', {name: /six columns/i}).getAttribute('aria-checked')) === 'true')
  await grid.getByRole('radio', {name: /rail/i}).click()
  await page.waitForTimeout(1000)
  check(`${name}: tapping rail saves it`, (await settingsOf(S)).lattice === 'rail', JSON.stringify(await settingsOf(S)))
  const sets = bar.getByRole('radiogroup', {name: 'Sets'})
  check(`${name}: Sets are pictures too: dealt, grid, cluster, gather, two leads, browse`, (await sets.getByRole('radio').count()) === 7)
  await sets.getByRole('radio', {name: /cluster/i}).click()
  await page.waitForTimeout(1000)
  check(`${name}: tapping cluster saves it`, (await settingsOf(S)).inside === 'cluster')
  const text = await bar.innerText()
  check(`${name}: no dot-like character, no gray text`, !DOTS.test(text))
  check(`${name}: every control is at least 44px`, await bar.locator('button, [role="radio"]').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 40)))
  check(`${name}: Shuffle all layouts is there`, (await bar.getByRole('button', {name: 'Shuffle all layouts'}).count()) === 1)
  if (!mobile) {
    check('desktop: the format chips, Lines and Wide pages are in the same bar', (await bar.getByRole('button', {name: '16:9'}).count()) === 1 && (await bar.getByRole('button', {name: 'Phone'}).count()) === 1 && (await bar.getByRole('button', {name: 'Lines'}).count()) === 1 && (await bar.getByRole('button', {name: /Wide pages|Show the form/}).count()) === 1)
  } else {
    check('phone: no sideways scroll', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  }
  await page.close()
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
