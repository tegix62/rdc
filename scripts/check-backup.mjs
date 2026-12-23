/*
  Is the weekly backup whole, and can the site be made from it? Reads the backup's documents, compares them with what is
  published now, checks that nothing in it points at something it does not have, and builds the site from it alone.
  Writes nothing to Sanity, and prints only counts: this repository is public.
  Usage: node scripts/check-backup.mjs data.ndjson [--build]
*/
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readFile, readdir} from 'node:fs/promises'
import {siteFromFile} from './lib/site-from-file.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
let failures = 0
const check = (name, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`) }
const docs = (await readFile(process.argv[2], 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l))
const count = (list) => Object.entries(list.reduce((n, d) => ({...n, [d._type]: (n[d._type] ?? 0) + 1}), {})).sort().map(([t, n]) => `${t} ${n}`).join(', ')
const draft = (d) => d._id.startsWith('drafts.')
console.log(`${docs.length} documents: ${count(docs.filter((d) => !draft(d)))}\nof them drafts: ${count(docs.filter(draft)) || 'none'}`)
check('every document has an id and a type, and no id is there twice', docs.every((d) => d._id && d._type) && new Set(docs.map((d) => d._id)).size === docs.length)

const url = new URL('https://8337vjtf.api.sanity.io/v2024-01-01/data/query/production')
url.searchParams.set('query', '*[!(_id in path("_.**"))]')
const live = (await (await fetch(url)).json()).result
const held = new Map(docs.map((d) => [d._id, d]))
const newest = docs.reduce((t, d) => (d._updatedAt > t ? d._updatedAt : t), '')
const before = live.filter((d) => d._createdAt <= newest)
check('everything published when it was made is in it', before.every((d) => held.has(d._id)), `${before.filter((d) => held.has(d._id)).length} of ${before.length}`)
const sort = (v) => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v)
const unchanged = live.filter((d) => held.get(d._id)?._updatedAt === d._updatedAt)
check('what has not changed since is the same, word for word', unchanged.length > 0 && unchanged.every((d) => JSON.stringify(sort(d)) === JSON.stringify(sort(held.get(d._id)))), `${unchanged.length} compared, ${live.length - unchanged.length} changed or new since`)
let lost = 0, refs = 0
const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v._ref === 'string' && !v._weak) { refs++; if (!held.has(v._ref) && !held.has(`drafts.${v._ref}`)) lost++ } Object.values(v).forEach(walk) } }
docs.filter((d) => !draft(d)).forEach(walk)
check('nothing published in it points at something missing', lost === 0, `${refs} looked at, ${lost} missing`)

if (process.argv.includes('--build')) {
  const pages = async (list, out) => { await siteFromFile(root, list, path.join(root, out)); return (await readdir(path.join(root, out), {recursive: true})).filter((f) => f.endsWith('.html')).sort() }
  const from = await pages(docs, 'dist-backup')
  const want = docs.filter((d) => !draft(d) && ((d._type === 'blogPost') || (d._type === 'caseStudy' && d.pageType === 'Case Study')) && d.slug?.current)
  check('the site is built from the backup alone', from.length > 10, `${from.length} pages`)
  const missing = want.filter((d) => !from.some((f) => f.includes(`/${d.slug.current}/`) || f.includes(`/${d.slug.current}.html`)))
  check('with a page for every post and case study', missing.length === 0, `${want.length - missing.length} of ${want.length}`)
}
console.log(failures ? `\n${failures} failed` : '\nall passed')
process.exit(failures ? 1 : 0)
