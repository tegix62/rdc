/*
  With a piece open on the portfolio grid: both size buttons still work, and
  Shuffle closes the piece so the new order is the one that stays.

  Usage: node scripts/test-portfolio-open.mjs [base-url]
*/
import {chromium} from 'playwright'
import {checker} from './lib/check.mjs'

const {check, done} = checker()
const BASE = (process.argv[2] ?? 'https://preview.rumeau-design-co.pages.dev').replace(/\/$/, '')
const browser = await chromium.launch()

for (const [name, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]]) {
  const page = await browser.newPage({viewport: {width, height}})
  const go = async () => {
    await page.goto(`${BASE}/portfolio`, {waitUntil: 'load'})
    await page.waitForSelector('#pf-grid.is-laid-out, #pf-grid .pf-item[style*="position"]', {timeout: 30_000})
    await page.waitForTimeout(1500)
  }
  const state = () => page.evaluate(() => {
    const shown = [...document.querySelectorAll('#pf-grid .pf-item')].filter((el) => el.offsetParent)
    return {
      open: shown.filter((el) => el.classList.contains('is-expanded')).length,
      order: [...document.querySelectorAll('#pf-grid .pf-item')].map((el) => el.dataset.slug ?? '').join(),
      // The usual width of a tile that is neither open nor one of its set: the columns, as a width.
      column: ((w) => w.sort((a, z) => a - z)[w.length >> 1])(shown.filter((el) => !el.matches('.is-expanded, .is-sibling')).map((el) => Math.round(el.getBoundingClientRect().width))),
    }
  })
  /* A project's piece with others to gather, clicked near its picture's corner (the middle may be a play button). */
  const openOne = async () => {
    await page.locator('#pf-grid .pf-item[data-slug="two-point-oh"] .pf-item__img').click({position: {x: 6, y: 6}})
    await page.waitForTimeout(2500)
  }
  const press = async (id) => { await page.locator(id).click(); await page.waitForTimeout(2000) }

  await go()
  await openOne()
  let at = await state()
  check(`${name}: the piece opens`, at.open === 1, `${at.open} open`)
  if (await page.locator('#pf-plus').isVisible()) {
    const start = at.column
    await press('#pf-plus')
    const bigger = (await state()).column
    await press('#pf-minus')
    const back = (await state()).column
    await press('#pf-minus')
    const smaller = await state()
    check(`${name}: with a piece open, + makes the tiles larger`, bigger > start, `${start} to ${bigger}`)
    check(`${name}: and - brings them back`, back === start, `${back}, was ${start}`)
    check(`${name}: and - again makes them smaller, the piece still open`, smaller.column < start && smaller.open === 1, `${start} to ${smaller.column}, ${smaller.open} open`)
  }

  await go()
  const dealt = (await state()).order
  await openOne()
  await press('#pf-shuffle')
  at = await state()
  check(`${name}: Shuffle closes the open piece`, at.open === 0, `${at.open} open`)
  check(`${name}: and shuffles`, at.order !== dealt)
  const shuffled = at.order
  await openOne()
  await openOne()
  at = await state()
  check(`${name}: the next open and close keeps the shuffled order`, at.open === 0 && at.order === shuffled)
  check(`${name}: and Back stays on the portfolio`, /\/portfolio/.test(page.url()), page.url())
  await page.close()
}

await browser.close()
done()
