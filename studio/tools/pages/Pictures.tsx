/*
  PAGES: a picture for a box, wherever one is asked for. The uploaded pictures, newest first, where Page settings is
  (all of a phone's page area). The first square uploads a new one; the search box finds by file name and alt text.

  Never a sketch: any picture a Sketch uses, draft or published, is left out, because a public page would show the
  original. A client room's pictures are not in Sanity at all (Rooms keeps them in its own private bucket).
*/
import {useEffect, useRef, useState} from 'react'
import {useClient} from 'sanity'
import {cdnSrc} from './PageCanvas'
import {Plus} from './Plus'
import {say} from './saving'

const NAVY = '#002885'
const INK = '#1a1a1a'
const QUERY = `*[_type == "sanity.imageAsset" && count(*[category == "Sketch" && references(^._id)]) == 0] | order(_createdAt desc){_id, originalFilename, altText}`
const SQUARE = {display: 'block', width: '100%', aspectRatio: '1 / 1', padding: 0, border: 0, borderRadius: 0, background: '#f4f4f4', cursor: 'pointer', overflow: 'hidden'} as const

export function Pictures({onPick, onClose, phone = false}: {onPick: (assetId: string) => void; onClose: () => void; phone?: boolean}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const {projectId, dataset} = client.config()
  const [all, setAll] = useState<{_id: string; originalFilename?: string; altText?: string}[]>([])
  const [search, setSearch] = useState('')
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch(QUERY)).then((rows: any) => { if (live) setAll(rows ?? []) }).catch(() => {})
    return () => { live = false }
  }, [client])
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [onClose])
  const take = (id: string) => { onClose(); onPick(id) }
  const upload = (f: File) => {
    onClose()
    Promise.resolve((client as any).assets.upload('image', f, {filename: f.name})).then((asset: any) => onPick(asset._id)).catch(() => say('The picture was not added. Try it again'))
  }
  const q = search.trim().toLowerCase()
  const shown = q ? all.filter((a) => `${a.originalFilename ?? ''} ${a.altText ?? ''}`.toLowerCase().includes(q)) : all

  return (
    <div data-pictures onPointerDown={(e) => e.stopPropagation()} style={{position: 'absolute', top: 0, right: 0, bottom: 0, width: phone ? '100%' : 360, zIndex: 90, display: 'flex', flexDirection: 'column', background: '#fff', borderLeft: phone ? 0 : `1px solid ${NAVY}`, boxSizing: 'border-box'}}>
      <div style={{display: 'flex', alignItems: 'flex-end', gap: 8, padding: '8px 16px 12px'}}>
        <label style={{flex: 1, minWidth: 0, font: '700 13px "Inter Tight", sans-serif', color: NAVY}}>Search
          <input data-pictures-search value={search} onChange={(e) => setSearch(e.target.value)} style={{display: 'block', width: '100%', height: 44, marginTop: 6, boxSizing: 'border-box', padding: '0 10px', border: `1px solid ${NAVY}`, borderRadius: 0, background: '#fff', color: INK, font: '400 16px "Gothic A1", sans-serif'}} />
        </label>
        <button type="button" data-pictures-close onClick={onClose} style={{height: 44, padding: '0 16px', background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', cursor: 'pointer'}}>Close</button>
      </div>
      <div style={{flex: '1 1 0', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', padding: '0 16px 16px'}}>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4}}>
          <button type="button" data-picture-upload aria-label="Upload" onClick={() => file.current?.click()} style={{...SQUARE, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${NAVY}`, background: '#fff'}}><Plus /></button>
          {shown.map((a) => (
            <button key={a._id} type="button" data-picture={a._id} aria-label={a.altText || a.originalFilename || 'Picture'} onClick={() => take(a._id)} style={SQUARE}>
              <img src={cdnSrc(a._id, projectId as string, dataset as string, 240) ?? undefined} alt="" loading="lazy" decoding="async" style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />
            </button>
          ))}
        </div>
      </div>
      <input ref={file} data-file type="file" accept="image/*" style={{display: 'none'}} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f) }} />
    </div>
  )
}
