/*
  PAGES: what the list holds (tools/DocList.tsx draws it). Home, Work (case studies in Structure's order), Pages (by name), Blog (newest first).
  One query when the tool opens, and again when a listed document changes. A plus beside Work, Pages and Blog opens a
  new one. Contact is listed before it has a document; ms-paint is not listed (the site has no page).
*/
import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {DocList} from '../DocList'
import type {NewType} from './newPage'
import type {History} from '../ToolBar'
import {CONTACT_PAGE} from '../../../src/lib/builder/fixedPage'

export type PageEntry = {id: string; type: NewType; title: string}
export type PageGroups = {home: PageEntry[]; work: PageEntry[]; pages: PageEntry[]; blog: PageEntry[]}

const QUERY = `*[(_type == "page" || (_type == "caseStudy" && pageType == "Case Study") || _type == "blogPost") && !(_id in path("versions.**"))]{_id, _type, title, "slug": slug.current, orderRank, publishedAt, _createdAt}`

/** One entry per document: the draft's title if there is a draft, else the published one. Home is the page whose address is home. */
export function groupPages(rows: any[]): PageGroups {
  const byId = new Map<string, any>()
  for (const r of rows ?? []) {
    const id = String(r._id).replace(/^drafts\./, '')
    const had = byId.get(id)
    if (!had || String(r._id).startsWith('drafts.')) byId.set(id, {...r, _id: id})
  }
  const out: PageGroups = {home: [], work: [], pages: [], blog: []}
  const entry = (r: any): PageEntry => ({id: r._id, type: r._type, title: pageName(r)})
  const all = [...byId.values()]
  if (rows?.length && !all.some((r) => r._type === 'page' && r.slug === 'contact')) all.push({...CONTACT_PAGE, slug: 'contact'})
  for (const r of all.filter((x) => x._type === 'page' && x.slug === 'home')) out.home.push(entry(r))
  const rank = (r: any) => (typeof r.orderRank === 'string' ? r.orderRank : '')
  for (const r of all.filter((x) => x._type === 'caseStudy').sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))) out.work.push(entry(r))
  for (const r of all.filter((x) => x._type === 'page' && x.slug !== 'home' && x.slug !== 'ms-paint').sort((a, b) => pageName(a).localeCompare(pageName(b)))) out.pages.push(entry(r))
  /* posts, newest first (published date, else created), drafts included */
  const when = (r: any) => String(r.publishedAt ?? r._createdAt ?? '')
  for (const r of all.filter((x) => x._type === 'blogPost').sort((a, b) => (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : 0))) out.blog.push(entry(r))
  return out
}

function usePageList() {
  const client = useClient({apiVersion: '2024-01-01'})
  const [groups, setGroups] = useState<PageGroups>({home: [], work: [], pages: [], blog: []})
  useEffect(() => {
    let live = true
    const load = () => Promise.resolve(client.fetch(QUERY)).then((rows) => { if (live) setGroups(groupPages(rows as any[])) }).catch(() => {})
    load()
    const sub = (client as any).listen?.(`*[_type == "page" || _type == "caseStudy" || _type == "blogPost"]`, {}, {visibility: 'query', includeResult: false})?.subscribe?.(() => { load() })
    return () => { live = false; sub?.unsubscribe?.() }
  }, [client])
  return [groups, setGroups] as const
}

/** What the tool calls a page: a case study or post by its title; a page by its address (About, Video), since its title is written for search and too long for a bar. */
export function pageName(d: {_type?: string; title?: string; slug?: any} | null | undefined): string {
  const slug = typeof d?.slug === 'string' ? d.slug : d?.slug?.current
  const words = d?._type === 'page' ? String(slug ?? '').replace(/-/g, ' ') : ''
  return words ? words[0].toUpperCase() + words.slice(1) : d?.title || 'Untitled'
}

export function PageList({openId, onOpen, onNew, width, title, onBack, history, onOrder}: {openId: string | null; onOpen: (entry: PageEntry) => void; onNew: (type: NewType) => void; width?: number | string; title?: string; onBack?: () => void; history?: History; /** Work in a new order */ onOrder: (ids: string[], moved: string) => void}) {
  const [g, setG] = usePageList()
  const order = (ids: string[], moved: string) => { setG({...g, work: ids.map((id) => g.work.find((e) => e.id === id)!)}); onOrder(ids, moved) }
  const rows = (entries: PageEntry[]) => entries.map((e) => ({key: e.id, name: e.title, on: e.id === openId, onPress: () => onOpen(e), data: {'data-page-entry': e.id}}))
  const group = (title: string, type: NewType, label: string, entries: PageEntry[]) => ({title, add: {type, label, onPress: () => onNew(type)}, rows: rows(entries)})
  return <DocList data-page-list="" width={width} title={title} onBack={onBack} history={history} groups={[{rows: rows(g.home)}, {...group('Work', 'caseStudy', 'New case study', g.work), onOrder: order}, group('Pages', 'page', 'New page', g.pages), group('Blog', 'blogPost', 'New post', g.blog)]} />
}
