/*
  PAGES: the rest of a post's page settings: card picture, excerpt, date, author and audio narration (schemaTypes/blogPost.ts).
  Written as each box is left, as PageSettings does.
*/
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {KeyboardEvent} from 'react'
import {useClient} from 'sanity'
import {RButton} from '../button'
import {cdnSrc, Pictures} from './Pictures'
import {Plus} from './Plus'
import {say} from './saving'
import {newPicture} from '../../../src/lib/builder/edit'
import {FIELD_LABEL} from './PageSettings'
import {COLOR, FIELD, FAINT} from '../look'
import {INK} from '../look'
import type {Change} from './usePageDoc'

export function PostSettings({doc, write, enter, phone = false}: {doc: any; write: (change: Change) => unknown; enter: (e: KeyboardEvent<HTMLInputElement>) => void; phone?: boolean}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config()
  const [excerpt, setExcerpt] = useState<string>(doc?.excerpt ?? '')
  const [author, setAuthor] = useState<string>(doc?.author ?? '')
  useEffect(() => { setExcerpt(doc?.excerpt ?? '') }, [doc?.excerpt])
  useEffect(() => { setAuthor(doc?.author ?? '') }, [doc?.author])
  const commitText = (field: string, value: string) => { if (value !== (doc?.[field] ?? '')) write({[field]: value || undefined}) }
  /* the page left with the cursor still in a box */
  const commit = useRef(() => {})
  commit.current = () => { commitText('excerpt', excerpt); commitText('author', author) }
  useLayoutEffect(() => () => commit.current(), [])
  /* the day alone is asked for; the time it had stays, so posts of one day keep their order */
  const day = String(doc?.publishedAt ?? '').slice(0, 10)
  const setDay = (v: string) => { if (v && v !== day) write({publishedAt: `${v}${String(doc?.publishedAt ?? '').slice(10) || 'T12:00:00.000Z'}`}) }

  const cardRef = doc?.thumbnailImage?.asset?._ref
  const card = cdnSrc(cardRef, projectId as string, dataset as string, 720)
  const [choosing, setChoosing] = useState(false)

  const file = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState(false)
  const heard: string | undefined = doc?.audioNarration?.asset?._ref
  const upload = (f: File) => {
    setSending(true)
    Promise.resolve((client as any).assets.upload('file', f, {filename: f.name}))
      .then((asset: any) => write({audioNarration: {_type: 'file', asset: {_type: 'reference', _ref: asset._id}}}))
      .catch(() => say('The audio was not added. Try it again'))
      .finally(() => setSending(false))
  }
  return (
    <>
      <label style={FIELD_LABEL} htmlFor="ps-excerpt">Excerpt</label>
      <textarea id="ps-excerpt" data-field="excerpt" style={{...FIELD, height: 88, padding: '8px 10px', lineHeight: '24px', resize: 'none'}} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} onBlur={() => commitText('excerpt', excerpt)} />
      <div style={FIELD_LABEL}>Card picture</div>
      <button type="button" data-listed-picture="thumbnailImage" aria-label="Card picture" onClick={() => setChoosing(true)} style={{display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 160, padding: 0, boxSizing: 'border-box', background: COLOR.white, border: card ? 0 : `2px dashed ${FAINT}`, borderRadius: 0, cursor: 'pointer', overflow: 'hidden'}}>
        {card ? <img src={card} alt="" style={{display: 'block', width: '100%', height: '100%', objectFit: 'cover'}} /> : <Plus />}
      </button>
      <label style={FIELD_LABEL} htmlFor="ps-date">Date</label>
      <input id="ps-date" type="date" data-field="date" style={{...FIELD, appearance: 'none', WebkitAppearance: 'none'}} value={day} onChange={(e) => setDay(e.target.value)} onKeyDown={enter} />
      <label style={FIELD_LABEL} htmlFor="ps-author">Author</label>
      <input id="ps-author" data-field="author" style={FIELD} value={author} onChange={(e) => setAuthor(e.target.value)} onBlur={() => commitText('author', author)} onKeyDown={enter} />
      <div style={FIELD_LABEL}>Audio narration</div>
      {heard && <div data-audio style={{marginBottom: 8, font: '400 14px/20px "Gothic A1", sans-serif', color: INK}}>Added</div>}
      <div style={{display: 'flex', gap: 8}}>
        <RButton edge data-audio-add disabled={sending} onClick={() => file.current?.click()}>{sending ? 'Adding' : heard ? 'Change' : 'Upload'}</RButton>
        {heard && <RButton takesAway data-audio-remove onClick={() => write({audioNarration: undefined})}>Remove</RButton>}
      </div>
      <input ref={file} data-audio-file type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg" style={{display: 'none'}} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f) }} />
      {choosing && <Pictures now={cardRef} phone={phone} onClose={() => setChoosing(false)} onPick={(id) => write((d) => ({thumbnailImage: newPicture(id, d.thumbnailImage)}))} />}
    </>
  )
}
