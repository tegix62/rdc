/*
  The shared gather: every view opens a piece the way the Merch view opens a
  shirt (see THE SHARED GATHER in portfolio.astro). Preview only.

  Chris: "we've now developed merch category better than the others - what
  can we do to match the presentation/efficacy", then "start with 1 on
  preview".

  For the All grid at two desktop widths and a phone (the Type/Lettering
  view this also covered was removed, see DEAD.md): the opened piece at its
  size, the project's block beside it (under it on a phone), the whole set
  inside the window, nothing overlapping, the rest in level rows, the tiles
  outside the set exactly as wide as before - and closing puts the resting
  grid back.

  Usage: node scripts/test-shared-gather.mjs [base-url]
*/
import {chromium} from 'playwright'

const BASE = (process.argv[2] ?? 'https://preview.rumeau-design-co.pages.dev').replace(/\/$/, '')
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const browser = await chromium.launch()
async function open(w, h) {
  const page = await browser.newPage({viewport: {width: w, height: h}})
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('pf-demo-shown', '1')
    } catch {}
  })
  await page.goto(`${BASE}/portfolio`, {waitUntil: 'domcontentloaded', timeout: 60_000})
  await page.waitForSelector('#pf-grid .pf-item', {state: 'visible', timeout: 30_000})
  await page.waitForTimeout(2500)
  return page
}

// The visible piece (not a case study tile) whose project is biggest.
const pickPiece = (page, sel) =>
  page.evaluate((sel) => {
    const all = Array.from(document.querySelectorAll('#pf-grid .pf-item'))
    const href = (el) => el.querySelector('.pf-item__jump')?.getAttribute('href')
    const shown = all.filter((el) => getComputedStyle(el).display !== 'none' && (!sel || el.matches(sel)))
    const size = (h) => all.filter((x) => href(x) === h).length
    const best = shown
      .filter((el) => href(el) && !el.classList.contains('pf-item--study') && all.some((x) => x.querySelector('.pf-card') && href(x) === href(el)))
      .sort((a, b) => size(href(b)) - size(href(a)))[0]
    return best ? {i: all.indexOf(best), h: href(best), n: size(href(best))} : null
  }, sel)

const measure = (page) =>
  page.evaluate(() => {
    const grid = document.querySelector('#pf-grid')
    const g = grid.getBoundingClientRect()
    const opened = grid.querySelector('.pf-item.is-expanded')
    const card = grid.querySelector('.pf-item.is-card')
    // Held pieces are hidden, waiting behind the block's "+N": not laid out, so not measured.
    const shown = Array.from(grid.querySelectorAll('.pf-item')).filter((el) => getComputedStyle(el).display !== 'none' && !el.classList.contains('is-held'))
    const set = shown.filter((el) => el.classList.contains('is-sibling'))
    const boxes = shown.map((el) => el.getBoundingClientRect())
    let overlaps = 0
    for (let a = 0; a < boxes.length; a++)
      for (let z = a + 1; z < boxes.length; z++) {
        const w = Math.min(boxes[a].right, boxes[z].right) - Math.max(boxes[a].left, boxes[z].left)
        const h = Math.min(boxes[a].bottom, boxes[z].bottom) - Math.max(boxes[a].top, boxes[z].top)
        if (w > 2 && h > 2) overlaps++
      }
    const o = opened?.getBoundingClientRect()
    const c = card?.getBoundingClientRect()
    // Rows of the rest: every piece in a row the same height.
    const rest = set.filter((el) => el.classList.contains('is-minor')).map((el) => el.getBoundingClientRect())
    const rows = []
    for (const b of rest) {
      const r = rows.find((x) => Math.abs(x.top - b.top) < 2)
      if (r) r.h.push(b.height)
      else rows.push({top: b.top, h: [b.height]})
    }
    const uneven = rows.filter((r) => Math.max(...r.h) - Math.min(...r.h) > 2).length
    return {
      cluster: grid.classList.contains('is-cluster'),
      openedShare: o ? o.width / g.width : 0,
      // A photograph at least 1.25 times as wide as tall opens at four
      // tiles - not a mark, with the block beside it and no shots of its
      // own, and only if it fits the window at four (see opensWide).
      openedWide: (() => {
        if (!opened || opened.classList.contains('pf-item--mark') || opened.dataset.wide !== undefined) return false
        // A project's own tile keeps three, whatever its shape.
        if (opened.classList.contains('pf-item--study')) return false
        if (!grid.querySelector('.pf-item.is-card.is-card--beside') || grid.querySelector('.pf-item.is-near')) return false
        const img = opened.querySelector('.pf-item__img')
        const a = Number(img?.getAttribute('width')) / Number(img?.getAttribute('height'))
        return a >= 1.25 && ((grid.clientWidth * 4) / 7) / a + 110 <= innerHeight
      })(),
      beside: !!(o && c) && (Math.abs(c.left - o.right) < 3 || Math.abs(c.right - o.left) < 3) && Math.abs(c.top - o.top) < 3,
      under: !!(o && c) && Math.abs(c.top - o.bottom) < 3 && c.width > g.width - 6,
      setN: set.length,
      outside: set.filter((el) => {
        const b = el.getBoundingClientRect()
        return b.bottom > innerHeight + 1 || b.top < -1
      }).length,
      shirtFits: !!o && o.top >= -1 && o.bottom <= innerHeight + 1,
      overlaps,
      rows: rows.length,
      uneven,
      end: !!grid.querySelector('.pf-item.pf-end'),
      shownN: shown.length,
    }
  })

/*
  THE SIDE, FILLED (gather styles, December 2026). Desktop: every piece of
  the set in the side beside the opened piece - nothing above it, nothing
  beneath (Chris) - and each row reaching both edges of the side. Phone: the
  rows reach both screen edges and the set stays a small cluster under the
  block. Held pieces are counted on the block's button.
*/
const sideCheck = (page) =>
  page.evaluate(() => {
    const grid = document.querySelector('#pf-grid')
    const g = grid.getBoundingClientRect()
    const box = (el) => { const b = el.getBoundingClientRect(); return {l: b.left - g.left, t: b.top - g.top, r: b.right - g.left, b: b.bottom - g.top} }
    const o = box(grid.querySelector('.pf-item.is-expanded'))
    const cardEl = grid.querySelector('.pf-item.is-card')
    const c = cardEl ? box(cardEl) : null
    const set = [...grid.querySelectorAll('.pf-item.is-sibling')].filter((el) => !el.matches('.is-card, .is-expanded, .pf-end, .is-held') && getComputedStyle(el).display !== 'none')
    const rows = []
    for (const el of set) { const b = box(el); const r = rows.find((x) => Math.abs(x.t - b.t) < 2); if (r) { r.l = Math.min(r.l, b.l); r.r = Math.max(r.r, b.r) } else rows.push({t: b.t, l: b.l, r: b.r}) }
    const phone = o.r - o.l > g.width - 4
    const side = phone ? {l: 0, r: g.width} : c && c.l < o.l ? {l: 0, r: o.l} : {l: o.r, r: g.width}
    const top = c ? c.b : o.b
    const outside = set.filter((el) => { const b = box(el); return b.t < top - 2 || (!phone && (b.b > o.b + 2 || b.l < side.l - 2 || b.r > side.r + 2)) }).length
    const ragged = rows.filter((r) => Math.abs(r.l - side.l) > 2 || Math.abs(r.r - side.r) > 2).length
    const held = grid.querySelectorAll('.pf-item.is-held').length
    const count = (cardEl?.querySelector('.pf-card__more')?.textContent || '').trim()
    const setBottom = set.length ? Math.max(...set.map((el) => box(el).b)) : top
    return {outside, ragged, rows: rows.length, held, count, phone, clusterH: Math.round(setBottom - top), win: innerHeight}
  })

/*
  THE CAPTION AND THE BLOCK'S PICTURE (tidy-ups, December 2026). The audit
  found the last line of credits sitting on the opened piece's bottom
  border, a long name cut off on a phone ("ITC Be..."), and the block's
  picture starting 8, 12 or 18px in, depending on its shape, against the
  rows' one edge.
*/
const tidyCheck = (page) =>
  page.evaluate(() => {
    const grid = document.querySelector('#pf-grid')
    const opened = grid.querySelector('.pf-item.is-expanded')
    const credits = opened?.querySelector('.pf-item__label-credits')
    const frame = opened?.querySelector('.pf-item__frame') ?? opened
    const out = {hasCredits: !!credits}
    if (credits) {
      const names = [...credits.querySelectorAll('.pf-item__credit')]
      const bottom = Math.max(...names.map((n) => n.getBoundingClientRect().bottom).filter((b) => b <= credits.getBoundingClientRect().bottom + 1))
      out.clearance = Math.round(frame.getBoundingClientRect().bottom - bottom)
      // Every name wholly inside the box (scrollHeight misreads a line-clamped box by a couple of px).
      const cb = credits.getBoundingClientRect()
      out.cut = names.some((n) => { const q = n.getBoundingClientRect(); return q.right > cb.right + 1 || q.bottom > cb.bottom + 1 })
    }
    // Where the block's picture visibly starts (object-fit: contain, positioned by object-position).
    const thumb = grid.querySelector('.pf-item.is-card .pf-item__img')
    const firstRow = [...grid.querySelectorAll('.pf-item.is-sibling')].filter((el) => !el.matches('.is-card, .is-expanded, .pf-end, .is-held')).map((el) => el.querySelector('.pf-item__img')?.getBoundingClientRect()).filter(Boolean).sort((a, b) => a.top - b.top || a.left - b.left)[0]
    if (thumb && firstRow) {
      // The picture is drawn inside the element's content box: its padding first.
      const cs = getComputedStyle(thumb)
      const b = thumb.getBoundingClientRect()
      const r = {left: b.left + parseFloat(cs.paddingLeft), width: b.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), height: b.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)}
      const ar = thumb.naturalWidth && thumb.naturalHeight ? thumb.naturalWidth / thumb.naturalHeight : Number(thumb.getAttribute('width')) / Number(thumb.getAttribute('height'))
      const cw = Math.min(r.width, r.height * ar)
      const px = parseFloat(cs.objectPosition.split(' ')[0]) / 100
      out.thumbLeft = Math.round(r.left + (r.width - cw) * (Number.isFinite(px) ? px : 0.5))
      out.rowLeft = Math.round(firstRow.left)
    }
    return out
  })

// Widths of resting tiles outside the set, by slug, to compare across the open.
const restingWidths = (page, h) =>
  page.evaluate((h) => {
    const out = {}
    for (const el of document.querySelectorAll('#pf-grid .pf-item')) {
      if (getComputedStyle(el).display === 'none') continue
      if (el.querySelector('.pf-item__jump')?.getAttribute('href') === h) continue
      out[el.dataset.piece] = Math.round(el.getBoundingClientRect().width)
    }
    return out
  }, h)

// ---------------------------------------------------------------- the All grid
for (const [w, h] of [[1440, 900], [1920, 1080]]) {
  const page = await open(w, h)
  const pick = await pickPiece(page, null)
  console.log(`\n${w}px All grid: opening a piece of ${pick?.h} (${pick?.n} pieces)`)
  if (!pick) {
    check('a piece with a project block exists', false)
    await page.close()
    continue
  }
  const before = await restingWidths(page, pick.h)
  const tile = page.locator('#pf-grid .pf-item').nth(pick.i)
  await tile.scrollIntoViewIfNeeded()
  await tile.locator('.pf-item__img').click()
  await page.waitForTimeout(3500)
  const r = await measure(page)
  check(`${w}px: the shared gather is on`, r.cluster)
  const tilesWanted = r.openedWide ? 4 : 3
  check(
    `${w}px: the opened piece is ${tilesWanted === 4 ? 'four tiles of seven (it is wide)' : 'three tiles of seven'}`,
    Math.abs(r.openedShare - tilesWanted / 7) < 0.02,
    `${(r.openedShare * 7).toFixed(2)} tiles`,
  )
  check(`${w}px: the project's block beside it, level with its top`, r.beside)
  check(`${w}px: the whole set inside the window`, r.outside === 0, `${r.setN} pieces, ${r.outside} outside`)
  check(`${w}px: nothing overlapping`, r.overlaps === 0, `${r.overlaps}`)
  check(`${w}px: the rest in level rows`, r.uneven === 0, `${r.rows} rows, ${r.uneven} uneven`)
  const td = await tidyCheck(page)
  if (td.hasCredits) {
    check(`${w}px: room under the last line of credits`, td.clearance >= 8, `${td.clearance}px`)
    check(`${w}px: no credit cut off`, !td.cut)
  }
  if (td.thumbLeft !== undefined) check(`${w}px: the block's picture on the rows' left edge`, Math.abs(td.thumbLeft - td.rowLeft) <= 1, `picture at ${td.thumbLeft}, rows at ${td.rowLeft}`)
  const sd = await sideCheck(page)
  check(`${w}px: nothing above or beneath the opened piece`, sd.outside === 0, `${sd.outside} outside the side`)
  check(`${w}px: every row reaches both edges of the side`, sd.ragged === 0, `${sd.ragged} of ${sd.rows} rows short`)
  check(`${w}px: held pieces counted on the block`, sd.held === 0 ? sd.count === '' : sd.count === `+${sd.held}`, `${sd.held} held, button says "${sd.count}"`)
  // A later layout pass (here a resize) must not leave pieces hidden, or a count, from an earlier one.
  if (w === 1920) {
    await page.setViewportSize({width: 1440, height: 900})
    await page.waitForTimeout(2500)
    const after2 = await sideCheck(page)
    check('1920 -> 1440: no stale held pieces or count after a relayout', after2.held === 0 ? after2.count === '' : after2.count === `+${after2.held}`, `${after2.held} held, button "${after2.count}"`)
    await page.setViewportSize({width: 1920, height: 1080})
    await page.waitForTimeout(2500)
  }
  const during = await restingWidths(page, pick.h)
  const changed = Object.keys(during).filter((k) => k in before && Math.abs(during[k] - before[k]) > 1).length
  check(`${w}px: tiles outside the set keep their width`, changed === 0, `${changed} changed`)
  await page.locator('#pf-grid .pf-item.is-expanded .pf-item__img').click()
  await page.waitForTimeout(1500)
  const after = await measure(page)
  const back = await restingWidths(page, '')
  const off = Object.keys(before).filter((k) => k in back && Math.abs(back[k] - before[k]) > 1).length
  check(`${w}px: closing puts the resting grid back`, !after.cluster && off === 0, `cluster ${after.cluster}, ${off} tiles changed width`)
  const leftover = await page.evaluate(() => ({held: document.querySelectorAll('#pf-grid .is-held, #pf-grid [inert]').length, more: document.querySelector('.pf-card__more')?.textContent?.trim() || ''}))
  check(`${w}px: closing brings held pieces back`, leftover.held === 0 && leftover.more === '', `${leftover.held} still held, button "${leftover.more}"`)
  await page.close()
}

// ---------------------------------------------------------------- phone
{
  const page = await open(390, 664)
  const pick = await pickPiece(page, null)
  console.log(`\nphone All grid: opening a piece of ${pick?.h}`)
  if (pick) {
    const tile = page.locator('#pf-grid .pf-item').nth(pick.i)
    await tile.scrollIntoViewIfNeeded()
    await tile.locator('.pf-item__img').click()
    await page.waitForTimeout(3500)
    const r = await measure(page)
    check('phone: the opened piece runs the width', r.openedShare > 0.97, `${Math.round(r.openedShare * 100)}%`)
    check('phone: the block directly under it as its caption', r.under)
    check('phone: the piece itself fits the screen', r.shirtFits)
    check('phone: the set ends on the project button', r.end)
    check('phone: nothing overlapping, rows level', r.overlaps === 0 && r.uneven === 0, `${r.overlaps} overlaps, ${r.uneven} uneven`)
    const tp = await tidyCheck(page)
    if (tp.hasCredits) {
      check('phone: room under the last line of credits', tp.clearance >= 8, `${tp.clearance}px`)
      check('phone: no credit cut off', !tp.cut)
    }
    const sp = await sideCheck(page)
    check('phone: every row reaches both screen edges', sp.ragged === 0, `${sp.ragged} of ${sp.rows} rows short`)
    check('phone: the set is a small cluster under the block', sp.clusterH <= sp.win * 0.6, `${sp.clusterH}px for a ${sp.win}px screen`)
  } else check('phone: a piece with a project block exists', false)
  await page.close()
}

await browser.close()
console.log('')
if (failures) {
  console.log(`${failures} check(s) failed.`)
  process.exit(1)
}
console.log('The shared gather behaves as asked.')
