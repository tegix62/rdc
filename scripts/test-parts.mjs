/*
  The parts page (public/parts/, built by scripts/build-parts.mjs): the committed file is what the code builds now, so
  it never shows a button the tools no longer have; every icon and grid picture in icons.tsx is on it; it opens without
  an error on a computer and a phone; and nothing on it is wider than a phone's screen.

    node scripts/test-parts.mjs      (needs `cd studio && npm ci` once, and playwright)
*/
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {createRequire} from 'node:module'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'

const {chromium} = createRequire(import.meta.url)('playwright')
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const at = (...p) => path.join(root, ...p)
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const file = at('public/parts/index.html')
const committed = readFileSync(file, 'utf8')
const tmp = mkdtempSync(path.join(os.tmpdir(), 'parts-'))
execFileSync(process.execPath, [at('scripts/build-parts.mjs'), path.join(tmp, 'index.html')], {stdio: ['ignore', 'ignore', 'inherit']})
const same = readFileSync(path.join(tmp, 'index.html'), 'utf8') === committed
check('public/parts/index.html is what the code builds now', same, same ? '' : 'node scripts/build-parts.mjs, and commit it')
rmSync(tmp, {recursive: true})
check('search engines are told not to list it', /<meta name="robots" content="noindex">/.test(committed))

/* the names, read from the file itself, not from what was built */
const icons = readFileSync(at('studio/tools/icons.tsx'), 'utf8')
const names = (list) => [...(icons.match(new RegExp(`^const ${list} = \\{\\n([\\s\\S]*?)^\\} satisfies`, 'm'))?.[1] ?? '').matchAll(/^ {2}'?([A-Za-z][\w-]*)'?:/gm)].map((m) => m[1])
const lists = {icons: names('ICONS'), grids: names('GRIDS')}
check('the icon and grid lists are found in icons.tsx', lists.icons.length > 30 && lists.grids.length >= 5, `${lists.icons.length} icons, ${lists.grids.length} grids`)

/* the fonts from this computer, so widths are the real ones and nothing is fetched */
const fonts = at('studio/node_modules')
const faces = {it: '@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2'}
for (const w of [400, 500, 700]) faces[`g${w}`] = `@fontsource/gothic-a1/files/gothic-a1-latin-${w}-normal.woff2`
const css = `@font-face{font-family:'Inter Tight';font-weight:100 900;src:url(https://fonts.gstatic.com/it)}`
  + [400, 500, 700].map((w) => `@font-face{font-family:'Gothic A1';font-weight:${w};src:url(https://fonts.gstatic.com/g${w})}`).join('')
const headers = {'access-control-allow-origin': '*'}

const browser = await chromium.launch()
for (const [width, height] of [[1440, 900], [390, 844]]) {
  const page = await browser.newPage({viewport: {width, height}})
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.route(/^https?:/, (r) => r.abort())
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({contentType: 'text/css', body: css, headers}))
  await page.route('https://fonts.gstatic.com/**', (r) => r.fulfill({contentType: 'font/woff2', body: readFileSync(path.join(fonts, faces[r.request().url().split('/').pop()])), headers}))
  await page.goto(pathToFileURL(file).href)
  /* the parts in frames of their own draw after the page does */
  const drawn = await page.waitForFunction(() => {
    const all = [...document.querySelectorAll('iframe[data-frame]')]
    return all.length === 4 && all.every((f) => f.contentDocument?.querySelector('[data-tool-bar], [data-doc-list], [data-rooms-root]'))
  }, null, {timeout: 10000}).then(() => true, () => false)
  check(`${width} wide: the parts in frames are drawn`, drawn)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)

  for (const [section, list] of Object.entries(lists)) {
    const missing = await page.evaluate(([section, list]) => list.filter((n) => {
      const word = document.querySelector(`[data-section="${section}"] [data-name="${n}"]`)
      return !word?.textContent || !word.parentElement.querySelector(`svg[data-icon="${n}"]`)
    }), [section, list])
    check(`${width} wide: every one of the ${section} is on the page with its name`, !missing.length, missing.join(', '))
  }

  const wide = await page.evaluate(() => {
    const out = []
    const look = (doc, limit, where) => {
      if (doc.documentElement.scrollWidth > limit) out.push(`${where} scrolls sideways to ${doc.documentElement.scrollWidth}`)
      for (const el of doc.body.querySelectorAll('*')) {
        const r = el.getBoundingClientRect()
        if (r.width && r.right > limit + 0.5) { out.push(`${where} ${el.tagName} ${el.textContent.slice(0, 30)} ends at ${Math.round(r.right)}`); break }
      }
    }
    look(document, document.documentElement.clientWidth, 'the page')
    for (const f of document.querySelectorAll('iframe[data-frame]')) look(f.contentDocument, f.clientWidth, `the ${f.title} frame`)
    return out
  })
  check(`${width} wide: nothing is wider than the screen`, !wide.length, wide.slice(0, 4).join('; '))
  check(`${width} wide: no errors on the page`, !errors.length, errors.slice(0, 3).join('; ').slice(0, 300))
  await page.close()
}
await browser.close()
console.log(failures ? `${failures} failed` : 'all passed')
process.exit(failures ? 1 : 0)
