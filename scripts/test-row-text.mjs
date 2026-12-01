/*
  The rules for a text item inside a media row (Studio stage 2), in
  src/lib/rowText.ts. The site (Sections.astro) and Studio's row miniature
  both use them, so the two cannot disagree about what a row looks like.

  Usage: node scripts/test-row-text.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {build} from 'esbuild'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const outdir = path.join(root, 'node_modules', '.cache', 'row-text-test')
await mkdir(outdir, {recursive: true})
const outfile = path.join(outdir, 'rowText.mjs')
await build({entryPoints: [path.join(root, 'src/lib/rowText.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'warning'})
const {TEXT_ITEM, hasText, textItemAspect, NOTES_MAX} = await import(`${outfile}?t=${Date.now()}`)

const words = (...texts) => texts.map((t, i) => ({_type: 'block', _key: `b${i}`, children: [{_type: 'span', text: t}]}))
check('the type name', TEXT_ITEM === 'mediaTextItem')
check('empty item has nothing', hasText({_type: TEXT_ITEM}) === false)
check('empty body has nothing', hasText({_type: TEXT_ITEM, body: []}) === false)
check('blank spans have nothing', hasText({_type: TEXT_ITEM, body: words('', '  ')}) === false)
check('a word counts', hasText({_type: TEXT_ITEM, body: words('Hi')}) === true)
check('a note alone counts', hasText({_type: TEXT_ITEM, body: words(''), notes: [{asset: {_ref: 'image-a'}}]}) === true)
check('a note without a picture does not', hasText({_type: TEXT_ITEM, notes: [{}]}) === false)
check('other types are not text', hasText({_type: 'mediaImage', body: words('Hi')}) === false)
check('aspect is the mean of the others', textItemAspect([0.8, 1.5]) === 1.15, String(textItemAspect([0.8, 1.5])))
check('a square when alone', textItemAspect([]) === 1)
check('unknown aspects are ignored', textItemAspect([NaN, 2]) === 2)
check('at most four notes', NOTES_MAX === 4)

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
