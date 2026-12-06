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
    contents: `export * from './src/lib/layout/rng.ts'; export * from './src/lib/layout/lattices.ts';`,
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

/* Task 2: lattices and guide lines */
for (const [n, c] of [[2, 28], [3, 18], [4, 13], [5, 10], [6, 8]]) {
  const l = L.columnLayer(n)
  check(`columnLayer(${n}) is ${c} units`, l.colUnits === c && n * l.colUnits + (n - 1) * l.gapUnits === 58)
}
check('columnLayer(7) throws', (() => { try { L.columnLayer(7); return false } catch { return true } })())
const M = L.LATTICES.mobile
const edges = [...new Set([...M.starts, ...M.ends])].sort((a, b) => a - b)
check('Mobile has the 22 Gerstner edges', same(edges, [0,8,10,12,13,15,18,20,22,24,28,30,34,36,38,40,43,45,46,48,50,58]), edges.join(','))
check('Six is 6 columns of 8', L.LATTICES.six.layers.length === 1 && L.LATTICES.six.layers[0].count === 6 && L.LATTICES.six.layers[0].colUnits === 8)
const rail = L.trackLayer([4, 12, 8, 8, 8, 8], 2)
check('Rail tracks sum to 58', rail.ends[rail.ends.length - 1] === 58 && rail.starts[0] === 0 && rail.starts[1] === 6)
check('Rail lattice uses those tracks', same(L.LATTICES.rail.starts, rail.starts) && same(L.LATTICES.rail.ends, rail.ends))
const g = L.guideLines(M)
check('units 10 and 48 are both start and end', g.filter((x) => x.mark === 'both').map((x) => x.pos).join() === '10,48')
check('guideLines ascending, one per position', g.every((x, i) => i === 0 || x.pos > g[i - 1].pos))
check('guidePx: end at 8 is 79, start at 10 is 100',
  L.guidePx({pos: 8, mark: 'end'}, 10) === 79 && L.guidePx({pos: 10, mark: 'start'}, 10) === 100 && L.guidePx({pos: 10, mark: 'both'}, 10) === 100)

if (failures) { console.log(`\n${failures} failed`); process.exit(1) }
console.log('\nall passed')
