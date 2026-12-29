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
  stdin: {contents: `export {mainHeadingKey} from './src/lib/builder/fixedPage.ts'; export {pageRowsPhone} from './src/lib/builder/phoneRows.ts'; export {pageRows, wordsHeight, ROW_TEXT_TOP, TEXT_MAX} from './src/lib/builder/rows.ts'; export * as M from './src/lib/measure.ts'; export {clipShapes} from './src/lib/video.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {pageRowsPhone, mainHeadingKey, pageRows, wordsHeight, ROW_TEXT_TOP, TEXT_MAX, M, clipShapes} = await import(outfile)

const VP = {width: 1512, height: 900}
const img = (k, w, h) => ({_type: 'mediaImage', _key: k, image: {asset: {_ref: `image-${k}abc-${w}x${h}-jpg`}}})
const P = (k) => img(k, 800, 1000) // 4:5
const L = (k) => img(k, 1200, 800) // 3:2
const row = (k, items, extra = {}) => ({_type: 'mediaRowSection', _key: k, items, ...extra})
const span = (r) => r.items[r.items.length - 1].x + r.items[r.items.length - 1].w - r.items[0].x
const near = (a, b) => Math.abs(a - b) <= 2

/* pictures in a row stand as far apart as the grid's columns: 2 of its 58 units */
const GUTTER = Math.round((M.roomAt(VP.width) * 2) / 58)
const upTo = (ratios) => M.rowFill(ratios, M.rowMaxAt(ratios.length, VP.height), GUTTER, M.roomAt(VP.width)).width

const cases = [
  ['single 4:5', row('a', [P('a1')]), M.singlePlateFill(0.8).width],
  ['single 3:2', row('b', [L('b1')]), M.singlePlateFill(1.5).width],
  ['two-up 4:5', row('c', [P('c1'), P('c2')]), upTo([0.8, 0.8])],
  ['two-up 3:2', row('d', [L('d1'), L('d2')]), upTo([1.5, 1.5])],
  ['three-up 4:5', row('e', [P('e1'), P('e2'), P('e3')]), upTo([0.8, 0.8, 0.8])],
  ['three-up 3:2', row('f', [L('f1'), L('f2'), L('f3')]), upTo([1.5, 1.5, 1.5])],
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
/* Equal slots (Layout fit or fill) take the row's one slot shape, as the site does (src/lib/slotShape.ts). Two Point Oh's
   five rows, sizes measured on the built page at 1440x900 (/work/two-point-oh, Dec 22, once the gaps were the grid's). */
{
  const vid = (k, extra = {}) => ({_type: 'mediaVideo', _key: k, videoPlayback: 'click', videoSrc: `https://example.com/${k}.mp4`, ...extra})
  const pic = (k, ref) => ({_type: 'mediaImage', _key: k, image: {asset: {_ref: ref}}})
  const tpo = [
    row('social', [vid('v1'), vid('v2'), vid('v3'), vid('v4')], {cellShape: '9 / 16', panel: 'light', rowLayout: 'fit'}),
    row('luke', [pic('l1', 'image-205046293fc5-4096x2692-webp'), pic('l2', 'image-9c67eefbc9ef-5029x3772-jpg')], {cellShape: '5 / 4', panel: 'none', rowLayout: 'fill'}),
    row('posters', [pic('p1', 'image-e9266d504c97-950x1220-webp'), pic('p2', 'image-329248a1d3ee-2160x2880-jpg'), pic('p3', 'image-a9fd50fdc248-800x999-gif'), pic('p4', 'image-7085489dac55-800x1000-gif')], {cellShape: '4 / 5', rowLayout: 'fill'}),
    row('shirt', [pic('s1', 'image-ac133321f414-2000x2000-webp'), vid('s2', {videoPlayback: 'autoplay'})], {cellShape: 'auto', panel: 'none', rowLayout: 'fit'}),
    row('cole', [pic('c1', 'image-de828a5683c7-2880x3600-webp'), pic('c2', 'image-ff447f5ee7d1-2000x2500-webp')], {cellShape: 'auto', panel: 'none', rowLayout: 'fit'}),
  ]
  const live = {social: [326, 580, 4], luke: [664, 531, 2], posters: [308, 386, 4], shirt: [664, 664, 2], cole: [664, 830, 2]}
  for (const r of pageRows(tpo, 1440, {width: 1440, height: 900})) {
    const [w, h, n] = live[r.key]
    const ok = r.items.length === n && r.items.every((i) => near(i.w, w) && near(i.h, h)) && near(r.items[0].x, 32)
    check(`Two Point Oh ${r.key}: ${r.items.map((i) => `${i.w}x${i.h}`).join(' ')} against the live ${n} x ${w}x${h}`, ok)
  }
  const [two] = pageRows(tpo.slice(1, 2), 1512, VP)
  const col = M.roomAt(1512) / 58
  check('two equal pictures end on column lines: 28 units, a gap of 2, 28 units', near(two.items[0].x + two.items[0].w, 32 + 28 * col) && near(two.items[1].x, 32 + 30 * col), JSON.stringify(two.items.map((i) => [i.x, i.w])))
  const [shape] = pageRows([row('own', [P('o1'), L('o2')], {rowLayout: 'shape'})], 1440, {width: 1440, height: 900})
  check('Layout "shape" still keeps each picture at its own shape', !near(shape.items[0].w, shape.items[1].w))
}

/* Clips that play by themselves have no height limit on the site: a row of them shares its whole width. Hug a Mug's
   three, measured on the live page (27 Dec). */
{
  const clip = (name, playback = 'autoplay') => ({_type: 'mediaVideo', _key: name, videoPlayback: playback, videoSrc: `https://video.rumeaudesign.co/v/${name}`})
  const names = ['hugamug-lattevideography-01-chrisrumeau-murao76o.webm', 'hugamug-socialmedia-january-chrisrumeau-muraohr8.webm', 'hugamug-socialmedia-logoandlatte-chrisrumeau-muraox5h.mp4']
  for (const n of names) clipShapes.set(`https://video.rumeaudesign.co/v/${n}`, 9 / 16) // read from the file in the browser
  const at = (items, extra = {panel: 'light', rowLayout: 'shape'}) => pageRows([row('clips', items, extra)], 1440, {width: 1440, height: 900})[0]
  const r = at(names.map((n) => clip(n)))
  check(`three clips on a panel fill it: ${r.items.map((i) => `${i.w}x${i.h}`).join(' ')} against the live 3 x 443x787`, r.items.every((i) => near(i.w, 443) && near(i.h, 787)) && near(r.items[0].x, 32))
  check('clips that wait to be pressed keep the picture limit', at(names.map((n) => clip(n, 'click'))).items[0].h < 600)
}

/* words beside a picture: headings, lists and quotes take the room they are drawn in, not that of one run of plain words */
{
  const long = 'These words are long enough to take several lines of a column, so that an estimate a line short would show. '.repeat(3).trim()
  const b = (key, more) => ({_type: 'block', _key: key, style: 'normal', children: [{_type: 'span', _key: key + 's', text: long}], ...more})
  const body = [b('h', {style: 'h2'}), b('q', {style: 'blockquote'}), b('l', {listItem: 'bullet'}), b('n', {listItem: 'number'})]
  const r = pageRows([row('words', [P('w1'), {_type: 'mediaTextItem', _key: 't', body}])], VP.width, VP)[0]
  const want = ROW_TEXT_TOP + wordsHeight(body, Math.min(TEXT_MAX, r.items[1].w))
  check(`words beside a picture: the row holds them (${r.h} for ${want})`, r.h >= want)
}

/* a Text block's heading takes what the site gives it: 16px bold and 16 under it; the page's main heading 28px */
{
  const sec = {_type: 'textSection', _key: 'th', heading: 'Second', body: [{_type: 'block', _key: 'b', children: [{_type: 'span', _key: 's', text: 'Words'}]}]}
  const plain = pageRows([sec], VP.width, VP)[0].h, main = pageRows([{...sec, pageHeading: true}], VP.width, VP)[0].h
  check(`a heading over its words: ${plain} and ${main}`, plain === Math.ceil(19.2 + 16 + 24) && main === Math.ceil(33.6 + 16 + 24))
  const list = [{...sec, heading: ''}, sec]
  check('the main heading is the first one on a page with a file of its own, and on no other', mainHeadingKey({_type: 'page', slug: {current: 'about'}}, list) === 'th' && mainHeadingKey({_type: 'page', slug: {current: 'contact'}}, list) === 'th' && !mainHeadingKey({_type: 'page', slug: {current: 'studio'}}, list) && !mainHeadingKey({_type: 'caseStudy', slug: {current: 'about'}}, list))
}

/* a row's heading stands over its pictures and each caption under its own, on a computer and a phone */
{
  const bare = row('c0', [P('k1'), P('k2')]), said = row('c1', [{...P('k1'), caption: 'Short'}, P('k2')], {heading: 'Over the row'})
  for (const [name, rows] of [['computer', (s) => pageRows([s], VP.width, VP)[0]], ['phone', (s) => pageRowsPhone([s], 390)[0]]]) {
    const a = rows(bare), b = rows(said), more = 24 + 8 // one line of caption and the space over it
    check(`${name}: the heading is ${b.head}, the caption ${b.items[0].cap}, the row ${b.h} for ${a.h}`, Math.abs(b.head - 43.2) < 0.01 && b.items[0].cap === more && !b.items[1].cap && b.items[0].h === a.items[0].h && b.h === Math.ceil(a.h + b.head + more))
  }
  check('on a case study the heading is 16px from its pictures', Math.abs(pageRows([{...said, inBand: true}], VP.width, VP)[0].head - 35.2) < 0.01)
}

done()
