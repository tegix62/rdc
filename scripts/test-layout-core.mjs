/*
  The layout tool's core (src/lib/layout/): seeded random, inventory,
  lattices, dealer. Pure TypeScript, bundled with esbuild and run in Node.

  Usage: node scripts/test-layout-core.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`)
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const outdir = path.join(root, 'node_modules', '.cache', 'layout-core')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'core.mjs')
await build({
  stdin: {
    contents: `export * from './src/lib/layout/rng.ts';`,
    resolveDir: root, loader: 'ts',
  },
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const L = await import(outfile)

/* Task 1: seeded random and the inventory */
const run = (s) => { const r = L.mulberry32(s); return [r(), r(), r(), r(), r()] }
check('mulberry32(7) repeats', same(run(7), run(7)))
check('different seeds differ', !same(run(7), run(8)))
check('mulberry32 stays in [0,1)', run(3).every((n) => n >= 0 && n < 1))
check('normalizeInventory clamps and floors',
  same(L.normalizeInventory({image: -3, text: 2.7, sketches: 999}), {head: 0, text: 2, image: 0, video: 0, sketches: 60}))

if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
