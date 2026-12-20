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
  stdin: {contents: `export * from './src/lib/blocks.ts'; export {newItem} from './src/lib/layout/pageBody.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {ADD_CHOICES, PAGE_BLOCK_TYPES, newBlock, newItem} = await import(outfile)
const read = (f) => readFile(path.join(root, f), 'utf8')
const [page, caseStudy, sections] = await Promise.all([read('studio/schemaTypes/page.ts'), read('studio/schemaTypes/caseStudy.ts'), read('src/components/Sections.astro')])

check('the choices are Text, Image, Video, Mosaic, Gather', JSON.stringify(ADD_CHOICES.map((c) => c.label)) === JSON.stringify(['Text', 'Image', 'Video', 'Mosaic', 'Gather']))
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
done()
