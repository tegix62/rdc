/*
  Dealing for a post from its own counts (docs/superpowers/specs/2026-12-09-deal-from-a-post-design.md):
  what the post holds, and candidate grids dealt for it.
  Usage: node scripts/test-post-deal.mjs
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
const outdir = path.join(root, 'node_modules', '.cache', 'post-deal')
await mkdir(outdir, {recursive: true})
const mods = ['lattices', 'deal', 'postFlow', 'spec', 'postInventory']
await build({
  stdin: {contents: mods.map((m) => `export * from '${root}/src/lib/layout/${m}.ts';`).join('\n') + `export * from '${root}/studio/lib/postLayoutOps.ts';`, resolveDir: root, loader: 'ts'},
  outfile: path.join(outdir, 'core.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
}).catch((e) => { console.log('FAIL  bundle - ' + String(e.message).split('\n')[0]); process.exit(1) })
const L = await import(path.join(outdir, 'core.mjs'))

const words = (n) => Array.from({length: n}, (_, i) => `word${i}`).join(' ')
const blk = (key, text, style = 'normal') => ({_type: 'block', _key: key, style, markDefs: [], children: [{_type: 'span', _key: key + 's', text, marks: []}]})
const img = (key) => ({_type: 'image', _key: key, asset: {_type: 'reference', _ref: `image-${key}abc-800x600-jpg`}})
const emb = (key) => ({_type: 'embed', _key: key, url: 'https://example.com/v'})
const Z = {head: 0, text: 0, image: 0, video: 0, sketches: 0}

// ---- Task 1: read the post ----
check('an empty body is all zeros', JSON.stringify(L.postInventory([]).inventory) === JSON.stringify(Z) && JSON.stringify(L.postInventory(null).inventory) === JSON.stringify(Z) && L.postInventory([]).words === 0)
{
  const inv = L.postInventory([img('a'), img('b'), img('c'), emb('e'), {_type: 'gridSection', _key: 'g'}]).inventory
  check('pictures and embeds are counted by kind', inv.image === 4 && inv.video === 1, JSON.stringify(inv))
}
check('text boxes follow words', L.postInventory([blk('p', words(100))]).inventory.text === 1 && L.postInventory([blk('p', words(300))]).inventory.text === 2 && L.postInventory([blk('p', words(900))]).inventory.text === 4)
check('a boxBreak makes another text box even for few words', L.postInventory([blk('a', words(20)), {_type: 'boxBreak', _key: 'bb'}, blk('b', words(20))]).inventory.text === 2)
check('amount follows words per box', L.postInventory([blk('p', words(60))]).amount === 'little' && L.postInventory([blk('p', words(140))]).amount === 'some' && L.postInventory([blk('p', words(300))]).amount === 'some' && L.postInventory([blk('p', words(900))]).amount === 'lots')

console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
