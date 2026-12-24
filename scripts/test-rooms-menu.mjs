/*
  The client's Menu, on a computer as on a phone: contract, Pay and What's included are in it, "Review and sign" stands in the top line
  while the contract is unsigned, and a message to Chris can be written from it.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-menu.mjs [folder for pictures]
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const shots = process.argv[2]
const browser = await chromium.launch()
const A = 'https://rumeaudesign.co/api/rooms-admin'
const errors = []
await Promise.all([['computer', 1440, 900], ['laptop', 1280, 720], ['phone', 390, 844]].map(async ([size, width, height]) => {
  const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: shots ? 2 : 1})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = async (name) => { if (shots) await page.screenshot({path: path.join(shots, `${size}-${name}.png`), style: '#demo-toast, #bar {visibility: hidden}'}) }
  await page.goto('file://' + path.join(root, 'dist-demo/rooms-demo.html'))
  // the demo answers the admin API only once it has swapped in its fetch, and is ready when its last room is closed
  await page.waitForFunction(() => !String(window.fetch).includes('[native code]'), null, {polling: 250, timeout: 120000})
  await page.evaluate(async (a) => { for (let i = 0; i < 240; i++) { const rooms = await (await fetch(a + '/rooms')).json().catch(() => []); if (rooms.some?.((r) => r.slug === 'gristmill-bakery' && r.status === 'closed')) return; await new Promise((ok) => setTimeout(ok, 500)) } }, A)
  // a pay link and an unsigned contract for Jordan
  const id = await page.evaluate(async (a) => {
    const call = async (p, method = 'GET', json) => (await fetch(a + p, {method, ...(json ? {body: JSON.stringify(json), headers: {'Content-Type': 'application/json'}} : {})})).json()
    const id = (await call('/rooms')).find((r) => r.slug === 'halfmoon-coffee').id
    await call(`/rooms/${id}`, 'PATCH', {pay_url: 'https://pay.example.com/x'})
    const sam = (await call(`/rooms/${id}`)).people.find((p) => p.name === 'Jordan')
    await call(`/people/${sam.id}`, 'PATCH', {contractUrl: 'https://sign.example.com/a'})
    return id
  }, A)
  await page.click('#bar [data-view="client"]')
  await page.click('#bar [data-room="halfmoon-coffee"]')
  await page.waitForSelector('#room [data-menu]')
  await page.waitForTimeout(800)

  const line = page.locator(width > 700 ? '#room .fr .strip' : '#room .pbar').first()
  check(`${size}: Review and sign stands in the top line`, (await line.locator('a[href="https://sign.example.com/a"]').innerText()) === 'Review and sign')
  await page.evaluate(() => document.querySelector('#room .fr, #room .ph').scrollIntoView())
  await shot('1-top-line')
  await page.locator('#room [data-menu]').first().click()
  const menu = page.locator('.room-menu')
  await menu.waitFor()
  const said = (await menu.innerText()).replace(/\s+/g, ' ')
  check(`${size}: the Menu has the contract, Pay and What's included`, /Review and sign/.test(said) && /Pay/.test(said) && /What’s included/.test(said), said.slice(0, 300))
  check(`${size}: nothing in it runs off the side`, await menu.evaluate((m) => m.scrollWidth <= m.clientWidth))
  check(`${size}: its words stay a reading size`, await menu.evaluate((m) => { const s = parseFloat(getComputedStyle(m.querySelector('.rp')).fontSize); return s >= 13 && s <= 20 }), await menu.evaluate((m) => getComputedStyle(m.querySelector('.rp')).fontSize))
  check(`${size}: the question is in the Menu`, /1 question for you/.test(said))
  const box = menu.locator('textarea')
  if (width < 700) check(`${size}: what to do comes before the timeline`, (await box.boundingBox()).y < (await menu.locator('.tl').boundingBox()).y)
  await box.fill('How long would the holiday version take?')
  await shot('2-menu')
  await menu.locator('[data-close]').click()
  await page.locator('#room [data-menu]').first().click()
  check(`${size}: closing the Menu keeps a half-written message`, (await box.inputValue()) === 'How long would the holiday version take?')
  await menu.locator('[data-form="message"] button').click()
  await menu.getByText('Sent to Chris').waitFor()
  await page.waitForTimeout(200)
  const sentAt = await menu.getByText('Sent to Chris').boundingBox()
  check(`${size}: Sent to Chris is in sight`, sentAt.y >= 0 && sentAt.y + sentAt.height <= height, JSON.stringify(sentAt))
  check(`${size}: then the box is empty for another`, (await box.inputValue()) === '')
  await shot('3-message-sent')
  const notes = await page.evaluate(async ([a, id]) => (await (await fetch(`${a}/rooms/${id}`)).json()).notes, [A, id])
  check(`${size}: Chris has the message in What they said`, notes.some((n) => n.source === 'page' && n.body === 'How long would the holiday version take?'))
  await menu.locator('[data-close]').click()

  // a closed room has no message box, and Refer someone says which box is which
  await page.click('#bar [data-room="gristmill-bakery"]')
  await page.waitForTimeout(800)
  const refer = page.locator('#room [data-open="referral"]').first()
  if (await refer.count()) {
    await refer.click()
    const f = page.locator('#room [data-form="referral"]').first()
    const names = await f.locator('input').evaluateAll((all) => all.map((i) => [i.placeholder, i.getAttribute('aria-label')].join('/')))
    check(`${size}: Refer someone says which box is which`, JSON.stringify(names) === JSON.stringify(['Their name/Their name', 'Their phone or email/Their phone or email']), JSON.stringify(names))
    await f.scrollIntoViewIfNeeded(); await shot('4-refer')
  } else check(`${size}: the closed room has Refer someone`, false)
  await page.locator('#room [data-menu]').first().click()
  check(`${size}: a closed room has no message box`, (await menu.locator('textarea').count()) === 0)
  await page.close()
}))
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
