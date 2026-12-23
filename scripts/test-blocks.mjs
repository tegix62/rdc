/*
  One list of blocks (src/lib/blocks.ts): the page builder's Add menu and the Layout view's Add a box read it, and a
  block in it must be in the page and case study sections lists and drawn by Sections.astro.
  Usage: node scripts/test-blocks.mjs
*/
import {checker} from './lib/fake-d1.mjs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'
const {check, done} = checker()
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'blocks')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'blocks.mjs')
await build({
  stdin: {contents: `export * from './src/lib/blocks.ts'; export {newItem} from './src/lib/layout/pageBody.ts'; export * from './src/lib/button.ts'; export {embedWidth} from './src/lib/embed.ts'; export {pageRows} from './src/lib/builder/rows.ts'; export {rowsToLayout} from './src/lib/builder/toLayout.ts'; export {pageRowsPhone} from './src/lib/builder/phoneRows.ts'; export {aboutAsBlocks} from './src/lib/builder/fixedPage.ts'; export {setText} from './src/lib/builder/edit.ts'; export {workRow, workHeight} from './src/lib/workRow.ts'; export {reconcile} from './src/lib/builder/shuffle.ts'; export {parsePostLayout} from './src/lib/layout/postFlow.ts'; export {oneContactForm} from './src/lib/oneContactForm.ts'; export {shufflePicked} from './src/lib/builder/shuffle.ts'; export {LATTICES} from './src/lib/layout/lattices.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {ADD_CHOICES, PAGE_BLOCK_TYPES, newBlock, newItem, buttonLink, buttonProblem, embedWidth, pageRows, rowsToLayout, pageRowsPhone, oneContactForm, shufflePicked, LATTICES, aboutAsBlocks, setText, workRow, workHeight, reconcile, parsePostLayout} = await import(outfile)
const read = (f) => readFile(path.join(root, f), 'utf8')
const [page, caseStudy, sections] = await Promise.all([read('studio/schemaTypes/page.ts'), read('studio/schemaTypes/caseStudy.ts'), read('src/components/Sections.astro')])

check('the choices are Text, Image, Button, Embed, Contact form, Video, Mosaic, Gather, Work', JSON.stringify(ADD_CHOICES.map((c) => c.label)) === JSON.stringify(['Text', 'Image', 'Button', 'Embed', 'Contact form', 'Video', 'Mosaic', 'Gather', 'Work']))
check('every choice is a type a page can hold', ADD_CHOICES.every((c) => PAGE_BLOCK_TYPES.includes(c.type)))
for (const t of PAGE_BLOCK_TYPES) {
  check(`${t}: in the page's sections list`, page.includes(`{type: '${t}'}`))
  check(`${t}: in the case study's sections list`, caseStudy.includes(`{type: '${t}'}`))
  check(`${t}: drawn by Sections.astro`, sections.includes(`case '${t}'`))
}
for (const c of ADD_CHOICES) check(`newBlock(${c.id}) is a ${c.type}`, newBlock(c.id, false).item._type === c.type)
check('Image holds a mediaImage', newBlock('image', false).item.items[0]._type === 'mediaImage')
check('Video holds a mediaVideo', newBlock('video', false).item.items[0]._type === 'mediaVideo')
check('Gather is an empty gather', (() => { const g = newBlock('gather', false).item; return Array.isArray(g.pieces) && g.pieces.length === 0 && g.openFirst === true && g.side === 'left' })())
check('Text in a post is a paragraph', newBlock('text', true).item._type === 'block')
check('two calls give different keys', newBlock('text', false).key !== newBlock('text', false).key)
check('pageBody still exports newItem as newBlock', newItem === newBlock)
/* a button's link, as people type them */
const links = {'/contact': '/contact', '#work': '#work', 'https://a.co/x?y=1': 'https://a.co/x?y=1', ' /about ': '/about', '/about\u200b\u200c': '/about', 'mailto:me@a.co': 'mailto:me@a.co', 'me@a.co': 'mailto:me@a.co', 'instagram.com/x': 'https://instagram.com/x', 'tel:+15550100': 'tel:+15550100'}
check('a link typed any usual way works', Object.entries(links).every(([a, b]) => buttonLink(a) === b), JSON.stringify(Object.keys(links).map(buttonLink)))
const bad = ['javascript:alert(1)', 'JaVaScript:alert(1)', 'java\u200bscript:alert(1)', 'data:text/html,x', '//evil.example', '/\\evil.example', 'contact', 'a b.co', 'vbscript:x', 'https://', '', null, 7]
check('anything else is no link', bad.every((b) => buttonLink(b) === null), JSON.stringify(bad.map(buttonLink)))
check('a wrong link says why, an empty one says nothing', !!buttonProblem('contact') && buttonProblem('') === null && buttonProblem('/x') === null)
/* their size on the page: a line of the words' column */
const player = '<iframe style="border: 0; width: 350px; height: 470px;" src="https://bandcamp.com/EmbeddedPlayer/album=1/"></iframe>'
const two = [{_type: 'textSection', _key: 't', body: []}, {_type: 'buttonSection', _key: 'b', label: 'See the work', link: '/x'}, {_type: 'embed', _key: 'e', code: player}, {_type: 'embed', _key: 'n'}]
for (const [name, rows] of [['a computer', pageRows(two, 1440, {width: 1440, height: 900})], ['a phone', pageRowsPhone(two, 390)]]) {
  const [t, b, e, n] = rows.map((r) => r.items[0])
  check(`${name}: a button and a player start where words start; a player is as wide as it was made for`, b.x === t.x && e.x === t.x && b.h === 48 && b.w < 200 && e.w === 350 && e.h === 470 && n.w === t.w, JSON.stringify([t, b, e, n]))
}
for (const g of ['mobile', 'six', 'rail', 'times', 'tufte']) {
  const bs = rowsToLayout(two, g).boxes
  check(`${g}: words, a button and a player get the same box, so Shuffle keeps them lined up`, bs.every((b) => b.x === bs[0].x && b.w === bs[0].w), JSON.stringify(bs.map((b) => [b.x, b.w])))
}
check('a player that names no width takes the column', embedWidth('<iframe style="width: 100%; height: 42px" src="x"></iframe>') === null)
/* the contact form: a line of the words' column too, once to a page */
check('the contact form is a new block with nothing in it', (() => { const b = newBlock('contact', false).item; return b._type === 'contactFormSection' && Object.keys(b).join() === '_type,_key' })())
const withForm = [two[0], {_type: 'contactFormSection', _key: 'f'}]
for (const [name, rows, w, h] of [['a computer', pageRows(withForm, 1440, {width: 1440, height: 900}), 672, 504], ['a phone', pageRowsPhone(withForm, 390), 358, 528]]) {
  const [t, f] = rows.map((r) => r.items[0])
  check(`${name}: the form starts where words start and takes their column`, f.x === t.x && f.w === w && f.h === h, JSON.stringify([t, f]))
}
for (const g of ['mobile', 'six', 'rail', 'times', 'tufte']) {
  const bs = rowsToLayout(withForm, g).boxes
  const lat = LATTICES[g]
  check(`${g}: the form gets the words' box, on the column lines`, bs[0].x === bs[1].x && bs[0].w === bs[1].w && lat.starts.includes(bs[1].x) && lat.ends.includes(bs[1].x + bs[1].w), JSON.stringify(bs.map((b) => [b.x, b.w])))
  const pic = (k) => ({_type: 'mediaRowSection', _key: k, items: [{_type: 'mediaImage', _key: `${k}i`}]})
  let narrow = 0
  for (let seed = 1; seed <= 40; seed++) {
    const r = shufflePicked([pic('p'), pic('q'), withForm[1]], null, [{rowKey: 'f', itemKey: 'f'}], g, seed, {textRows: () => 8, headRows: () => 4, captionRows: () => 2})
    const b = r.layout.boxes.find((x) => x.id === r.layout.pins.f)
    if (b.w < 14) narrow++
  }
  check(`${g}: Shuffle never squeezes the form into a narrow column`, narrow === 0, `${narrow} narrow`)
}
const f = (k) => ({_type: 'contactFormSection', _key: k})
check('of two forms on a page the first is drawn, everything else stays', JSON.stringify(oneContactForm([two[0], f('a'), two[1], f('b')]).map((s) => s._key)) === '["t","a","b"]' && oneContactForm(undefined).length === 0)
/* the Work block: one row of the Homepage picks */
check('Work shows four picks, a hero tile counting for two', workRow([1, 2, 3, 4, 5].map((n) => ({n}))).length === 4 && JSON.stringify(workRow([{n: 1}, {n: 2, heroTile: true}, {n: 3, heroTile: true}, {n: 4}, {n: 5}]).map((x) => x.n)) === '[1,2,4]' && workRow(null).length === 0)
check('Work is as tall as the site draws it (read off the built About at 1512 and 390)', Math.abs(workHeight(1448) - 396) <= 3 && Math.abs(workHeight(358, 2) - 398) <= 3, `${workHeight(1448)} ${workHeight(358, 2)}`)
/* About, from its old fields to blocks */
const about = {_id: 'a', _type: 'page', title: 'About Chris', heading: 'Chris', slug: {current: 'about'}, heroAlt: 'Me', heroImage: {_type: 'image', asset: {_type: 'reference', _ref: 'image-abc-1900x1900-webp'}}, body: [{_type: 'block', _key: 'b1', children: [{_type: 'span', _key: 's', text: 'Hello'}]}]}
const ab = aboutAsBlocks(about)
check('About becomes its picture, words, work and two buttons', ab.sections.map((s) => s._type).join() === 'mediaRowSection,textSection,workSection,buttonSection,buttonSection' && ab.sections[0].items[0].image.alt === 'Me' && ab.sections[1].heading === 'Chris' && ab.sections[1].body === about.body)
check('its words and picture leave their old fields, which tells the site to draw the blocks', ['body', 'heroImage', 'heroAlt'].every((k) => k in ab && ab[k] === undefined))
check('opening it twice gives the same blocks', JSON.stringify(ab) === JSON.stringify(aboutAsBlocks(about)))
const al = parsePostLayout(ab.layoutSpec)
check('every block has a box on the lines of Six, none over another', al.boxes.length === 5 && al.boxes.every((b) => LATTICES.six.starts.includes(b.x) && LATTICES.six.ends.includes(b.x + b.w)) && al.boxes.every((a, i) => al.boxes.every((b, j) => i === j || a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h)))
check('any other page, and About once it is blocks, is left alone', aboutAsBlocks({...about, slug: {current: 'video'}}) === null && aboutAsBlocks({...about, ...ab}) === null && aboutAsBlocks(null) === null)
const mine = aboutAsBlocks({...about, sections: [{_type: 'textSection', _key: 'mine'}]})
check('blocks already under the words stay, before the work', mine.sections.map((s) => s._key).indexOf('mine') === 2 && mine.layoutSpec === undefined)
check('with no picture it is rows', aboutAsBlocks({...about, heroImage: undefined}).sections[0]._type === 'textSection')
/* a heading is typed in place; a box keeps its size while its words change */
const typed = setText(ab.sections, 'about-words', null, 'heading', ' New name ')
check('typing in a heading changes the heading alone', typed[1].heading === 'New name' && typed[1].body === about.body)
const renamed = typed.map((s) => (s._key === 'about-contact' ? {...s, label: 'Write to me'} : s))
check('words typed in and a button renamed keep their boxes', JSON.stringify(reconcile(ab.sections, renamed, al, 'six').boxes) === JSON.stringify(al.boxes))
done()
