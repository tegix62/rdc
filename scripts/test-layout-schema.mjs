/*
  The Sanity `layout` document: registered, three fields, and its spec
  text is the only place a kept layout lives (placeholder boxes, no assets).

  `sanity` is stubbed so the schema files load in Node without Studio.

  Usage: node scripts/test-layout-schema.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir, readFile} from 'node:fs/promises'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}

const outdir = path.join(root, 'node_modules', '.cache', 'layout-schema')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'schema.mjs')
const stub = {
  name: 'sanity-stub',
  setup(b) {
    b.onResolve({filter: /^sanity$/}, () => ({path: 'sanity', namespace: 'stub'}))
    b.onLoad({filter: /.*/, namespace: 'stub'}, () => ({
      contents: 'export const defineType = (t) => t; export const defineField = (f) => f; export const defineArrayMember = (m) => m',
      loader: 'js',
    }))
  },
}
await build({
  stdin: {contents: `export {default as layout} from './studio/schemaTypes/layout.ts'`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', plugins: [stub],
})
const {layout} = await import(outfile)
const index = await readFile(path.join(root, 'studio/schemaTypes/index.ts'), 'utf8')
check('the layout type is registered in schemaTypes/index.ts',
  /import layout from '\.\/layout'/.test(index) && /schemaTypes = \[[^\]]*\blayout,/.test(index))
check('it is a document', layout?.type === 'document')
check('it has title, latticeId and spec', ['title', 'latticeId', 'spec'].every((n) => layout?.fields.some((f) => f.name === n)))
check('the layout schema offers Gerstner and stores mobile', layout?.fields.find((f) => f.name === 'latticeId')?.options?.list?.some((o) => o.title === 'Gerstner' && o.value === 'mobile'))
check('spec is a text field holding the serialized JSON', layout?.fields.find((f) => f.name === 'spec')?.type === 'text')

if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
