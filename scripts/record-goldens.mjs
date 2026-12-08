/*
  Goldens: what the room deck and the Layouts tool draw today, for a fixed
  spread of content, lattices, settings and seeds. Any change to the shared
  layout foundation must leave every case identical (spec
  2026-12-08-room-decks-blocks-design.md §0).

  Usage: node scripts/record-goldens.mjs   (rewrites scripts/fixtures/goldens/*.json)
  Test:  node scripts/test-goldens.mjs
*/
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {mkdir, writeFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const GOLDEN_DIR = path.join(root, 'scripts', 'fixtures', 'goldens')

async function load() {
  const outdir = path.join(root, 'node_modules', '.cache', 'goldens')
  await mkdir(outdir, {recursive: true})
  const outfile = path.join(outdir, 'engines.mjs')
  await build({
    stdin: {contents: `export * from './src/lib/layout/lattices.ts'; export * from './src/lib/layout/deal.ts';`, resolveDir: root, loader: 'ts'},
    outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
  })
  const L = await import(pathToFileURL(outfile).href + `?t=${Date.now()}`)
  const C = await import('../src/lib/rooms/deck/compose.ts')
  const R = await import('../src/lib/rooms/deck/render.ts')
  const F = await import('./lib/deck-fixtures.mjs')
  const {DEFAULT_DECK} = await import('../src/lib/rooms/deckData.ts')
  return {L, C, R, F, DEFAULT_DECK}
}

/** Each case is kept as the SHA-256 of its JSON output: the full output of the deck cases is several megabytes. */
const sha = (s) => createHash('sha256').update(s).digest('hex')

export async function goldens() {
  const {L, C, R, F, DEFAULT_DECK} = await load()
  const deck = {}
  const room = F.deckRoom()
  for (const lattice of ['six', 'rail']) for (const inside of ['dealt', 'grid', 'cluster']) for (const media of ['off', 2]) {
    const settings = {...DEFAULT_DECK, lattice, inside, media}
    for (let seed = 1; seed <= 12; seed++) {
      const u = {...F.update2(), items: F.sketches(40), settings, layout: {seed, pages: {}, locks: [], phoneSeed: seed}}
      const pages = C.compose(u, room, settings, u.layout)
      const ctx = F.deckCtx({updates: [F.update1(), u]})
      deck[`deck:${lattice}:${inside}:${media}:${seed}`] = JSON.stringify({pages, html: R.renderPages(pages, ctx)})
    }
  }
  for (const lattice of ['six', 'rail']) {
    const settings = {...DEFAULT_DECK, lattice}
    const ups = [{...F.update1(), settings}, {...F.update2(), settings}]
    const ctx = F.deckCtx({updates: ups})
    deck[`deck:room:${lattice}`] = JSON.stringify({pages: C.composeRoom(room, ups), phone: R.renderPhone(ctx)})
    for (const [i, stored] of [{seed: 77, pages: {'2:1': 5}, locks: ['2:1'], phoneSeed: 9}, {seed: 3, pages: {'2:2': 11, '2:mode': 4}, locks: ['2:2'], phoneSeed: 2}, null].entries()) {
      const u = {...F.update2(), settings, layout: stored}
      const c2 = F.deckCtx({updates: [{...F.update1(), settings}, u]})
      const pages = C.compose(u, room, settings, stored)
      deck[`deck:stored:${lattice}:${i}`] = JSON.stringify({pages, html: R.renderPages(pages, c2), phone: R.renderPhone(c2)})
    }
  }
  const layouts = {}
  const measure = {textRows: (w, cols, amount) => ({little: 6, some: 14, lots: 30})[amount], headRows: () => 4, captionRows: () => 2}
  const inv = {head: 1, text: 6, image: 3, video: 1, sketches: 12}
  for (const id of L.BUILT_IN) for (const loose of [0, 0.6]) for (let seed = 1; seed <= 12; seed++) {
    layouts[`layouts:${id}:${loose}:${seed}`] = JSON.stringify(L.deal({lattice: L.LATTICES[id], inventory: inv, seed, loose, amount: 'some', measure}))
  }
  const hashed = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sha(v)]))
  return {deck: hashed(deck), layouts: hashed(layouts)}
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const g = await goldens()
  await mkdir(GOLDEN_DIR, {recursive: true})
  for (const k of ['deck', 'layouts']) await writeFile(path.join(GOLDEN_DIR, `${k}.json`), JSON.stringify(g[k], null, 1) + '\n')
  console.log(`deck ${Object.keys(g.deck).length} cases, layouts ${Object.keys(g.layouts).length} cases`)
}
