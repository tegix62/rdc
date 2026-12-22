/*
  PAGES: Page settings. Slides over the right 360px of the page area: Title, Address, Description, Close.
  Plain boxes (no Sanity UI fields), sized as R4-01 draws them. Each field writes to the draft when you leave it,
  one patch (Title and the Address that follows it go in the same patch). Address is the slug, filled from the title
  until Chris edits it, and shown as the page's path. An untitled page opens with the cursor in Title. `bad` is the box
  that stopped Publish: outlined in red.
*/
import {useEffect, useRef, useState} from 'react'
import {pathFor} from '../../components/PagePreview'
import type {Problem} from './newPage'

const NAVY = '#002885'
const INK = '#1a1a1a'
export const slugify = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const FIELD = {display: 'block', width: '100%', height: 40, boxSizing: 'border-box', padding: '0 10px', border: `1px solid ${NAVY}`, background: '#fff', color: INK, fontFamily: '"Gothic A1", sans-serif', fontSize: 16, borderRadius: 0} as const
const LABEL = {display: 'block', margin: '16px 0 6px', font: '700 13px "Inter Tight", sans-serif', color: NAVY} as const

export function PageSettings({doc, open, write, onClose, onEditForm, phone = false, bad = null}: {doc: any; open: boolean; write: (fields: Record<string, any>) => unknown; onClose: () => void; onEditForm?: () => void; phone?: boolean; bad?: Problem}) {
  const slugNow: string = doc?.slug?.current ?? ''
  const [title, setTitle] = useState<string>(doc?.title ?? '')
  const [addr, setAddr] = useState<string>(slugNow)
  const [desc, setDesc] = useState<string>(doc?.seoDescription ?? '')
  /* follows the title until Chris edits the address (an address that already differs from its title is his) */
  const [follows, setFollows] = useState<boolean>(!slugNow || slugNow === slugify(doc?.title ?? ''))
  useEffect(() => { setTitle(doc?.title ?? '') }, [doc?.title])
  useEffect(() => { setAddr(slugNow) }, [slugNow])
  useEffect(() => { setDesc(doc?.seoDescription ?? '') }, [doc?.seoDescription])

  const boxes = {title: useRef<HTMLInputElement>(null), address: useRef<HTMLInputElement>(null)}
  useEffect(() => {
    const at = bad ?? (doc?.title ? null : 'title')
    if (open && at) boxes[at].current?.focus({preventScroll: true})
  }, [open, bad])
  const field = (name: Problem) => (bad === name ? {...FIELD, border: '2px solid #d0021b'} : FIELD)

  const shownAddr = follows ? slugify(title) : addr
  const prefix = (pathFor({...doc, slug: {current: 'x'}})?.path ?? '/x').replace(/x$/, '')
  const commitTitle = () => {
    if (title === (doc?.title ?? '')) return
    const fields: Record<string, any> = {title}
    if (follows) fields.slug = {_type: 'slug', current: slugify(title)}
    write(fields)
  }
  const commitAddr = () => {
    const next = slugify(addr)
    if (next === slugNow) return
    write({slug: {_type: 'slug', current: next}})
  }
  const commitDesc = () => { if (desc !== (doc?.seoDescription ?? '')) write({seoDescription: desc}) }

  return (
    <div data-page-settings data-phone-settings={phone || undefined} aria-hidden={!open} style={{position: 'absolute', top: 0, right: 0, bottom: 0, width: phone ? '100%' : 360, zIndex: 80, background: '#fff', borderLeft: phone ? 0 : `1px solid ${NAVY}`, boxSizing: 'border-box', padding: '8px 16px 16px', transform: `translateX(${open ? 0 : phone ? '101%' : '361px'})`, transition: 'transform 180ms ease', overflowY: 'auto', visibility: open ? 'visible' : 'hidden'}}>
      <label style={LABEL} htmlFor="ps-title">Title</label>
      <input id="ps-title" ref={boxes.title} data-field="title" aria-invalid={bad === 'title' || undefined} style={field('title')} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={commitTitle} />
      <label style={LABEL} htmlFor="ps-addr">Address</label>
      <input id="ps-addr" ref={boxes.address} data-field="address" aria-invalid={bad === 'address' || undefined} style={field('address')} value={shownAddr} onChange={(e) => { setFollows(false); setAddr(e.target.value) }} onBlur={commitAddr} />
      <div data-path style={{marginTop: 6, font: '400 14px/20px "Gothic A1", sans-serif', color: INK}}>{prefix}{slugify(shownAddr)}</div>
      <label style={LABEL} htmlFor="ps-desc">Description</label>
      <textarea id="ps-desc" data-field="description" style={{...FIELD, height: 160, padding: '8px 10px', lineHeight: '24px', resize: 'none'}} value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={commitDesc} />
      {onEditForm && <button type="button" data-settings-edit onClick={onEditForm} style={{display: 'block', marginTop: 16, height: 40, padding: '0 16px', background: '#fff', color: INK, border: `1px solid ${NAVY}`, borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', cursor: 'pointer'}}>Edit</button>}
      <button type="button" data-settings-close onClick={onClose} style={{marginTop: 16, height: phone ? 44 : 40, padding: '0 16px', background: NAVY, color: '#fff', border: `2px solid ${NAVY}`, borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', cursor: 'pointer'}}>Close</button>
    </div>
  )
}
