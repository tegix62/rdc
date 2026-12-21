/*
  Pages builder, Task 2: a page drawn as rows must come out the sizes the site gives them (src/lib/measure.ts).
  Usage: node scripts/test-builder-rows.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'builder')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'rows.mjs')
await build({
  stdin: {contents: `export {pageRows} from './src/lib/builder/rows.ts'; export * as M from './src/lib/measure.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {pageRows, M} = await import(outfile)

const VP = {width: 1512, height: 900}
const img = (k, w, h) => ({_type: 'mediaImage', _key: k, image: {asset: {_ref: `image-${k}abc-${w}x${h}-jpg`}}})
const P = (k) => img(k, 800, 1000) // 4:5
const L = (k) => img(k, 1200, 800) // 3:2
const row = (k, items, extra = {}) => ({_type: 'mediaRowSection', _key: k, items, ...extra})
const span = (r) => r.items[r.items.length - 1].x + r.items[r.items.length - 1].w - r.items[0].x
const near = (a, b) => Math.abs(a - b) <= 2

const cases = [
  ['single 4:5', row('a', [P('a1')]), M.singlePlateFill(0.8).width],
  ['single 3:2', row('b', [L('b1')]), M.singlePlateFill(1.5).width],
  ['two-up 4:5', row('c', [P('c1'), P('c2')]), M.plateRowFill([0.8, 0.8]).width],
  ['two-up 3:2', row('d', [L('d1'), L('d2')]), M.plateRowFill([1.5, 1.5]).width],
  ['three-up 4:5', row('e', [P('e1'), P('e2'), P('e3')]), M.plateRowFill([0.8, 0.8, 0.8]).width],
  ['three-up 3:2', row('f', [L('f1'), L('f2'), L('f3')]), M.plateRowFill([1.5, 1.5, 1.5]).width],
]
for (const [name, sec, want] of cases) {
  const [r] = pageRows([sec], VP.width, VP)
  check(`${name}: ${Math.round(span(r))}px against the site's ${Math.round(want)}px`, near(span(r), want))
}

{
  const [r] = pageRows([row('t', [P('t1'), {_type: 'mediaTextItem', _key: 't2', body: [{_type: 'block', children: [{_type: 'span', text: 'Words'}]}]}])], VP.width, VP)
  const [a, b] = r.items
  check('a text item takes the average shape (here the picture\'s)', a.kind === 'image' && b.kind === 'text' && near(a.w, b.w))
}
{
  const [r] = pageRows([row('g', [L('g1'), L('g2')], {edgeToEdge: true})], VP.width, VP)
  check('an Edge to edge row spans the full width', r.edge === true && near(span(r), VP.width), String(span(r)))
}
{
  const [r] = pageRows([{_type: 'gridSection', _key: 'm', tiles: []}], VP.width, VP)
  check('a Mosaic is one viewport tall', r.kind === 'block' && r.h === VP.height, String(r.h))
}
{
  const [r] = pageRows([row('p', [P('p1')], {panel: 'dark'})], VP.width, VP)
  check('a Panel row carries its panel', r.panel === 'dark')
}
{
  const secs = [{_type: 'textSection', _key: 'x', body: [{_type: 'block', children: [{_type: 'span', text: 'Hello there world'}]}]}, row('a', [P('a1')]), row('b', [L('b1'), L('b2')]), {_type: 'statCalloutSection', _key: 's'}]
  const rows = pageRows(secs, VP.width, VP)
  check('one box per section, in order', rows.map((r) => r.key).join() === 'x,a,b,s', rows.map((r) => r.key).join())
  check('tops and heights are whole pixels', rows.every((r) => Number.isInteger(r.y) && Number.isInteger(r.h) && r.items.every((i) => Number.isInteger(i.x) && Number.isInteger(i.w) && Number.isInteger(i.h))))
  check('rows do not overlap', rows.every((r, i) => i === 0 || r.y >= rows[i - 1].y + rows[i - 1].h))
  check('items stay inside the page', rows.every((r) => r.items.every((i) => i.x >= 0 && i.x + i.w <= VP.width)))
}
{
  const small = pageRows([row('a', [L('a1')])], 900, {width: 900, height: 536})
  check('a narrower page scales: the single is narrower than at 1512', span(small[0]) < M.singlePlateFill(1.5).width)
}
done()
