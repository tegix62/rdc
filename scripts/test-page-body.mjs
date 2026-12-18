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
const {sectionsToBody, postCells, postInventory} = await import(outfile)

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
done()
