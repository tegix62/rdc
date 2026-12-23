/*
  New room, as quick as New page: the name, a Kind that sets the starting blocks and stages, Create room. People, their
  contract link, the scope and their link each have their home in the room, and a room with no one in it cannot send.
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
  /* from a room, the bar's back arrow opens the list */
  if (!(await S.page.locator('[data-room-list]').count())) await S.page.locator('[data-tool-bar] [data-back]').click()
  if (mobile) await S.page.locator('[data-room-list] [data-new="room"]').click(); else await S.page.locator('[data-room-list] [data-new="room"]').click()
  await S.page.waitForSelector('[data-new-room]')
}
const roomBySlug = async (S, slug) => (await S.call('/rooms')).find((r) => r.slug === slug)

const D = await boot({width: 1440, height: 900})
await openForm(D)
const form = D.page.locator('[data-new-room]')
const kinds = await form.locator('[data-kit]').evaluateAll((els) => els.map((e) => e.textContent.trim()))
check('Kind lists Pitch, Weekly and the project kit among the templates', kinds.some((k) => /^Pitch/.test(k)) && kinds.some((k) => /^Weekly/.test(k)) && kinds.some((k) => /^Brand identity/.test(k)), kinds.join(' | '))
{ const x = await form.locator('[data-kit]').evaluateAll((els) => els.map((e) => { const r = document.createRange(); r.selectNodeContents(e); const w = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return [w.left - b.left, b.right - w.right] })), f = await form.locator('input').first().boundingBox(), k = await form.locator('[data-kit]').first().boundingBox()
  check('the first kind stands on the left edge of the box above; the others keep their space', Math.abs(x[0][0]) <= 1 && Math.abs(k.x - f.x) <= 1 && x.slice(1).every(([l, r]) => l >= 11 && Math.abs(l - r) <= 1), JSON.stringify(x)) }
check('exactly one kind is chosen at a time and its description shows', (await form.locator('[data-kit][aria-pressed="true"]').count()) === 1 && (await form.locator('[data-kit-note]').innerText()).length > 10)
check('the form asks for the name and nothing else, with no dot-like character', (await form.locator('input, textarea, select').count()) === 1 && (await form.getByLabel('Company').evaluate((e) => e === document.activeElement)) && !DOTS.test(await form.innerText()))
await form.getByRole('button', {name: /^Pitch/}).click()
check('choosing Pitch selects it and says what it starts with', (await form.locator('[data-kit][aria-pressed="true"]').innerText()).startsWith('Pitch') && /mood board/i.test(await form.locator('[data-kit-note]').innerText()))
await form.getByLabel('Company').fill('Fresh Pitch Co')
check('the address shows under the name, and follows it', (await form.locator('[data-room-slug]').innerText()) === 'rumeaudesign.co/for/fresh-pitch-co')
await form.getByLabel('Company').press('Enter')
await D.page.waitForSelector('[data-composer]', {timeout: 20000})
const room = await roomBySlug(D, 'fresh-pitch-co')
const full = async (id) => D.call(`/rooms/${id}`)
check('Enter makes it, from the Pitch kit: its blocks and its stages', JSON.parse(room.order_json).map((b) => b.type).join() === 'cover,words,board,next' && (await full(room.id)).phases.map((p) => p.name).join() === 'Pitch,Decision', room.order_json)
check('and you are in it, with no one invited', (await D.page.locator('[data-room-name]').innerText()) === 'Fresh Pitch Co' && (await full(room.id)).people.length === 0)

// a room with no one in it cannot send: Send asks who it is for, and Cancel sends nothing
const sentCount = async (id) => (await D.call(`/rooms/${id}/updates`)).filter((u) => u.status === 'published').length
const who = D.page.getByRole('dialog', {name: 'Who is this for?'})
await D.page.getByRole('button', {name: 'Send to client'}).click()
await who.waitFor()
await who.getByRole('button', {name: /Cancel|Close/}).first().click()
await who.waitFor({state: 'detached'})
check('Send with no one asks who it is for, and Cancel sends nothing', (await sentCount(room.id)) === 0 && (await full(room.id)).people.length === 0)
// opening it as the client makes the tool's own preview person, who is nobody to send to
const [tab] = await Promise.all([D.page.context().waitForEvent('page', {timeout: 15000}).catch(() => null), D.page.locator('[data-open-client]').click()])
if (tab) await tab.close()
await D.page.getByRole('button', {name: 'Send to client'}).click()
check('and still asks after Open as client', await who.waitFor().then(() => true, () => false) && (await sentCount(room.id)) === 0)
await who.getByRole('button', {name: /Cancel|Close/}).first().click()
await D.page.locator('[data-copy-link]').click()
check('Copy link with no one asks who it is for too', await who.waitFor().then(() => true, () => false))
await who.getByRole('button', {name: /Cancel|Close/}).first().click()

// everything else has its home under Manage
await D.page.locator('[data-manage]').click()
const drawer = D.page.locator('[data-drawer]')
await drawer.getByRole('button', {name: /^People/}).click()
await drawer.getByLabel('Name', {exact: true}).fill('Maya Ortiz')
await drawer.getByLabel('Email', {exact: true}).fill('maya@freshpitch.example')
await drawer.getByRole('button', {name: 'Add person'}).click()
const contract = drawer.getByLabel('Contract link for Maya Ortiz')
await contract.fill('sign.example.com/x')
await contract.blur()
await D.page.waitForTimeout(900)
check('People takes their name and email, and refuses a contract link without https', (await full(room.id)).people.some((p) => p.email === 'maya@freshpitch.example' && !p.contract_url))
await contract.fill('https://sign.example.com/fresh')
await contract.blur()
await D.page.waitForTimeout(900)
check('and the contract link is kept on them', (await full(room.id)).people.find((p) => p.name === 'Maya Ortiz')?.contract_url === 'https://sign.example.com/fresh')
await drawer.getByRole('button', {name: 'Room settings'}).click()
await drawer.getByRole('button', {name: 'Paste scope from contract'}).click()
const dlg = D.page.locator('[role="dialog"][aria-label="Paste scope from contract"]')
await dlg.locator('textarea').first().fill('Design Deliverables\n- A logo mark\n- Three label designs\nRevisions\n- Two rounds of revisions on the final')
await dlg.getByRole('button', {name: 'Read it'}).click()
await dlg.getByRole('button', {name: 'Use this'}).click()
await dlg.waitFor({state: 'detached'})
await D.page.waitForTimeout(800)
check('the scope goes in under Room settings', /logo mark/.test((await full(room.id)).room.scope_deliverables ?? ''))

// a taken address is refused with a plain message, and then the address can be changed
await openForm(D)
await form.getByLabel('Company').fill('Halfmoon Coffee')
await form.getByRole('button', {name: 'Create room', exact: true}).click()
const problem = form.locator('[data-new-room-error]')
await problem.waitFor()
check('a taken address is refused in plain words, the form stays', /already taken/i.test(await problem.innerText()) && !/UNIQUE|constraint/i.test(await D.page.locator('body').innerText()) && (await D.page.locator('[data-composer]').count()) === 0)
await form.getByLabel('Address').fill('halfmoon-two')
await form.getByRole('button', {name: 'Create room', exact: true}).click()
await D.page.waitForSelector('[data-composer]', {timeout: 20000})
check('with the address changed it is made, under its own name', (await roomBySlug(D, 'halfmoon-two'))?.company === 'Halfmoon Coffee')
await openForm(D)
await form.getByLabel('Company').fill('Acme & Co -')
check('an address never ends in a hyphen', (await form.locator('[data-room-slug]').innerText()).endsWith('/for/acme-co'))
await form.locator('[data-room-slug]').click()
check('pressing the address opens it to be changed', (await form.getByLabel('Address').inputValue()) === 'acme-co')
await openForm(D).catch(() => {})
await form.getByLabel('Company').fill('\u6771\u4eac')
check('a name no address comes from asks for one, and cannot be made without it', (await form.getByLabel('Address').count()) === 1 && (await form.getByRole('button', {name: 'Create room', exact: true}).isDisabled()))
await D.page.close()

// the phone
const P = await boot({width: 390, height: 844}, true)
await openForm(P, true)
const pf = P.page.locator('[data-new-room]')
const kindAt = () => pf.locator('[data-kit]').first().evaluate((e) => Math.round(e.getBoundingClientRect().top)), kindWas = await kindAt()
await pf.getByLabel('Company').fill('Phone Pitch Co')
check('phone: nothing moves while the name is typed', (await kindAt()) === kindWas, `${kindWas} to ${await kindAt()}`)
check('phone: no sideways scroll, every button and field at least 44px high', (await P.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && await pf.locator('button, input').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44)))
await pf.getByRole('button', {name: /^Pitch/}).click()
await pf.getByRole('button', {name: 'Create room', exact: true}).click()
await P.page.waitForSelector('[data-composer]', {timeout: 20000})
const pr = await roomBySlug(P, 'phone-pitch-co')
check('phone: the room is made from the Pitch kit', !!pr && JSON.parse(pr.order_json).length === 4)
await P.page.getByRole('button', {name: 'Send to client'}).click()
const pwho = P.page.getByRole('dialog', {name: 'Who is this for?'})
check('phone: Send with no one asks who it is for', await pwho.waitFor().then(() => true, () => false) && (await P.call(`/rooms/${pr.id}/updates`)).every((u) => u.status === 'draft'))
await pwho.getByRole('button', {name: /Cancel|Close/}).first().click()
await P.page.locator('[data-pane-tabs] button:has-text("Layout")').click()
await P.page.getByRole('button', {name: 'Send to client'}).click()
check('phone: Send asks the same from Layout', await pwho.waitFor({timeout: 5000}).then(() => true, () => false))
await pwho.getByRole('button', {name: /Cancel|Close/}).first().click()
await P.page.locator('[data-pane-tabs] button:has-text("Content")').click()
await P.page.locator('[data-manage]').click()
await P.page.locator('[data-manage-row="people"]').click()
await P.page.locator('input[aria-label="Name"]').fill('Lee')
await P.page.locator('input[aria-label="Email"]').fill('lee@phonepitch.example')
await P.page.getByRole('button', {name: 'Add person'}).click()
await P.page.waitForTimeout(1000)
check('phone: their email goes in under Manage, People', (await P.call(`/rooms/${pr.id}`)).people.some((p) => p.email === 'lee@phonepitch.example'))

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
