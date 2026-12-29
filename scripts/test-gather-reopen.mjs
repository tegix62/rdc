/*
  A piece opens the same way the second time.

  The December 2026 audit opened the same piece twice on one page and got a
  different set layout 5 times in 26, at both 1440 and 1920. Fresh loads
  agreed with each other every time, so the cause is state that closing a
  gather leaves behind, not timing. A visitor browsing - open, close, open
  another - is exactly the person who would see it.

  For one piece of each project: open it on a fresh page; on a second fresh
  page, open and close two other projects' pieces first, then open it. The
  two set layouts must match (each tile's piece, left, top and width,
  relative to the grid). Then the same after one press of Shuffle on both
  pages, so neither starts from the build's order - the claim is "reopened
  matches fresh", not "matches the build".

  Usage: node scripts/test-gather-reopen.mjs [base-url]
*/
import {chromium} from 'playwright'

const BASE = (process.argv[2] ?? 'https://preview.rumeau-design-co.pages.dev').replace(/\/$/, '')
let failures = 0
const failed = []
const check = (name, ok, detail = '') => {
  if (!ok) {
    failures++
    failed.push(`${name}${detail ? ` - ${detail}` : ''}`)
  }
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const browser = await chromium.launch()

async function fresh(shuffle) {
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}})
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('pf-demo-shown', '1')
    } catch {}
    // Shuffle's rotation is random: pinned, so both pages shuffle alike.
    let s = 7
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  })
  await page.goto(`${BASE}/portfolio/`, {waitUntil: 'domcontentloaded', timeout: 60_000})
  await page.waitForSelector('#pf-grid .pf-item', {state: 'visible', timeout: 30_000})
  await page.waitForTimeout(2000)
  if (shuffle) {
    await page.evaluate(() => document.querySelector('#pf-shuffle')?.click())
    await page.waitForTimeout(1500)
  }
  return {ctx, page}
}

const open = async (page, id) => {
  const tile = page.locator(`#pf-grid .pf-item[data-piece="${id}"]`)
  await tile.scrollIntoViewIfNeeded()
  await tile.locator('.pf-item__img').click({timeout: 8000})
  await page.waitForTimeout(2500)
}
// Close as a visitor does: a click on the open picture. An open video piece has its play button on the middle of
// the picture (the click there plays it), so the click is near the picture's corner, off the button. Which piece
// comes first in a project changes from build to build, so a video only sometimes lands here.
const close = async (page) => {
  await page.locator('#pf-grid .pf-item.is-expanded .pf-item__img').click({timeout: 8000, position: {x: 12, y: 12}})
  await page.waitForTimeout(1500)
  if (await page.locator('#pf-grid .pf-item.is-expanded').count()) throw new Error('an opened piece did not close')
}
const signature = (page) =>
  page.evaluate(() => {
    const g = document.querySelector('#pf-grid').getBoundingClientRect()
    return [...document.querySelectorAll('#pf-grid .pf-item.is-sibling, #pf-grid .pf-item.is-expanded, #pf-grid .pf-item.is-card')]
      .map((e) => {
        const r = e.getBoundingClientRect()
        return [e.dataset.piece, Math.round(r.left - g.left), Math.round(r.top - g.top), Math.round(r.width)].join(',')
      })
      .sort()
      .join(';')
  })

// One piece per project, and per project two others to open first.
const {ctx: c0, page: p0} = await fresh(false)
const byProject = await p0.evaluate(() => {
  const by = {}
  for (const el of document.querySelectorAll('#pf-grid .pf-item')) {
    const h = el.querySelector('.pf-item__jump')?.getAttribute('href')
    if (h && el.dataset.piece && !el.classList.contains('pf-item--study') && getComputedStyle(el).display !== 'none') (by[h] ??= []).push(el.dataset.piece)
  }
  return by
})
await c0.close()
const projects = Object.keys(byProject)
console.log(`${BASE}/portfolio - ${projects.length} projects\n`)

for (const shuffle of [false, true]) {
  for (const [i, h] of projects.entries()) {
    const ids = byProject[h]
    const id = ids[Math.floor(ids.length / 2)]
    const others = [projects[(i + 1) % projects.length], projects[(i + 2) % projects.length]].filter((x) => x !== h).map((x) => byProject[x][0])
    const label = `${shuffle ? 'after Shuffle: ' : ''}${h} (${id})`
    try {
      const a = await fresh(shuffle)
      await open(a.page, id)
      const sigA = await signature(a.page)
      await a.ctx.close()
      const b = await fresh(shuffle)
      for (const o of others) {
        await open(b.page, o)
        await close(b.page)
      }
      await open(b.page, id)
      const sigB = await signature(b.page)
      await b.ctx.close()
      const diff = () => {
        const a = new Set(sigA.split(';'))
        const b = new Set(sigB.split(';'))
        return `fresh only: ${[...a].filter((x) => !b.has(x)).slice(0, 3).join(' ')} | reopened only: ${[...b].filter((x) => !a.has(x)).slice(0, 3).join(' ')}`
      }
      // Within a pixel: an opened piece loads a sharper picture whose box can round a fraction of a
      // pixel differently, and that fraction can surface as 1px further down its column. The bug this
      // guards against moved whole sets sideways or by 12px.
      const near = (x, y) => {
        const pa = x.split(';').map((r) => r.split(','))
        const pb = new Map(y.split(';').map((r) => { const f = r.split(','); return [f[0], f.slice(1).map(Number)] }))
        return pa.length === pb.size && pa.every(([id, ...v]) => pb.has(id) && v.every((n, i) => Math.abs(Number(n) - pb.get(id)[i]) <= 1))
      }
      check(`${label} reopens the same`, sigA.length > 0 && near(sigA, sigB), near(sigA, sigB) ? '' : diff())
    } catch (e) {
      check(`${label} could be opened`, false, String(e.message ?? e).split('\n')[0].slice(0, 100))
    }
  }
}

await browser.close()
console.log('')
if (failures) {
  console.log(`${failures} check(s) failed:`)
  for (const f of failed) console.log(`FAIL  ${f}`)
  process.exit(1)
}
console.log('Every piece reopens exactly as it first opened.')
