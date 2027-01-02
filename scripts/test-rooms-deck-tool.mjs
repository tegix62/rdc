/*
  A deck in the Presentation tool, in the demo: made from the plus by Decks, and with nothing that is about a client.
  Run node scripts/build-rooms-demo.mjs first.
*/
import {createRequire} from 'node:module'
import {openDemo, phoneView} from './lib/rooms-demo.mjs'
import {roomView} from '../src/lib/rooms/view.ts'
import {toDeckRoom} from '../src/lib/rooms/deck/fromView.ts'
const {chromium} = createRequire(import.meta.url)('playwright')

let failed = 0
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : ` - ${JSON.stringify(got)}`}`)
}
// a client room drawn as the client sees it keeps its top line: only a deck loses it
const halfmoon = {slug: 'x', company: 'Halfmoon', deck_json: '{}'}
const drawnAs = (room) => toDeckRoom(roomView({room, people: [], phases: [], items: [], notes: [], updates: [], board: [], picks: []}, 'active')).isDeck ?? false
eq('a client room with layout settings is not taken for a deck', [drawnAs(halfmoon), drawnAs({...halfmoon, deck: 1})], [false, true])
const browser = await chromium.launch()
const errors = []
const CLIENT = '[data-room-updates], [data-open-client], [data-copy-link], [data-send], [data-can-pick], [data-mood-board]'

for (const [size, options] of [['computer', {viewport: {width: 1440, height: 900}}], ['phone', {viewport: {width: 390, height: 844}, mobile: true}]]) {
  const {page, call} = await openDemo(browser, errors, options)
  const phone = size === 'phone'
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: 'New deck'}).click()
  const form = page.locator('[data-new-room]')
  eq(`${size}: the plus by Decks opens on Deck`, await form.locator('[data-kit][aria-pressed="true"]').innerText(), 'Deck')
  await form.getByRole('textbox').first().fill('Northwind Agency')
  eq(`${size}: a deck has no address to set`, await form.locator('[data-room-slug]').count(), 0)
  await form.getByRole('button', {name: 'Create deck'}).click()
  await page.locator('[data-room-name]').filter({hasText: 'Northwind Agency'}).waitFor()
  await page.locator('[data-composer]').waitFor()
  const made = (await call('/rooms')).find((r) => r.company === 'Northwind Agency')
  eq(`${size}: it is a deck`, made.deck, 1)
  if (phone) await phoneView(page, 'list')
  await page.locator('[data-block]').first().waitFor()
  if (!(await page.locator('[data-sketch-drop]').first().isVisible().catch(() => false))) await page.locator('[data-block]').nth(2).click()
  eq(`${size}: nothing about a client`, await page.locator(CLIENT).evaluateAll((els) => els.map((e) => e.outerHTML.slice(0, 120))), [])
  eq(`${size}: no Stage, no update number`, [await page.getByLabel('Stage').count(), await page.locator('[data-composer]').getByText(/^Update \d/).count()], [0, 0])
  await page.getByRole('button', {name: 'Add a block'}).first().click()
  const offered = await page.locator('[data-choose]').evaluateAll((els) => els.map((e) => e.getAttribute('data-choose')))
  eq(`${size}: page pieces and a case study are offered`, offered, ['case', 'note', 'set', 'newpage'])
  await page.keyboard.press('Escape')

  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; return c.toDataURL().split(',')[1] })
  const input = page.locator('[data-sketch-drop]').first().locator('xpath=ancestor::*[.//input[@type="file"]][1]').locator('input[type="file"]').first()
  await input.setInputFiles([1, 2].map((n) => ({name: `${n}.png`, mimeType: 'image/png', buffer: Buffer.from(png, 'base64')})))
  await page.locator('[data-upload-go]').click()
  await page.locator('[data-upload="done"]').waitFor()
  eq(`${size}: the upload speaks of pictures`, /sketch|client/i.test(await page.locator('[data-upload]').innerText()), false)
  await page.locator('[data-sketch] img').nth(1).waitFor()
  eq(`${size}: a dropped picture is not watermarked`, await page.locator('[data-sketch] img').first().evaluate((i) => [i.naturalWidth, i.naturalHeight]), [800, 600])

  if (phone) await phoneView(page, 'page')
  const drawn = page.frameLocator('iframe').first()
  await drawn.locator('img').first().waitFor()
  const text = await drawn.locator('body').innerText()
  eq(`${size}: the pages name the deck, and no update`, [/Northwind Agency/.test(text), /Update \d/.test(text), /Selected work/.test(text)], [true, false, true])
  eq(`${size}: no top line on the pages`, await drawn.locator('.strip:visible, .pbar:visible').count(), 0)

  const fit = () => drawn.locator('.pc img').first().evaluate((i) => getComputedStyle(i).objectFit)
  if (!phone) {
    eq('a deck keeps its pictures whole to begin with', [await page.locator('[data-crop] input').isChecked(), await fit()], [false, 'contain'])
    await page.locator('[data-crop] input').click()
    await drawn.locator('.pc.crop img').first().waitFor()
    eq('Crop to fill: they cover their places', await fit(), 'cover')
  }
  if (phone) await phoneView(page, 'list')
  const blocksNow = async () => JSON.parse((await call(`/rooms/${made.id}/updates`))[0].blocks_json)
  // a Media added from the plus in a deck starts unnumbered too
  await page.getByRole('button', {name: 'Add a block'}).first().click()
  await page.locator('[data-choose="set"]').click()
  await page.waitForTimeout(1500)
  eq(`${size}: a Media added later has no numbers either`, (await blocksNow()).filter((b) => b.type === 'set').map((b) => b.numbers), [false, false])
  await page.context().route('https://cdn.sanity.io/**', (r) => r.fulfill({contentType: 'image/png', headers: {'access-control-allow-origin': '*'}, body: Buffer.from(png, 'base64')}))
  await page.getByRole('button', {name: 'Add a block'}).first().click()
  await page.locator('[data-choose="case"]').click()
  const study = page.locator('[data-case-study]')
  eq(`${size}: the case studies are listed, a locked one said so`, [await study.locator('[data-study]').count(), /Password protected/.test(await study.innerText())], [2, true])
  await study.locator('[data-study]').first().click()
  eq(`${size}: its pictures, the first six ticked, no video`, [await study.locator('[data-study-picture]').count(), await study.locator('[data-study-picture][aria-pressed="true"]').count()], [9, 6])
  await study.locator('[data-study-picture]').nth(5).click()
  await study.getByRole('textbox', {name: 'Summary'}).fill('Merch and posters for a band.')
  await study.locator('[data-study-add]').click()
  await page.locator('[data-upload="done"]').last().waitFor()
  await page.waitForTimeout(1500)
  const after = await blocksNow()
  const [written, media] = after.slice(-2)
  eq(`${size}: it came in as a Text and a Media`, [written.type, written.heading, written.text, media.type, media.items.length, media.numbers], ['note', 'Two Point Oh', 'Merch and posters for a band.', 'set', 5, false])
  const hand = Object.values(JSON.parse((await call(`/rooms/${made.id}/updates`))[0].layout_json).hand)
  eq(`${size}: the words stand beside the first pictures, the rest share a page`,
    hand.map((p) => p.boxes.map((b) => [b.block, b.part ?? null, b.x, b.w])), [[[written.id, null, 0, 18], [media.id, [0, 3], 20, 38]], [[media.id, [3, 5], 0, 58]]])
  if (phone) await phoneView(page, 'page')
  else {
    // no top line, so the pages stand as far from the top as from the sides
    const m = await page.frameLocator('iframe').first().locator('.fr:has(.pc)').first().evaluate((fr) => {
      const box = fr.getBoundingClientRect()
      return Math.min(...[...fr.querySelectorAll('.pc')].map((p) => (p.getBoundingClientRect().top - box.top) / (box.width / 62)))
    })
    eq(`${size}: a deck's pages have no room kept for a top line`, m < 3, true)

    // a case study's heading starts level with the picture beside it
    const level = await page.frameLocator('iframe').first().locator('.fr:has(.pz-note h2.h):has(.pc)').first().evaluate((fr) => {
      const h = fr.querySelector('.pz-note h2.h'), i = document.createElement('i')
      i.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'
      h.prepend(i)
      const base = i.getBoundingClientRect().bottom
      i.remove()
      const pen = document.createElement('canvas').getContext('2d'), cs = getComputedStyle(h)
      pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      const capTop = base - pen.measureText('H').actualBoundingBoxAscent
      return Math.abs(capTop - fr.querySelector('.pc').getBoundingClientRect().top) / (fr.getBoundingClientRect().width / 62)
    })
    eq(`${size}: the heading's capitals start level with the picture beside it`, level < 0.25, true)
    const gap = await page.frameLocator('iframe').first().locator('.fr:has(.pz-note h2.h)').first().evaluate((fr) =>
      (fr.querySelector('.pz-note .t p').getBoundingClientRect().top - fr.querySelector('.pz-note h2.h').getBoundingClientRect().bottom) / (fr.getBoundingClientRect().width / 62))
    eq(`${size}: the words start the same short way under their heading`, gap > 1.25 && gap < 1.75, true)
  }
  if (phone) await phoneView(page, 'list')
  const textRow = page.locator(`[data-block-id="${written.id}"]`)
  if (!(await textRow.locator('[data-justify]').count())) await textRow.getByText('Text', {exact: true}).first().click()
  await textRow.locator('[data-justify]').click()
  await page.waitForTimeout(1500)
  eq(`${size}: Justify is kept on the Text`, (await blocksNow()).find((b) => b.id === written.id).justify, true)
  if (phone) await phoneView(page, 'page')
  await page.locator('[data-manage]').click()
  const manage = page.locator('[data-deck-manage]')
  eq(`${size}: Manage is its name and closing it`, await manage.getByRole('button').allInnerTexts(), ['Close deck'])
  await manage.getByRole('button', {name: 'Close deck'}).click()
  await manage.getByRole('button', {name: 'Reopen deck'}).waitFor()
  eq(`${size}: a closed deck is closed`, (await call('/rooms')).find((r) => r.id === made.id).status, 'closed')
  for (const path of ['preview-link', 'people']) {
    const answer = (await call(`/rooms/${made.id}/${path}`, 'POST', {name: 'x'})).error ?? 'allowed'
    eq(`${size}: no ${path} for a deck`, /no client/.test(answer), true)
  }
  await page.close()
}
const {tie} = await import('../src/lib/rooms/deck/render.ts')
eq('a heading keeps no small word at the end of a line', [tie('DumpStat, a D&D Podcast'), tie('Two Point Oh x us')], ['DumpStat, a\u00a0D&D Podcast', 'Two Point Oh x us'])
eq('no page errors', errors, [])

await browser.close()
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
