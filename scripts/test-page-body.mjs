/*
  A page's sections as the layout engine's body (src/lib/layout/pageBody.ts): words become blocks, every other block
  stays whole, order and keys are kept, and the post engine can place the result on a grid.
  Usage: node scripts/test-page-body.mjs
*/
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'page-body')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'page-body.mjs')
await build({
  stdin: {contents: `export * from './src/lib/layout/pageBody.ts'; export * from './src/lib/layout/postFlow.ts'; export * from './src/lib/layout/postInventory.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {sectionsToBody, postCells, postInventory, addContent, removeContent, keysOf, textPatch} = await import(outfile)

const blk = (k, t, style = 'normal') => ({_type: 'block', _key: k, style, markDefs: [], children: [{_type: 'span', _key: 's', text: t, marks: []}]})
const sections = [
  {_type: 'textSection', _key: 'a', heading: 'Why', body: [blk('p1', 'First words'), blk('p2', 'More words')]},
  {_type: 'mediaRowSection', _key: 'r', items: [{_type: 'mediaImage', _key: 'i1'}]},
  {_type: 'textSection', _key: 'b', body: [blk('p3', 'Last words')], notes: [{_type: 'image', _key: 'n'}]},
  {_type: 'gatherSection', _key: 'g'},
]
const body = sectionsToBody(sections)
check('words become blocks, heading first', body.slice(0, 3).map((b) => b._type + ':' + b._key).join() === 'block:a-h,block:p1,block:p2')
check('the heading is a heading block', body[0].style === 'h2' && body[0].children[0].text === 'Why')
check('a media row stays whole, in place', body[3]._type === 'mediaRowSection' && body[3]._key === 'r')
check('a text section with more than words stays whole', body[4]._type === 'textSection' && body[4]._key === 'b')
check('every other block stays whole', body[5]._type === 'gatherSection')
check('nothing else invented or lost', body.length === 6)
check('not a list: nothing', sectionsToBody(undefined).length === 0 && sectionsToBody('x').length === 0)
const inv = postInventory(body).inventory
check('the engine counts the rest as picture boxes', inv.image === 3 && inv.text >= 1, JSON.stringify(inv))
const layout = {v: 1, latticeId: 'six', amount: 'some', seed: 1, loose: 0, headerUnits: 0, heightUnits: 40, inventory: {head: 0, text: 1, image: 3, video: 0, sketches: 0}, unplaced: {}, boxes: [
  {kind: 'text', x: 0, y: 0, w: 28, h: 10, layer: 0, cols: 6, id: 'b1'},
  {kind: 'image', x: 30, y: 0, w: 28, h: 12, layer: 0, cols: 6, id: 'b2'},
  {kind: 'image', x: 0, y: 14, w: 28, h: 12, layer: 0, cols: 6, id: 'b3'},
  {kind: 'image', x: 30, y: 14, w: 28, h: 12, layer: 0, cols: 6, id: 'b4'},
]}
const {cells, rest} = postCells(layout, body)
check('placed on a grid: words in the text box, blocks in the picture boxes', cells.length === 4 && rest.length === 0 && cells.filter((c) => c.piece.items[0]._type === 'block').length === 1)
check('the words keep their order', cells.find((c) => c.piece.items[0]._type === 'block').piece.items.map((b) => b._key).join() === 'a-h,p1,p2')

/* editing from the Layout view */
const a1 = addContent(sections, 'text', false)
check('add Text to a page: a text section with an empty paragraph, at the end', a1.list.length === 5 && a1.list[4]._type === 'textSection' && a1.list[4].body[0]._key === a1.key && a1.list[4].body[0].children[0].text === '')
check('add Text to a post: a paragraph', addContent([], 'text', true).list[0]._type === 'block')
const a2 = addContent(sections, 'image', false)
check('add Image: a media row holding one empty picture', a2.list[4]._type === 'mediaRowSection' && a2.list[4].items.length === 1 && a2.list[4].items[0]._type === 'mediaImage' && a2.list[4]._key === a2.key)
check('add Video: a media row holding one empty video', addContent(sections, 'video', false).list[4].items[0]._type === 'mediaVideo')
check('add Mosaic: the Mosaic block with no pictures', addContent(sections, 'mosaic', false).list[4]._type === 'gridSection')
check('added blocks are counted as boxes by the engine', postInventory(sectionsToBody(a2.list)).inventory.image === 4)
check('adding changes nothing it was given', sections.length === 4)
check('remove a media row', removeContent(sections, ['r']).map((x) => x._key).join() === 'a,b,g')
const gone = removeContent(sections, ['p1', 'p2', 'a-h'])
check('remove all of a text section: the section goes', gone.length === 3 && !gone.some((s) => s._key === 'a'))
const part = removeContent(sections, ['p1'])
check('remove one paragraph: the section stays with the other', part[0].body.length === 1 && part[0].body[0]._key === 'p2')
check('keysOf a text section names its paragraphs and heading', keysOf(sections, 'a').join() === 'a,a-h,p1,p2')
const t1 = textPatch(sections, 'sections', 'p1', 'New words')
check('typing: a paragraph in a text section', t1.path === 'sections[_key=="a"].body[_key=="p1"].children' && t1.value[0].text === 'New words' && t1.value.length === 1)
check('typing: a text section\'s heading', textPatch(sections, 'sections', 'a-h', 'Why now').path === 'sections[_key=="a"].heading')
check('typing: a post\'s paragraph', textPatch([blk('x', 'hi')], 'body', 'x', 'yo').path === 'body[_key=="x"].children')
const marked = [{_type: 'block', _key: 'm', children: [{_type: 'span', _key: 's1', text: 'a', marks: ['strong']}]}]
check('typing never flattens bold, italic or links', textPatch(marked, 'body', 'm', 'z') === null)
check('typing in an unknown paragraph does nothing', textPatch(sections, 'sections', 'nope', 'z') === null)
done()
