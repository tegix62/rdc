/*
  The room on a phone (spec 2026-12-16 rooms UX; plan 2026-12-17-rooms-phone-room-header-slice-3): a clean header
  (name, Copy link, Open as client, one row of update chips, Manage) and a Manage menu (What they said, People, Room
  settings, Close room, Turn off). Desktop keeps its header and drawer.

  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-phone-room.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {openDemo} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A]|\.\.\./

async function boot(viewport, mobile) {
  const {page, call, rooms} = await openDemo(browser, errors, {viewport, mobile, timeout: 8000})
  return {page, call, rooms}
}
async function openRoom({page}, name = /Halfmoon Coffee/) {
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name}).first().click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1500)
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

const S = await boot({width: 390, height: 844}, true)
const {page, call, rooms} = S
const hm = rooms.find((r) => r.slug === 'halfmoon-coffee')
await openRoom(S)

// ---- Task 1: the header
const head = page.locator('[data-phone-room-header]')
const ups = await call(`/rooms/${hm.id}/updates`)
check('the phone room has its own header', (await head.count()) === 1)
check('it names the room and gives its status and update count', (await head.innerText()).includes('Halfmoon Coffee') && new RegExp(`Active, ${ups.length} updates`).test(await page.locator('[data-room-status]').innerText()), (await head.innerText()).replace(/\s+/g, ' ').slice(0, 120))
check('with Copy link, Open as client and Manage', (await head.getByRole('button', {name: 'Copy link'}).count()) === 1 && (await head.getByRole('button', {name: 'Open as client'}).count()) === 1 && (await head.getByRole('button', {name: 'Manage'}).count()) === 1)
const chips = page.locator('[data-update-chips]')
const box = await chips.evaluate((e) => ({h: e.getBoundingClientRect().height, scrolls: e.scrollWidth >= e.clientWidth}))
check('the updates are one row of chips, not a wrapped strip', box.h < 60 && box.scrolls, JSON.stringify(box))
check('one chip per update, and New update', (await chips.locator('button[aria-label^="Open update"]').count()) === ups.length && (await chips.getByRole('button', {name: 'New update'}).count()) === 1)
await chips.locator('button[aria-label="Open update 1"]').click()
await page.waitForTimeout(1200)
check('tapping a chip opens that update', (await page.locator('[data-composer]').innerText()).includes('Update 1'))
check('the old tab strip is gone on a phone', (await page.locator('[data-drawer]').count()) === 0)
check('no sideways scroll and no dot-like character in the header', (await overflow(page)) <= 0 && !DOTS.test(await head.innerText()), await head.innerText())
const [popup] = await Promise.all([page.waitForEvent('popup', {timeout: 6000}).catch(() => null), head.getByRole('button', {name: 'Open as client'}).click()])
check('Open as client opens the room as the client sees it', !!popup)
if (popup) await popup.close()

/* the same place as in Pages (test-pages-tool.mjs) */
await page.locator('[data-tool-bar] [data-undo]').waitFor()
check('Undo stands where Pages has it', Math.round((await page.locator('[data-tool-bar] [data-undo]').boundingBox()).x) === 130, String((await page.locator('[data-tool-bar] [data-undo]').boundingBox()).x))
check('a long name is cut with no dots', await page.locator('[data-room-name] span').evaluate((e) => getComputedStyle(e).textOverflow !== 'ellipsis' && getComputedStyle(e).webkitLineClamp === 'none'))

// ---- Task 2: Manage
const full = async () => call(`/rooms/${hm.id}`)
const noteCount = async () => (await full()).notes.filter((n) => !n.is_question && !n.supersededBy).length
const peopleCount = async () => (await full()).people.filter((p) => !p.revoked).length
const manage = page.locator('[data-phone-manage]')
const openManage = async () => { await head.getByRole('button', {name: 'Manage'}).click(); await page.waitForTimeout(700) }
await chips.locator('button[aria-label="Open update 2"]').click()
await page.waitForTimeout(1200)
await openManage()
check('Manage opens a screen with What they said, People and Room settings', (await manage.count()) === 1 && (await manage.getByRole('button', {name: /What they said/}).count()) === 1 && (await manage.getByRole('button', {name: /^People/}).count()) === 1 && (await manage.getByRole('button', {name: /Room settings/}).count()) === 1)
check('the rows say how much is behind them', new RegExp(`${await noteCount()} notes?`).test(await manage.innerText()) && new RegExp(`${await peopleCount()} (people|person)`).test(await manage.innerText()), (await manage.innerText()).replace(/\s+/g, ' '))
check('Close room and Turn off are in Manage (an open room)', (await manage.getByRole('button', {name: 'Close room'}).count()) === 1 && (await manage.getByRole('button', {name: 'Turn off'}).count()) === 1)
check('while Manage is open the room and its composer are not on the page', (await page.locator('[data-composer]').count()) === 0)
check('no sideways scroll and no dot-like character in Manage', (await overflow(page)) <= 0 && !DOTS.test(await manage.innerText()), await manage.innerText())

const before = await noteCount()
await manage.getByRole('button', {name: /What they said/}).click()
await page.waitForTimeout(700)
check('What they said shows the note box, with a back link to Manage', (await page.locator('textarea[aria-label="What they said"]').count()) === 1 && (await page.getByRole('button', {name: /Manage/}).count()) >= 1)
await page.locator('textarea[aria-label="What they said"]').fill('Casey said the half-moon should stay.')
await page.getByRole('button', {name: 'Save', exact: true}).click()
await page.waitForTimeout(1200)
check('saving a note adds it', (await noteCount()) === before + 1, `${before} -> ${await noteCount()}`)
await page.locator('[data-phone-sheet] [data-sheet-back]').click()
await page.waitForTimeout(600)
check('back from the note returns to Manage with the count up by one', (await manage.count()) === 1 && new RegExp(`${before + 1} notes?`).test(await manage.innerText()))

const pBefore = await peopleCount()
await manage.getByRole('button', {name: /^People/}).click()
await page.waitForTimeout(700)
const peopleNames = (await full()).people.filter((p) => !p.revoked).map((p) => p.name)
const sheetText = await page.locator('[data-phone-sheet]').innerText()
check('People lists each active person with Copy link, New link and Revoke', peopleNames.every((n) => sheetText.includes(n)) && (await page.getByRole('button', {name: 'Copy link', exact: true}).count()) >= peopleNames.length && (await page.getByRole('button', {name: 'New link'}).count()) >= peopleNames.length && (await page.getByRole('button', {name: 'Revoke'}).count()) >= peopleNames.length)
check('People: every button is whole on the screen, nothing sideways', await page.locator('[data-person] button').evaluateAll((els) => els.length > 0 && els.every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth })) && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
{
  const who = peopleNames[0]
  await page.getByLabel(`Contract link for ${who}`).fill('https://sign.example.com/phone')
  await page.getByLabel(`Contract link for ${who}`).blur()
  await page.waitForTimeout(900)
  const row = page.locator('[data-contract-row]').first()
  check('phone: a contract row says Waiting for signature, with a Mark signed button 44px high', /Waiting for signature/.test(await row.innerText()) && (await row.getByRole('button', {name: 'Mark signed'}).evaluate((e) => e.getBoundingClientRect().height)) >= 44)
  await row.getByRole('button', {name: 'Mark signed'}).click()
  await page.waitForTimeout(900)
  check('phone: Mark signed shows Signed with the day, and an Undo', /Signed [A-Z][a-z]{2} \d+/.test(await row.innerText()) && (await row.getByRole('button', {name: 'Undo'}).count()) === 1)
  check('phone: no dot-like character in the row', !/[\u00B7\u2022\u2026]|\.\.\./.test(await row.innerText()))
}
await page.evaluate(() => { Object.defineProperty(navigator.clipboard, 'writeText', {configurable: true, value: async (t) => { window.__copied = t }}) })
await page.getByRole('button', {name: 'Copy link', exact: true}).last().click()
await page.waitForTimeout(1200)
// without a link secret a copy is a new link and asks first (the existing rule): say yes
if (await page.getByRole('button', {name: 'Make a new link'}).count()) { await page.getByRole('button', {name: 'Make a new link'}).click(); await page.waitForTimeout(1200) }
check('Copy link on a person copies that person\'s own link', /^https?:\/\//.test(await page.evaluate(() => window.__copied || '')), await page.evaluate(() => String(window.__copied)))
await page.locator('input[aria-label="Name"]').fill('Dana Ortiz')
await page.getByRole('button', {name: 'Add person'}).click()
await page.waitForTimeout(1200)
check('Add person adds one, and their new link is shown', (await peopleCount()) === pBefore + 1 && (await page.getByText(/Dana Ortiz/).count()) >= 1)
const dana = (await full()).people.find((p) => p.name === 'Dana Ortiz')
await call(`/people/${dana.id}/revoke`, 'POST', {})
await page.locator('[data-phone-sheet] [data-sheet-back]').click()
await page.waitForTimeout(500)
await manage.getByRole('button', {name: /^People/}).click()
await page.waitForTimeout(700)
check('a revoked person is not counted among the active people', (await peopleCount()) === pBefore && !new RegExp(`${pBefore + 1} (people|person)`).test(await manage.innerText().catch(() => '')))
await page.locator('[data-phone-sheet] [data-sheet-back]').click()
await page.waitForTimeout(500)
await manage.getByRole('button', {name: 'Done'}).click()
await page.waitForTimeout(1200)
check('Done returns to the room with the same update selected', (await page.locator('[data-composer]').count()) === 1 && (await page.locator('[data-composer]').innerText()).includes('Update 2'))

await openManage()
await page.setViewportSize({width: 1500, height: 1000})
await page.waitForTimeout(1200)
check('rotating wide with Manage open shows the desktop room with its header and Manage button', (await page.locator('[data-room-header]').getByRole('button', {name: 'Manage', exact: true}).count()) === 1 && (await page.locator('[data-phone-manage]').count()) === 0)
await page.setViewportSize({width: 390, height: 844})
await page.waitForTimeout(800)

// ---- Task 3: Room settings
await openManage()
await manage.getByRole('button', {name: /Room settings/}).click()
await page.waitForTimeout(700)
const set = page.locator('[data-phone-settings]')
check('Room settings lists Room details and Words and look, none open at first', (await set.count()) === 1 && (await set.getByRole('button', {name: 'Room details'}).count()) === 1 && (await set.getByRole('button', {name: 'Words and look'}).count()) === 1 && (await set.locator('[data-settings-open]').count()) === 0)
await set.getByRole('button', {name: 'Room details'}).click()
await page.waitForTimeout(700)
const company = set.locator('[data-settings-open] input').first()
check('Room details opens with the company field', (await set.locator('[data-settings-open]').count()) === 1 && (await company.inputValue()) === 'Halfmoon Coffee')
await company.fill('Halfmoon Coffee Co')
await company.blur()
await page.waitForTimeout(1200)
check('leaving the field saves the company name', (await full()).room.company === 'Halfmoon Coffee Co', (await full()).room.company)
await company.fill('Halfmoon Coffee')
await company.blur()
await page.waitForTimeout(1200)
check('and it can be put back', (await full()).room.company === 'Halfmoon Coffee')
await page.setViewportSize({width: 360, height: 800})
await page.waitForTimeout(400)
check('no sideways scroll at 360px with Room details open', (await overflow(page)) <= 0, `${await overflow(page)}px`)
await page.setViewportSize({width: 390, height: 844})
await page.waitForTimeout(400)
await set.getByRole('button', {name: 'Paste scope from contract'}).click()
await page.waitForTimeout(500)
check('Paste scope from contract opens its dialog', (await page.locator('[role="dialog"][aria-label="Paste scope from contract"]').count()) === 1)
await page.locator('[role="dialog"][aria-label="Paste scope from contract"]').getByRole('button', {name: /Cancel|Close/}).first().click()
await page.waitForTimeout(400)
await set.getByRole('button', {name: 'Words and look'}).click()
await page.waitForTimeout(700)
check('opening Words and look closes Room details', (await set.locator('[data-settings-open]').count()) === 1 && (await set.getByRole('button', {name: 'Words and look'}).getAttribute('aria-expanded')) === 'true' && (await set.getByRole('button', {name: 'Room details'}).getAttribute('aria-expanded')) === 'false')
check('and shows the wording fields', (await set.locator('[data-settings-open] input, [data-settings-open] textarea').count()) >= 1)
// the running order and the setups are the composer's phone list: one row open at a time, everything by finger
const orderList = set.locator('[data-room-order]')
const orderRow = (t) => orderList.locator(`[data-phone-blocks] [data-block][data-type="${t}"]`)
const savedOrder = async () => JSON.parse((await full()).room.order_json || '[]')
check('Words and look lists the running order as the composer does on a phone', (await orderList.locator('[data-phone-blocks]').count()) === 1 && (await orderList.locator('[data-drag]').count()) === 0)
await orderRow('next').locator('[data-row-head]').tap()
await orderRow('next').getByRole('button', {name: 'Move up'}).tap()
await page.waitForTimeout(600)
const types = (await savedOrder()).map((b) => b.type)
check('Move up reorders the room’s order', types.indexOf('next') === types.length - 2, types.join(','))
await orderRow('next').getByRole('button', {name: 'Wording'}).tap()
const word = orderRow('next').locator('[data-wording] input, [data-wording] textarea').first()
await word.fill('After this')
await word.blur()
await page.waitForTimeout(600)
check('its wording is still there to change', Object.values((await savedOrder()).find((b) => b.type === 'next').words ?? {}).includes('After this'))
await orderList.locator('[data-add-toggle]').tap()
await orderList.locator('[data-add-list]').locator('[data-choose="note"]').tap()
await page.waitForTimeout(600)
const note = orderRow('note')
check('a note is added and opens, with its heading and text', (await savedOrder()).some((b) => b.type === 'note') && (await note.getByLabel('Heading').count()) === 1)
await note.getByLabel('Heading').fill('Before we start')
await note.getByLabel('Heading').blur()
await page.waitForTimeout(600)
check('the note’s words are saved', (await savedOrder()).find((b) => b.type === 'note').heading === 'Before we start')
await note.getByRole('button', {name: 'Remove'}).tap()
await page.getByRole('dialog').getByRole('button', {name: 'Remove', exact: true}).first().tap()
await page.waitForTimeout(600)
check('and it can be removed', !(await savedOrder()).some((b) => b.type === 'note'))
await set.getByRole('button', {name: 'New setup'}).tap()
await page.locator('form').getByRole('textbox').fill('By phone')
await page.getByRole('button', {name: 'OK', exact: true}).tap()
await page.waitForTimeout(600)
await set.locator('[data-setup]').filter({hasText: 'By phone'}).getByRole('button', {name: 'Edit'}).tap()
check('a setup is edited in the same list', (await set.locator('[data-setup] [data-phone-blocks]').count()) === 1)
check('no sideways scroll with the lists', (await overflow(page)) <= 0, `${await overflow(page)}px`)
check('no dot-like character in the settings rows', !DOTS.test(await set.locator('[data-settings-row]').allInnerTexts().then((a) => a.join(' '))))
await page.locator('[data-phone-sheet] [data-sheet-back]').click()
await manage.getByRole('button', {name: 'Done'}).click()
await page.waitForTimeout(800)

// ---- review fixes
// Copy link in the header, with more than one active person, lets you choose: it opens People
check('the room has two active people for this check', (await peopleCount()) >= 2)
await head.getByRole('button', {name: 'Copy link'}).click()
await page.waitForTimeout(700)
check('Copy link in the header opens People when there is more than one person', (await page.locator('[data-phone-sheet] [data-sheet-title]').innerText()) === 'People')
await page.locator('[data-phone-sheet] [data-sheet-back]').click()
await manage.getByRole('button', {name: 'Done'}).click()
await page.waitForTimeout(800)

// text typed in the composer is saved even when Manage is opened without the field losing focus first (iOS often does not blur)
await page.evaluate(() => scrollTo(0, 0))
const rowWords = page.locator('[data-phone-blocks] [data-block][data-type="words"]')
await rowWords.locator('[data-row-head]').click()
const ta = rowWords.locator('textarea')
await ta.fill('Typed just before Manage, never blurred.')
await page.evaluate(() => { [...document.querySelectorAll('[data-phone-room-header] button')].find((b) => b.textContent === 'Manage').click() }) // a click that does not move focus
await page.waitForTimeout(900)
await manage.getByRole('button', {name: 'Done'}).click()
await page.waitForTimeout(1200)
await page.locator('[data-phone-blocks] [data-block][data-type="words"] [data-row-head]').click()
const backWords = await page.locator('[data-phone-blocks] [data-block][data-type="words"] textarea').inputValue()
check('Manage commits the field that was being typed in (it is there when you come back)', backWords.includes('Typed just before Manage'), backWords.slice(0, 80))
await page.waitForTimeout(800)

// ---- the desktop is untouched
const D = await boot({width: 1500, height: 1000}, false)
await openRoom(D)
check('desktop has its own header with Manage (the drawer opens behind it) and no phone header', (await D.page.locator('[data-room-header]').getByRole('button', {name: 'Manage', exact: true}).count()) === 1 && (await D.page.locator('[data-phone-room-header]').count()) === 0)

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
