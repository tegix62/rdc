/*
  PAGES: a picked picture's link to a case study. The button shows the others, each by its picture and name (WorkPicker); a press links it,
  and the one it opens, pressed again, takes the link away (BarPop). Only published ones: the site can open no other.
*/
import {useEffect, useState} from 'react'
import {useClient} from 'sanity'
import {IconButton} from '../button'
import {WorkPicker} from '../WorkPicker'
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
    <BarPop data-case-list="" style={{padding: '0 8px 8px'}}
      button={(press, open) => <IconButton icon="link" label="Opens a case study" on={!!value} onPress={() => { if (!open) setAsked((n) => n + 1); press() }} data-bar-link="" />}>
      {(close) => others && <WorkPicker style={{maxHeight: 'none', overflow: 'visible', paddingTop: 8}} chosen={value ? [value] : []}
        items={others.map((s) => ({_id: s._id, title: s.title, src: s.ref ? cdnSrc(s.ref, projectId, dataset, 320) : null}))}
        onPick={(id) => { close(); onSet(id === value ? undefined : {_type: 'reference', _ref: id}) }} />}
    </BarPop>
  )
}
