/*
  Save as PDF (src/lib/rooms/deck/pdf.ts): from Presentation in the Studio, every page of the update a sheet of its own shape,
  with no top line and no buttons, and the pictures in it. Run against the demo: node scripts/build-rooms-demo.mjs first.
*/
import {createRequire} from 'node:module'
const {chromium} = createRequire(import.meta.url)('playwright')
import {checker} from './lib/check.mjs'
import {openDemo} from './lib/rooms-demo.mjs'
const {check, eq, done} = checker()

/** How many sheets a PDF has of each size, in points. */
const sheets = (pdf) => {
  const sizes = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map((m) => m.slice(1).map((n) => Math.round(Number(n))).join('x'))
  return {count: sizes.length, sizes: [...new Set(sizes)]}
}
const inPrint = (root) => ({
  sheets: root.querySelectorAll('.fr').length, tops: root.querySelectorAll('.strip').length, buttons: root.querySelectorAll('.yn button, .lnk').length,
  frames: root.querySelectorAll('iframe').length, video: root.querySelector('.vid a')?.getAttribute('href') ?? null,
  pictures: root.querySelectorAll('img').length, loaded: [...root.querySelectorAll('img')].filter((i) => i.naturalWidth > 0).length,
  numbers: root.querySelectorAll('.pc b, .cell b').length,
})

const browser = await chromium.launch()
const errors = []
const open = async (o) => {
  const {page} = await openDemo(browser, errors, {contents: false, ...o})
  await page.click('#bar [data-view="studio"]')
  await page.getByRole('button', {name: /Halfmoon Coffee/}).first().click()
  await page.locator('[data-go-present]').waitFor()
  await page.waitForTimeout(1000)
  return page
}

const computer = async () => {
  const page = await open({viewport: {width: 1440, height: 900}})
  check('the button says Presentation', (await page.locator('[data-go-present]').innerText()).trim() === 'Presentation')
  const count = async () => Number((await page.locator('[data-page-of]').innerText()).match(/of (\d+)/)[1])
  for (const [name, std] of [['3:2', true], ['16:9', false]]) {
    await page.getByRole('button', {name, exact: true}).click()
    await page.waitForTimeout(500)
    const n = await count()
    await page.locator('[data-go-present]').click()
    const stage = page.frameLocator('[data-present] iframe')
    await stage.locator('.room-present .fr').waitFor()
    eq(`${name}: Presentation shows the shape and the pages of the bar`, [await stage.locator('.room-present .fr.std').count() > 0, (await stage.locator('.pbtns span').innerText())], [std, `1 / ${n}`])
    const frame = page.frames().find((f) => f.parentFrame() && f !== page.mainFrame() && f.name() === '' && f.url() === 'about:srcdoc' && f) && (await (await page.$('[data-present] iframe')).contentFrame())
    await frame.evaluate(() => { window.printed = 0; window.print = () => { window.printed++; window.named = [document.title, parent.document.title] } })
    await stage.locator('[data-present-pdf]').click()
    await frame.waitForFunction(() => window.printed === 1)
    const got = await stage.locator('.room-print').evaluate(inPrint)
    eq(`${name}: every page, no top line, no Yes or No`, [got.sheets, got.tops, got.buttons, got.frames], [n, 0, 0, 0])
    check(`${name}: every picture is there, with its number`, got.pictures > 15 && got.loaded === got.pictures && got.numbers === got.pictures, JSON.stringify(got))
    check(`${name}: the video is a link`, /^https:\/\/www\.loom\.com\/share\//.test(got.video ?? ''), got.video)
    eq(`${name}: the file is named after the room and the update`, await frame.evaluate(() => window.named), ['Halfmoon Coffee, Update 2', 'Halfmoon Coffee, Update 2'])
    await frame.evaluate(() => window.dispatchEvent(new Event('afterprint')))
    check(`${name}: afterwards Presentation is as it was`, await stage.locator('.room-print').count() === 0 && await stage.locator('.room-present').count() === 1 && !(await page.title()).includes('Update 2'))
    await page.waitForTimeout(600)
    await stage.locator('[data-present-go="close"]').click()
    await page.locator('[data-present][role=dialog]').waitFor({state: 'detached'})
  }
  await page.close()
}

/* a finger: a tab of its own, which is also where the sheets themselves can be counted */
const phone = async () => {
  const page = await open({viewport: {width: 390, height: 844}, mobile: true})
  await page.context().addInitScript(() => { window.print = () => { document.documentElement.dataset.printed = '1' } })
  await page.locator('[data-go-present]').click()
  const stage = page.frameLocator('[data-present] iframe')
  await stage.locator('[data-present-pdf]').waitFor()
  const n = Number((await stage.locator('.pbtns span').innerText()).split('/')[1])
  const [tab] = await Promise.all([page.waitForEvent('popup'), stage.locator('[data-present-pdf]').click()])
  await tab.locator('.room-print').waitFor({state: 'attached'})
  const state = () => tab.evaluate(() => ({printed: !!document.documentElement.dataset.printed, title: document.title, missing: [...document.images].filter((i) => !i.naturalWidth).length, fonts: document.fonts.status}))
  for (let i = 0; i < 100 && !(await state()).printed; i++) await new Promise((r) => setTimeout(r, 200))
  eq('a phone: the tab asks to be printed, its pictures in it', await state(), {printed: true, title: 'Halfmoon Coffee, Update 2', missing: 0, fonts: 'loaded'})
  await tab.addStyleTag({content: '@page{margin:2cm 1.8cm}'}) // the site's own, which a client's page has too
  eq('a phone: the PDF has a sheet for every page, 16:9', sheets(await tab.pdf({preferCSSPageSize: true})), {count: n, sizes: ['893x504']})
  await page.close()
}
await Promise.all([computer(), phone()])
eq('no page errors', errors, [])
await browser.close()
done()
