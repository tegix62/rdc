/*
  A CASE STUDY INTO A DECK: pick one, change its name and summary if wanted, and tick its pictures. It goes in as an
  ordinary Text and an ordinary Media, so everything that works on those works on it; the case study is not touched.
*/
import {useEffect, useState} from 'react'
import {createPortal} from 'react-dom'
import {useClient} from 'sanity'
import {RButton} from '../button'
import {DocList} from '../DocList'
import {COLOR, FONT, LABEL, NAVY} from '../look'
import {cdnSrc} from '../pages/Pictures'
import {ToolBar} from '../ToolBar'
import {casePictures, plainWords} from './casePictures'
import {siteFile} from './FromSite'
import {useNarrow} from './narrow'
import {RoomsTextArea} from './RoomsTextArea'
import {RoomsTextInput} from './RoomsTextInput'
import {COPY} from './ui/copy'

/** How many are ticked to begin with: enough to show the work, few enough not to make a long deck. */
const CHOSEN = 6
const QUERY = `*[_type == "caseStudy" && pageType == "Case Study" && !(_id in path("drafts.**"))] | order(title asc){
  _id, title, summary, "locked": defined(accessPassword), "main": mainImage.asset._ref, sections}`
type Study = {_id: string; title: string; summary?: unknown; locked?: boolean; main?: string; sections?: unknown}
export type Brought = {name: string; words: string; files: File[]}

export function CaseStudy({onAdd, onClose}: {onAdd: (brought: Brought) => unknown; onClose: () => void}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const narrow = useNarrow()
  const [all, setAll] = useState<Study[] | null>(null)
  const [study, setStudy] = useState<Study | null>(null)
  const [name, setName] = useState('')
  const [words, setWords] = useState('')
  const [picked, setPicked] = useState<string[]>([]) // in the order they go in
  const [state, setState] = useState<'' | 'fetching' | 'failed'>('')
  useEffect(() => void client.fetch<Study[]>(QUERY).then(setAll).catch(() => setAll([])), [client])
  const {projectId, dataset} = client.config()
  const choose = (s: Study) => {
    setStudy(s)
    setName(s.title)
    setWords(plainWords(s.summary))
    setPicked(casePictures(s).slice(0, CHOSEN))
    setState('')
  }
  const add = async () => {
    if (state === 'fetching' || !picked.length) return
    setState('fetching')
    try {
      const files = await Promise.all(picked.map((id, i) => siteFile(id, i, projectId as string, dataset as string)))
      await onAdd({name: name.trim(), words: words.trim(), files})
    } catch { setState('failed') }
  }
  const label = {...LABEL, display: 'flex', flexDirection: 'column', gap: 4} as const
  return createPortal(
    <div data-case-study style={{position: 'fixed', top: 0, right: 0, bottom: 0, width: narrow ? '100%' : 420, zIndex: 10000, display: 'flex', flexDirection: 'column', background: COLOR.white, borderLeft: `1px solid ${NAVY}`}}>
      {!study ? (
        <>
          <ToolBar name={COPY.caseStudy.title} back={{label: COPY.blocks.closePanel, onPress: onClose}} />
          <DocList width="100%" status={!all ? COPY.common.loading : all.length ? undefined : COPY.caseStudy.none}
            groups={[{rows: (all ?? []).map((s) => ({key: s._id, name: s.title, note: s.locked ? COPY.caseStudy.locked : undefined, onPress: () => choose(s), data: {'data-study': ''}}))}]} />
        </>
      ) : (
        <>
          <ToolBar name={study.title} back={{label: COPY.caseStudy.title, onPress: () => setStudy(null)}} actions={<RButton onClick={onClose}>{COPY.blocks.closePanel}</RButton>} />
          <div style={{flex: 1, overflow: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT.body}}>
            <label style={label}>{COPY.caseStudy.name}<RoomsTextInput aria-label={COPY.caseStudy.name} value={name} onChange={(e) => setName(e.currentTarget.value)} /></label>
            <label style={label}>{COPY.caseStudy.summary}<RoomsTextArea aria-label={COPY.caseStudy.summary} rows={6} value={words} onChange={(e) => setWords(e.currentTarget.value)} /></label>
            <span style={LABEL} data-study-count>{COPY.caseStudy.count.replace('{a}', String(picked.length)).replace('{b}', String(casePictures(study).length))}</span>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6}}>
              {casePictures(study).map((id, i) => {
                const at = picked.indexOf(id)
                return (
                  <RButton key={id} data-study-picture="" aria-pressed={at >= 0} aria-label={COPY.caseStudy.picture.replace('{n}', String(i + 1))}
                    onClick={() => setPicked((p) => (at < 0 ? [...p, id] : p.filter((x) => x !== id)))}
                    style={{position: 'relative', height: 'auto', aspectRatio: '1', padding: 0, background: COLOR.white, boxShadow: `inset 0 0 0 ${at < 0 ? `1px ${COLOR.gray}` : `3px ${NAVY}`}`}}>
                    <img src={cdnSrc(id, projectId as string, dataset as string, 300)!} alt="" loading="lazy" style={{position: 'absolute', inset: 3, width: 'calc(100% - 6px)', height: 'calc(100% - 6px)', objectFit: 'contain'}} />
                    {at >= 0 && <b style={{position: 'absolute', left: 0, top: 0, background: NAVY, color: COLOR.white, font: `600 13px ${FONT.head}`, padding: '3px 7px'}}>{at + 1}</b>}
                  </RButton>
                )
              })}
            </div>
          </div>
          <div style={{padding: '12px 16px', borderTop: `1px solid ${NAVY}`}}>
            <RButton data-study-add variant="primary" disabled={!picked.length} busy={state === 'fetching'} onClick={() => void add()} style={{width: '100%', minHeight: 48}}>
              {state === 'failed' ? COPY.blocks.notFetched : COPY.caseStudy.add}
            </RButton>
          </div>
        </>
      )}
    </div>, document.body)
}
