/*
  PAGES: what is done to a page as a whole: a copy of it, off the site, gone, its place in Work. Each writes at once.
  Deleting and moving give back a step, so Undo and Redo work on the list as they do on a page. Off the site is undone by Publish.
  A page the site has a file for (Home, About, Blog, Contact) is always there: it is not copied, taken off or deleted.
*/
import {LexoRank} from 'lexorank'
import {CONTACT_PAGE} from '../../../src/lib/builder/fixedPage'
import {TAKEN_ADDRESSES} from '../../../src/lib/pageAddresses'
import {newPage} from './newPage'
import type {PageDoc} from './usePageDoc'

export type ListStep = {undo: () => Promise<unknown>; redo: () => Promise<unknown>}

const idOf = (d: {_id: string}) => d._id.replace(/^drafts\./, '')
const bare = ({_rev, _createdAt, _updatedAt, ...d}: any) => d
const both = (client: any, id: string): Promise<any[]> => client.fetch(`*[_id in [$d, $p]]`, {d: `drafts.${id}`, p: id})

export const isFixed = (doc: any, published: boolean): boolean =>
  !!doc && (idOf(doc) === CONTACT_PAGE._id || (doc._type === 'page' && published && TAKEN_ADDRESSES.has(String(doc.slug?.current ?? '').toLowerCase())))

/** A copy, as a draft of its own: its name and address say so, and a case study stands last in Work. */
export async function copyPage(client: any, doc: PageDoc): Promise<string> {
  const start = await newPage(client, doc._type as any)
  const {publishedAt: _p, homePin: _h, ...body} = bare(doc)
  const slugs: string[] = await client.fetch(`*[_type == $type && defined(slug.current)].slug.current`, {type: doc._type})
  const from = `${doc.slug?.current || 'page'}-copy`
  let slug = from
  for (let n = 2; slugs.includes(slug); n++) slug = `${from}-${n}`
  await client.transaction().create({...body, ...(start.orderRank ? {orderRank: start.orderRank} : {}), ...(start.publishedAt ? {publishedAt: start.publishedAt} : {}), _id: `drafts.${start._id}`, title: `${doc.title || 'Untitled'} copy`, slug: {_type: 'slug', current: slug}}).commit()
  return start._id
}

/** What keeps a published page where it is: Sanity does not take away what something else points at. Null when nothing does. */
export async function heldBy(client: any, id: string): Promise<string | null> {
  const held: {pieces: number; other: number} = await client.fetch(`{"pieces": count(*[references($id) && _type == "caseStudy" && !(_id in path("drafts.**"))]), "other": count(*[references($id) && _type != "caseStudy"])}`, {id})
  if (held?.pieces) return held.pieces === 1 ? '1 piece belongs to it' : `${held.pieces} pieces belong to it`
  return held?.other ? 'another page shows it' : null
}

/** Off the site, kept as a draft. */
export async function takeOff(client: any, id: string): Promise<void> {
  const live = (await both(client, id)).find((d) => d._id === id)
  if (live) await client.transaction().createIfNotExists({...bare(live), _id: `drafts.${id}`}).delete(id).commit()
}

export async function deletePage(client: any, id: string): Promise<ListStep> {
  const had = await both(client, id)
  const go = () => had.reduce((t, d) => t.delete(d._id), client.transaction()).commit()
  await go()
  return {undo: () => had.reduce((t, d) => t.createOrReplace(bare(d)), client.transaction()).commit(), redo: go}
}

const parse = (r: unknown): LexoRank | null => { try { return typeof r === 'string' ? LexoRank.parse(r) : null } catch { return null } }

/** The ranks that put `ids` in this order, only for those that change: one, or all of them when the ones beside it leave no place between. */
export function ranksFor(ids: string[], ranks: Record<string, string | undefined>, moved: string): Record<string, string> {
  const i = ids.indexOf(moved), before = i > 0 ? parse(ranks[ids[i - 1]]) : null, after = i < ids.length - 1 ? parse(ranks[ids[i + 1]]) : null
  const fits = (i === 0 || before) && (i === ids.length - 1 || after) && !(before && after && before.compareTo(after) >= 0)
  if (fits && (before || after)) {
    const r = before && after ? before.between(after) : before ? before.genNext() : after!.genPrev()
    if (r.toString() !== before?.toString() && r.toString() !== after?.toString()) return {[moved]: r.toString()}
  }
  let r = LexoRank.min()
  return Object.fromEntries(ids.map((id) => [id, (r = r.genNext().genNext()).toString()]))
}

/** The order of Work is on the site at once, as Structure's list did it: the draft and the published copy both take it. */
export async function orderWork(client: any, ids: string[], moved: string): Promise<ListStep> {
  const rows: any[] = await client.fetch(`*[_id in $all]{_id, orderRank}`, {all: ids.flatMap((id) => [id, `drafts.${id}`])})
  const now: Record<string, string | undefined> = {}
  for (const r of rows) if (!(idOf(r) in now) || r._id.startsWith('drafts.')) now[idOf(r)] = r.orderRank
  const next = ranksFor(ids, now, moved)
  const put = async (rankOf: (row: any) => string | undefined) => {
    const t = client.transaction()
    const there: any[] = await client.fetch(`*[_id in $all]{_id, orderRank}`, {all: rows.map((r) => r._id)}) // one may have been published or deleted since
    for (const r of rows.filter((x) => idOf(x) in next && there.some((y) => y._id === x._id))) { const v = rankOf(r); t.patch(r._id, (p: any) => (v ? p.set({orderRank: v}) : p.unset(['orderRank']))) }
    return t.commit()
  }
  const redo = () => put((r) => next[idOf(r)])
  await redo()
  return {undo: () => put((r) => r.orderRank), redo}
}
