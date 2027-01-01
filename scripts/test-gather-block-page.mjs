/*
  The Gather block on a page (src/components/GatherBlock.astro, the style
  guide's fixture: a real project's pieces, opening with the first).

  Chris: "clickable, but also able to be set". So: it opens with its first
  piece large and the rest gathered beside it; a click makes another piece
  the centre and the caption follows; clicking the open piece goes back;
  Escape too; the keyboard opens pieces; on a phone the opened piece runs
  the width with the rest under it. Nothing overlaps, every row reaches both
  edges.

  Usage: node scripts/test-gather-block-page.mjs [base-url]
*/
import {chromium} from 'playwright'
import {checker} from './lib/check.mjs'

const BASE = (process.argv[2] ?? 'https://preview.rumeau-design-co.pages.dev').replace(/\/$/, '')
const {check, failures} = checker()

const read = (page) =>
  page.evaluate(() => {
    const block = document.querySelector('[data-gather]')
    const stage = block.querySelector('.gather-block__stage')
    const s = stage.getBoundingClientRect()
    const tiles = [...stage.querySelectorAll('.gather-block__tile')].map((t) => {
      const r = t.getBoundingClientRect()
      return {id: t.dataset.piece, x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height, open: t.classList.contains('is-open'), pressed: t.getAttribute('aria-pressed')}
    })
    let overlaps = 0
    for (let i = 0; i < tiles.length; i++)
      for (let j = i + 1; j < tiles.length; j++) {
        const a = tiles[i]
        const b = tiles[j]
        if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1.5) overlaps++
      }
    return {laid: stage.classList.contains('is-laid'), width: s.width, height: s.height, tiles, overlaps, title: block.querySelector('.gather-block__title')?.textContent ?? ''}
  })

const rowsOf = (tiles) => {
  const out = []
  for (const t of [...tiles].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const r = out.find((x) => Math.abs(x.y - t.y) < 1.5 && Math.abs(x.h - t.h) < 1.5)
    if (r) r.items.push(t)
    else out.push({y: t.y, h: t.h, items: [t]})
  }
  return out
}
const flush = (rows, x0, x1) => rows.every((r) => Math.abs(Math.min(...r.items.map((t) => t.x)) - x0) < 2 && Math.abs(Math.max(...r.items.map((t) => t.x + t.w)) - x1) < 1.5)

const browser = await chromium.launch()
async function open(w, h) {
  const page = await browser.newPage({viewport: {width: w, height: h}})
  await page.goto(`${BASE}/style-guide/`, {waitUntil: 'domcontentloaded', timeout: 60_000})
  await page.waitForSelector('[data-gather] .gather-block__stage.is-laid', {timeout: 30_000})
  await page.locator('[data-gather]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  return page
}

// Desktop.
{
  const page = await open(1440, 900)
  const r = await read(page)
  const a = r.tiles.find((t) => t.open)
  check('desktop: laid out by the script', r.laid)
  check('desktop: opens with its first piece', a && a.id === r.tiles[0].id)
  check('desktop: the opened piece on the left, about 45% wide', a && a.x < 1 && a.w > r.width * 0.3 && a.w < r.width * 0.5, a && `${Math.round(a.w)} of ${Math.round(r.width)}`)
  const beside = r.tiles.filter((t) => !t.open && t.y < a.y + a.h - 1)
  check('desktop: the rest beside it, on its side', beside.length > 0 && beside.every((t) => t.x >= a.x + a.w - 1))
  check('desktop: rows beside it reach both edges of the side', flush(rowsOf(beside), a.w, r.width))
  check('desktop: nothing overlaps', r.overlaps === 0, String(r.overlaps))
  check('desktop: the caption names the opened piece', r.title.length > 0, r.title)

  // Pictures: the opened one sharp, the rest at tile size until opened.
  const files = await page.evaluate(() => [...document.querySelectorAll('[data-gather] .gather-block__tile')].map((t) => ({open: t.classList.contains('is-open'), srcset: t.querySelector('img')?.getAttribute('srcset') ?? '', up: t.querySelector('img')?.dataset.upgradeSrcset ?? ''})))
  const widest = (srcset) => Math.max(0, ...[...srcset.matchAll(/ (\d+)w/g)].map((m) => Number(m[1])))
  const small = files.filter((f) => !f.open)
  check('pictures: the rest come at tile size (600px or less)', small.every((f) => widest(f.srcset) <= 600), small.map((f) => widest(f.srcset)).join(' '))

  // A piece in the right half opens on the right.
  const target = [...r.tiles].filter((t) => !t.open).sort((p, q) => q.x + q.w - (p.x + p.w))[0]
  await page.locator(`[data-gather] .gather-block__tile[data-piece="${target.id}"]`).click()
  await page.waitForTimeout(700)
  const r2 = await read(page)
  const a2 = r2.tiles.find((t) => t.open)
  check('click: the clicked piece becomes the centre', a2 && a2.id === target.id && a2.pressed === 'true')
  check('click: only one piece is open', r2.tiles.filter((t) => t.open).length === 1)
  check('click: the caption follows', r2.title !== r.title, `${r.title} -> ${r2.title}`)
  check('click: nothing overlaps', r2.overlaps === 0)
  check('click: a piece in the right half opens on the right', a2 && Math.abs(a2.x + a2.w - r2.width) < 1.5, a2 && `${Math.round(a2.x)}+${Math.round(a2.w)} of ${Math.round(r2.width)}`)
  const sharp = await page.evaluate((id) => document.querySelector(`[data-gather] .gather-block__tile[data-piece="${id}"] img`)?.dataset.upgraded ?? '', target.id)
  check('click: the opened picture sharpens', sharp === '1' || sharp === 'none', sharp)

  await page.locator(`[data-gather] .gather-block__tile[data-piece="${target.id}"]`).click()
  await page.waitForTimeout(700)
  const r3 = await read(page)
  check('click the open piece: back to the piece it opens with', r3.tiles.find((t) => t.open)?.id === r.tiles[0].id)

  await page.locator(`[data-gather] .gather-block__tile[data-piece="${target.id}"]`).click()
  await page.waitForTimeout(700)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  const r4 = await read(page)
  check('Escape: back to the piece it opens with', r4.tiles.find((t) => t.open)?.id === r.tiles[0].id)
  const a4 = r4.tiles.find((t) => t.open)
  check('Escape: on the side it opens on', a4 && a4.x < 1)

  /* Escape is the block's own: with the cursor outside it, the opened piece stays */
  await page.locator(`[data-gather] .gather-block__tile[data-piece="${target.id}"]`).click()
  await page.waitForTimeout(700)
  await page.evaluate(() => document.activeElement?.blur())
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  check('Escape: outside the block it does nothing', (await read(page)).tiles.find((t) => t.open)?.id === target.id)

  const other = r.tiles[2].id
  await page.locator(`[data-gather] .gather-block__tile[data-piece="${other}"]`).focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(700)
  const r5 = await read(page)
  check('keyboard: Enter opens the focused piece', r5.tiles.find((t) => t.open)?.id === other)
  await page.close()
}

// Phone.
{
  const page = await open(390, 844)
  const r = await read(page)
  const a = r.tiles.find((t) => t.open)
  check('phone: the opened piece runs the width', a && Math.abs(a.w - r.width) < 1.5)
  const rest = r.tiles.filter((t) => !t.open)
  check('phone: the rest under it', rest.every((t) => t.y >= a.y + a.h - 1))
  check('phone: rows reach both edges', flush(rowsOf(rest), 0, r.width))
  check('phone: nothing overlaps', r.overlaps === 0)
  await page.close()
}

await browser.close()
console.log('')
if (failures()) {
  console.log(`${failures()} check(s) failed.`)
  process.exit(1)
}
console.log('The Gather block behaves as asked.')
