/*
  A dealt deck page read as layout boxes (src/lib/rooms/deck/boxes.ts), the
  format hand-made pages edit with src/lib/layout/edit.ts. Bundled with
  esbuild because edit.ts uses extensionless imports.
  Usage: node scripts/test-rooms-deck-boxes.mjs
*/
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'
import {checker} from './lib/fake-d1.mjs'
import {deckRoom, update2, sketches} from './lib/deck-fixtures.mjs'
import {DEFAULT_DECK} from '../src/lib/rooms/deckData.ts'
import {compose} from '../src/lib/rooms/deck/compose.ts'
const {check, done} = checker()

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outdir = path.join(root, 'node_modules', '.cache', 'deck-boxes')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'boxes.mjs')
await build({
  stdin: {contents: `export * from './src/lib/rooms/deck/boxes.ts'; export {moveBox} from './src/lib/layout/edit.ts'; export {LATTICES as SHARED} from './src/lib/layout/lattices.ts';`, resolveDir: root, loader: 'ts'},
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {pageBoxes, boxesLayout, moveBox, SHARED} = await import(pathToFileURL(outfile).href)

const settings = {...DEFAULT_DECK, lattice: 'six'}
const pages = compose({...update2(), items: sketches(30), settings}, deckRoom(), settings, {seed: 4, pages: {}, locks: [], phoneSeed: 1})
const page = pages.find((p) => p.type === 'page' && p.lay.length >= 2)
const boxes = pageBoxes(page)
check('one box per placed piece', boxes.length === page.lay.length)
check('kinds map: set → sketches, video → video, the rest → text',
  boxes.map((b) => b.kind).join() === page.lay.map((l) => ({set: 'sketches', video: 'video'})[l.kind] ?? 'text').join(), boxes.map((b) => b.kind).join())
check('boxes sit in field units (x from 0 at the left margin, y from 0 at the field top)',
  boxes.every((b, i) => b.x === page.lay[i].R.x - 2 && b.y === page.lay[i].R.y - 5 && b.w === page.lay[i].R.w && b.h === page.lay[i].R.h))
check('a cover page has no boxes', pageBoxes(pages[0]).length === 0)
const lay = boxesLayout(page, 'six')
check('boxesLayout: the field as a layout', lay.latticeId === 'six' && lay.headerUnits === 0 && lay.heightUnits === 28 && lay.boxes.length === boxes.length)
const i = boxes.findIndex((b) => b.w >= 13)
const one = {...lay, boxes: [lay.boxes[i]]}
const dx = one.boxes[0].x + one.boxes[0].w + 7 <= 58 ? 7 : -7
const moved = moveBox(one, SHARED.six, 0, dx, 0, {free: false})
check('edit.ts moves a deck box and snaps it to a Six column',
  moved.boxes[0].x !== one.boxes[0].x && [0, 10, 20, 30, 40, 50].includes(moved.boxes[0].x), `${one.boxes[0].x} → ${moved.boxes[0].x}`)
done()
