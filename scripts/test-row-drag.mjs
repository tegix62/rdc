/*
  The row miniature's touch handling, in a real browser (Studio stage 2
  review). A long press starts a drag; anything that interrupts the press -
  the page scrolling (pointercancel), the finger moving off, the finger
  sliding - must cancel it, or the next tap would silently reorder the row.

  Usage: node scripts/test-row-drag.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const dir = path.join(root, 'node_modules', '.cache', 'row-drag-test')
await mkdir(dir, {recursive: true})
const entry = path.join(dir, 'entry.tsx')
await writeFile(
  entry,
  `import {createRoot} from 'react-dom/client'
   import {createElement, useState} from 'react'
   import {RowMiniature} from ${JSON.stringify(path.join(root, 'studio/components/rowEditor/RowMiniature.tsx'))}
   const img = (k) => ({_type: 'mediaImage', _key: k, image: {asset: {_ref: 'image-abc-1000x1000-jpg'}}})
   window.__moves = []
   function App() {
     const [sel, setSel] = useState(null)
     return createElement(RowMiniature, {items: [img('a'), img('b'), img('c')], projectId: 'p', dataset: 'd', selected: sel,
       onSelect: setSel, onOpen() {}, onStep() {}, onMove: (k, to) => window.__moves.push([k, to])})
   }
   createRoot(document.getElementById('root')).render(createElement(App))`,
)
const outfile = path.join(dir, 'bundle.js')
await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  jsx: 'automatic',
  define: {'process.env.NODE_ENV': '"production"'},
  nodePaths: [path.join(root, 'studio/node_modules')],
  alias: {react: path.join(root, 'studio/node_modules/react'), 'react-dom': path.join(root, 'studio/node_modules/react-dom')},
  plugins: [{name: 'stub-sanity', setup(b) {
    b.onResolve({filter: /^(sanity|@sanity\/)/}, (a) => ({path: a.path, namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({contents: 'module.exports = new Proxy({}, {get: () => () => null})', loader: 'js'}))
  }}],
  logLevel: 'warning',
})
await writeFile(path.join(dir, 'index.html'), `<!doctype html><body style="margin:0"><div id="root" style="width:600px"></div><script src="bundle.js"></script>`)

const browser = await chromium.launch()
const page = await browser.newPage({viewport: {width: 640, height: 400}})
await page.route(/\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i, (r) => r.abort())
await page.goto(`file://${dir}/index.html`)
await page.waitForSelector('[role="option"]')

const fire = (sel, type, x, extra = {}) =>
  page.evaluate(([sel, type, x, extra]) => {
    const el = document.querySelectorAll('[role="option"]')[sel]
    const r = el.getBoundingClientRect()
    el.dispatchEvent(new PointerEvent(type, {bubbles: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: r.left + x, clientY: r.top + 20, ...extra}))
  }, [sel, type, x, extra])
const moves = () => page.evaluate(() => window.__moves.length)
const reset = () => page.evaluate(() => (window.__moves = []))

// 1. Press, then the page scrolls (pointercancel); the timer must not arm a drag.
await fire(0, 'pointerdown', 20)
await fire(0, 'pointercancel', 20)
await page.waitForTimeout(500)
await fire(2, 'pointermove', 60)
await fire(2, 'pointerup', 60)
check('a cancelled press does not reorder on the next tap', (await moves()) === 0, `${await moves()} moves`)
await reset()

// 2. Press, then the finger slides (a scroll gesture): no drag.
await fire(0, 'pointerdown', 20)
await fire(0, 'pointermove', 40)
await page.waitForTimeout(500)
await fire(2, 'pointermove', 150)
await fire(2, 'pointerup', 150)
check('a sliding finger does not start a drag', (await moves()) === 0, `${await moves()} moves`)
await reset()

// 3. A real long press, then drag to the end: one move.
await fire(0, 'pointerdown', 20)
await page.waitForTimeout(500)
await fire(2, 'pointermove', 150)
await fire(2, 'pointerup', 150)
const m = await page.evaluate(() => window.__moves)
check('a real long press still drags', m.length === 1 && m[0][0] === 'a' && m[0][1] === 2, JSON.stringify(m))

await browser.close()
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
