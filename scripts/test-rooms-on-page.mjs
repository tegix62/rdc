/*
  Making an update on its own pages (spec 2027-01-01-rooms-play-present): tap a piece to change it, one plus with Text,
  Media and Page first, a second Media that the client only looks at, Shuffle by the space bar with Undo stepping
  back through every one, and Present for Chris and for the client.
  Usage: node scripts/build-rooms-demo.mjs && node scripts/test-rooms-on-page.mjs
*/
import {createRequire} from 'node:module'
import {checker} from './lib/fake-d1.mjs'
import {openDemo, openDraft} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const {check, done} = checker()
const browser = await chromium.launch()
const errors = []
const T = 15000

const pictures = (page, from, n) => page.evaluate(async ([from, n]) => {
  const out = []
  for (let i = from; i < from + n; i++) {
    const c = document.createElement('canvas'); c.width = 320; c.height = [220, 320, 400][i % 3]
    const x = c.getContext('2d'); x.fillStyle = `hsl(${i * 40} 50% 60%)`; x.fillRect(0, 0, 400, 400)
    out.push({name: `s${i}.png`, data: c.toDataURL('image/png').split(',')[1]})
  }
  return out
}, [from, n]).then((l) => l.map((f) => ({name: f.name, mimeType: 'image/png', buffer: Buffer.from(f.data, 'base64')})))

async function desktop() {
  const S = await openDemo(browser, errors, {viewport: {width: 1440, height: 900}, timeout: T, contents: false})
  const {page, call} = S
  const {hm, draft} = await openDraft(S)
  const upd = async () => (await call(`/rooms/${hm.id}/updates`)).find((u) => u.id === draft.id)
  const blocks = async () => JSON.parse((await upd()).blocks_json || '[]')
  const layout = async () => (await upd()).layout_json
  const until = async (f) => { for (let i = 0; i < 60; i++) { if (await f()) return true; await page.waitForTimeout(150) } return false }
  const panel = page.locator('[data-block-panel]')
  const pageFrame = page.frameLocator('iframe[data-preview]')
  const add = async (name) => { await page.locator('button[data-add]').click(); await page.locator('[data-chooser], [data-element-chooser]').or(page.getByRole('dialog')).first().waitFor().catch(() => {}); await page.getByRole('button', {name, exact: true}).or(page.getByRole('menuitem', {name, exact: true})).first().click() }
  const upload = async (from, n) => {
    await panel.locator('input[type=file]').setInputFiles(await pictures(page, from, n))
    await panel.locator('[data-upload-go]').click()
    await until(async () => (await panel.locator('[data-sketch]').count()) === n)
  }

  check('the pages have the whole width: no form beside them', (await page.locator('[data-form]').count()) === 0 && (await panel.count()) === 0)
  await page.locator('button[data-add]').click()
  await page.waitForTimeout(300)
  const offered = await page.evaluate(() => [...document.querySelectorAll('[data-add-group]')].map((g) => { const all = [...g.parentElement.children].filter((e) => e.tagName !== 'STYLE'), i = all.indexOf(g); return {title: g.textContent, first: all.slice(0, i).map((e) => e.textContent.trim()), then: all.slice(i + 1).map((e) => e.textContent.trim())} })[0])
  check('the plus offers Text, Media and Page first', offered?.first.join() === 'Text,Media,Page', JSON.stringify(offered))
  check('and what only a project has after them, under Project', offered?.title === 'Project' && ['Questions', 'Files'].every((x) => offered.then.includes(x)), JSON.stringify(offered))
  await page.keyboard.press('Escape')

  await add('Media')
  check('adding Media opens it beside the pages', await panel.getAttribute('data-type') === 'set')
  await upload(1, 6)
  await until(async () => (await pageFrame.locator('section.fr').count()) > 0)
  check('with a mood board to choose only while it is empty', (await panel.locator('[data-mood-board]').count()) === 0)
  await panel.locator('[data-panel-close]').click()
  check('closing it gives the pages their width back', (await panel.count()) === 0)

  await add('Media')
  check('it takes a video too, as in Pages', (await panel.getByLabel('Loom link').count()) === 1)
  check('a second Media starts empty, with a mood board to choose', (await panel.locator('[data-sketch]').count()) === 0 && (await panel.locator('[data-mood-board]').count()) === 1)
  await upload(7, 2)
  const sets = (await blocks()).filter((b) => b.type === 'set')
  check('what goes up in it is its own', sets.length === 2 && !sets[0].items && sets[1].items.length === 2, JSON.stringify(sets))
  await panel.getByRole('checkbox', {name: 'Client can pick'}).click()
  check('Client can pick, off, is saved on that one', await until(async () => (await blocks()).filter((b) => b.pick === false).length === 1))
  await panel.press('Escape').catch(() => page.keyboard.press('Escape'))
  check('Escape closes the panel', await until(async () => (await panel.count()) === 0))

  // a Loom link makes a Media the video
  await add('Media')
  await panel.getByLabel('Loom link').fill('https://www.loom.com/share/0123456789abcdef0123456789abcdef')
  await panel.getByLabel('Loom link').press('Enter')
  check('a pasted Loom link makes it the video', await until(async () => !!(await upd()).loom_item_id && (await blocks()).filter((b) => b.type === 'video').length === 1 && (await blocks()).filter((b) => b.type === 'set').length === 2), JSON.stringify(await blocks()))
  const shut = panel.locator('[data-panel-close]'); if (await shut.count()) await shut.click()

  // a press on a picture opens the Media it is in
  const rail = page.frameLocator('iframe[data-rail]').locator('section.fr')
  const total = await rail.count()
  const tile = pageFrame.locator(`[data-tile$=":${sets[1].items[0]}"]:visible`).first()
  for (let i = 1; i < total; i++) { await page.getByRole('button', {name: 'Next page'}).click(); if (await tile.count()) break }
  check('turning the pages opens no panel', (await panel.count()) === 0)
  await tile.click({force: true})
  check('a press on a picture opens the Media it is in', await until(async () => (await panel.getAttribute('data-block-id').catch(() => '')) === sets[1].id))
  await panel.locator('[data-panel-close]').click()

  // Shuffle by the space bar; Undo steps back through every one
  const was = [await layout()]
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await until(async () => (await layout()) !== was.at(-1)); was.push(await layout()) }
  check('the space bar shuffles, another way each time', new Set(was).size === 5)
  let back = true
  for (let i = 3; i >= 0; i--) { await page.locator('[data-undo]').click(); back &&= await until(async () => (await layout()) === was[i]) }
  check('Undo goes back through every shuffle to where it began', back)

  // Present
  await page.locator('[data-go-present]').click()
  const show = page.locator('[data-present][role=dialog]'), stage = page.frameLocator('[data-present] iframe')
  const count = () => stage.locator('.pbtns span').first().innerText()
  await stage.locator('.room-present').waitFor()
  await page.keyboard.press('Home'); await page.waitForTimeout(200)
  const first = await count()
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300)
  check('Present: the right arrow goes on', first.startsWith('1 /') && (await count()).startsWith('2 /'), `${first} ${await count()}`)
  const before = await layout()
  await page.keyboard.press('Space'); await page.waitForTimeout(300)
  check('the space bar goes on too, and shuffles nothing', (await count()).startsWith('3 /') && (await layout()) === before, await count())
  await page.keyboard.press('Escape')
  check('Escape comes back to the page it was on', await until(async () => (await show.count()) === 0) && (await page.getByText(/^Page 3 of/).count()) > 0)

  await page.locator('[data-contents]').click()
  check('Contents opens everything in order', await page.locator('[data-form] [data-block]').count() >= 3)
  check('with the names Pages uses', (await page.locator('[data-form] [data-block][data-type="set"]').count()) === 2 && /^Media/.test(await page.locator('[data-form] [data-block][data-type="set"]').first().innerText()))

  // from one Media to another, and into a sent update
  const setRow = (id) => page.locator(`[data-form] [data-block-id="${id}"]`)
  const held = async (id) => (await blocks()).find((b) => b.id === id)?.items ?? []
  const second = sets[1].id
  await setRow(sets[0].id).locator('[data-open]').click()
  await setRow(sets[0].id).locator('[data-select-toggle]').click()
  const pickedOne = setRow(sets[0].id).locator('[data-sketch]').nth(1)
  const no = Number(await pickedOne.getAttribute('data-number'))
  await pickedOne.click()
  await setRow(sets[0].id).locator(`[data-to-media="${second}"]`).click()
  check('a picture picked in one Media moves to another', await until(async () => (await held(second)).includes(no)), JSON.stringify(await blocks()))
  await call(`/updates/${draft.id}/publish`, 'POST', {})
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('button', {name: 'Send changes'}).or(page.getByText(/^Sent /)).first().waitFor()
  await setRow(second).locator('[data-open]').click()
  await setRow(second).locator('input[type=file]').setInputFiles(await pictures(page, 9, 1))
  await page.getByRole('button', {name: /Change it now/}).click({timeout: 3000}).catch(() => {})
  await setRow(second).locator('[data-upload-go]').click()
  await page.getByRole('button', {name: /Change it now/}).click({timeout: 3000}).catch(() => {})
  check('a picture added to a second Media of a sent update is there for the client at once', await until(async () => (await held(second)).length === 4), JSON.stringify(await blocks()))
  await page.close()
}

async function client(viewport, mobile, name) {
  const {page} = await openDemo(browser, errors, {viewport, mobile, timeout: T})
  await page.click('#bar [data-view="client"]')
  await page.click('#bar [data-room="halfmoon-coffee"]')
  await page.waitForSelector('#room .fr, #room .ph')
  await page.waitForTimeout(800)
  await page.locator('#room [data-present]').first().click()
  const stage = page.locator('.room-present'), count = () => stage.locator('.pbtns span').first().innerText()
  await stage.waitFor()
  const n = Number((await count()).split('/')[1])
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300)
  check(`${name}: the client presents it too`, (await count()).startsWith('2 /'), await count())
  let picked = false
  for (let i = 1; i < n && !picked; i++) {
    const t = stage.locator('[data-tile]').first()
    if (await t.count()) {
      await t.click({force: true}); await page.waitForTimeout(300)
      const pick = page.locator('.room-viewer [data-pick]')
      if (await pick.count()) { const on = await pick.getAttribute('aria-pressed'); await pick.click(); await page.waitForTimeout(700); picked = (await page.locator('.room-viewer [data-pick]').getAttribute('aria-pressed')) !== on }
      await page.keyboard.press('Escape'); await page.waitForTimeout(200)
    }
    if (!picked) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300) }
  }
  check(`${name}: Pick works while presenting`, picked)
  check(`${name}: Escape closes the picture, not the show`, (await stage.count()) === 1)
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  check(`${name}: and then the show`, (await stage.count()) === 0)
  await page.close()
}

// the three at once: each has its own page and its own demo
await Promise.all([desktop(), client({width: 1440, height: 900}, false, 'desktop'), client({width: 390, height: 844}, true, 'phone')])
check('no page errors', errors.length === 0, errors.join(' | '))
await browser.close()
done()
