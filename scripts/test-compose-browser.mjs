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
import {vercelStegaEncode} from '@vercel/stega'
import {checker} from './lib/check.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const {check, done} = checker()

const bundle = (await build({
  stdin: {
    contents: `import {composeParagraph, restoreParagraph} from './src/lib/compose/paragraph.ts'; import {startComposer} from './src/lib/compose/run.ts'; import {hyphenateSync} from 'hyphen/en-us';
      window.compose = (p) => composeParagraph(p, hyphenateSync); window.restore = restoreParagraph; window.start = (sel) => startComposer(sel, hyphenateSync);`,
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

/* What the preview build does to every span: invisible click-to-edit markers, zero-width spaces among them. */
const stega = (t) => t + vercelStegaEncode({origin: 'sanity.io', href: '/studio/intent/edit/id=x'})
const COMPOUND = `The well-known printer kept a half-finished run on the press—a habit nobody questioned—and the so-called ` +
  `dirty edition became a long-running joke among the type-setters, who swore the smudge was a hand-made touch rather than a ` +
  `twelve-hour accident. Later, re-prints tried to fake the look with over-inked plates and never got close to the real thing.`
const STEGA = `The press ran late that night and the ink smeared across the <a href="/work/smear">${stega('first forty sheets')}</a>, which is how ` +
  `the series got its name. ${stega('Nobody planned the smudged edition')}; it came from a <em>${stega('roller')}</em>, never cleaned properly, ` +
  `and from a printer who refused to stop the run once the paper was loaded. Collectors noticed before the ${stega('designers')}, and the ` +
  `remaining sheets were soon worth more than the <a href="/work/clean">${stega('clean ones')}</a>.`

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 1100, height: 900}})
await page.setContent(`<!doctype html><html lang="en"><head><style>
  @font-face{font-family:'Gothic A1';src:url(data:font/woff2;base64,${font}) format('woff2')}
  body{margin:2rem;font-family:'Gothic A1',sans-serif}
  .prose p{max-width:62ch;font-size:17px;line-height:1.75;margin:0 0 1rem}
  </style></head><body><div class="prose"><p id="a">${TEXT}</p><p id="fallback" style="font-family:'Gothic A1 Not Loaded',sans-serif">${TEXT}</p><p id="compound">${COMPOUND}</p><p id="stega">${STEGA}</p><p id="br">The press ran late that night and the ink smeared across the first forty sheets<br>which is how the series got its name. Nobody planned the smudged edition; it came from a roller that was never cleaned properly<br>and from a printer who refused to stop the run once the paper was loaded.</p><div id="live" style="width:620px"><p id="r1">${TEXT}</p></div><p id="url" style="max-width:300px">See https://example.com/a/very/long/path/that/keeps/going/and/going/without/any/place/to/break/it/at/all/really for details.</p></div></body></html>`)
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

// a paragraph set justified by its stylesheet: lines chosen ragged, then run to both edges
const just = await page.evaluate(() => {
  const p = document.getElementById('a')
  p.style.cssText = ''
  const css = document.head.appendChild(Object.assign(document.createElement('style'), {textContent: '#a{text-align:justify}'}))
  const ok = window.compose(p)
  const r = document.createRange()
  r.selectNodeContents(p)
  const tops = new Map()
  for (const q of r.getClientRects()) if (q.width > 1) tops.set(Math.round(q.top), Math.max(tops.get(Math.round(q.top)) ?? 0, q.right))
  const right = p.getBoundingClientRect().left + p.clientWidth
  const full = [...tops.values()].slice(0, -1).every((x) => x - right > -2 && x - right < 8) // a hung stop stands a little past it
  const align = getComputedStyle(p).textAlign
  window.restore(p)
  css.remove()
  return {ok, full, align}
})
check('a justified paragraph is set, and every line but the last reaches both edges', just.ok && just.full && just.align === 'justify', JSON.stringify(just))
// hanging punctuation: a quote that starts a line stands out in the margin, and restore takes it all back
const hang = await page.evaluate(() => {
  const p = document.createElement('p')
  p.style.cssText = 'width:320px;font:17px/1.6 "Gothic A1";text-align:justify'
  const words = '\u201CNobody planned it,\u201D said the printer, and the run went on until every last sheet of that paper was gone.'
  p.textContent = words
  document.body.append(p)
  const ok = window.compose(p)
  const first = p.querySelector('[data-hang]')
  const out = first ? p.getBoundingClientRect().left - first.getBoundingClientRect().left : 0
  window.restore(p)
  const back = p.textContent === words && !p.querySelector('[data-hang]')
  p.remove()
  return {ok, out, back}
})
check('a quote that starts a line hangs in the margin, and restore puts the words back', hang.ok && hang.out > 1 && hang.back, JSON.stringify(hang))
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

/* Every planned break is where the browser ends a line: the character after each ordinary space or soft hyphen starts a new line. */
const honoured = (id) => page.evaluate((id) => {
  const p = document.getElementById(id)
  const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT)
  const chars = []
  for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let k = 0; k < n.data.length; k++) chars.push([n, k])
  const top = ([n, k]) => { const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 1); const rs = [...r.getClientRects()].filter((x) => x.width > 0 || x.height > 0); return rs.length ? rs[rs.length - 1].top : null } // last rect: after a break there is also an empty one at the end of the line before
  let bad = 0
  let planned = 0
  for (let i = 0; i < chars.length - 1; i++) {
    const c = chars[i][0].data[chars[i][1]]
    if (c !== ' ' && c !== '\u00AD') continue
    planned++
    // find the next visible character and the previous visible one
    let j = i + 1
    while (j < chars.length && top(chars[j]) === null) j++
    let h = i - 1
    while (h >= 0 && top(chars[h]) === null) h--
    if (j < chars.length && h >= 0 && !(top(chars[j]) > top(chars[h]) + 1)) bad++
  }
  return {bad, planned}
}, id)
for (const id of ['compound', 'stega']) {
  let setCount = 0
  let broken = 0
  const widths = []
  for (let w = 300; w <= 620; w += 4) {
    await page.evaluate(([id, w]) => { const p = document.getElementById(id); window.restore(p); p.style.maxWidth = w + 'px' }, [id, w])
    if (await page.evaluate((id) => window.compose(document.getElementById(id)), id)) {
      setCount++
      const h = await honoured(id)
      if (h.bad) { broken++; widths.push(w) }
    }
  }
  check(`${id}: every paragraph it sets breaks exactly where planned`, broken === 0, `${broken} of ${setCount} set paragraphs broke elsewhere${widths.length ? ' at ' + widths.join(',') : ''}`)
  check(`${id}: it still sets most widths rather than giving up`, setCount >= 49, `${setCount} of 81 widths set`)
}
/* Narrow columns: hyphens in shorter words and paragraph-wide spacing, the same on every line; better than the browser's own. */
{
  let sumT = 0, sumP = 0, bad = 0, set = 0, worse = 0, overflow = 0, lost = 0, tuned = 0, better = 0
  for (let w = 240; w <= 360; w += 6) {
    for (const id of ['a', 'compound', 'stega']) {
      await page.evaluate(([id, w]) => { const p = document.getElementById(id); window.restore(p); p.style.maxWidth = w + 'px' }, [id, w])
      const txt = (await measure(id)).text
      const plain = await rag(id) // as the browser sets it
      const ok = await page.evaluate((id) => window.compose(document.getElementById(id)), id)
      if (!ok) continue
      set++
      const m = await measure(id)
      const mine = await rag(id)
      if (m.maxRight > m.right + 0.5) overflow++
      if (flat(m.text) !== flat(txt)) lost++
      const st = await page.evaluate((id) => { const p = document.getElementById(id); return p.style.letterSpacing + '|' + p.style.wordSpacing }, id)
      if (st !== '|') tuned++
      if (plain !== null && mine > plain * 1.0001) { worse++; if (mine > plain * 1.15) bad++ }
      if (plain !== null) { sumT += mine; sumP += plain }
      if (plain !== null && mine < plain * 0.999) better++
    }
  }
  check('narrow: sets most narrow paragraphs', set >= 30, `${set} set`)
  check('narrow: nothing overflows and no text is lost', overflow === 0 && lost === 0, `${overflow} overflow, ${lost} changed`)
  // A hyphen is paid for with some rag on purpose, so a few paragraphs may be slightly worse; the total must be better.
  check('narrow: the rag is better overall and never much worse', sumT < sumP && bad === 0, `total ${Math.round(sumT)} vs plain ${Math.round(sumP)}; ${better} better, ${worse} worse, ${bad} over 15% worse of ${set}`)
  check('narrow: it uses the spacing change at least sometimes', tuned > 0, `${tuned} of ${set}`)
  await page.evaluate(() => { const p = document.getElementById('a'); window.restore(p) })
  check('restore clears letter and word spacing', await page.evaluate(() => { const p = document.getElementById('a'); return p.style.letterSpacing === '' && p.style.wordSpacing === '' && !p.getAttribute('style')?.includes('spacing') }))
}
const brBefore = await page.evaluate(() => document.getElementById('br').innerHTML)
let brSet = 0
for (let w = 300; w <= 620; w += 2) {
  if (await page.evaluate((w) => { const p = document.getElementById('br'); p.style.maxWidth = w + 'px'; const r = window.compose(p); window.restore(p); return r }, w)) brSet++
}
check('a paragraph with a line break in it is left alone, at every width', brSet === 0 && (await page.evaluate(() => document.getElementById('br').innerHTML)) === brBefore, `${brSet} widths set`)

/* The page runner: while the width changes, a paragraph is never left locked to the old lines. */
await page.evaluate(() => window.start('#live p'))
await page.waitForTimeout(100)
const lockedBefore = await page.evaluate(() => document.getElementById('r1').style.hyphens)
await page.evaluate(() => { document.getElementById('live').style.width = '340px' })
await page.waitForTimeout(40) // inside the debounce
const mid = await page.evaluate(() => { const p = document.getElementById('r1'); const r = document.createRange(); r.selectNodeContents(p); const right = Math.max(...[...r.getClientRects()].map((x) => x.right)); return {over: right > p.getBoundingClientRect().left + p.clientWidth + 0.5, locked: p.style.hyphens} })
check('the runner sets paragraphs on start', lockedBefore === 'manual')
check('while the width changes nothing overflows', !mid.over, JSON.stringify(mid))
await page.waitForTimeout(400)
check('after the width settles it sets again', await page.evaluate(() => document.getElementById('r1').style.hyphens) === 'manual')

await browser.close()
done()
