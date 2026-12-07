/*
  A blog post body split into prose and page builder blocks, in written
  order. See src/lib/bodyRuns.ts. Pure logic, run in the build check.

  Usage: node scripts/test-body-runs.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : ` - got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`}`)
}

const outdir = path.join(root, 'node_modules', '.cache', 'body-runs-test')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'bodyRuns.mjs')
await build({
  entryPoints: [path.join(root, 'src/lib/bodyRuns.ts')],
  outfile, bundle: true, format: 'esm', platform: 'node', packages: 'external', logLevel: 'error',
})
const {bodyRuns} = await import(outfile)

const p = (k) => ({_type: 'block', _key: k})
const img = (k) => ({_type: 'image', _key: k})
const grid = (k) => ({_type: 'gridSection', _key: k})
const row = (k) => ({_type: 'mediaRowSection', _key: k})
// The shape of a run, as kind:keys, so a failure reads at a glance.
const shape = (body) => bodyRuns(body).map((r) => `${r.kind}:${r.items.map((i) => i._key).join(',')}`)

eq('nothing gives nothing', bodyRuns(undefined), [])
eq('an empty body gives nothing', bodyRuns([]), [])
eq('words only stay one run - the way every post looked before',
  shape([p('a'), p('b'), p('c')]), ['prose:a,b,c'])
eq('a grid between paragraphs sits between them',
  shape([p('a'), grid('g'), p('b')]), ['prose:a', 'blocks:g', 'prose:b'])
eq('an inline image is prose, not a block',
  shape([p('a'), img('i'), p('b')]), ['prose:a,i,b'])
eq('an embed stays in the reading column with the words',
  shape([p('a'), {_type: 'embed', _key: 'e'}, p('b')]), ['prose:a,e,b'])
eq('two blocks in a row share one run',
  shape([p('a'), grid('g'), row('r'), p('b')]), ['prose:a', 'blocks:g,r', 'prose:b'])
eq('a post may open on a block',
  shape([grid('g'), p('a')]), ['blocks:g', 'prose:a'])
eq('and end on one',
  shape([p('a'), grid('g')]), ['prose:a', 'blocks:g'])
eq('a broken item is skipped, not rendered',
  shape([p('a'), null, {nope: 1}, p('b')]), ['prose:a,b'])
eq('written order is kept across several blocks',
  shape([p('a'), grid('g1'), p('b'), grid('g2'), p('c')]),
  ['prose:a', 'blocks:g1', 'prose:b', 'blocks:g2', 'prose:c'])

eq('a layout\'s Next box line is dropped in one column',
  shape([p('a'), {_type: 'boxBreak', _key: 'x'}, p('b')]),
  ['prose:a,b'])

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll body run checks pass.')
process.exit(failures ? 1 : 0)
