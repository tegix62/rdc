/*
  Work from the site into a Media (studio/tools/rooms/FromSite.tsx), in the demo: no watermark and no numbers unless
  asked. Run node scripts/build-rooms-demo.mjs first.
*/
import {createRequire} from 'node:module'
import {openDemo} from './lib/rooms-demo.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')

let failed = 0
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : ` - ${JSON.stringify(got)}`}`)
}
const browser = await chromium.launch()
const errors = []
const {page} = await openDemo(browser, errors, {viewport: {width: 1440, height: 900}})
// the site's pictures: a see-through 800 x 600
const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; return c.toDataURL().split(',')[1] })
await page.context().route('https://cdn.sanity.io/**', (r) => r.fulfill({contentType: 'image/png', headers: {'access-control-allow-origin': '*'}, body: Buffer.from(png, 'base64')}))

await page.click('#bar [data-view="studio"]')
await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
await page.getByRole('button', {name: 'New update'}).click()
const media = page.locator('[data-block]').filter({has: page.locator('[data-from-site]')}).first()
if (!(await page.locator('[data-from-site]').first().isVisible().catch(() => false))) await page.locator('[data-form]').getByText(/^Media$/).last().click()
await page.locator('[data-from-site]').first().click()
const chooser = page.locator('[data-pictures]')
eq('the chooser offers no upload of its own', await chooser.locator('[data-picture-upload]').count(), 0)
eq('nothing picked: nothing to add', await chooser.locator('[data-pictures-add]').isDisabled(), true)
eq('watermark starts off', await chooser.locator('[data-watermark] input').isChecked(), false)
const all = await chooser.locator('[data-picture]').count()
await chooser.locator('[data-pictures-search]').fill('chateau')
eq('a picture is found by the name of its piece', [all > 1, await chooser.locator('[data-picture]').count()], [true, 1])
await chooser.locator('[data-pictures-search]').fill('')
for (const i of [0, 1]) await chooser.locator('[data-picture]').nth(i).click()
await chooser.locator('[data-pictures-add]').click()
await page.locator('[data-upload="done"]').waitFor()
eq('both are in the Media', await page.locator('[data-sketch]').count(), 2)
const copy = () => page.locator('[data-sketch] img').last().evaluate((i) => [i.naturalWidth, i.naturalHeight])
await page.locator('[data-sketch]').last().scrollIntoViewIfNeeded() // a thumbnail loads when it nears the screen
await page.locator('[data-sketch] img').nth(1).waitFor()
eq('no watermark: the copy is the picture, no strip under it', await copy(), [800, 600])
const corner = () => page.locator('[data-sketch] img').last().evaluate((i) => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, 1, 1).data[3] })
eq('a see-through picture stays see-through', await corner(), 0)
eq('numbers start off', await media.locator('[data-numbers] input').isChecked(), false)
const drawn = () => page.frameLocator('iframe').first().locator('[data-tile] img').first().waitFor().then(() => page.frameLocator('iframe').first().locator('[data-tile] b').count())
await page.waitForTimeout(800)
eq('the page shows no numbers', await drawn(), 0)
const box = () => page.frameLocator('iframe').first().locator('[data-tile]').first().evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderTopWidth])
eq('and it has no white box or outline behind it', await box(), ['rgba(0, 0, 0, 0)', '0px'])
await media.locator('[data-numbers] input').click()
await page.waitForTimeout(800)
eq('ticked: it does', (await drawn()) > 0, true)

await page.locator('[data-from-site]').first().click()
await chooser.locator('[data-watermark] input').click()
await chooser.locator('[data-picture]').nth(2).click()
await chooser.locator('[data-pictures-add]').click()
await page.waitForFunction(() => document.querySelectorAll('[data-sketch] img').length === 3)
await page.waitForTimeout(500)
eq('watermark ticked: the disclaimer strip is under the picture', (await copy())[1] > 600, true)
eq('a Media with pictures keeps its numbers setting', await media.locator('[data-numbers] input').isChecked(), true)
eq('no page errors', errors, [])

await browser.close()
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
