/*
  The shared set fillers (src/lib/layout/sets.ts): one entry point over cluster, gather and the gather's lead
  variants. Usage: node scripts/test-layout-sets.mjs
*/
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const S = await import('../src/lib/layout/sets.ts')
const G = await import('../src/lib/layout/gatherSet.ts')
const tiles = [1.5, 1, 0.75, 1.33, 1, 1.5, 0.8].map((ratio) => ({ratio}))

const inside = (s, w, h) => s.x >= -1e-6 && s.y >= -1e-6 && s.x + s.w <= w + 1e-6 && s.y + s.h <= h + 1e-6
const clear = (a, b) => a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6
const six = tiles.slice(0, 6)
const c = S.fillSet('cluster', six, 40, 20, 1)
check('cluster places every one of 6 tiles', c && c.take === 6 && c.spots.length === 6)
check('cluster spots are inside the box', c.spots.every((s) => inside(s, 40, 20)))
check('cluster spots do not overlap', c.spots.every((a, i) => c.spots.every((b, j) => i === j || clear(a, b))))
check('gather equals gatherFit', JSON.stringify(S.fillSet('gather', tiles, 40, 20, 1)) === JSON.stringify(G.gatherFit(tiles, 40, 20, 1)))
check('gatherL equals gatherLeadFit left', JSON.stringify(S.fillSet('gatherL', tiles, 40, 20, 1)) === JSON.stringify(G.gatherLeadFit(tiles, 40, 20, 1, 'left', true)))
check('gatherR equals gatherLeadFit right', JSON.stringify(S.fillSet('gatherR', tiles, 40, 20, 1)) === JSON.stringify(G.gatherLeadFit(tiles, 40, 20, 1, 'right', true)))
check('SET_MODES are the five modes in order', JSON.stringify(S.SET_MODES.map((m) => m.id)) === JSON.stringify(['grid', 'cluster', 'gather', 'gatherL', 'gatherR']))

/* Task 2: a sketches box in a blog layout can be a set */
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'layout-sets')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'sets.mjs')
await build({
  stdin: {contents: `export * from './src/lib/layout/lattices.ts'; export * from './src/lib/layout/render.ts'; export * from './src/lib/layout/spec.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const L = await import(outfile)
const lat = L.LATTICES.six
const sty = L.typeStyles('site')
const mk = (box, extra = {}) => ({v: 1, latticeId: 'six', seed: 1, loose: 0, amount: 'some', inventory: {head: 0, text: 0, image: 0, video: 0, sketches: box.tiles ?? 0}, headerUnits: lat.headerUnits, heightUnits: 40, unplaced: {}, boxes: [{kind: 'sketches', x: 0, y: 4, layer: 0, cols: 3, ...box}], ...extra})
const cells = (html) => (html.match(/box-sizing:border-box;border:1px solid/g) ?? []).length
const render = (l) => L.renderLayout(l, lat, {types: sty})

const legacy = mk({w: 30, h: 16, tiles: 7})
const legacyHash = createHash('sha256').update(render(legacy)).digest('hex')
check('a layout with no set renders as before', legacyHash === '8fbb254f8fe5af84e75fecbef51c8ccbadb60df67cd6c013bbf9a386ab6e8ab8', legacyHash)
check('parseLayout accepts set gatherL', (() => { try { return L.parseLayout(JSON.stringify(mk({w: 30, h: 16, tiles: 7, set: 'gatherL'}))).boxes[0].set === 'gatherL' } catch { return false } })())
check('parseLayout rejects set wall', (() => { try { L.parseLayout(JSON.stringify(mk({w: 30, h: 16, tiles: 7, set: 'wall'}))); return false } catch (e) { return /bad set/.test(e.message) } })())
const cl = render(mk({w: 40, h: 24, tiles: 7, set: 'cluster'}))
check('a cluster box draws 7 cells', cells(cl) === 7, String(cells(cl)))
check('a cluster box is not the grid', cl !== render(mk({w: 40, h: 24, tiles: 7})))
const lefts = [...cl.matchAll(/position:absolute;left:([-\d.e]+)px;top:([-\d.e]+)px;width:([-\d.e]+)px;height:([-\d.e]+)px;box-sizing:border-box;border:1px/g)].map((m) => m.slice(1).map(Number))
check('cluster cells stay inside the 40 x 24 box', lefts.length === 7 && lefts.every(([x, y, w, h]) => x >= -1e-6 && y >= -1e-6 && x + w <= 40 * lat.unitPx + 1e-6 && y + h <= 24 * lat.unitPx + 1e-6), JSON.stringify(lefts))
check('a set that cannot hold every tile draws the plain grid, losing none', cells(render(mk({w: 30, h: 6, tiles: 7, set: 'gather'}))) === 7 && render(mk({w: 30, h: 6, tiles: 7, set: 'gather'})) === render(mk({w: 30, h: 6, tiles: 7})))
for (const [n, w, h, set] of [[5, 18, 28, 'gather'], [7, 18, 38, 'gather'], [5, 38, 18, 'gatherL'], [9, 18, 48, 'gatherR']]) {
  const html = render(mk({w, h, tiles: n, set}))
  check(`a dealt-size box (${w}x${h}, ${n} tiles) really draws ${set}, not the grid`, cells(html) === n && html !== render(mk({w, h, tiles: n})))
}
check('a gather box with 0 tiles renders', (() => { try { return typeof render(mk({w: 30, h: 16, tiles: 0, set: 'gather'})) === 'string' } catch { return false } })())
check('a box too narrow for the set draws the grid cells', cells(render(mk({w: 1, h: 16, tiles: 5, set: 'gather'}))) === 5)
done()
