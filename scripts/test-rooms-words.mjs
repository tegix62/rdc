/*
  The Words panel (blocks spec §3, mockup C), on the clickable demo: the room's
  running order that every new update starts from, setups, phases, and the
  chrome words (the Menu button and the rest) that the client's page shows.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-words.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {DEMO, roomsCall, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1500, height: 1000}})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(DEMO)
const call = roomsCall(page)
let rooms = await seededRooms(page, call)
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')

const drawer = async (name) => { if (!(await page.locator('[data-drawer]').count())) await page.locator('[data-room-header]').getByRole('button', {name: 'Manage', exact: true}).click(); const D = page.locator('[data-drawer]'); if (!(await D.getByRole('button', {name: new RegExp('^' + name)}).count())) await D.getByRole('button', {name: /^Room settings/}).click(); const b = page.locator('[data-drawer]').getByRole('button', {name: new RegExp('^' + name)}); await b.waitFor(); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click() }
// a drawer panel reads afresh each time it opens: close it first if it is open
const showWords = async () => {
  if (!(await page.locator('[data-drawer]').count())) await page.locator('[data-room-header]').getByRole('button', {name: 'Manage', exact: true}).click()
  if (!(await page.locator('[data-drawer]').getByRole('button', {name: /^Words and look/}).count())) await page.locator('[data-drawer]').getByRole('button', {name: /^Room settings/}).click()
  const b = page.locator('[data-drawer]').getByRole('button', {name: /^Words and look/})
  if ((await b.getAttribute('aria-expanded')) === 'true') await b.click()
  await b.click()
  await page.locator('[data-words]').waitFor()
}
/** Rearrange's "Start over from…" with a setup, confirmed */
const startOver = async (label) => {
  if (!(await page.locator('[data-setups]').evaluate((e) => e.open))) await page.locator('[data-setups] summary').click()
  await page.getByLabel('Start from').selectOption({label})
  await page.waitForTimeout(600)
}
await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await showWords()
const panel = page.locator('[data-words]')
const order = panel.locator('[data-room-order] [data-block]')
check('the room’s running order is listed', (await order.count()) === 14, String(await order.count()))

// reorder the room's order: Next before the sketches
await panel.locator('[data-room-order] [data-block][data-type="next"] [data-drag]').dragTo(panel.locator('[data-room-order] [data-block][data-type="set"]'))
await page.waitForTimeout(600)
const roomOrder = JSON.parse((await call(`/rooms/${hm.id}`)).room.order_json).map((b) => b.type)
check('the room’s order is saved', roomOrder.indexOf('next') < roomOrder.indexOf('set'), roomOrder.join(','))

// a new update starts in that order
// the update's whole order, as saved (the screen lists only blocks with something to show)
const typesIn = async () => { await page.waitForTimeout(400); const ups = await call(`/rooms/${hm.id}/updates`); const u = ups.reduce((a, b) => (a.number > b.number ? a : b)); return JSON.parse(u.blocks_json).map((b) => b.type) }
await page.getByRole('button', {name: 'New update', exact: true}).click()
await page.waitForTimeout(800)
await page.waitForSelector('[data-composer]')
const first = await typesIn()
check('a new update starts in the room’s order', first.indexOf('next') < first.indexOf('set'), first.join(','))

// a setup saved from an update, and a second update started from it
await page.locator('[data-composer] [data-block][data-type="progress"] [data-open]').click()
await page.locator('[data-composer] [data-block][data-type="progress"]').getByRole('button', {name: 'Remove'}).click()
await page.waitForTimeout(400)
if (!(await page.locator('[data-setups]').evaluate((e) => e.open))) await page.locator('[data-setups] summary').click()
await page.getByRole('button', {name: 'Save as setup'}).click()
await page.locator('form').getByRole('textbox').fill('No progress')
await page.getByRole('button', {name: 'OK', exact: true}).click()
await page.waitForTimeout(500)
await showWords()
check('the setup is listed in the panel', (await page.locator('[data-words] [data-setup]').filter({hasText: 'No progress'}).count()) === 1)
await page.getByRole('button', {name: 'New update', exact: true}).click()
await page.waitForTimeout(800)
await startOver('No progress')
const second = await typesIn()
check('a second update can start over from the setup', !second.includes('progress') && second.includes('set'), second.join(','))

// a new setup, edited in place
await showWords()
await page.getByRole('button', {name: 'New setup'}).click()
await page.locator('form').getByRole('textbox').fill('Plain')
await page.getByRole('button', {name: 'OK', exact: true}).click()
await page.waitForTimeout(500)
check('New setup keeps the room’s order under its name', (await call('/templates/Brand%20identity/setups')).some((s) => s.name === 'Plain' && s.blocks.length === 14))

// stages (in Room details): add one, remove it; a used one gives its reason
await drawer('Room details')
await page.getByRole('button', {name: 'Add stage', exact: true}).click()
await page.locator('form').getByRole('textbox').fill('Extra phase')
await page.getByRole('button', {name: 'OK', exact: true}).click()
await page.waitForTimeout(500)
const phaseRow = (n) => page.locator('[data-drawer] [data-stage]').filter({hasText: n})
check('a phase is added', (await phaseRow('Extra phase').count()) === 1)
await phaseRow('Extra phase').getByRole('button', {name: 'Remove'}).click()
await page.getByRole('dialog').getByRole('button', {name: 'Remove', exact: true}).first().click()
await page.waitForTimeout(500)
check('an unused phase is removed', (await phaseRow('Extra phase').count()) === 0)
await phaseRow('Rough sketches').getByRole('button', {name: 'Remove'}).click()
await page.getByRole('dialog').getByRole('button', {name: 'Remove', exact: true}).first().click()
await page.waitForTimeout(500)
check('a phase in use says why it stays', await page.getByText(/cannot be removed/i).first().isVisible())
await page.getByRole('button', {name: 'Dismiss'}).click()

// a chrome word reaches the client's page
await showWords()
const menu = page.locator('[data-words] [data-wording="menu"]')
await menu.getByLabel('Menu', {exact: true}).fill('Index')
await menu.getByLabel('Menu', {exact: true}).blur()
await page.waitForTimeout(600)
check('the chrome word is saved on the room', JSON.parse((await call(`/rooms/${hm.id}`)).room.labels_json || '{}').menu === 'Index')
// the look: the grid and the way sets sit are the composer's picture buttons, Browse among them
await showWords()
const lookGrid = panel.getByRole('radiogroup', {name: 'Grid', exact: true}), lookSets = panel.getByRole('radiogroup', {name: 'Sets', exact: true})
check('Grid and Sets are picture buttons, not dropdowns', (await lookGrid.getByRole('radio').count()) === 4 && (await lookSets.getByRole('radio').count()) === 8 && (await panel.locator('select[aria-label="Grid"], select[aria-label="Inside a set"]').count()) === 0)
check('Type and pictures on their own page stay as they are', (await panel.locator('select[aria-label="Type"], select[aria-label="Pictures on their own page"]').count()) === 2)
const roomDeck = async () => JSON.parse((await call(`/rooms/${hm.id}`)).room.deck_json || '{}')
await lookGrid.getByRole('radio', {name: 'Gerstner'}).click()
await page.waitForTimeout(600)
await lookSets.getByRole('radio', {name: 'Sets: browse'}).click()
await page.waitForTimeout(600)
const deck = await roomDeck()
check('the pictures save the room’s grid and Browse', deck.lattice === 'gerstner' && deck.inside === 'browse' && (await lookSets.getByRole('radio', {name: 'Sets: browse'}).getAttribute('aria-checked')) === 'true', JSON.stringify(deck))
await page.setViewportSize({width: 390, height: 844}) // the Menu button is the phone's
await page.click('#bar [data-view="client"]')
await page.click('#bar [data-room="halfmoon-coffee"]')
await page.waitForSelector('#room .fr, #room .ph', {timeout: 20000})
check('and the client page shows it', (await page.locator('#room [data-menu]').first().innerText()).trim() === 'Index')

check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
