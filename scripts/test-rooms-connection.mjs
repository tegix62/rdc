/*
  A save that fails, a connection that drops, and being signed out, in the Rooms tool (December 2026): Send never delivers
  older words than the screen shows, and what is being worked on is never taken off the screen.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-connection.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const browser = await chromium.launch()
const A = 'https://rumeaudesign.co/api/rooms-admin'
const errors = []

async function open(viewport) {
  const page = await browser.newPage({viewport})
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  const call = (p, method = 'GET', json) => page.evaluate(async ([u, m, j]) => (await (window.__real ?? window.fetch)(u, {method: m, ...(j ? {body: JSON.stringify(j), headers: {'Content-Type': 'application/json'}} : {})})).json(), [A + p, method, json])
  let room
  for (let i = 0; i < 240 && !room; i++) {
    try { const l = await call('/rooms'); if (l.some((r) => r.slug === 'gristmill-bakery')) room = l.find((r) => r.slug === 'halfmoon-coffee') } catch {}
    await page.waitForTimeout(250)
  }
  /* mode: 'full' the server refuses saves; 'gone' nothing answers; 'out' only the tool's calls are blocked, as when signed out */
  await page.evaluate((A) => {
    window.__real = window.fetch; window.__mode = ''; window.__sent = 0
    window.fetch = async (u, init) => {
      const s = String(u), m = window.__mode, api = s.startsWith(A)
      if (/\/publish$/.test(s)) window.__sent++
      if (s.includes('/robots.txt')) { if (m === 'gone') throw new TypeError('Failed to fetch'); return new Response('') }
      if (api && (m === 'gone' || m === 'out')) throw new TypeError('Failed to fetch')
      if (api && m === 'full' && init?.method === 'PATCH') return new Response('{"error":"disk full"}', {status: 500})
      return window.__real(u, init)
    }
  }, A)
  const draft = await call(`/rooms/${room.id}/updates`, 'POST', {})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  const composer = page.locator('[data-composer]')
  await composer.waitFor({timeout: 20000})
  const pick = page.getByRole('button', {name: `Open update ${draft.number}`})
  if (await pick.count()) await pick.first().click()
  await page.waitForTimeout(800)
  const mode = (m) => page.evaluate((x) => { window.__mode = x }, m)
  const server = async () => (await call(`/rooms/${room.id}/updates`)).find((u) => u.id === draft.id)
  return {page, call, room, draft, composer, mode, server, sent: () => page.evaluate(() => window.__sent), problem: page.locator('[data-problem]')}
}

for (const [name, viewport] of [['computer', {width: 1500, height: 1000}], ['phone', {width: 390, height: 844}]]) {
  const t = await open(viewport), {page} = t
  const words = page.locator('[data-composer] [data-block][data-type="words"]')
  const field = words.locator('textarea').first()
  if (!(await field.count())) await words.getByRole('button').first().click()
  await field.waitFor({timeout: 8000})
  const type = async (v) => { await field.fill(v); await field.blur(); await page.waitForTimeout(500) }
  const send = async () => { await page.getByRole('button', {name: /^Send( to client)?$/}).last().click(); await page.waitForTimeout(700) }
  const say = (s) => `${name}: ${s}`

  await type('First words')
  check(say('words save as before'), (await t.server()).words === 'First words')

  await t.mode('full')
  await type('Second words')
  check(say('a save that fails says so and keeps the words'), (await t.problem.innerText()).includes('disk full') && (await field.inputValue()) === 'Second words' && (await t.server()).words === 'First words')
  await send()
  check(say('Send then sends nothing, and says so'), (await t.sent()) === 0 && (await t.server()).status === 'draft' && (await t.problem.innerText()).startsWith('Nothing was sent.'), await t.problem.innerText())

  await t.mode('gone')
  await type('Third words')
  check(say('a dropped connection is called that, over the work'), (await t.problem.innerText()).includes('No connection') && (await field.inputValue()) === 'Third words' && !(await page.getByText('Sign in to use Rooms').count()))
  const b = await t.problem.boundingBox()
  check(say('the message is in sight'), b.y >= 0 && b.y + b.height <= viewport.height && b.x >= 0 && b.x + b.width <= viewport.width, JSON.stringify(b))
  if (process.env.SHOTS) await page.screenshot({path: `${process.env.SHOTS}/offline-${name}.png`})
  await t.mode('')
  await t.problem.getByRole('button', {name: 'Retry'}).click(); await page.waitForTimeout(900)
  check(say('Retry saves what was waiting and clears the message'), (await t.server()).words === 'Third words' && !(await t.problem.count()))

  await t.mode('gone')
  await type('Fourth words')
  await t.mode('')
  await page.evaluate(() => window.dispatchEvent(new Event('online'))); await page.waitForTimeout(900)
  check(say('it also saves by itself when the connection is back'), (await t.server()).words === 'Fourth words' && !(await t.problem.count()))

  await t.mode('out')
  await type('Fifth words')
  const link = t.problem.getByRole('link', {name: 'Sign in'})
  check(say('signed out: the work stays, and Sign in opens beside it'), (await field.inputValue()) === 'Fifth words' && (await link.getAttribute('target')) === '_blank' && /\/signed-in\?to=/.test(await link.getAttribute('href')))
  if (process.env.SHOTS) await page.screenshot({path: `${process.env.SHOTS}/out-${name}.png`})
  await t.mode('')
  await send()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', {name: /^(Send|Add and send)$/}).last().click(); await page.waitForTimeout(1200)
  const got = await t.server()
  check(say('back in, Send takes the newest words along'), got.status === 'published' && got.words === 'Fifth words' && (await t.sent()) === 1, JSON.stringify([got.status, got.words, await t.sent()]))
  await page.close()
}
check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
