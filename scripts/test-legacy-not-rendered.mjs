/*
  The Webflow-import leftovers (body, servicesRendered and the three picture
  grids) are hidden in Studio for good since stage 4. The project page must
  never draw them either: it used to, for a project with no page-builder
  blocks, which would put text on the live site that Studio no longer shows
  or lets anyone clear (stage 4 review). Usage: node scripts/test-legacy-not-rendered.mjs
*/
import {readFileSync} from 'node:fs'
const page = readFileSync(new URL('../src/pages/work/[slug].astro', import.meta.url), 'utf8')
const found = ['caseStudy.body', 'caseStudy.servicesRendered', 'merchGrid', 'flyerGrid', 'processGrid'].filter((f) => page.includes(f))
console.log(found.length ? `FAIL  the project page still draws: ${found.join(', ')}` : 'ok    the project page draws none of the legacy fields')
process.exit(found.length ? 1 : 0)
