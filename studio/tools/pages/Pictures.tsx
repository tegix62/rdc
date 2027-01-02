/*
  PAGES: a picture for a box, wherever one is asked for. Where a video can go too (a box in a row: `onVideo`), the
  upload square takes a video file and there is a line for a YouTube or Vimeo link. The uploaded pictures, newest first, where Page settings is
  (all of a phone's page area). The first square uploads a new one; the search box finds by file name and alt text.
  Changing a picture shows the one there now, with its alt text: written on the picture itself, so it is the same everywhere it is used.
  On a case study (`PicturesOf`) that project's pieces come first, with a line under them.

  Never a sketch: any picture a Sketch uses, draft or published, is left out, because a public page would show the
  original. A client room's pictures are not in Sanity at all (Rooms keeps them in its own private bucket).
*/
import {IconButton, RButton} from '../button'
import {useDrag} from '../useDrag'
import {createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {useClient} from 'sanity'
import {Field, videoProblem} from './BlockFace'
import {Plus} from './Plus'
import {isVideoFile, uploadVideo} from '../../lib/uploadVideo'
import {say} from './saving'
import {COLOR, INK, LABEL, NAVY} from '../look'

/* image-<id>-<W>x<H>-<ext> to a CDN address, by hand: no dependency, nothing stored. */
export function cdnSrc(ref: unknown, projectId: string, dataset: string, w = 800): string | null {
  const m = typeof ref === 'string' ? /^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/.exec(ref) : null
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=${w}&auto=format` : null
}

const QUERY = `*[_type == "sanity.imageAsset" && count(*[category == "Sketch" && references(^._id)]) == 0] | order(_createdAt desc){_id, originalFilename, altText, "names": *[_type == "caseStudy" && references(^._id)].title}`
/** the pictures of the pieces that belong to a case study, or to a piece of it */
const PIECES = `*[_type == "caseStudy" && pageType != "Case Study" && category != "Sketch" && !(_id in path("drafts.**")) && (parentBrand._ref == $of || parentBrand->parentBrand._ref == $of)] | order(_createdAt desc){title, "id": select(defined(thumbnail.asset) => thumbnail.asset._ref, mainImage.asset._ref)}`
/** The pieces a Gather can hold: published, with a picture, never a sketch. */
const GATHERABLE = `*[_type == "caseStudy" && category != "Sketch" && !(_id in path("drafts.**")) && defined(coalesce(thumbnail.asset, mainImage.asset))] | order(title asc){_id, title, "img": select(defined(thumbnail.asset) => thumbnail.asset._ref, mainImage.asset._ref)}`
/** A block's list of pictures (a Mosaic) or of pieces (a Gather), kept at the top of the panel. `id`: the picture's or the piece's. */
export interface PictureList {of: 'pictures' | 'pieces'; items: {key: string; id?: string}[]; onAdd: (id: string) => void; onChange: (key: string, id: string) => void; onRemove: (key: string) => void; onOrder: (keys: string[]) => void}
/** The case study whose page is open: its id. */
export const PicturesOf = createContext<string | null>(null)
const FIELD = {display: 'block', width: '100%', boxSizing: 'border-box', border: `1px solid ${INK}`, borderRadius: 0, background: COLOR.white, color: INK, font: '400 16px/24px "Gothic A1", sans-serif'} as const

/** Alt text is the picture's own, so one description serves every place it is used. Kept when the box is left, or closed with the cursor still in it; Enter keeps it too. `value` null: not read yet. */
export function AltBox({value, onSave, onEnter}: {value: string | null; onSave: (text: string) => void; onEnter?: () => void}) {
  const [text, setText] = useState(value ?? '')
  useEffect(() => { setText(value ?? '') }, [value])
  const commit = useRef(() => {})
  commit.current = () => { if (value !== null && text.trim() !== value) onSave(text.trim()) }
  useLayoutEffect(() => () => commit.current(), [])
  return (
    <label style={{...LABEL, display: 'block'}}>Alt text
      <textarea data-alt-text data-field="alt" rows={3} disabled={value === null} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => commit.current()} style={{...FIELD, marginTop: 4, padding: '8px 10px', resize: 'none'}}
        onKeyDown={(e) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; e.preventDefault(); e.currentTarget.blur(); onEnter?.() }} />
    </label>
  )
}

/** The same box for a picture nothing else has read: it reads and writes the words itself. */
export function AltText({id}: {id: string}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setText(null)
    Promise.resolve(client.fetch(`*[_id == $id][0].altText`, {id})).then((t: any) => { if (live) setText(t ?? '') }).catch(() => {})
    return () => { live = false }
  }, [client, id])
  const save = (next: string) => {
    const was = text, p = client.patch(id)
    setText(next)
    Promise.resolve((next ? p.set({altText: next}) : p.unset(['altText'])).commit()).catch(() => { setText(was); say('The alt text was not saved. Try it again') })
  }
  return <AltBox key={id} value={text} onSave={save} />
}

const SQUARE = {display: 'block', width: '100%', aspectRatio: '1 / 1', padding: 0, border: 0, borderRadius: 0, background: COLOR.gray, cursor: 'pointer', overflow: 'hidden'} as const

/** A video file to the video store, saying how far it is; `then` gets its address. */
export function sendVideo(file: File, token: string | undefined, then: (address: string) => void) {
  const far = (percent?: number) => say(percent === undefined ? 'Adding the video' : `Adding the video ${percent}%`)
  far()
  uploadVideo(file, token, far).then((url) => { say(''); then(url) }, (e: Error) => say(e.message))
}

/** A file from the computer, dropped or chosen: a video goes to the video store where the place takes one (`video`),
 *  anything else is uploaded as a picture. The one way in, on pages and posts. */
export function sendFile(client: any, file: File, {picture, video}: {picture: (assetId: string) => void; video?: (address: string) => void}) {
  if (video && isVideoFile(file)) return sendVideo(file, client.config().token, video)
  Promise.resolve(client.assets.upload('image', file, {filename: file.name})).then((asset: any) => picture(asset._id)).catch(() => say('The picture was not added. Try it again'))
}

export function Pictures({onPick, onVideo, onClose, phone = false, now: nowIn, videoOnly = false, list, add}: {list?: PictureList; /** pictures of the site are only chosen here, not uploaded: what is done with them, and what goes beside that button */ add?: {label: string; onPress: () => void; more?: ReactNode}; /** a video is being changed: no pictures */ videoOnly?: boolean; /** the picture there now */ now?: string; onPick?: (assetId: string) => void; onVideo?: (address: string) => void; onClose: () => void; phone?: boolean}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset, token} = client.config()
  const [all, setAll] = useState<{_id: string; originalFilename?: string; altText?: string; names?: string[]}[]>([])
  const of = useContext(PicturesOf)
  const [pieces, setPieces] = useState<{id: string; title?: string}[]>([])
  const [search, setSearch] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const ofPieces = list?.of === 'pieces'
  const [gatherable, setGatherable] = useState<{_id: string; title?: string; img: string}[]>([])
  useEffect(() => {
    if (!ofPieces) return
    let live = true
    Promise.resolve(client.fetch(GATHERABLE)).then((rows: any) => { if (live) setGatherable(rows ?? []) }).catch(() => {})
    return () => { live = false }
  }, [client, ofPieces])
  const drag = useDrag('grid')
  const [changing, setChanging] = useState<string | null>(null) // the one in the list the next pick replaces
  const changed = list?.items.find((i) => i.key === changing)
  const now = list ? (ofPieces ? undefined : changed?.id) : nowIn
  const faceOf = (id?: string) => (ofPieces ? gatherable.find((g) => g._id === id)?.img : id)
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch(QUERY)).then((rows: any) => { if (live) setAll(rows ?? []) }).catch(() => {})
    if (of) Promise.resolve(client.fetch(PIECES, {of})).then((rows: any) => { if (live) setPieces((rows ?? []).filter((r: any, i: number) => r.id && rows.findIndex((x: any) => x.id === r.id) === i)) }).catch(() => {})
    return () => { live = false }
  }, [client, of])
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [onClose])
  /* a list stays open: one pick after another. A piece is in a Gather once. */
  const take = (id: string) => {
    if (!list) { onClose(); onPick?.(id); return }
    if (changed) { list.onChange(changed.key, id); setChanging(null) } else list.onAdd(id)
  }
  const upload = (f: File) => {
    if (!list) onClose()
    sendFile(client, f, {video: onVideo, picture: (id) => (list ? take(id) : onPick?.(id))})
  }
  const q = search.trim().toLowerCase()
  const nameOf = new Map(pieces.map((p) => [p.id, p.title ?? '']))
  const shown = q ? all.filter((a) => `${a.originalFilename ?? ''} ${a.altText ?? ''} ${nameOf.get(a._id) ?? ''} ${(a.names ?? []).join(' ')}`.toLowerCase().includes(q)) : all
  const first = pieces.map((p) => shown.find((a) => a._id === p.id)).filter((a) => !!a), rest = shown.filter((a) => !nameOf.has(a._id))
  const used = new Set((list?.items ?? []).map((i) => i.id))
  const pieceSquares = gatherable.filter((g) => !used.has(g._id) && (g.title ?? '').toLowerCase().includes(q))
  const square = (a: (typeof all)[number]) => (
    <button key={a._id} type="button" data-picture={a._id} aria-label={a.altText || nameOf.get(a._id) || a.originalFilename || 'Picture'} onClick={() => take(a._id)} style={SQUARE}>
      <img src={cdnSrc(a._id, projectId as string, dataset as string, 240) ?? undefined} alt="" loading="lazy" decoding="async" style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />
    </button>
  )

  return (
    <div data-pictures onPointerDown={(e) => e.stopPropagation()} style={{position: 'absolute', top: 0, right: 0, bottom: 0, width: phone ? '100%' : 360, zIndex: 90, display: 'flex', flexDirection: 'column', background: COLOR.white, borderLeft: phone ? 0 : `1px solid ${NAVY}`, boxSizing: 'border-box'}}>
      <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 8, padding: '8px 16px 12px'}}>
        {!videoOnly && <label style={{flex: 1, minWidth: 0, font: '700 13px "Inter Tight", sans-serif', color: NAVY}}>Search
          <input data-pictures-search value={search} onChange={(e) => setSearch(e.target.value)} style={{display: 'block', width: '100%', height: 44, marginTop: 6, boxSizing: 'border-box', padding: '0 10px', border: `1px solid ${INK}`, borderRadius: 0, background: COLOR.white, color: INK, font: '400 16px "Gothic A1", sans-serif'}} />
        </label>}
        <RButton data-pictures-close onClick={onClose}>Close</RButton>
      </div>
      {add && <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, margin: '0 16px 12px'}}>{add.more}<RButton data-pictures-add variant="primary" disabled={!list?.items.length} onClick={add.onPress}>{add.label}</RButton></div>}
      {list && list.items.length > 0 && (
        <div data-picture-list style={{flex: 'none', maxHeight: '40%', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', alignContent: 'start', gap: 4, margin: '0 16px 12px', paddingBottom: 12, borderBottom: `1px solid ${NAVY}`}}>
          {list.items.map((i) => {
            const keys = list.items.map((x) => x.key), ref = faceOf(i.id)
            return (
              <div key={i.key} data-listed={i.key} {...drag.on(i.key, keys, (next) => list.onOrder(next), (pressed) => !pressed.closest('[data-list-remove]'))} style={{minWidth: 0, ...drag.look(i.key)}}>
                <button type="button" data-list-change aria-label="Change image" aria-pressed={changing === i.key} onClick={() => { if (!drag.ended()) setChanging((was) => (was === i.key ? null : i.key)) }} style={{...SQUARE, touchAction: 'pan-y', boxShadow: changing === i.key ? `inset 0 0 0 2px ${NAVY}` : undefined}}>
                  {ref && <img src={cdnSrc(ref, projectId as string, dataset as string, 200) ?? undefined} alt="" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />}
                </button>
                <div data-list-remove style={{display: 'flex', justifyContent: 'center'}}><IconButton icon="remove" label="Remove" onPress={() => { setChanging(null); list.onRemove(i.key) }} /></div>
              </div>
            )
          })}
        </div>
      )}
      {onVideo && (
        <div style={{margin: '0 16px 12px'}}>
          <Field name="video" say="YouTube or Vimeo link" value="" paste problem={videoProblem} onFocus={() => {}} onDone={(v) => { if (v.trim() && !videoProblem(v)) { onClose(); onVideo(v) } }} />
        </div>
      )}
      {now && (
        <div data-picture-now style={{display: 'flex', gap: 16, margin: '0 16px 12px', paddingBottom: 12, borderBottom: `1px solid ${NAVY}`}}>
          <img src={cdnSrc(now, projectId as string, dataset as string, 240) ?? undefined} alt="" style={{flex: 'none', width: 107, height: 107, objectFit: 'contain', background: COLOR.gray}} />
          <div style={{flex: 1, minWidth: 0}}><AltText id={now} /></div>
        </div>
      )}
      {ofPieces ? <div style={{flex: '1 1 0', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '0 16px 16px'}}>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4}}>
          {pieceSquares.map((g) => (
            <button key={g._id} type="button" data-piece-pick={g._id} aria-label={g.title || 'Piece'} title={g.title} onClick={() => take(g._id)} style={SQUARE}>
              <img src={cdnSrc(g.img, projectId as string, dataset as string, 240) ?? undefined} alt="" loading="lazy" decoding="async" style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />
            </button>
          ))}
        </div>
      </div> : videoOnly ? <div style={{margin: '0 16px'}}><RButton data-video-upload onClick={() => file.current?.click()}>Upload a video</RButton></div> : <div style={{flex: '1 1 0', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '0 16px 16px'}}>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4}}>
          {!add && <button type="button" data-picture-upload aria-label="Upload" onClick={() => file.current?.click()} style={{...SQUARE, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${NAVY}`, background: COLOR.white}}><Plus /></button>}
          {first.map(square)}
          {first.length > 0 && rest.length > 0 && <div data-pieces-end style={{gridColumn: '1 / -1', height: 1, margin: '8px 0', background: NAVY}} />}
          {rest.map(square)}
        </div>
      </div>}
      <input ref={file} data-file type="file" accept={videoOnly ? 'video/mp4,video/webm,video/quicktime,.mp4,.mov,.m4v,.webm' : onVideo ? 'image/*,video/mp4,video/webm,video/quicktime,.mp4,.mov,.m4v,.webm' : 'image/*'} style={{display: 'none'}} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f) }} />
    </div>
  )
}
