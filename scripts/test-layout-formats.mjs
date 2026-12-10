/*
  The shared screen formats (src/lib/layout/formats.ts): 16:9 and 3:2, and a layout that names one.
  Usage: node scripts/test-layout-formats.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'layout-formats')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'formats.mjs')
await build({
  stdin: {contents: `export * from './src/lib/layout/formats.ts'; export * from './src/lib/layout/spec.ts'; export * from './src/lib/layout/lattices.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const F = await import(outfile)
const G = await import('../src/lib/rooms/deck/grid.ts')

const sf = F.SCREEN_FORMATS
check('16:9 is rh 8, frameH 35', sf['16:9'].rh === 8 && sf['16:9'].frameH === 35)
check('3:2 is rh 10, frameH 41', sf['3:2'].rh === 10 && sf['3:2'].frameH === 41)
check('both are 62 wide', F.FRAME_W === 62)
check('deck names round-trip', ['16:9', '3:2'].every((f) => F.fromDeckFormat(F.toDeckFormat(f)) === f))
check('toDeckFormat maps to wide and standard', F.toDeckFormat('16:9') === 'wide' && F.toDeckFormat('3:2') === 'standard')
check('the deck FORMATS equal the shared ones', ['wide', 'standard'].every((k) => {
  const s = sf[F.fromDeckFormat(k)]
  return G.FORMATS[k].rh === s.rh && G.FORMATS[k].frameH === s.frameH
}))

const lat = F.LATTICES.six
const base = {v: 1, latticeId: 'six', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 0, image: 0, video: 0, sketches: 0}, headerUnits: lat.headerUnits, heightUnits: 40, unplaced: {}, boxes: []}
const parse = (o) => { try { return F.parseLayout(JSON.stringify(o)) } catch (e) { return e } }
check('parseLayout accepts format 3:2', parse({...base, format: '3:2'}).format === '3:2')
const bad = parse({...base, format: '4:3'})
check('parseLayout rejects format 4:3', bad instanceof Error && /bad format/.test(bad.message))
check('a layout with no format round-trips unchanged', JSON.stringify(parse(base)) === JSON.stringify(base))
done()
