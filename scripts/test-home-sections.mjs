/*
  The home page between its headline band and its closing (src/pages/index.astro,
  src/components/home/WorkFirst.astro).

  With nothing in the home page document's sections, the Lands field shows as it
  always has and no sections are drawn. With sections, they are drawn between
  the band and the closing, the Lands field is gone, and rows stack on a phone
  instead of becoming a sideways shelf.

  Reads a built site (default dist). Usage: node scripts/test-home-sections.mjs [dist-dir] [empty|built]
  "empty" (default) expects today's page; "built" expects the sections to show.
*/
import {readFileSync} from 'node:fs'
import path from 'node:path'
import {checker} from './lib/fake-d1.mjs'
const {check, done} = checker()

const dir = process.argv[2] ?? 'dist'
const mode = process.argv[3] ?? 'empty'
const html = readFileSync(path.join(dir, 'index.html'), 'utf8')
const at = (needle) => html.indexOf(needle)
const band = at('class="wf-band')
const foot = at('class="wf-foot')
const field = at('class="pf-section wf-field"')
const sections = at('class="page-sections"')

check('the headline band comes first and the closing last', band > -1 && foot > band)
if (mode === 'empty') {
  check('the Lands field is between them', field > band && field < foot)
  check('no sections are drawn', sections === -1)
} else {
  check('the sections are between them', sections > band && sections < foot)
  check('the Lands field is gone', field === -1)
  check('a row of three or more is not a shelf', !/class="media-row__items[^"]*is-strip/.test(html.slice(sections, foot)))
  check('and it stacks on a phone', /class="media-row__items[^"]*is-pair/.test(html.slice(sections, foot)))
}
done()
