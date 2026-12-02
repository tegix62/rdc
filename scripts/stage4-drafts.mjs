/*
  STAGE 4: retired page-builder blocks become media rows - as DRAFTS.

  Finds every project and page still using a retired block (drafts
  included; where a draft exists it is the one converted, so unpublished
  work is kept), converts it (scripts/lib/stage4-convert.mjs), and reports
  what changes. Nothing is written unless STAGE4_WRITE=1, and then only
  drafts: the live site changes only when Chris publishes each in Studio,
  after comparing it on the preview site.

  First written 2 December 2026 (six documents), after a preview run.

  Usage (run by .github/workflows/stage4-drafts.yml):
    SANITY_API_TOKEN=... node scripts/stage4-drafts.mjs          preview only
    SANITY_API_TOKEN=... STAGE4_WRITE=1 node scripts/stage4-drafts.mjs
*/
import {createClient} from '@sanity/client'
import {convertDocument} from './lib/stage4-convert.mjs'
import {RETIRED_BLOCKS} from './lib/field-usage.mjs'

const WRITE = process.env.STAGE4_WRITE === '1'
const client = createClient({
  projectId: '8337vjtf',
  dataset: 'production',
  apiVersion: '2024-01-01',
  token: process.env.SANITY_API_TOKEN,
  useCdn: false,
  perspective: 'raw',
})

const docs = await client.fetch(`*[_type in ["caseStudy", "page"] && count(sections[_type in $r]) > 0]`, {r: RETIRED_BLOCKS})
const byBase = new Map()
for (const d of docs) {
  const base = d._id.replace(/^drafts\./, '')
  if (d._id.startsWith('drafts.') || !byBase.has(base)) byBase.set(base, d)
}

console.log(`${WRITE ? 'WRITING DRAFTS' : 'PREVIEW ONLY (nothing written)'} - ${byBase.size} document(s)\n`)
for (const d of byBase.values()) {
  const {draft, changes} = convertDocument(d)
  if (!draft) continue
  const before = (d.sections ?? []).map((s) => s._type).join(' > ')
  const after = draft.sections.map((s) => (s._type === 'mediaRowSection' ? `mediaRow[${(s.items ?? []).map((i) => i._type.replace('media', '').replace('TextItem', 'Text')).join('+')}]` : s._type)).join(' > ')
  console.log(`- ${d.title} (${d._type}, ${d._id.startsWith('drafts.') ? 'existing draft' : 'from published'})`)
  console.log(`    before: ${before}`)
  console.log(`    after:  ${after}`)
  console.log(`    ${changes.join('; ')}`)
  if (WRITE) {
    await client.createOrReplace(draft)
    console.log(`    written: ${draft._id}`)
  }
}
