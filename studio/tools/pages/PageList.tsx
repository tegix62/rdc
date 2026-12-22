/*
  PAGES: the list on the left. Home, Work (case studies in Structure's order), Pages (by name), Blog (newest first).
  One query when the tool opens, and again when a listed document changes. A plus beside Work, Pages and Blog opens a
  new one. The pages that do not draw blocks open their form in Structure; ms-paint is not listed (the site has no page).
*/
import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {PAPER} from '../ui'
import {Plus} from './Plus'
import type {NewType} from './newPage'

export type PageEntry = {id: string; type: NewType; title: string; form?: boolean}
export type PageGroups = {home: PageEntry[]; work: PageEntry[]; pages: PageEntry[]; blog: PageEntry[]}

const NAVY = '#002885'
const INK = '#1a1a1a'
/* their files in src/pages draw no blocks, so a block added to one would never show */
const FORM_ONLY = ['home', 'blog', 'contact', 'image-license-info', 'privacy-policy']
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
  const entry = (r: any): PageEntry => ({id: r._id, type: r._type, title: pageName(r), form: r._type === 'page' && FORM_ONLY.includes(r.slug)})
  const all = [...byId.values()]
  for (const r of all.filter((x) => x._type === 'page' && x.slug === 'home')) out.home.push(entry(r))
  const rank = (r: any) => (typeof r.orderRank === 'string' ? r.orderRank : '')
  for (const r of all.filter((x) => x._type === 'caseStudy').sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))) out.work.push(entry(r))
  for (const r of all.filter((x) => x._type === 'page' && x.slug !== 'home' && x.slug !== 'ms-paint').sort((a, b) => pageName(a).localeCompare(pageName(b)))) out.pages.push(entry(r))
  /* posts, newest first (published date, else created), drafts included */
  const when = (r: any) => String(r.publishedAt ?? r._createdAt ?? '')
  for (const r of all.filter((x) => x._type === 'blogPost').sort((a, b) => (when(a) < when(b) ? 1 : when(a) > when(b) ? -1 : 0))) out.blog.push(entry(r))
  return out
}

function usePageList(): PageGroups {
  const client = useClient({apiVersion: '2024-01-01'})
  const [groups, setGroups] = useState<PageGroups>({home: [], work: [], pages: [], blog: []})
  useEffect(() => {
    let live = true
    const load = () => Promise.resolve(client.fetch(QUERY)).then((rows) => { if (live) setGroups(groupPages(rows as any[])) }).catch(() => {})
    load()
    const sub = (client as any).listen?.(`*[_type == "page" || _type == "caseStudy" || _type == "blogPost"]`, {}, {visibility: 'query', includeResult: false})?.subscribe?.(() => { load() })
    return () => { live = false; sub?.unsubscribe?.() }
  }, [client])
  return groups
}

/** What the tool calls a page: a case study or post by its title; a page by its address (About, Video), since its title is written for search and too long for a bar. */
export function pageName(d: {_type?: string; title?: string; slug?: any} | null | undefined): string {
  const slug = typeof d?.slug === 'string' ? d.slug : d?.slug?.current
  const words = d?._type === 'page' ? String(slug ?? '').replace(/-/g, ' ') : ''
  return words ? words[0].toUpperCase() + words.slice(1) : d?.title || 'Untitled'
}

export function PageList({openId, onOpen, onNew, width = 280}: {openId: string | null; onOpen: (entry: PageEntry) => void; onNew: (type: NewType) => void; width?: number | string}) {
  const g = usePageList()
  const heading = (t: string, type?: NewType, name?: string) => (
    <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', font: '700 13px/16px "Inter Tight", sans-serif', color: NAVY, padding: type ? '0 0 0 16px' : '16px 16px 6px'}}>
      <span style={{paddingBottom: type ? 14 : 0}}>{t}</span>
      {type && <button type="button" data-new={type} aria-label={name} onClick={() => onNew(type)} style={{width: 44, height: 44, padding: 0, border: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'}}><Plus /></button>}
    </div>
  )
  const item = (e: PageEntry) => {
    const on = e.id === openId
    return (
      <button key={e.id} data-page-entry={e.id} aria-current={on} onClick={() => onOpen(e)}
        style={{display: 'block', width: '100%', minHeight: 40, height: 40, textAlign: 'left', padding: '0 16px', border: 0, borderRadius: 0, cursor: 'pointer', background: on ? NAVY : PAPER, color: on ? '#fff' : INK, font: '400 15px/40px "Gothic A1", sans-serif', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
        {e.title}
      </button>
    )
  }
  return (
    <nav data-page-list style={{width, flex: 'none', background: PAPER, borderRight: `1px solid ${NAVY}`, overflowY: 'auto'}}>
      {g.home.length > 0 && <>{heading('Home')}{g.home.map(item)}</>}
      {heading('Work', 'caseStudy', 'New case study')}{g.work.map(item)}
      {heading('Pages', 'page', 'New page')}{g.pages.map(item)}
      {heading('Blog', 'blogPost', 'New post')}{g.blog.map(item)}
    </nav>
  )
}
