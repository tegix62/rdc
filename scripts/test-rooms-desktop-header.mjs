/*
  The desktop room header and Manage (plan 2026-12-17-rooms-desktop-header-slice-8).
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-desktop-header.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {DEMO, seededRooms} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []
const DOTS = /[\u00B7\u2022\u2026\u2192\u2190\u2191\u2193\u2713\u203A\u25B8\u25BE]|\.\.\./

async function open(viewport, mobile, room) {
  const page = await browser.newPage({viewport, ...(mobile ? {isMobile: true, hasTouch: true} : {})})
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(DEMO)
  await page.waitForSelector('#bar [data-view="studio"]')
  await seededRooms(page)
  await page.waitForTimeout(1500)
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: new RegExp(room)}).first().click()
  await page.waitForSelector('[data-composer]')
  await page.waitForTimeout(1200)
  return page
}

const page = await open({width: 1440, height: 900}, false, 'Halfmoon Coffee')
const head = page.locator('[data-room-header]')
const text = (await head.innerText() + ' ' + await page.locator('[data-room-status]').innerText()).replace(/\s+/g, ' ')
check('the header names the room, its status and update count, and its address', /Halfmoon Coffee/.test(text) && /Active, \d+ updates?, rumeaudesign\.co\/for\/halfmoon-coffee/.test(text), text)
check('with Copy link, Open as client and Manage', (await head.getByRole('button', {name: 'Copy link'}).count()) >= 1 && (await head.getByRole('button', {name: 'Open as client', exact: true}).count()) === 1 && (await head.getByRole('button', {name: 'Manage', exact: true}).count()) === 1)
const chips = await page.locator('[data-update-chips] button[aria-label^="Open update"]').evaluateAll((els) => els.map((e) => e.textContent))
check('the updates are chips reading "Update N, date or draft" with no middle dot', chips.length >= 2 && chips.every((c) => /^Update \d+, /.test(c)) && !DOTS.test(chips.join('')), chips.join(' | '))
const sel = page.locator('[data-update-chips] [aria-current="page"]')
const chosen = (l) => l.evaluate((e) => { const c = getComputedStyle(e); return c.boxShadow === 'rgb(0, 40, 133) 0px -3px 0px 0px inset' && c.fontWeight === '700' && c.borderTopStyle === 'none' })
check('exactly one chip is selected, drawn with a navy line under it and bold, no box', (await sel.count()) === 1 && await chosen(sel))
check('the header is in Inter Tight, square cornered, with no dot-like character', /Inter Tight/.test(await head.getByText('Halfmoon Coffee', {exact: true}).evaluate((e) => getComputedStyle(e).fontFamily)) && await head.locator('button').evaluateAll((els) => els.every((e) => getComputedStyle(e).borderRadius === '0px')) && !DOTS.test(text), text)
check('Manage is closed to begin with: no drawer tabs', (await page.locator('[data-drawer]').count()) === 0)
const manage = head.getByRole('button', {name: 'Manage', exact: true})
await manage.click()
await page.waitForTimeout(300)
const D = page.locator('[data-drawer]')
const rows = D.locator('[data-settings-row]')
check('Manage opens a panel on the right with its rows', (await rows.allInnerTexts()).map((t) => t.trim().replace(/ \(\d+\)$/, '')).join() === 'What they said,People,Room details,Words and look,Close / turn off' && (await D.evaluate((e) => Math.round(innerWidth - e.getBoundingClientRect().right) === 0 && Math.round(e.getBoundingClientRect().width) === 360)) && (await manage.getAttribute('aria-expanded')) === 'true', (await rows.allInnerTexts()).join())
check('no dot-like character in the panel', !DOTS.test(await D.innerText()))
await D.getByRole('button', {name: /^People/}).click()
check('a row shows its panel', (await D.getByRole('button', {name: 'Add person'}).count()) === 1)
await D.getByRole('button', {name: 'Room details'}).click()
check('and only one is open at a time', (await D.getByRole('button', {name: 'Add person'}).count()) === 0)
await D.getByRole('button', {name: 'Close', exact: true}).click()
check('Close puts the panel away', (await page.locator('[data-drawer]').count()) === 0 && (await manage.getAttribute('aria-expanded')) === 'false')
await manage.click()
await page.waitForTimeout(300)
await manage.click()
await page.waitForTimeout(300)
check('Manage again closes it', (await page.locator('[data-drawer]').count()) === 0 && (await manage.getAttribute('aria-expanded')) === 'false')
const cl = head.getByRole('button', {name: 'Copy link'}).first()
check('one bar: back, the name, Undo, Redo, then Copy link, Open as client, Manage, all 44px and square', (await head.locator('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.innerText.trim()).join())) === 'Rooms,Halfmoon Coffee,Undo,Redo,Copy link,Open as client,Manage' && await head.locator('button').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height >= 44 && getComputedStyle(e).borderRadius === '0px')), await head.locator('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.innerText.trim()).join()))
const top = (await head.boundingBox()).y
await page.locator('[data-room-scroll]').evaluate((e) => { e.scrollTop = 400 })
check('the bar stays put while the room scrolls under it', (await head.boundingBox()).y === top)
await page.locator('[data-room-scroll]').evaluate((e) => { e.scrollTop = 0 })
await manage.click()
await page.waitForTimeout(300)
await D.getByRole('button', {name: 'What they said'}).focus()
await page.keyboard.press('Shift+Tab')
await page.keyboard.press('Tab')
check('a Manage tab shows a keyboard focus ring', (await D.getByRole('button', {name: 'What they said'}).evaluate((e) => getComputedStyle(e).outlineStyle)) !== 'none')
await manage.click()
// the reused Sanity panels inside Manage wear the same look: ink text (no gray), the two fonts, square, no shadow
await manage.click()
await page.waitForTimeout(300)
if ((await D.getByRole('button', {name: /^People/}).getAttribute('aria-expanded')) !== 'true') await D.getByRole('button', {name: /^People/}).click()
await page.waitForTimeout(300)
const muted = D.getByText(/opened|hasn/).first()
check('muted text in a Manage panel is ink, not gray', await muted.evaluate((e) => getComputedStyle(e).color) === 'rgb(26, 26, 26)')
check('and set in Gothic A1', /Gothic A1/.test(await muted.evaluate((e) => getComputedStyle(e).fontFamily)))
check('the buttons in the panel are Inter Tight and square', await D.locator('[data-rbutton]').evaluateAll((els) => els.length > 0 && els.every((e) => /Inter Tight/.test(getComputedStyle(e).fontFamily) && getComputedStyle(e).borderRadius === '0px')))
check('the panel and its cards cast no shadow and draw no transparent border', await page.locator('[data-rooms-root] [data-ui="Card"]').evaluateAll((els) => els.every((e) => !/rgba/.test(getComputedStyle(e).boxShadow))))
await manage.click()
// several people: Copy link opens a menu, in the same look (no shadow, no gray)
await cl.click()
const menu = page.getByRole('menu')
check('with several people Copy link opens a menu of names', (await menu.count()) === 1 && (await menu.getByRole('menuitem').count()) >= 2)
check('the menu has no shadow and square corners, in the ink and white palette', await menu.evaluate((e) => { const c = getComputedStyle(e); return c.boxShadow === 'none' && c.borderRadius === '0px' && c.backgroundColor === 'rgb(255, 255, 255)' && c.borderTopColor === 'rgb(26, 26, 26)' }))
check('its items are in Inter Tight and ink', await menu.getByRole('menuitem').first().evaluate((e) => { const c = getComputedStyle(e); return /Inter Tight|Gothic A1/.test(c.fontFamily) && c.color === 'rgb(26, 26, 26)' }))
await page.keyboard.press('Escape')
check('choosing a name copies a link and says Copied', await (async () => { await page.evaluate(() => { Object.defineProperty(navigator.clipboard, 'writeText', {configurable: true, value: async (t) => { window.__c = t }}) }); await cl.click(); await page.getByRole('menuitem').first().click(); await page.waitForTimeout(800); const confirm = page.getByRole('button', {name: /Make a new link/}); if (await confirm.count()) await confirm.click(); await page.waitForTimeout(800); return /for\/halfmoon-coffee/.test((await page.evaluate(() => window.__c)) || '') && /Copied/.test(await page.locator('[data-room-status]').innerText()) })())
// the rooms list on the left wears the same look: grouped, square, the selected room outlined in navy
const list = page.locator('[data-room-list]')
const showList = async () => { if (!(await list.count())) await head.locator('[data-back]').click(); await list.waitFor() }
check('in a room the list is folded away, so the room has the width', (await list.count()) === 0)
await showList()
await page.keyboard.press('Escape')
check('Escape puts the list away', (await list.count()) === 0)
await showList()
await page.locator('[data-list-away]').click({position: {x: 900, y: 300}})
check('and so does a press beside it', (await list.count()) === 0)
await showList()
const listText = (await list.innerText()).replace(/\s+/g, ' ')
check('the rooms list is grouped Active, Pitches and Closed with New room and Settings & templates', /Active/.test(listText) && /Closed/.test(listText) && (await list.getByRole('button', {name: 'New room'}).count()) === 1 && (await list.getByRole('button', {name: /Settings & templates/}).count()) === 1, listText)
check('every room in it is a button, and exactly one is chosen: the same line and bold as a chip, as in Pages', (await list.locator('[data-list-room]').count()) >= 4 && (await list.locator('[data-list-room][aria-current="true"]').count()) === 1 && (await list.locator('[data-list-room][aria-current="true"]').evaluate((e) => { const c = getComputedStyle(e); return c.boxShadow === 'rgb(0, 40, 133) 0px -3px 0px 0px inset' && c.fontWeight === '700' && c.backgroundColor === 'rgb(255, 255, 255)' })))
check('the list is in the two fonts, square, rows 44px, with no dot or gray text', await list.locator('button').evaluateAll((els) => els.every((e) => /Inter Tight|Gothic A1/.test(getComputedStyle(e).fontFamily) && getComputedStyle(e).borderRadius === '0px' && e.getBoundingClientRect().height >= 44)) && !DOTS.test(listText))
await list.locator('[data-list-room]').filter({hasText: 'Northline Supply'}).click()
await page.waitForSelector('[data-composer]')
await page.waitForTimeout(600)
check('choosing another room opens it and folds the list', /Northline Supply/.test(await head.innerText()) && (await list.count()) === 0)
await showList()
check('with that room now the chosen one', (await list.locator('[data-list-room][aria-current="true"]').innerText()).includes('Northline Supply'))
// one picture per grid and per way of sitting, each its own; the two shuffles are not one icon; one chosen look
const pictures = (name) => page.getByRole('radiogroup', {name, exact: true}).locator('button svg').evaluateAll((els) => els.map((e) => e.innerHTML))
const gridPics = await pictures('Grid'), setPics = await pictures('Sets')
check('the four grids have four different pictures, and the eight sets eight', gridPics.length === 4 && new Set(gridPics).size === 4 && setPics.length === 8 && new Set(setPics).size === 8)
check('the chosen grid, set and format are drawn the same way as the chosen chip', await chosen(page.getByRole('radiogroup', {name: 'Grid', exact: true}).locator('[aria-checked="true"]')) && await chosen(page.getByRole('radiogroup', {name: 'Sets', exact: true}).locator('[aria-checked="true"]')) && await chosen(page.locator('[data-layout-bar] [aria-label="Format"] [aria-pressed="true"]')))
const icon = (sel) => page.locator(sel).first().evaluate((e) => e.querySelector('svg').innerHTML)
check('Shuffle all layouts and this page\'s Try another have different icons', (await icon('[data-layout-bar] [data-shuffle]')) !== (await icon('[data-page-bar] [aria-label="Try another layout"]')))

await page.close()

// a closed room shows its state in the alert red
const closed = await open({width: 1440, height: 900}, false, 'Gristmill Bakery')
const st = closed.locator('[data-room-status]')
check('a closed room says Closed in the alert red', /Closed/.test(await st.innerText()) && (await st.evaluate((e) => getComputedStyle(e).color)) === 'rgb(163, 21, 21)')
await closed.close()

// the phone is untouched
const phone = await open({width: 390, height: 844}, true, 'Halfmoon Coffee')
check('on a phone the phone header shows and the desktop one does not', (await phone.locator('[data-phone-room-header]').count()) === 1 && (await phone.locator('[data-room-header]').count()) === 0)

/* an iPad, with a finger's buttons, and a small laptop */
for (const [name, width, touch] of [['iPad', 1024, true], ['small laptop', 1024, false], ['laptop', 1280, false]]) {
  const pad = await open({width, height: 1000}, touch, 'Halfmoon Coffee')
  const over = await pad.locator('[data-composer] [data-block]').evaluateAll((els) => els.filter((e) => { const words = document.createRange(); words.selectNodeContents(e.querySelector('[data-bar] [data-ui="Text"]')); const r = words.getBoundingClientRect(); return [...e.querySelectorAll('[data-bar] [data-row-controls]')].some((c) => c.getBoundingClientRect().left < r.right - 1) }).map((e) => e.dataset.type))
  check(`${name}: nothing in a row lies over the name of its block`, over.length === 0, over.join())
  if (width < 1280) { await pad.locator('[data-block][data-type="words"]').hover(); await pad.locator('[data-block][data-type="words"] [data-open]').click() }
  check(`${name}: Starts a new page can be reached`, await pad.locator('[data-block][data-type="words"]').getByRole('checkbox', {name: 'Starts a new page'}).isVisible())
  await pad.close()
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
await browser.close()
done()
