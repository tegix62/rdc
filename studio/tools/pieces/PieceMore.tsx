/*
  PIECES: the rest of what is known about a piece (schemaTypes/caseStudy.ts): its video, the homepage pin, the magnifier's
  scan and real width, the hand-drawn black and white alternate, and its own credits. Written as each box is left.
*/
import {useEffect, useRef, useState, type KeyboardEvent} from 'react'
import {useClient} from 'sanity'
import {RButton} from '../button'
import {Icon} from '../icons'
import {videoProblem, withVideo} from '../pages/BlockFace'
import {DrawnWords, wordsCss} from '../pages/DrawnWords'
import {sendVideo} from '../pages/Pictures'
import {Choices, FIELD_LABEL} from '../pages/PageSettings'
import {FIELD} from '../look'
import {TypeWords, WordTools} from '../pages/TypeWords'
import type {Change} from '../pages/usePageDoc'
import {canType, plainBody, runsOf} from '../../../src/lib/builder/words'
import {stripStegaKey} from '../../../src/lib/stega'
import {ALERT, COLOR, FONT, INK} from '../look'

export type PictureField = 'fullScan' | 'archiveMark'

/* an empty paragraph to start typing in */
const blank = (): any[] => [{_type: 'block', _key: 'p0', style: 'normal', markDefs: [], children: [{_type: 'span', _key: 'p0s0', text: '', marks: []}]}]
const hasWords = (body: any): boolean => Array.isArray(body) && body.some((b) => runsOf(b).some((r) => r.text.trim()))

export function PieceMore({doc, box, picture, enter, onWrite, onChoose}: {doc: any; box: typeof FIELD | Record<string, any>; picture: (ref: string, w: number) => string | null; enter: (e: KeyboardEvent<HTMLInputElement>) => void; onWrite: (change: Change) => void; onChoose: (field: PictureField) => void}) {
  const {token} = useClient({apiVersion: '2024-01-01'}).config()
  const address: string = stripStegaKey(doc.heroVideo ?? doc.heroVideoSrc) ?? ''
  const [video, setVideo] = useState(address)
  useEffect(() => { setVideo(address) }, [address])
  const setFilm = (v: string) => {
    const next = withVideo({url: doc.heroVideo, videoSrc: doc.heroVideoSrc}, v)
    if (next.url !== doc.heroVideo || next.videoSrc !== doc.heroVideoSrc) onWrite({heroVideo: next.url, heroVideoSrc: next.videoSrc})
  }
  const commitVideo = () => { if (video !== address && !videoProblem(video)) setFilm(video) }
  const file = useRef<HTMLInputElement>(null)

  const [width, setWidth] = useState(String(doc.realWidth ?? ''))
  useEffect(() => { setWidth(String(doc.realWidth ?? '')) }, [doc.realWidth])
  const wrongWidth = !!width.trim() && !(Number(width) > 0 && Number(width) <= 120)
  const commitWidth = () => { if (width.trim() !== String(doc.realWidth ?? '') && !wrongWidth) onWrite({realWidth: width.trim() ? Number(width) : undefined}) }

  /* the boxes left with the cursor still in them */
  const kept = useRef(() => {})
  kept.current = () => { commitVideo(); commitWidth() }
  useEffect(() => () => kept.current(), [])

  const [typing, setTyping] = useState(false)
  const credits: any[] = Array.isArray(doc.creditsText) ? doc.creditsText : typeof doc.creditsText === 'string' ? plainBody(doc.creditsText) : []

  const pictureRow = (field: PictureField, name: string) => {
    const ref: string | undefined = doc[field]?.asset?._ref
    return (
      <>
        <div style={FIELD_LABEL}>{name}</div>
        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
          {ref && <img src={picture(ref, 160) ?? undefined} alt="" style={{width: 64, height: 64, objectFit: 'contain', background: COLOR.gray}} />}
          <RButton edge data-piece-choose={field} onClick={() => onChoose(field)}>{ref ? 'Change' : 'Choose'}</RButton>
          {ref && <RButton takesAway data-piece-drop={field} onClick={() => onWrite({[field]: undefined})}>Remove</RButton>}
        </div>
      </>
    )
  }

  return (
    <>
      <style>{wordsCss('[data-piece-credits]')}</style>
      <Choices label="Homepage" field="homePin" value={doc.homePin ? 'pin' : undefined} options={[['pin', 'Pinned to the front']]} onPick={() => onWrite({homePin: doc.homePin ? undefined : true})} />
      <label style={FIELD_LABEL} htmlFor="pc-video">Video link</label>
      <input id="pc-video" data-field="video" aria-invalid={!!videoProblem(video) || undefined} autoCapitalize="none" autoCorrect="off" spellCheck={false} style={{...box, ...(videoProblem(video) ? {border: `2px solid ${ALERT}`} : {})}} value={video} onChange={(e) => setVideo(e.target.value)} onBlur={commitVideo} onKeyDown={enter} />
      {videoProblem(video) && <div role="alert" style={{marginTop: 2, font: `400 14px/20px ${FONT.body}`, color: ALERT}}>{videoProblem(video)}</div>}
      <div style={{marginTop: 4}}><RButton edge data-piece-video-upload onClick={() => file.current?.click()}><Icon name="film" /> Upload a video</RButton></div>
      <input ref={file} data-video-file type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.mov,.m4v,.webm" style={{display: 'none'}} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) sendVideo(f, token, setFilm) }} />

      {pictureRow('fullScan', 'Magnifier scan')}
      {doc.fullScan?.asset && <>
        <label style={FIELD_LABEL} htmlFor="pc-width">Real width (inches)</label>
        <input id="pc-width" data-field="realWidth" inputMode="decimal" aria-invalid={wrongWidth || undefined} style={{...box, ...(wrongWidth ? {border: `2px solid ${ALERT}`} : {})}} value={width} onChange={(e) => setWidth(e.target.value)} onBlur={commitWidth} onKeyDown={enter} />
      </>}
      {pictureRow('archiveMark', 'Black and white alternate')}

      <div style={FIELD_LABEL} data-field-label="credits">Credits</div>
      {typing && <div style={{display: 'flex', flexWrap: 'wrap', marginBottom: 4}}><WordTools /></div>}
      <div data-piece-credits role={typing ? undefined : 'button'} tabIndex={typing ? undefined : 0} aria-label={typing ? undefined : 'Credits'}
        onClick={() => { if (!typing && (!credits.length || canType(credits))) setTyping(true) }}
        onKeyDown={(e) => { if (!typing && e.key === 'Enter') { e.preventDefault(); setTyping(true) } }}
        style={{minHeight: 88, boxSizing: 'border-box', padding: '8px 10px', border: `1px solid ${INK}`, font: `400 16px/24px ${FONT.body}`, color: INK, cursor: 'text', overflowWrap: 'anywhere'}}>
        {typing
          ? <TypeWords body={credits.length ? credits : blank()} at={String(credits[credits.length - 1]?._key ?? 'p0')} gap={2} onStop={() => setTyping(false)} onDone={(b) => onWrite({creditsText: hasWords(b) ? b : undefined})} />
          : <DrawnWords body={credits} gap={2} />}
      </div>
    </>
  )
}
