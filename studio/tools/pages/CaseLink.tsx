/*
  PAGES: a picked picture's link to a case study. The button shows the others, each by its picture and name; a press links it,
  and the one it opens, pressed again, takes the link away. Over the button's bar on a computer, and on a phone over the bar
  at the bottom. Only published ones: the site can open no other.
*/
import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import type {CSSProperties} from 'react'
import {useClient} from 'sanity'
import {IconButton} from '../button'
import {NAVY} from '../look'
import {cdnSrc} from './Pictures'

const QUERY = `*[_type == "caseStudy" && pageType == "Case Study" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(orderRank){_id, title, "ref": coalesce(mainImage.asset._ref, thumbnail.asset._ref)}`

export interface CaseLinkProps {
  /** the case study the picture opens */
  value?: string
  /** the page being edited, which a picture on it does not open */
  self?: string
  onSet: (value: {_type: 'reference'; _ref: string} | undefined) => void
}

export function CaseLink({value, self, onSet}: CaseLinkProps) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [open, setOpen] = useState(false)
  const [studies, setStudies] = useState<{_id: string; title: string; ref?: string}[] | null>(null)
  const [at, setAt] = useState<CSSProperties>({visibility: 'hidden'})
  const box = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const {projectId, dataset} = client.config() as {projectId: string; dataset: string}
  const others = studies?.filter((s) => s._id !== self?.replace(/^drafts\./, ''))
  useEffect(() => {
    if (!open) return
    let live = true
    Promise.resolve(client.fetch(QUERY)).then((r) => { if (live) setStudies(r as any[]) }).catch(() => { if (live) setStudies([]) })
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
    return () => { live = false; document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', key, true) }
  }, [open, client])
  /* where the whole list is on the screen: on a phone over the bottom bar, on a computer under the buttons, or over them */
  useEffect(() => {
    const el = list.current, anchor = box.current
    if (!open || !el || !anchor) return
    const bottomBar = anchor.closest<HTMLElement>('[data-phone-tools]')
    if (bottomBar) {
      const r = bottomBar.getBoundingClientRect()
      setAt({position: 'fixed', left: r.left, width: r.width, bottom: window.innerHeight - r.top, maxHeight: r.top - 8})
      return
    }
    const bar = (anchor.closest<HTMLElement>('[data-bar]') ?? anchor).getBoundingClientRect()
    const width = 320, below = window.innerHeight - bar.bottom - 16, up = below < Math.min(el.scrollHeight, 240) && bar.top > below
    setAt({position: 'fixed', width, left: Math.max(8, Math.min(bar.left, window.innerWidth - width - 8)), ...(up ? {bottom: window.innerHeight - bar.top + 6, maxHeight: bar.top - 16} : {top: bar.bottom + 6, maxHeight: below})})
  }, [open, others?.length])
  return (
    <span ref={box} style={{display: 'contents'}}>
      <IconButton icon="link" label="Opens a case study" on={!!value} onPress={() => { setAt({visibility: 'hidden'}); setOpen((o) => !o) }} data-bar-link="" />
      {open && others && createPortal((
        <div ref={list} data-case-list onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} style={{zIndex: 90, boxSizing: 'border-box', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignContent: 'start', gap: 8, padding: 8, background: '#fff', boxShadow: `0 0 0 2px ${NAVY}`, position: 'fixed', ...at}}>
          {others.map((s) => {
            const on = s._id === value
            return (
              <button key={s._id} type="button" data-case-pick={s._id} aria-pressed={on} onClick={() => { setOpen(false); onSet(on ? undefined : {_type: 'reference', _ref: s._id}) }}
                style={{minWidth: 0, padding: '4px 4px 8px', border: 0, borderRadius: 0, background: '#fff', boxShadow: on ? `inset 0 -3px 0 ${NAVY}` : 'none', color: NAVY, font: `${on ? 700 : 400} 15px/20px "Inter Tight Variable", "Inter Tight", sans-serif`, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4}}>
                {s.ref ? <img src={cdnSrc(s.ref, projectId, dataset, 320)!} alt="" style={{display: 'block', width: '100%', aspectRatio: '3 / 2', objectFit: 'cover'}} /> : <span style={{display: 'block', aspectRatio: '3 / 2', background: '#f4f4f4'}} />}
                {s.title}
              </button>
            )
          })}
        </div>
      ), document.body)}
    </span>
  )
}
