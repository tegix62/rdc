/* src/styles/fonts.css: every file it names exists, its ranges are the package's, and the letters the site uses are in it. */
import {existsSync, readFileSync} from 'node:fs'
let failed = 0
const check = (name, ok, more = '') => { console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}${ok || !more ? '' : ` - ${more}`}`); if (!ok) failed++ }
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const rules = (css) => [...css.matchAll(/files\/gothic-a1-([\w-]+)-(\d+)-normal\.woff2[\s\S]*?unicode-range:\s*([^;]+);/g)].map(([, set, weight, range]) => ({set, weight, range: range.replace(/\s/g, '')}))
const has = (range, c) => range.replaceAll('U+', '').split(',').some((x) => { const [a, b = a] = x.split('-'); return parseInt(a, 16) <= c && c <= parseInt(b, 16) })
const ours = rules(read('src/styles/fonts.css'))
for (const w of ['400', '500', '700']) {
  const theirs = rules(read(`node_modules/@fontsource/gothic-a1/${w}.css`)), mine = ours.filter((r) => r.weight === w)
  check(`${w}: every file is there`, mine.length === 4 && mine.every((r) => existsSync(new URL(`../node_modules/@fontsource/gothic-a1/files/gothic-a1-${r.set}-${w}-normal.woff2`, import.meta.url))))
  check(`${w}: the Latin ranges are the package's`, ['latin', 'latin-ext'].every((s) => mine.find((r) => r.set === s)?.range === theirs.find((r) => r.set === s)?.range))
  check(`${w}: each arrow's file holds it`, mine.filter((r) => /^\d/.test(r.set)).every((r) => has(theirs.find((t) => t.set === r.set).range, parseInt(r.range.slice(2), 16))))
  const missing = [...'aZ09é&ñłż“”‘’–—…•·×½€£™©®→←'].filter((c) => !mine.some((r) => has(r.range, c.codePointAt(0))))
  check(`${w}: the letters and signs the site uses are in it`, !missing.length, missing.join(' '))
}
check('the layout does not load the package\'s own stylesheet', !/gothic-a1\/\d+\.css/.test(read('src/layouts/Layout.astro')))
console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
