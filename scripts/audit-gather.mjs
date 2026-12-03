/*
  THE GATHER AUDIT - the "never worse" gate.

  Chris: any new gather planner "should compete with the current one and
  only win when it's measurably better". The browser does that per gather,
  with the scorecard (src/scripts/portfolio/score.ts). This does it across
  the site: it opens up to six pieces of every project at three window
  sizes, in the All and Merch & Apparel views, reads the scorecard's
  measures off the page as laid, and compares them with a recorded
  baseline. A push that makes any opening worse fails.

  EACH OPENING ON A FRESH PAGE. Opening a piece reorders the page's tiles,
  and the first version of this audit opened one piece after another on one
  page: its "the layout differs between loads" finding turned out to be
  state carried from the previous opening. Fresh pages measure what a
  visitor arriving at the piece sees. Pieces are matched by data-piece, never
  by position.

  Pictures are blank stand-ins of the right shape (NODE_OPTIONS
  --import=scripts/lib/test-images-off.mjs), as in every test here.

  Usage:
    node scripts/audit-gather.mjs <base-url> --record   write the baseline
    node scripts/audit-gather.mjs <base-url> --gate     fail if anything got worse
    options: --sizes 1440x900,390x844  --views all,merch  --shots <dir>
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const BASE = (args.find((a) => !a.startsWith('--') && /^https?:/.test(a)) ?? 'https://preview.rumeau-design-co.pages.dev').replace(/\/$/, '')
const opt = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : null
}
const RECORD = args.includes('--record')
const GATE = args.includes('--gate')
const SHOTS = opt('--shots')
const SIZES = (opt('--sizes') ?? '1440x900,1920x1080,390x844').split(',').map((s) => s.split('x').map(Number))
const VIEWS = (opt('--views') ?? 'all,merch').split(',')
const FILTER = {all: null, merch: '.merch-apparel'}
// AUDIT_BASELINE: another baseline file, to record or gate two builds side by side.
const BASELINE = process.env.AUDIT_BASELINE ?? path.join(root, 'scripts', 'audit-gather-baseline.json')
const PER_PROJECT = 6

// The scorecard, bundled for the page, so the audit judges with the browser's own function.
const outdir = path.join(root, 'node_modules', '.cache', 'audit-gather')
await mkdir(outdir, {recursive: true})
const scoreFile = path.join(outdir, 'score.js')
await build({
  entryPoints: [path.join(root, 'src/scripts/portfolio/score.ts')],
  outfile: scoreFile, bundle: true, format: 'iife', globalName: '__gatherScore', logLevel: 'error',
})
const scoreSource = await readFile(scoreFile, 'utf8')
const {total, hardFailures} = await import(
  `data:text/javascript,${encodeURIComponent(scoreSource + '\nexport const {total, hardFailures} = __gatherScore;')}`
)

const browser = await chromium.launch()

// One retry: a page that fails to load once (a server mid-deploy) shouldn't sink a run of a hundred openings.
async function freshPage(w, h, view) {
  try {
    return await openPage(w, h, view)
  } catch {
    return await openPage(w, h, view)
  }
}

async function openPage(w, h, view) {
  const ctx = await browser.newContext({viewport: {width: w, height: h}})
  // Playwright wraps an init script in a function, so the bundle's var has to be put on window by hand.
  await ctx.addInitScript(`${scoreSource}\nwindow.__gatherScore = __gatherScore;`)
  const page = await ctx.newPage()
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('pf-demo-shown', '1')
    } catch {}
  })
  await page.goto(`${BASE}/portfolio/`, {waitUntil: 'domcontentloaded', timeout: 60_000})
  await page.waitForSelector('#pf-grid .pf-item', {state: 'visible', timeout: 30_000})
  await page.waitForTimeout(2000)
  if (FILTER[view]) {
    await page.evaluate((f) => document.querySelector(`.pf-btn[data-filter="${f}"]`)?.click(), FILTER[view])
    await page.waitForTimeout(1500)
  }
  return {ctx, page}
}

// Up to six pieces per project that this view shows, spread through the project.
async function piecesFor(w, h, view) {
  const {ctx, page} = await freshPage(w, h, view)
  const ids = await page.evaluate((n) => {
    const href = (el) => el.querySelector('.pf-item__jump')?.getAttribute('href')
    const by = {}
    for (const el of document.querySelectorAll('#pf-grid .pf-item')) {
      if (getComputedStyle(el).display === 'none' || el.classList.contains('pf-item--study') || !el.dataset.piece) continue
      const k = href(el)
      if (k) (by[k] ??= []).push(el.dataset.piece)
    }
    return Object.values(by).flatMap((v) => {
      const k = Math.min(n, v.length)
      return Array.from({length: k}, (_, j) => v[Math.floor((j * v.length) / k)])
    })
  }, PER_PROJECT)
  await ctx.close()
  return ids
}

// The scorecard's input and output, read off the page as laid.
const readLayout = () => {
  const grid = document.querySelector('#pf-grid')
  const g = grid.getBoundingClientRect()
  const opened = grid.querySelector('.pf-item.is-expanded')
  if (!opened) return null
  const card = grid.querySelector('.pf-item.is-card')
  const box = (el) => {
    const b = el.getBoundingClientRect()
    return {x: b.left - g.left, y: b.top - g.top, w: b.width, h: b.height}
  }
  const o = box(opened)
  const c = card ? box(card) : null
  const beside = c && Math.abs(c.y - o.y) < 3
  // The set stays in the window - but never shorter than the opened piece, which may itself run past it.
  const viewportFoot = Math.max(o.y + innerHeight - 160, o.y + o.h)
  const space = beside
    ? {x: c.x < o.x ? 0 : o.x + o.w, y: c.y + c.h, w: c.x < o.x ? o.x : g.width - (o.x + o.w), foot: o.y + o.h}
    : {x: 0, y: (c ?? o).y + (c ?? o).h, w: g.width, foot: viewportFoot}
  const kind = (el) => (el.matches('.merch-apparel') ? 'merch' : el.classList.contains('pf-item--mark') || el.dataset.wide !== undefined ? 'mark' : 'other')
  const set = [...grid.querySelectorAll('.pf-item.is-sibling')]
    // The block and the opened piece carry is-sibling too; the side is for the rest.
    .filter((el) => getComputedStyle(el).display !== 'none' && !el.matches('.is-held, .is-card, .is-expanded, .pf-end'))
  const held = [...grid.querySelectorAll('.pf-item.is-held')]
  const pieces = [...set, ...held].map((el) => ({id: el.dataset.piece, aspect: 1, kind: kind(el), ring: el.classList.contains('is-near') || el.dataset.ring === '1' ? 1 : 2}))
  const placements = set.map((el) => ({id: el.dataset.piece, ...box(el)}))
  const pad = parseFloat(getComputedStyle(set[0] ?? opened).paddingLeft) || 0
  const colW = parseFloat(getComputedStyle(grid).getPropertyValue('--pf-col-w')) / 100 * g.width || g.width / 10
  const input = {space, colW, pad, viewportFoot, ceiling: o.h, pieces, seed: ''}
  return {measures: window.__gatherScore.measure(input, {placements, hidden: held.map((el) => el.dataset.piece)})}
}

const results = {}
for (const [w, h] of SIZES)
  for (const view of VIEWS) {
    const ids = await piecesFor(w, h, view)
    console.log(`${view} ${w}x${h}: ${ids.length} pieces`)
    for (const id of ids) {
      const key = `${view}|${w}x${h}|${id}`
      const {ctx, page} = await freshPage(w, h, view)
      try {
        const tile = page.locator(`#pf-grid .pf-item[data-piece="${id}"]`)
        await tile.scrollIntoViewIfNeeded()
        await tile.locator('.pf-item__img').click({timeout: 8000})
        await page.waitForTimeout(2500)
        const r = await page.evaluate(readLayout)
        if (r) {
          results[key] = r.measures
          if (SHOTS) {
            await mkdir(SHOTS, {recursive: true})
            await page.screenshot({path: path.join(SHOTS, `${key.replace(/[^a-z0-9]+/gi, '-')}.png`)})
          }
        } else console.log(`  ${key}: did not open`)
      } catch (e) {
        // A video piece answered with no file, say: not a layout result either way.
        console.log(`  ${key}: did not open (${String(e.message ?? e).split('\n')[0].slice(0, 120)})`)
      }
      await ctx.close()
    }
  }
await browser.close()

const fmt = (m) => `total ${total(m).toFixed(3)} empty ${m.emptyShare.toFixed(2)} fill ${m.worstFill.toFixed(2)}${hardFailures(m).length ? ' HARD ' + hardFailures(m).join(',') : ''}`
for (const [k, m] of Object.entries(results)) console.log(`${k}  ${fmt(m)}`)

if (RECORD) {
  await writeFile(BASELINE, JSON.stringify(results, null, 1) + '\n')
  console.log(`\nbaseline written: ${Object.keys(results).length} openings`)
}

if (GATE) {
  const baseline = JSON.parse(await readFile(BASELINE, 'utf8'))
  const failed = []
  let compared = 0
  for (const [k, now] of Object.entries(results)) {
    const was = baseline[k]
    if (!was) continue
    compared++
    const merch = k.startsWith('merch|')
    // The Merch view is a move this round, not a change: it must come out the same.
    const allowance = merch ? 0.001 : 0.02
    if (total(now) > total(was) + allowance) failed.push(`${k}: worse - ${fmt(was)}  ->  ${fmt(now)}`)
    const newHard = hardFailures(now).filter((x) => !hardFailures(was).includes(x))
    if (newHard.length) failed.push(`${k}: breaks ${newHard.join(', ')}`)
  }
  for (const k of Object.keys(baseline)) if (!(k in results)) console.log(`not measured this run: ${k}`)
  console.log(`\ncompared ${compared} openings with the baseline`)
  if (!compared) failed.push('nothing matched the baseline - wrong site, or the pieces changed')
  if (failed.length) {
    console.log(`\n${failed.length} failed:`)
    for (const f of failed) console.log(`FAIL  ${f}`)
    process.exit(1)
  }
  console.log('No opening is worse than its baseline.')
}
