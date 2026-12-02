/*
  WHICH FIELDS AND BLOCKS HOLD ANYTHING (Studio stage 4), counted without
  downloading a single picture.

  The audit this replaces (audit-cms.mjs, via audit.yml) fetched documents
  and every animated file, and ran the Sanity plan out of bandwidth in
  October 2026. This only asks for numbers (scripts/lib/field-usage.mjs),
  plus one list of titles and addresses of the documents that still use a
  retired block - text only. Drafts are included (perspective raw), because a
  draft can hold a retired block too.

  Usage (needs a read token; run by .github/workflows/field-usage.yml):
    SANITY_API_TOKEN=... node scripts/audit-field-usage.mjs > field-usage.md
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createClient} from '@sanity/client'
import {loadSchemaTypes} from './lib/load-schema.mjs'
import {buildChecks, RETIRED_BLOCKS} from './lib/field-usage.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const client = createClient({
  projectId: '8337vjtf',
  dataset: 'production',
  apiVersion: '2024-01-01',
  token: process.env.SANITY_API_TOKEN,
  useCdn: false,
  perspective: 'raw',
})

const types = await loadSchemaTypes(root)
const out = ['# Field and block usage', '', `Counted ${new Date().toISOString()}, drafts included. Numbers only; no pictures were fetched.`, '']

const empty = []
const filled = []
const blocks = []
for (const c of buildChecks(types)) {
  let v
  try {
    v = await client.fetch(c.query)
  } catch (e) {
    v = `error: ${e.message}`
  }
  if (c.label.startsWith('block ')) blocks.push([c.label.slice(6), v])
  else if (v === 0) empty.push(c.label)
  else filled.push([c.label, v])
}

out.push('## Blocks in page builders and posts', '', '| where | block | documents | uses |', '|---|---|---|---|')
for (const [label, v] of blocks) {
  const [where, block] = label.split(' ')
  const retired = RETIRED_BLOCKS.includes(block) ? ' (retired)' : ''
  out.push(`| ${where} | ${block}${retired} | ${v?.documents ?? v} | ${v?.uses ?? ''} |`)
}

const where = await client.fetch(
  `*[_type in ["caseStudy", "page", "blogPost"] && (count(sections[_type in $r]) > 0 || count(body[_type in $r]) > 0)]{_id, _type, title, "slug": slug.current, "blocks": array::unique([...coalesce(sections[_type in $r]._type, []), ...coalesce(body[_type in $r]._type, [])])} | order(_type, title)`,
  {r: RETIRED_BLOCKS},
)
out.push('', `## Documents still using a retired block (${where.length})`, '', '| document | address | type | retired blocks |', '|---|---|---|---|')
for (const d of where) out.push(`| ${d.title ?? '(untitled)'}${d._id.startsWith('drafts.') ? ' (draft)' : ''} | ${d.slug ?? ''} | ${d._type} | ${(d.blocks ?? []).join(', ')} |`)

out.push('', `## Fields that hold something (${filled.length})`, '', '| field | documents |', '|---|---|')
for (const [label, v] of filled) out.push(`| ${label} | ${v} |`)
out.push('', `## Fields empty in every document (${empty.length})`, '', ...empty.map((l) => `- ${l}`))

console.log(out.join('\n'))
