/*
  A text item in a media row (Studio stage 2), measured in a real browser on
  the style guide's fixtures.

    1. In an equal-slots row, a text item takes exactly one slot.
    2. Its notes (small pictures) sit under the words.
    3. Words longer than the slot make the row taller; nothing is clipped.
    4. In a sized-by-shape row, text takes the average shape of the others.
    5. Rows of images only render exactly as they did before text existed
       (compared with scripts/fixtures/media-row-baseline.json).

  Usage:
    node scripts/test-media-row-text.mjs [baseUrl]            check
    node scripts/test-media-row-text.mjs [baseUrl] --record   save the baseline
*/
import {chromium} from 'playwright'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const RECORD = args.includes('--record')
const BASE = args.find((a) => !a.startsWith('--')) ?? 'https://preview.rumeau-design-co.pages.dev'
const BASELINE = path.join(root, 'scripts/fixtures/media-row-baseline.json')
const IMAGE_ROWS = [
  'Layout: sized by shape (the default) - widths follow each image',
  'Three across, two of them animated',
]

let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1512, height: 900}})
// Pictures are irrelevant to layout here (every box is sized from the asset
// id's dimensions), and blocking them keeps the run offline-safe.
await page.route(/\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i, (r) => r.abort())
await page.goto(`${BASE}/style-guide`, {waitUntil: 'domcontentloaded'})

const rowHtml = (heading) =>
  page.evaluate((h) => {
    const row = [...document.querySelectorAll('.media-row')].find((r) => r.querySelector('.media-row__heading')?.textContent?.trim() === h)
    return row ? row.outerHTML : null
  }, heading)

if (RECORD) {
  const out = {}
  for (const h of IMAGE_ROWS) out[h] = await rowHtml(h)
  mkdirSync(path.dirname(BASELINE), {recursive: true})
  writeFileSync(BASELINE, JSON.stringify(out, null, 2) + '\n')
  console.log(`recorded ${Object.keys(out).length} rows to ${path.relative(root, BASELINE)}`)
  await browser.close()
  process.exit(0)
}

const measure = (heading) =>
  page.evaluate((h) => {
    const row = [...document.querySelectorAll('.media-row')].find((r) => r.querySelector('.media-row__heading')?.textContent?.trim() === h)
    if (!row) return null
    const items = [...row.querySelectorAll('.media-row__item')]
    const text = row.querySelector('.media-row__item--text')
    const words = text?.querySelector('.media-row__text')
    const notes = text?.querySelector('.media-row__notes')
    const box = (el) => el?.getBoundingClientRect()
    return {
      widths: items.map((el) => Math.round(box(el).width)),
      textWidth: text ? Math.round(box(text).width) : null,
      notesImgs: notes ? notes.querySelectorAll('img').length : 0,
      notesAfterWords: Boolean(words && notes && words.compareDocumentPosition(notes) & Node.DOCUMENT_POSITION_FOLLOWING),
      clipped: text ? text.scrollHeight > text.clientHeight + 1 : null,
      rowHeight: Math.round(box(row.querySelector('.media-row__items')).height),
      // the shape the words take: their share of the row against a picture's share, times that picture's own shape
      textGrow: (() => {
        const pic = [...row.querySelectorAll('.media-row__item')].find((i) => i.querySelector('img') && i !== text && !i.contains(text) && getComputedStyle(i).getPropertyValue('--ar'))
        if (!text || !pic) return null
        const g = (e) => Number(getComputedStyle(e).flexGrow)
        return (g(text) / g(pic)) * Number(getComputedStyle(pic).getPropertyValue('--ar'))
      })(),
    }
  }, heading)

const short = await measure('Text: an image and words, equal slots')
check('the short text row exists', Boolean(short))
if (short) {
  check('text takes one slot', Math.abs(short.widths[0] - short.textWidth) <= 1, short.widths.join(' / '))
  check('two notes under the words', short.notesImgs === 2 && short.notesAfterWords, `${short.notesImgs} notes`)
  check('short text is not clipped', short.clipped === false)
}
const long = await measure('Text: long words grow the row')
check('the long text row exists', Boolean(long))
if (long && short) {
  check('long text is not clipped', long.clipped === false)
  check('long text makes the row taller', long.rowHeight > short.rowHeight, `${long.rowHeight} > ${short.rowHeight}`)
}
const shaped = await measure('Text: sized by shape')
check('the shape row exists', Boolean(shaped))
if (shaped) check('text takes the average shape (0.8 and 1.0 -> 0.9)', Math.abs(shaped.textGrow - 0.9) < 0.001, String(shaped.textGrow))

// Final review: text beside a self-hosted clip in a shape row was squeezed to
// nothing (the clip takes its own width; text had no floor). The floor:
if (shaped) {
  const minW = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.media-row')].find((r) => r.querySelector('.media-row__heading')?.textContent?.trim() === 'Text: sized by shape')
    const t = row?.querySelector('.media-row__item--text')
    if (!t) return 0
    // Squeeze it the way a wide clip beside it would: no share of the row.
    t.style.flex = '0 1 0px'
    const w = t.getBoundingClientRect().width
    t.style.flex = ''
    return Math.round(w)
  })
  check('text never shrinks below a readable width', minW >= 160, `${minW}px`)
}

// Final review: on a phone a row of three is a sideways strip, and a text
// cell there took its full line length - wider than the screen.
{
  const phone = await browser.newPage({viewport: {width: 390, height: 844}})
  await phone.route(/\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i, (r) => r.abort())
  await phone.goto(`${BASE}/style-guide`, {waitUntil: 'domcontentloaded'})
  const w = await phone.evaluate(() => {
    const row = [...document.querySelectorAll('.media-row')].find((r) => r.querySelector('.media-row__heading')?.textContent?.trim() === 'Text: sized by shape')
    const t = row?.querySelector('.media-row__item--text')
    return t ? Math.round(t.getBoundingClientRect().width) : null
  })
  check('on a phone, text in a strip fits the screen', w !== null && w <= 340, `${w}px of 390`)
  await phone.close()
}

/*
  The baseline guards the row's structure and styling, not where pictures are
  served from or what the preview's trials do to a heading's letters. Both
  drifted on purpose (pictures moved to their own address; the optical-margin
  trial wraps a heading's first letter in a span), so they are taken out of
  both sides before comparing.
*/
const plain = (html) =>
  html == null ? html : html
    .replace(/\s(?:src|srcset|sizes)="[^"]*"/g, '')
    .replace(/<span class="om[^"]*">([^<]*)<\/span>/g, '$1')
const same = (a, b) => plain(a) === plain(b)

let baseline = {}
try {
  baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))
} catch {
  check('baseline exists (run with --record before changing rows)', false)
}
for (const h of IMAGE_ROWS) {
  if (!(h in baseline)) continue
  check(`unchanged: ${h}`, same(await rowHtml(h), baseline[h]))
}

/* 6. words in a light gray or a dark box are read on the box, whatever color the project's page is */
const boxed = await page.evaluate(() => ['light', 'dark'].flatMap((panel) => ['#ffffff', '#1a1a1a'].map((fg) => {
  const band = document.createElement('div')
  band.className = 'work-band'; band.setAttribute('style', `--work-accent: ${fg === '#ffffff' ? '#333333' : '#f2e9d8'}; --work-accent-fg: ${fg}`)
  band.innerHTML = `<div class="media-row__panel" data-panel="${panel}"><div class="media-row__text prose"><h3>Head</h3><p>Words</p></div></div>`
  document.body.append(band)
  const got = [...band.querySelectorAll('h3, p')].map((e) => getComputedStyle(e).color).join(' | ')
  band.remove()
  return {panel, fg, got}
})))
for (const {panel, fg, got} of boxed) {
  const want = panel === 'light' ? 'rgb(26, 26, 26)' : 'rgb(255, 255, 255)'
  check(`words in a ${panel} box are readable on a project whose words are ${fg}`, got === `${want} | ${want}`, got)
}

await browser.close()
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
