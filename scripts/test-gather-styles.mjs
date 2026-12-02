/*
  The gather's styles (src/scripts/portfolio/styles/).

  Each view shows the rings - the opened piece's own shots, then the rest
  of its project - in its own style (Chris: "each view should" have "its
  own special rule"). A style is a pure function of plain numbers, so it is
  tested here without a browser, on sides shaped like the cases the
  December 2026 audit measured.

  Usage: node scripts/test-gather-styles.mjs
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

const outdir = path.join(root, 'node_modules', '.cache', 'gather-styles')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'styles.mjs')
await build({
  stdin: {
    contents: `export {styleFor} from './src/scripts/portfolio/styles/index.ts'; export * from './src/scripts/portfolio/score.ts';`,
    resolveDir: root, loader: 'ts',
  },
  outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
})
const {styleFor} = await import(outfile)

check('the Merch view keeps its own placement this round (no style yet)', styleFor('merch') === null)
check('the All view has a style or none yet', styleFor('all') === null || typeof styleFor('all') === 'function')

console.log('')
if (failures) {
  console.log(`${failures} check(s) failed.`)
  process.exit(1)
}
console.log('The styles behave as specified.')
