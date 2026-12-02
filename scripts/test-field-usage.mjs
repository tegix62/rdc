/*
  The field-usage count (scripts/audit-field-usage.mjs) asks Sanity only for
  numbers. The audit it replaces downloaded every animated picture and, in
  October 2026, ran the plan out of bandwidth. This checks the questions it
  will ask, offline:

    - every top-level field of every document type is counted
    - each retired page-builder block is counted wherever a page builder is
    - Tags are counted, and so is anything pointing at a tag
    - no query fetches an asset or follows a reference to one (->url, asset->)

  Usage: node scripts/test-field-usage.mjs
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadSchemaTypes} from './lib/load-schema.mjs'
import {buildChecks} from './lib/field-usage.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`ok    ${name}${detail ? ` - ${detail}` : ''}`)
  else {
    failures += 1
    console.log(`FAIL  ${name}${detail ? ` - ${detail}` : ''}`)
  }
}

const types = await loadSchemaTypes(root)
const checks = buildChecks(types)
const labels = new Set(checks.map((c) => c.label))
const has = (l) => labels.has(l)

check('every caseStudy field is counted', ['caseStudy.title', 'caseStudy.body', 'caseStudy.filmEmbed', 'caseStudy.accentColor'].every(has))
check('blog and site settings fields too', ['blogPost.audioNarration', 'siteSettings.footerText'].every(has))
check(
  'each retired block is counted in project and page builders',
  ['fullImageSection', 'mediaTextSection', 'videoSection', 'twoUpSection', 'threeUpSection', 'imageTextSection'].every(
    (t) => has(`block caseStudy.sections ${t}`) && has(`block page.sections ${t}`),
  ),
)
check('retired blocks inside blog posts are counted', has('block blogPost.body fullImageSection') && has('block blogPost.body videoSection'))
check('the old hand-placed Grid block is counted', has('block caseStudy.sections gridSection') && has('block blogPost.body gridSection'))
check('tags and references to them are counted', has('tags') && has('references to tags'))
const fetchesAssets = checks.filter((c) => /->\s*url|asset->|->\s*\{|\burl\b\s*[,}]/.test(c.query))
check('no query fetches an asset', fetchesAssets.length === 0, fetchesAssets.map((c) => c.label).join(', '))
check('every query is a count', checks.every((c) => /^count\(|^\{.*count\(/.test(c.query.trim())), checks.filter((c) => !/count\(/.test(c.query)).map((c) => c.label).join(', '))

// A list field counts only when it holds an entry: an empty list read as
// "filled" on 70 pieces in the first count.
{
  const q = (l) => checks.find((c) => c.label === l)?.query ?? ''
  check('list fields count entries', /count\(body\) > 0/.test(q('caseStudy.body')) && /count\(merchGrid\) > 0/.test(q('caseStudy.merchGrid')), q('caseStudy.body'))
  check('text fields count non-blank values', /filmEmbed != ""/.test(q('caseStudy.filmEmbed')))
}

console.log(failures ? `\n${failures} check(s) FAILED` : `\nAll checks passed. ${checks.length} counts.`)
process.exit(failures ? 1 : 0)
