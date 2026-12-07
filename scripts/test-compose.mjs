/*
  The blog paragraph composer's pure parts: whole-paragraph ragged-right line
  breaking and the hyphenation rules. See src/lib/compose/ and
  docs/superpowers/specs/2026-12-07-blog-paragraph-composer-design.md.
  The part that touches the page is tested in a browser by
  scripts/test-compose-browser.mjs.

  Usage: node scripts/test-compose.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const outdir = path.join(root, 'node_modules', '.cache', 'compose-test')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'compose.mjs')
await build({
  // Each part as it exists, so the breaker is testable before the rules are written.
  stdin: {contents: ['breaks', 'hyphenRules'].map((f) => `export * from './src/lib/compose/${f}.ts';`).filter((l, i) => i === 0 || existsSync(path.join(root, 'src/lib/compose/hyphenRules.ts'))).join(' '), resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const C = await import(outfile)

/* Seeded numbers, so a failure repeats. */
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
const plain = (widths) => widths.map((width) => ({width, hyphens: []}))

/* Lines as widths, from words and breaks. A split word ends one line with its first part and a hyphen and starts the next with the rest. */
function lines(words, breaks, space) {
  const at = new Map(breaks.map((b) => [b.word, b]))
  const out = []
  let w = null
  const add = (x) => (w === null ? x : w + space + x)
  words.forEach((word, i) => {
    const b = at.get(i)
    if (b && b.hyphen !== null) {
      out.push({width: add(word.hyphens[b.hyphen].width), hyphen: true})
      w = word.hyphens[b.hyphen].restWidth
      return
    }
    w = add(word.width)
    if (b) { out.push({width: w, hyphen: false}); w = null }
  })
  if (w !== null) out.push({width: w, hyphen: false})
  return out
}
const cost = (ls, measure) => ls.slice(0, -1).reduce((s, l) => s + (measure - l.width) ** 2, 0)

/* Greedy filling, the way a browser sets a line at a time. */
function greedy(words, measure, space) {
  const breaks = []
  let w = 0
  for (let i = 0; i < words.length; i++) {
    const add = (w === 0 ? 0 : space) + words[i].width
    if (w > 0 && w + add > measure) { breaks.push({word: i - 1, hyphen: null}); w = words[i].width }
    else w += add
  }
  return breaks
}

/* Task 1: chooseBreaks */
{
  check('fits on one line: no breaks', JSON.stringify(C.chooseBreaks(plain([10, 10, 10]), {measure: 100, space: 2})) === '[]')

  const r = rng(7)
  let over = 0
  for (let n = 0; n < 50; n++) {
    const words = plain(Array.from({length: 40}, () => 5 + Math.floor(r() * 26)))
    const b = C.chooseBreaks(words, {measure: 120, space: 2})
    if (!b || lines(words, b, 2).some((l) => l.width > 120)) over++
  }
  check('no line exceeds the measure', over === 0, `${over} of 50 paragraphs`)

  const r2 = rng(11)
  let worse = 0
  let better = 0
  for (let n = 0; n < 50; n++) {
    const words = plain(Array.from({length: 30}, () => 4 + Math.floor(r2() * 30)))
    const o = {measure: 100, space: 3, shortLastCost: 0}
    const mine = cost(lines(words, C.chooseBreaks(words, o), 3), 100)
    const theirs = cost(lines(words, greedy(words, 100, 3), 3), 100)
    if (mine > theirs + 1e-9) worse++
    if (mine < theirs - 1e-9) better++
  }
  check('whole-paragraph breaking is never worse than greedy, and often better', worse === 0 && better > 10, `${better} better, ${worse} worse of 50`)

  const lone = plain([10, 10, 10, 10, 4])
  const lb = C.chooseBreaks(lone, {measure: 45, space: 1})
  const ll = lines(lone, lb, 1)
  check('a last line of one short word is avoided', ll.length === 2 && ll[1].width > 4, JSON.stringify(ll))
  const lb0 = C.chooseBreaks(lone, {measure: 45, space: 1, shortLastCost: 0})
  check('without that penalty the last line costs nothing', lines(lone, lb0, 1).at(-1).width === 4)

  const r3 = rng(3)
  let triple = 0
  let used = 0
  for (let n = 0; n < 40; n++) {
    const words = Array.from({length: 30}, () => {
      const width = 20 + Math.floor(r3() * 20)
      const at = Math.floor(width / 2)
      return {width, hyphens: [{at, width: at + 2, restWidth: width - at}]}
    })
    const b = C.chooseBreaks(words, {measure: 70, space: 2, hyphenCost: 0, doubleHyphenCost: 0})
    let run = 0
    for (const x of b) { run = x.hyphen === null ? 0 : run + 1; if (run >= 3) triple++; if (x.hyphen !== null) used++ }
    if (b.some((x) => x.word === words.length - 1)) triple += 100
  }
  check('never three hyphenated lines in a row, never a split last word', triple === 0 && used > 0, `${used} hyphens used`)

  // A word the browser can split on its own (after a hyphen, at a dash, at a zero-width space) carries those places as
  // free breaks: no hyphen is added, the glyph is already there. A line must never end with room for the word's first
  // piece, or the browser would pull it up; and the breaker may end a line at a free break itself.
  const r4 = rng(5)
  let pulled = 0
  let nulls = 0
  let usedFree = 0
  for (let n = 0; n < 40; n++) {
    const words = Array.from({length: 30}, () => {
      const width = 8 + Math.floor(r4() * 40)
      const at = Math.max(3, Math.floor(width * 0.3))
      return r4() < 0.4 ? {width, hyphens: [{at, width: at, restWidth: width - at, free: true}]} : {width, hyphens: []}
    })
    const b = C.chooseBreaks(words, {measure: 100, space: 3})
    if (!b) { nulls++; continue }
    const ls = lines(words, b, 3)
    b.forEach((x, i) => {
      if (x.hyphen !== null) { usedFree++; return }
      const next = words[x.word + 1]
      const free = next?.hyphens.find((h) => h.free)
      if (free && ls[i].width + 3 + free.width <= 100) pulled++
    })
  }
  check('never leaves room at a line end for the piece the browser could pull up', pulled === 0 && nulls === 0, `${pulled} lines would be pulled, ${nulls} paragraphs unset`)
  check('ends lines at the browser\'s own break points when that is best', usedFree > 0, `${usedFree} free breaks`)
  const costly = [{width: 30, hyphens: []}, {width: 40, hyphens: [{at: 20, width: 20, restWidth: 20, free: true, cost: 1e9}]}, {width: 30, hyphens: []}]
  check('a free break with a cost is avoided when there is another way', C.chooseBreaks(costly, {measure: 75, space: 3}).every((x) => x.hyphen === null))

  const pl = C.planBreaks(plain([30, 30, 30, 30]), {measure: 70, space: 2})
  check('planBreaks returns the cost, lower for a smoother rag', pl && pl.cost >= 0 && C.planBreaks(plain([34, 34, 34, 34]), {measure: 70, space: 2}).cost < C.planBreaks(plain([20, 49, 20, 49]), {measure: 70, space: 2}).cost)

  check('a word wider than the measure gives null', C.chooseBreaks(plain([200]), {measure: 100, space: 2}) === null)
}

/* Task 2: hyphenation rules */
if (C.hyphenPoints) {
  const {createRequire} = await import('node:module')
  const {hyphenateSync} = createRequire(import.meta.url)('hyphen/en-us')
  const pts = (w) => C.hyphenPoints(w, hyphenateSync)
  const t = pts('typography')
  check('typography: points, each with 3 letters either side', t.length > 0 && t.every((i) => i >= 3 && 'typography'.length - i >= 3), JSON.stringify(t))
  check('a word under 6 letters is never hyphenated', pts('about').length === 0 && pts('basic').length === 0)
  check('a capitalised word is never hyphenated', pts('Typography').length === 0)
  check('punctuation around a word is skipped, positions stay in the original string', JSON.stringify(pts('(typography),')) === JSON.stringify(t.map((i) => i + 1)), JSON.stringify(pts('(typography),')))
  check('a word that already holds a hyphen is left alone', pts('well-known').length === 0 && pts('hyphen\u00ADated').length === 0)
  check('narrow-column rules allow shorter words and a shorter first part', pts('mostly').length === 0 && C.hyphenPoints('mostly', hyphenateSync, {minWord: 5, before: 2, after: 3}).every((i) => i >= 2 && 6 - i >= 3) && C.hyphenPoints('basic', hyphenateSync, {minWord: 5, before: 2, after: 3}).every((i) => i >= 2 && 5 - i >= 3))
  check('SHY and NBSP are the soft hyphen and no-break space', C.SHY === '\u00AD' && C.NBSP === '\u00A0')
} else check('hyphenRules.ts exists', false)

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll compose checks pass.')
process.exit(failures ? 1 : 0)
