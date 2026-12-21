/*
  PAGES: the list on the left. Home, Work (case studies in Structure's order), Pages (by title).
  One query when the tool opens, and again when a listed document changes.
*/
import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {PAPER} from '../ui'

export type PageEntry = {id: string; type: 'page' | 'caseStudy' | 'blogPost'; title: string}
export type PageGroups = {home: PageEntry[]; work: PageEntry[]; pages: PageEntry[]; blog: PageEntry[]}

const NAVY = '#002885'
const INK = '#1a1a1a'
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
  const entry = (r: any): PageEntry => ({id: r._id, type: r._type, title: r.title || 'Untitled'})
  const all = [...byId.values()]
  for (const r of all.filter((x) => x._type === 'page' && x.slug === 'home')) out.home.push(entry(r))
  const rank = (r: any) => (typeof r.orderRank === 'string' ? r.orderRank : '')
  for (const r of all.filter((x) => x._type === 'caseStudy').sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0))) out.work.push(entry(r))
  for (const r of all.filter((x) => x._type === 'page' && x.slug !== 'home').sort((a, b) => String(a.title ?? '').localeCompare(String(b.title ?? '')))) out.pages.push(entry(r))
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

export function PageList({openId, onOpen, width = 240}: {openId: string | null; onOpen: (id: string) => void; width?: number | string}) {
  const g = usePageList()
  const heading = (t: string) => (
    <div style={{font: '700 13px/16px "Inter Tight", sans-serif', color: NAVY, padding: '16px 16px 6px'}}>{t}</div>
  )
  const item = (e: PageEntry) => {
    const on = e.id === openId
    return (
      <button key={e.id} data-page-entry={e.id} aria-current={on} onClick={() => onOpen(e.id)}
        style={{display: 'block', width: '100%', minHeight: 40, height: 40, textAlign: 'left', padding: '0 16px', border: 0, borderRadius: 0, cursor: 'pointer', background: on ? NAVY : PAPER, color: on ? '#fff' : INK, font: '400 15px/40px "Gothic A1", sans-serif', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
        {e.title}
      </button>
    )
  }
  return (
    <nav data-page-list style={{width, flex: 'none', background: PAPER, borderRight: `1px solid ${INK}`, overflowY: 'auto'}}>
      {g.home.length > 0 && <>{heading('Home')}{g.home.map(item)}</>}
      {g.work.length > 0 && <>{heading('Work')}{g.work.map(item)}</>}
      {g.pages.length > 0 && <>{heading('Pages')}{g.pages.map(item)}</>}
      {g.blog.length > 0 && <>{heading('Blog')}{g.blog.map(item)}</>}
    </nav>
  )
}
