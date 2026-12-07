/*
  The blog paragraph composer on a real page, in Chromium with the site's
  font: it sets a paragraph's breaks in place, keeps the text, links and
  emphasis, never lets a line overflow, puts everything back on restore, and
  leaves a paragraph alone when it cannot set it. See src/lib/compose/.

  Usage: node scripts/test-compose-browser.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const bundle = (await build({
  stdin: {
    contents: `import {composeParagraph, restoreParagraph} from './src/lib/compose/paragraph.ts'; import {hyphenateSync} from 'hyphen/en-us';
      window.compose = (p) => composeParagraph(p, hyphenateSync); window.restore = restoreParagraph;`,
    resolveDir: root, loader: 'ts',
  },
  bundle: true, format: 'iife', write: false, logLevel: 'error',
})).outputFiles[0].text
const font = (await readFile(path.join(root, 'node_modules/@fontsource/gothic-a1/files/gothic-a1-latin-400-normal.woff2'))).toString('base64')

const TEXT = `The press ran late that night and the ink smeared across the first forty sheets, which is how the series got its name. ` +
  `Nobody planned the <a href="/work/smear">smudged edition</a>; it came from a roller that was never cleaned properly, and from a printer ` +
  `who refused to stop the run once the paper was loaded. <em>Typographically</em> it is a mess: the counters fill in, the hairlines vanish, ` +
  `and the italic loses its rhythm entirely. But the misregistration gives every copy a different temperament, and collectors noticed ` +
  `before the designers did. Within a month the remaining sheets were worth more than the clean ones.`

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1100, height: 900}})
await page.setContent(`<!doctype html><html lang="en"><head><style>
  @font-face{font-family:'Gothic A1';src:url(data:font/woff2;base64,${font}) format('woff2')}
  body{margin:2rem;font-family:'Gothic A1',sans-serif}
  .prose p{max-width:62ch;font-size:17px;line-height:1.75;margin:0 0 1rem}
  </style></head><body><div class="prose"><p id="a">${TEXT}</p><p id="fallback" style="font-family:'Gothic A1 Not Loaded',sans-serif">${TEXT}</p><p id="url" style="max-width:300px">See https://example.com/a/very/long/path/that/keeps/going/and/going/without/any/place/to/break/it/at/all/really for details.</p></div></body></html>`)
await page.evaluate(() => document.fonts.ready)
await page.addScriptTag({content: bundle})

const flat = (s) => s.replace(/ /g, ' ').replace(/­/g, '')
/* Lines as the browser drew them: one rect per line of the paragraph's text, and how far each reaches right. */
const measure = (id) => page.evaluate((id) => {
  const p = document.getElementById(id)
  const r = document.createRange()
  r.selectNodeContents(p)
  const tops = new Map()
  for (const rect of r.getClientRects()) {
    if (rect.width < 1) continue
    const k = Math.round(rect.top)
    tops.set(k, Math.max(tops.get(k) ?? 0, rect.right))
  }
  const box = p.getBoundingClientRect()
  return {lines: tops.size, maxRight: Math.max(...tops.values()), right: box.left + p.clientWidth, text: p.textContent, html: p.innerHTML,
    links: [...p.querySelectorAll('a')].map((a) => a.getAttribute('href')), ems: p.querySelectorAll('em').length, hyphens: p.style.hyphens}
}, id)

const before = await measure('a')
const ok = await page.evaluate(() => window.compose(document.getElementById('a')))
const after = await measure('a')
check('composes the paragraph', ok === true)
check('composes and keeps the text', flat(after.text) === flat(before.text))
check('links and emphasis survive', JSON.stringify(after.links) === JSON.stringify(before.links) && after.ems === before.ems)
check('no line overflows', after.maxRight <= after.right + 0.5, `${after.maxRight.toFixed(1)} <= ${after.right.toFixed(1)}`)
check('it actually changed how the lines are locked', after.html !== before.html && after.hyphens === 'manual')
// Every ordinary space or soft hyphen left in the text is a planned break; each must be where a line ends.
const planned = (after.text.match(/[ \u00AD]/g) || []).length + 1
check('lines match the plan', planned === after.lines, `${after.lines} lines drawn, ${planned} planned`)

await page.evaluate(() => window.restore(document.getElementById('a')))
const restored = await measure('a')
check('restore puts back the original', restored.html === before.html && restored.hyphens === '')

await page.evaluate(() => { const p = document.getElementById('a'); window.compose(p); p.style.maxWidth = '300px'; window.restore(p); window.compose(p) })
const narrow = await measure('a')
check('recomposing at a new width starts from the original', flat(narrow.text) === flat(before.text) && narrow.maxRight <= narrow.right + 0.5, `${narrow.lines} lines`)

const urlBefore = await measure('url')
const urlOk = await page.evaluate(() => window.compose(document.getElementById('url')))
check('a too-wide word leaves the paragraph alone', urlOk === false && (await measure('url')).html === urlBefore.html)

/* The point of it all: the composed rag is no worse than the browser's own, even when the web font has not loaded. */
const rag = (id) => page.evaluate((id) => {
  const p = document.getElementById(id)
  const r = document.createRange()
  r.selectNodeContents(p)
  const rects = [...r.getClientRects()].filter((x) => x.width > 0.5).sort((a, b) => a.top - b.top)
  const lines = []
  for (const x of rects) {
    const l = lines.at(-1)
    if (!l || x.top >= l.bottom - 1) lines.push({bottom: x.bottom, right: x.right})
    else { l.bottom = Math.max(l.bottom, x.bottom); l.right = Math.max(l.right, x.right) }
  }
  const edge = p.getBoundingClientRect().left + p.clientWidth
  return lines.slice(0, -1).reduce((s, l) => s + (edge - l.right) ** 2, 0)
}, id)
for (const id of ['a', 'fallback']) {
  await page.evaluate((id) => window.restore(document.getElementById(id)), id)
  const browserRag = await rag(id)
  const set = await page.evaluate((id) => window.compose(document.getElementById(id)), id)
  const mine = await rag(id)
  check(`the rag is no worse than the browser's (${id === 'a' ? 'web font' : 'font not loaded'})`, set && mine <= browserRag, `${Math.round(mine)} vs browser ${Math.round(browserRag)}`)
}

await browser.close()
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll compose browser checks pass.')
process.exit(failures ? 1 : 0)
