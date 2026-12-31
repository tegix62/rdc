/*
  One-off (31 Dec 2026, Chris: "keep none", "no merchfolio", "5 yes"):
    - an Achievements block becomes a picture row (its two pictures) and a Text block (its words)
    - a case study with no summary takes its search blurb as the summary; every blurb is then removed
    - the old credit fields are removed where the Credits field already holds the words
    - the Merch Portfolio page document is deleted
  Published documents and drafts. Nothing is written without --write. What it touches is saved first.

  Usage: NODE_USE_ENV_PROXY=1 SANITY_AUTH_TOKEN=... node studio/migration/retire-old-fields-dec-2026.mjs [--write] [--backup file]
*/
import {writeFileSync} from 'node:fs'

const API = 'https://8337vjtf.api.sanity.io/v2024-01-01/data'
const token = process.env.SANITY_AUTH_TOKEN
const write = process.argv.includes('--write')
const backup = process.argv[process.argv.indexOf('--backup') + 1]
const headers = {'content-type': 'application/json', ...(token && {authorization: `Bearer ${token}`})}
const call = async (url, body) => {
  const res = await fetch(url, {headers, ...(body && {method: 'POST', body: JSON.stringify(body)})})
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  return res.json()
}

const OLD_CREDITS = ['credits', 'principalType', 'principalTypeUrl']
const said = (v) => (Array.isArray(v) ? v.some((b) => (b.children ?? []).some((c) => String(c.text ?? '').trim())) : !!String(v ?? '').trim())
const block = (key, text) => ({_type: 'block', _key: key, style: 'normal', markDefs: [], children: [{_type: 'span', _key: `${key}s`, text, marks: []}]})

/** The sections with each Achievements block as a picture row and a Text block; null when there is none. */
export function withoutAchievements(sections) {
  if (!Array.isArray(sections) || !sections.some((s) => s?._type === 'achievementsSection')) return null
  return sections.flatMap((s) => {
    if (s?._type !== 'achievementsSection') return [s]
    const items = [s.imageLeft, s.imageRight].filter((i) => i?.asset).map((image, n) => ({_type: 'mediaImage', _key: `${s._key}p${n}`, image}))
    return [
      ...(items.length ? [{_type: 'mediaRowSection', _key: s._key, items}] : []),
      ...(said(s.items) ? [{_type: 'textSection', _key: `${s._key}t`, body: s.items}] : []),
    ]
  })
}

/** What one document needs: {set, unset, notes}, or null. */
export function changeFor(doc) {
  const set = {}, unset = [], notes = []
  const sections = withoutAchievements(doc.sections)
  if (sections) { set.sections = sections; notes.push('Achievements becomes pictures and text') }
  if (doc._type === 'caseStudy' && doc.oneLineSummary !== undefined) {
    if (doc.pageType === 'Case Study' && !said(doc.summary) && said(doc.oneLineSummary)) { set.summary = [block('blurb', doc.oneLineSummary.trim())]; notes.push('blurb becomes the summary') }
    unset.push('oneLineSummary'); notes.push('blurb removed')
  }
  const old = OLD_CREDITS.filter((f) => doc[f] !== undefined)
  if (old.length) {
    /* never the only copy: without words in Credits, names in the old fields stay */
    if (!said(doc.creditsText) && (doc.credits?.length || said(doc.principalType))) notes.push('OLD CREDITS KEPT: the Credits field is empty')
    else { unset.push(...old); notes.push(`old ${old.join(', ')} removed`) }
  }
  return Object.keys(set).length || unset.length || notes.length ? {set, unset, notes} : null
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const query = `*[_type in ["caseStudy", "page", "blogPost"] || _id in ["page-merchfolio", "drafts.page-merchfolio"]]`
  const docs = (await call(`${API}/query/production?perspective=raw&query=${encodeURIComponent(query)}`)).result
  const mutations = [], touched = []
  for (const doc of docs) {
    if (doc._id.replace(/^drafts\./, '') === 'page-merchfolio') { mutations.push({delete: {id: doc._id}}); touched.push(doc); console.log(`${doc._id}: deleted`); continue }
    const c = changeFor(doc)
    if (!c) continue
    console.log(`${doc._id} (${doc.title}): ${c.notes.join('; ')}`)
    if (!Object.keys(c.set).length && !c.unset.length) continue
    touched.push(doc)
    mutations.push({patch: {id: doc._id, ifRevisionID: doc._rev, ...(Object.keys(c.set).length && {set: c.set}), ...(c.unset.length && {unset: c.unset})}})
  }
  console.log(`${mutations.length} changes; drafts seen: ${docs.filter((d) => d._id.startsWith('drafts.')).length}`)
  if (!write) console.log('Nothing written. Run again with --write.')
  else if (mutations.length) {
    if (!token || !backup || !process.argv.includes('--backup')) throw new Error('--write needs SANITY_AUTH_TOKEN and --backup <file>')
    writeFileSync(backup, JSON.stringify(touched, null, 2))
    await call(`${API}/mutate/production`, {mutations})
    console.log(`Written. The documents as they were: ${backup}`)
  }
}
