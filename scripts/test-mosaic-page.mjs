/*
  The Mosaic block on a page (src/components/Mosaic.astro, the style guide's
  fixture), and Arrangement, Edge to edge and Links to on a media row.

  Mosaic: fills exactly one screen (the window's height) on desktop and on a
  phone and never scrolls inside itself; has no controls; a click grows that
  picture and the rest rearrange inside the same screen; a second click or
  Escape goes back. Media row: each arrangement draws every picture inside its
  box without overlap, stacks on a phone, edge to edge reaches both window
  edges, a linked picture links.

  Usage: node scripts/test-mosaic-page.mjs [base-url]   (default http://localhost:4321)
*/
import {chromium} from 'playwright'

const BASE = (process.argv[2] ?? 'http://localhost:4321').replace(/\/$/, '')
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const apart = (a, b) => a.x + a.w <= b.x + 1.5 || b.x + b.w <= a.x + 1.5 || a.y + a.h <= b.y + 1.5 || b.y + b.h <= a.y + 1.5

const read = (page) =>
  page.evaluate(() => {
    const block = document.querySelector('[data-mosaic]')
    const stage = block.querySelector('.mosaic__stage')
    const s = stage.getBoundingClientRect()
    const tiles = [...stage.querySelectorAll('.mosaic__tile')].map((t) => {
      const r = t.getBoundingClientRect()
      return {id: t.dataset.piece, x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height, open: t.classList.contains('is-open'), pressed: t.getAttribute('aria-pressed')}
    })
    return {laid: stage.classList.contains('is-laid'), w: s.width, h: s.height, scrollH: stage.scrollHeight, vh: innerHeight, vw: innerWidth, tiles, controls: block.querySelectorAll('select, input, a[href], button:not(.mosaic__tile)').length}
  })

const browser = await chromium.launch()
for (const [name, viewport] of [['desktop', {width: 1440, height: 820}], ['phone', {width: 390, height: 780}]]) {
  const ctx = await browser.newContext({viewport, hasTouch: name === 'phone', isMobile: name === 'phone'})
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(`${BASE}/style-guide`, {waitUntil: 'load'})
  await page.locator('[data-mosaic]').scrollIntoViewIfNeeded()
  await page.waitForSelector('.mosaic__stage.is-laid')
  await page.waitForTimeout(500)
  let s = await read(page)
  check(`${name}: laid out`, s.laid && s.tiles.length >= 6, `${s.tiles.length} pictures`)
  check(`${name}: exactly one screen high`, Math.abs(s.h - s.vh) <= 1, `${s.h} of ${s.vh}`)
  check(`${name}: the window's width`, Math.abs(s.w - s.vw) <= 1, `${s.w} of ${s.vw}`)
  check(`${name}: nothing runs past it, no scrolling inside`, s.scrollH <= s.h + 1 && s.tiles.every((t) => t.x >= -1 && t.y >= -1 && t.x + t.w <= s.w + 1 && t.y + t.h <= s.h + 1))
  check(`${name}: no overlap`, s.tiles.every((a, i) => s.tiles.every((b, j) => i === j || apart(a, b))))
  check(`${name}: no controls`, s.controls === 0)
  const before = s.tiles
  const target = before[2]
  await page.locator('.mosaic__tile').nth(2).click()
  await page.waitForTimeout(700)
  s = await read(page)
  const grown = s.tiles.find((t) => t.id === target.id)
  check(`${name}: a click grows that picture`, grown.open && grown.pressed === 'true' && grown.w * grown.h > target.w * target.h * 1.5, `${Math.round(target.w * target.h)} to ${Math.round(grown.w * grown.h)}`)
  check(`${name}: and it is the largest`, s.tiles.every((t) => t.w * t.h <= grown.w * grown.h + 1))
  check(`${name}: the rest moved, still inside the same screen`, s.tiles.some((t) => t.id !== target.id && (Math.abs(t.x - before.find((b) => b.id === t.id).x) > 4 || Math.abs(t.y - before.find((b) => b.id === t.id).y) > 4)) && Math.abs(s.h - s.vh) <= 1 && s.tiles.every((t) => t.x >= -1 && t.y >= -1 && t.x + t.w <= s.w + 1 && t.y + t.h <= s.h + 1) && s.scrollH <= s.h + 1)
  check(`${name}: no overlap while open`, s.tiles.every((a, i) => s.tiles.every((b, j) => i === j || apart(a, b))))
  await page.locator('.mosaic__tile.is-open').click()
  await page.waitForTimeout(700)
  s = await read(page)
  check(`${name}: a second click closes it`, !s.tiles.some((t) => t.open) && JSON.stringify(s.tiles.map((t) => [t.id, Math.round(t.x), Math.round(t.y)])) === JSON.stringify(before.map((t) => [t.id, Math.round(t.x), Math.round(t.y)])))
  await page.locator('.mosaic__tile').nth(4).click()
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  s = await read(page)
  check(`${name}: Escape closes it`, !s.tiles.some((t) => t.open))

  // The media rows: arrangements, edge to edge, a link.
  for (const arr of ['grid', 'cluster', 'gather', 'gatherL']) {
    const row = page.locator('.media-row').filter({has: page.locator(`h2:text-is("Arrangement: ${arr}")`)})
    const fill = row.locator('.media-row__fill')
    check(`${name}: arrangement ${arr} is drawn`, (await fill.count()) === 1)
    await fill.scrollIntoViewIfNeeded()
    const boxes = await fill.evaluate((el) => [...el.children].map((c) => {
      const r = c.getBoundingClientRect()
      return {x: r.left, y: r.top, w: r.width, h: r.height}
    }))
    check(`${name}: ${arr} places all four pictures, none over another`, boxes.length === 4 && boxes.every((a, i) => boxes.every((b, j) => i === j || apart(a, b))))
    if (name === 'phone') check(`${name}: ${arr} stacks in reading order`, boxes.every((b, i) => i === 0 || b.y >= boxes[i - 1].y + boxes[i - 1].h - 1) && boxes.every((b) => b.w > 300))
    else {
      const ar = await fill.evaluate((el) => el.getBoundingClientRect())
      check(`${name}: ${arr} stays inside its box`, boxes.every((b) => b.x >= ar.left - 1 && b.y >= ar.top - 1 && b.x + b.w <= ar.right + 1 && b.y + b.h <= ar.bottom + 1))
    }
  }
  const edge = page.locator('.media-row--bleed').first()
  await edge.scrollIntoViewIfNeeded()
  const eb = await edge.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const first = el.querySelector('.media-row__item').getBoundingClientRect()
    const last = [...el.querySelectorAll('.media-row__item')].pop().getBoundingClientRect()
    return {left: r.left, right: innerWidth - r.right, firstLeft: first.left, lastRight: innerWidth - last.right, scroll: document.documentElement.scrollWidth - innerWidth}
  })
  check(`${name}: edge to edge reaches both window edges`, Math.abs(eb.left) <= 1 && Math.abs(eb.right) <= 1, JSON.stringify(eb))
  if (name === 'desktop') check(`${name}: and its pictures do`, eb.firstLeft <= 2 && eb.lastRight <= 2, JSON.stringify(eb))
  check(`${name}: no sideways scroll`, eb.scroll <= 0)
  const link = edge.locator('a.media-row__go')
  check(`${name}: a linked picture links`, (await link.count()) === 1 && (await link.getAttribute('href')) === '/portfolio')
  check(`${name}: no page errors`, errors.length === 0, errors.join('; '))
  await ctx.close()
}
await browser.close()
console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
