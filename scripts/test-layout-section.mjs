/*
  The page builder's Layout block: a section that sets a saved layout and a
  body (text and pictures) and draws them the way a post is drawn.
  Usage: node scripts/test-layout-section.mjs
*/
import path from 'node:path'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {loadSchemaTypes} from './lib/load-schema.mjs'
import {build} from 'esbuild'
import {mkdir} from 'node:fs/promises'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (name, ok) => { if (!ok) failures += 1; console.log(`${ok ? 'ok   ' : 'FAIL '} ${name}`) }

const outdir = path.join(root, '.superpowers', 'tmp-layout-section')
await mkdir(outdir, {recursive: true})
await build({stdin: {contents: `export * from '${root}/src/lib/layout/postFlow.ts'`, resolveDir: root, loader: 'ts'}, bundle: true, format: 'esm', platform: 'node', outfile: path.join(outdir, 'flow.mjs'), logLevel: 'silent'})
const {sectionLayout} = await import(path.join(outdir, 'flow.mjs'))

const types = await loadSchemaTypes(root)
const by = new Map(types.map((t) => [t.name, t]))
const sec = by.get('layoutSection')
check('layoutSection is a schema type', !!sec)
const fields = (sec?.fields ?? []).map((f) => f.name)
check('it has a layout reference and a body', fields.includes('layout') && fields.includes('body'))
check('the layout field points at saved layouts', (sec?.fields ?? []).find((f) => f.name === 'layout')?.to?.[0]?.type === 'layout')
for (const t of ['page', 'caseStudy']) {
  const of = ((by.get(t)?.fields ?? []).find((f) => f.name === 'sections')?.of ?? []).map((m) => m.type)
  check(`${t}.sections offers it`, of.includes('layoutSection'))
}
check('queries follow the layout reference', /layout->/.test(readFileSync(path.join(root, 'src/lib/queries.ts'), 'utf8')))
check('the add menu has a picture for it', (() => { try { return readFileSync(path.join(root, 'studio/static/blocks/layoutSection.svg'), 'utf8').includes('<svg') } catch { return false } })())

const spec = JSON.stringify({v: 1, latticeId: 'six', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 1, image: 0, video: 0, sketches: 0}, boxes: [{kind: 'text', x: 0, y: 10, w: 20, h: 20, layer: 0, cols: 1}], headerUnits: 8, heightUnits: 60, unplaced: {}})
check('sectionLayout reads a followed layout', sectionLayout({layout: {spec}}) !== null)
check('and returns null for none, or a broken spec', sectionLayout({}) === null && sectionLayout({layout: {spec: '{'}}) === null)
process.exit(failures ? 1 : 0)
