/*
  PAGES: a picked picture's link to a case study. The button shows the others, each by its picture and name; a press links it,
  and the one it opens, pressed again, takes the link away (BarPop). Only published ones: the site can open no other.
*/
import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {IconButton} from '../button'
import {NAVY} from '../look'
import {BarPop} from './BarPop'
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
  const [asked, setAsked] = useState(0) // read again each time the list is opened
  const [studies, setStudies] = useState<{_id: string; title: string; ref?: string}[] | null>(null)
  const {projectId, dataset} = client.config() as {projectId: string; dataset: string}
  const others = studies?.filter((s) => s._id !== self?.replace(/^drafts\./, ''))
  useEffect(() => {
    if (!asked) return
    let live = true
    Promise.resolve(client.fetch(QUERY)).then((r) => { if (live) setStudies(r as any[]) }).catch(() => { if (live) setStudies([]) })
    return () => { live = false }
  }, [asked, client])
  return (
    <BarPop data-case-list="" style={{display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignContent: 'start', gap: 8}}
      button={(press, open) => <IconButton icon="link" label="Opens a case study" on={!!value} onPress={() => { if (!open) setAsked((n) => n + 1); press() }} data-bar-link="" />}>
      {(close) => others && others.map((s) => {
        const on = s._id === value
        return (
          <button key={s._id} type="button" data-case-pick={s._id} aria-pressed={on} onClick={() => { close(); onSet(on ? undefined : {_type: 'reference', _ref: s._id}) }}
            style={{minWidth: 0, padding: '4px 4px 8px', border: 0, borderRadius: 0, background: '#fff', boxShadow: on ? `inset 0 -3px 0 ${NAVY}` : 'none', color: NAVY, font: `${on ? 700 : 400} 15px/20px "Inter Tight Variable", "Inter Tight", sans-serif`, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4}}>
            {s.ref ? <img src={cdnSrc(s.ref, projectId, dataset, 320)!} alt="" style={{display: 'block', width: '100%', aspectRatio: '3 / 2', objectFit: 'cover'}} /> : <span style={{display: 'block', aspectRatio: '3 / 2', background: '#f4f4f4'}} />}
            {s.title}
          </button>
        )
      })}
    </BarPop>
  )
}
