/*
  Pages builder, part 4: a page drawn as a phone draws it (src/lib/builder/phoneRows.ts). The expected numbers were read
  off the built site at 390x844: the column is 358, a section follows the one above by 24, a pair stacks, three or more
  are a strip on a 576px shelf, each picture at most 343 wide, 16 apart, with an 18px rule under it.
  Usage: node scripts/test-builder-phone.mjs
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
const outfile = path.join(outdir, 'phone.mjs')
await build({stdin: {contents: `export {pageRowsPhone} from './src/lib/builder/phoneRows.ts'; export {pageRows} from './src/lib/builder/rows.ts'`, resolveDir: root, loader: 'ts'}, outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error'})
const {pageRowsPhone, pageRows} = await import(outfile)

const img = (k, w, h) => ({_type: 'mediaImage', _key: k, image: {asset: {_ref: `image-${k}abc-${w}x${h}-jpg`}}})
const P = (k) => img(k, 800, 1000) // 4:5
const W = (k) => img(k, 1600, 900) // 16:9
const T = (k, words) => ({_type: 'mediaTextItem', _key: k, body: [{_type: 'block', children: [{_type: 'span', text: words}]}]})
const row = (k, items, extra = {}) => ({_type: 'mediaRowSection', _key: k, items, ...extra})
const rows = (secs, w = 390, h = 844) => pageRowsPhone(secs, w, h)

{
  const [r] = rows([row('a', [P('a1')])])
  check('a lone 4:5 runs the column: 358 wide', r.items[0].w === 358, String(r.items[0].w))
  check('a lone 4:5 is 448 tall', r.items[0].h === 448, String(r.items[0].h))
  check('a lone picture starts at the column edge', r.items[0].x === 16)
}
{
  const [r] = rows([row('a', [W('a1'), P('a2')])])
  check('a pair stacks: both the full column', r.items.every((i) => i.w === 358))
  check('a pair stacks: 16:9 is 201 tall (as Adelante)', r.items[0].h === 201, String(r.items[0].h))
  check('a pair stacks: the second is 24 below the first', r.items[1].y === r.items[0].h + 24, String(r.items[1].y))
  check('a pair stacks: the row is both plus 24', r.h === 201 + 24 + 448, String(r.h))
}
{
  const [r] = rows([row('a', [P('a1'), P('a2'), P('a3'), P('a4')])])
  check('a strip: each 4:5 is 343 wide and 429 tall (as Two Point Oh)', r.items.every((i) => i.w === 343 && i.h === 429), JSON.stringify(r.items.map((i) => [i.w, i.h])))
  check('a strip: 16 between, 16 before the first', r.items[0].x === 16 && r.items[1].x === 16 + 343 + 16)
  check('a strip runs past the screen and says how far', r.strip === 16 + 4 * 343 + 3 * 16 + 16, String(r.strip))
  check('a strip adds its 18px rule', r.h === 429 + 18, String(r.h))
}
{
  const tall = img('t', 900, 1600) // 9:16
  const [r] = rows([row('a', [tall, tall, tall])])
  check('a strip: a 9:16 clip takes the 576 shelf (as DumpStat)', r.items[0].h === 576, String(r.items[0].h))
}
{
  const [r] = rows([row('a', [P('a1'), P('a2'), P('a3')], {panel: 'light'})])
  check('a panel keeps 24 above and below a strip', r.h === 429 + 48 + 18, String(r.h))
}
{
  const [a, b] = rows([row('a', [P('a1')]), row('b', [P('b1')])])
  check('a section follows the one above by 24', b.y === a.y + a.h + 24, `${a.y} ${a.h} ${b.y}`)
}
{
  const [r] = rows([row('a', [W('a1')], {edgeToEdge: true})])
  check('edge to edge runs the whole screen', r.items[0].x === 0 && r.items[0].w === 390 && r.items[0].h === 219, JSON.stringify(r.items[0]))
}
{
  const [r] = rows([{_type: 'textSection', _key: 't', body: [{_type: 'block', children: [{_type: 'span', text: 'Hello there'}]}]}])
  check('words run the column', r.items[0].x === 16 && r.items[0].w === 358)
}
{
  const [r] = rows([row('a', [P('a1'), T('a2', 'Some words')])])
  check('a pair with words: the words take the column too', r.items[1].w === 358)
}
{
  const [a] = rows([row('a', [P('a1')])], 430)
  check('the column follows the screen width', a.items[0].w === 430 - 32, String(a.items[0].w))
}
{
  const secs = [row('a', [P('a1'), P('a2')]), row('b', [P('b1')])]
  const keys = (rs) => rs.map((r) => r.key).join()
  check('the same sections, in the same order, as the computer draws them', keys(rows(secs)) === keys(pageRows(secs, 1200, {width: 1200, height: 750})))
}
done()
