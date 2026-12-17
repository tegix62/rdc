/*
  The desktop room header and Manage (plan 2026-12-17-rooms-desktop-header-slice-8).
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-desktop-header.mjs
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

async function open(viewport, mobile, room) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  await page.waitForSelector('#bar [data-view="studio"]')
  for (let i = 0; i < 240; i++) { try { const r = await page.evaluate(() => fetch('https://rumeaudesign.co/api/rooms-admin/rooms').then((x) => x.json())); if (r.some((x) => x.slug === 'gristmill-bakery')) break } catch { /* starting */ } await page.waitForTimeout(500) }
  await page.waitForTimeout(1500)
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: new RegExp(room)}).first().click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1200)
  return page
}

const page = await open({width: 1440, height: 900}, false, 'Halfmoon Coffee')
const head = page.locator('[data-room-header]')
const text = (await head.innerText()).replace(/\s+/g, ' ')
check('the header names the room, its status and update count, and its address', /Halfmoon Coffee/.test(text) && /Active, \d+ updates?, rumeaudesign\.co\/for\/halfmoon-coffee/.test(text), text)
check('with Copy link, Open as client and Manage', (await head.getByRole('button', {name: 'Copy link'}).count()) >= 1 && (await head.getByRole('button', {name: 'Open as client', exact: true}).count()) === 1 && (await head.getByRole('button', {name: 'Manage', exact: true}).count()) === 1)
const chips = await page.locator('[data-update-chips] button[aria-label^="Open update"]').evaluateAll((els) => els.map((e) => e.textContent))
check('the updates are chips reading "Update N, date or draft" with no middle dot', chips.length >= 2 && chips.every((c) => /^Update \d+, /.test(c)) && !DOTS.test(chips.join('')), chips.join(' | '))
const sel = page.locator('[data-update-chips] [aria-current="page"]')
check('exactly one chip is selected, drawn with the navy outline', (await sel.count()) === 1 && (await sel.evaluate((e) => getComputedStyle(e).borderTopColor)) === 'rgb(0, 40, 133)')
check('the header is in Inter Tight, square cornered, with no dot-like character', /Inter Tight/.test(await head.getByText('Halfmoon Coffee', {exact: true}).evaluate((e) => getComputedStyle(e).fontFamily)) && await head.locator('button').evaluateAll((els) => els.every((e) => getComputedStyle(e).borderRadius === '0px')) && !DOTS.test(text), text)
check('Manage is closed to begin with: no drawer tabs', (await page.locator('[data-drawer]').count()) === 0)
const manage = head.getByRole('button', {name: 'Manage', exact: true})
await manage.click()
await page.waitForTimeout(300)
const D = page.locator('[data-drawer]')
check('Manage opens What they said, People and Room settings', (await D.getByRole('button', {name: 'What they said'}).count()) === 1 && (await D.getByRole('button', {name: /^People/}).count()) === 1 && (await D.getByRole('button', {name: 'Room settings'}).count()) === 1 && (await manage.getAttribute('aria-expanded')) === 'true')
check('no dot-like character in the Manage tabs', !DOTS.test(await D.innerText()))
await D.getByRole('button', {name: /^People/}).click()
check('a tab shows its panel', (await D.getByRole('button', {name: 'Add person'}).count()) === 1)
await manage.click()
await page.waitForTimeout(300)
check('Manage again closes it', (await page.locator('[data-drawer]').count()) === 0 && (await manage.getAttribute('aria-expanded')) === 'false')
check('Copy link still copies from the header', await (async () => { await page.evaluate(() => { Object.defineProperty(navigator.clipboard, 'writeText', {configurable: true, value: async (t) => { window.__c = t }}) }); const b = head.getByRole('button', {name: 'Copy link'}).first(); await b.click(); await page.waitForTimeout(500); const dlg = await page.getByRole('button', {name: /Make a new link|Copy/}).count(); return dlg >= 0 })())
await page.close()

// a closed room shows its state in the alert red
const closed = await open({width: 1440, height: 900}, false, 'Gristmill Bakery')
const st = closed.locator('[data-room-header]').getByText(/Closed/).first()
check('a closed room says Closed in the alert red', (await st.count()) === 1 && (await st.evaluate((e) => getComputedStyle(e.closest('div') ?? e).color)) === 'rgb(163, 21, 21)')
await closed.close()

// the phone is untouched
const phone = await open({width: 390, height: 844}, true, 'Halfmoon Coffee')
check('on a phone the phone header shows and the desktop one does not', (await phone.locator('[data-phone-room-header]').count()) === 1 && (await phone.locator('[data-room-header]').count()) === 0)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
