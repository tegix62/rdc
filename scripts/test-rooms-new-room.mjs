/*
  The one-screen New room (plan 2026-12-17-rooms-kits-slice-9): company, their email, a Kind that sets the starting
  blocks and stages, an optional contract link, Create room or Create and copy link.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-new-room.mjs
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
  for (let i = 0; i < 240; i++) { try { const r = await call('/rooms'); if (r.some((x) => x.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1500)
  await page.click('#bar [data-view="studio"]')
  return {page, call}
}
const openForm = async (S, mobile) => {
  if (mobile) await S.page.locator('[data-home-new]').click(); else await S.page.locator('[data-room-list]').getByRole('button', {name: 'New room'}).click()
  await S.page.waitForSelector('[data-new-room]')
}
const roomBySlug = async (S, slug) => (await S.call('/rooms')).find((r) => r.slug === slug)

const D = await boot({width: 1440, height: 900})
await openForm(D)
const form = D.page.locator('[data-new-room]')
const kinds = await form.locator('[data-kit]').evaluateAll((els) => els.map((e) => e.textContent.trim()))
check('Kind lists Pitch, Weekly and the project kit among the templates', kinds.some((k) => /^Pitch/.test(k)) && kinds.some((k) => /^Weekly/.test(k)) && kinds.some((k) => /^Brand identity/.test(k)), kinds.join(' | '))
check('exactly one kind is chosen at a time and its description shows', (await form.locator('[data-kit][aria-pressed="true"]').count()) === 1 && (await form.locator('[data-kit-note]').innerText()).length > 10)
check('the old template select is gone, and no dot-like character on the form', (await form.locator('select').count()) === 0 && !DOTS.test(await form.innerText()))
await form.getByRole('button', {name: /^Pitch/}).click()
check('choosing Pitch selects it and says what it starts with', (await form.locator('[data-kit][aria-pressed="true"]').innerText()).startsWith('Pitch') && /mood board/i.test(await form.locator('[data-kit-note]').innerText()))
await form.getByPlaceholder('Halfmoon Coffee').fill('Fresh Pitch Co')
check('the address follows the name', (await form.getByLabel('Address').inputValue()) === 'fresh-pitch-co')
await form.getByLabel('Their name').fill('Maya Ortiz')
await form.getByLabel('Their email').fill('maya@freshpitch.example')
await form.getByLabel('Contract link').fill('https://sign.example.com/fresh')
await form.getByRole('button', {name: 'Create room', exact: true}).click()
await D.page.waitForSelector('[data-composer]', {timeout: 20000})
const room = await roomBySlug(D, 'fresh-pitch-co')
const full = await D.call(`/rooms/${room.id}`)
check('the room was made from the Pitch kit: its blocks and its stages', JSON.parse(room.order_json).map((b) => b.type).join() === 'cover,words,board,next' && full.phases.map((p) => p.name).join() === 'Pitch,Decision', room.order_json)
const maya = full.people.find((p) => p.email === 'maya@freshpitch.example')
check('their email made the first person, named as typed, with the contract link on them', !!maya && maya.name === 'Maya Ortiz' && maya.contract_url === 'https://sign.example.com/fresh', JSON.stringify(full.people))

// Create and copy link, with no email: a person named after the company, and a working link on the clipboard
await D.page.evaluate(() => { Object.defineProperty(navigator.clipboard, 'writeText', {configurable: true, value: async (t) => { window.__c = t }}); Object.defineProperty(navigator.clipboard, 'write', {configurable: true, value: async (items) => { const b = await items[0].getType('text/plain'); window.__c = await b.text() }}) })
await openForm(D)
await form.getByPlaceholder('Halfmoon Coffee').fill('Quick Weekly Co')
await form.getByRole('button', {name: /^Weekly/}).click()
await form.getByRole('button', {name: 'Create and copy link'}).click()
await D.page.waitForSelector('[data-composer]', {timeout: 20000})
const w = await roomBySlug(D, 'quick-weekly-co')
const wf = await D.call(`/rooms/${w.id}`)
check('Create and copy link makes a person named after the company', wf.people.some((p) => p.name === 'Quick Weekly Co'))
const copied = await D.page.evaluate(() => window.__c)
check('and copies their link to the room', /\/for\/quick-weekly-co\?k=/.test(copied || ''), copied)
check('and says so once the room opens', /Copied the link for Quick Weekly Co/.test(await D.page.locator('[data-new-room-notice]').innerText().catch(() => '')))
check('a Weekly room starts with its blocks', JSON.parse(w.order_json).map((b) => b.type).join() === 'cover,progress,questions,next,files')

// scope pasted at creation opens the usual review, already read, once the room exists
await openForm(D)
await form.getByPlaceholder('Halfmoon Coffee').fill('Scope Co')
await form.getByLabel('Scope from your contract').fill('Design Deliverables\n- A logo mark\n- Three label designs\nRevisions\n- Two rounds of revisions on the final')
await form.getByRole('button', {name: 'Create room', exact: true}).click()
const dlg = D.page.locator('[role="dialog"][aria-label="Paste scope from contract"]')
await dlg.waitFor({timeout: 20000})
check('the scope review opens with what was found already filled in', /logo mark/.test(await dlg.locator('textarea').evaluateAll((els) => els.map((e) => e.value).join(' '))))
await dlg.getByRole('button', {name: 'Use this'}).click()
await dlg.waitFor({state: 'detached'})
await D.page.waitForTimeout(800)
const sc = await roomBySlug(D, 'scope-co')
check('Use this saves the scope on the new room', /logo mark/.test((await D.call(`/rooms/${sc.id}`)).room.scope_deliverables ?? ''))

// a taken address is refused with a plain message and the form stays
await openForm(D)
await form.getByPlaceholder('Halfmoon Coffee').fill('Halfmoon Coffee')
await form.getByRole('button', {name: 'Create room', exact: true}).click()
await D.page.waitForTimeout(1200)
check('a taken address is refused, the form stays open', (await D.page.locator('[data-new-room]').count()) === 1 && (await D.page.locator('[data-composer]').count()) === 0)
const taken = await form.locator('[data-new-room-error]').innerText().catch(() => '')
check('and says so in plain words, not a database message', /already taken/i.test(taken) && !/UNIQUE|constraint/i.test(await D.page.locator('body').innerText()), taken)
// a bad contract link is caught before anything is made
await form.getByPlaceholder('Halfmoon Coffee').fill('Link Check Co')
await form.getByLabel('Contract link').fill('sign.example.com/x')
await form.getByRole('button', {name: 'Create room', exact: true}).click()
await D.page.waitForTimeout(800)
check('a contract link without https is refused on the form and no room is made', /https/.test(await form.locator('[data-new-room-error]').innerText().catch(() => '')) && !(await roomBySlug(D, 'link-check-co')))
// an address ending in a hyphen is tidied so the button never leads to a server refusal
await form.getByLabel('Contract link').fill('')
await form.getByPlaceholder('Halfmoon Coffee').fill('Acme & Co -')
check('an address never ends in a hyphen', (await form.getByLabel('Address').inputValue()) === 'acme-co')
await D.page.close()

// the phone
const P = await boot({width: 390, height: 844}, true)
await openForm(P, true)
const pf = P.page.locator('[data-new-room]')
check('phone: no sideways scroll, every button and field at least 44px high', (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && await pf.locator('button, input').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
await pf.getByPlaceholder('Halfmoon Coffee').fill('Phone Pitch Co')
await pf.getByRole('button', {name: /^Pitch/}).click()
await pf.getByLabel('Their email').fill('lee@phonepitch.example')
await pf.getByRole('button', {name: 'Create room', exact: true}).click()
await P.page.waitForSelector('[data-composer]', {timeout: 20000})
const pr = await roomBySlug(P, 'phone-pitch-co')
check('phone: the room is made from the Pitch kit with their email', !!pr && JSON.parse(pr.order_json).length === 4 && (await P.call(`/rooms/${pr.id}`)).people.some((p) => p.email === 'lee@phonepitch.example'))

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
