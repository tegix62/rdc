/*
  PAGES: Page settings. Slides over the right 360px of the page area: Title, Address, Description, for a case study
  or a post its category, which the Portfolio, Home and the blog list it by; a post's header image; a case study's client,
  colour and password.
  Plain boxes (no Sanity UI fields), sized as R4-01 draws them. Each field writes to the draft when you leave it,
  one patch (Title and the Address that follows it go in the same patch). Address is the slug, filled from the title
  until Chris edits it or the page is published (a published address moves only when he types a new one), shown as the page's path. An untitled page opens with the cursor in Title. `bad` is the box
  that stopped Publish: outlined in red.
*/
import {Group, RButton} from '../button'
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {KeyboardEvent} from 'react'
import {useClient} from 'sanity'
import {POST_CATEGORIES, WORK_CATEGORIES} from '../../lib/categories'
import {pathFor} from '../../components/PagePreview'
import type {Problem} from './newPage'
import type {Change} from './usePageDoc'
import {cdnSrc, Pictures} from './Pictures'
import {newPicture} from '../../../src/lib/builder/edit'
import {Plus} from './Plus'
import {PostSettings} from './PostSettings'
import {useKeyboard} from './PhoneChrome'
import {ALERT, COLOR, INK, LABEL as NAME, NAVY} from '../look'

export const slugify = (s: string): string => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

export const FIELD = {display: 'block', width: '100%', height: 40, boxSizing: 'border-box', padding: '0 10px', border: `1px solid ${INK}`, background: '#fff', color: INK, fontFamily: '"Gothic A1", sans-serif', fontSize: 16, borderRadius: 0} as const
export const FIELD_LABEL = {...NAME, display: 'block', margin: '16px 0 4px'} as const
/* a colour as typed, the way the site can read it: #rgb or #rrggbb, the # added; '' for none, null for what is no colour */
const hexOf = (s: string): string | null => { const v = s.trim(); return !v ? '' : /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? `#${v.replace('#', '')}` : null }
/* the computer's colour box takes six digits only */
const sixOf = (s: string) => { const v = hexOf(s); return !v ? '#ffffff' : (v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v).toLowerCase() }
const SWATCH_CSS = '[data-field="color-pick"]::-webkit-color-swatch-wrapper{padding:0}[data-field="color-pick"]::-webkit-color-swatch{border:0;border-radius:0}[data-field="color-pick"]::-moz-color-swatch{border:0;border-radius:0}'

/* one of a few words, for a page and a piece alike */
export function Choices({label, field, value, options, onPick}: {label: string; field: string; value: string | undefined; options: readonly (readonly [string, string])[]; onPick: (v: string) => void}) {
  return <>
    <div style={FIELD_LABEL} id={`ps-${field}`}>{label}</div>
    <div role="group" aria-labelledby={`ps-${field}`} data-field={field} style={{display: 'flex', flexWrap: 'wrap', marginLeft: -12 /* the first word under its name */}}>
      <Group>{options.map(([v, words]) => <RButton key={v} data-choice={v} aria-pressed={value === v} style={{minHeight: 44}} onClick={() => onPick(v)}>{words}</RButton>)}</Group>
    </div>
  </>
}
/** How a picture sits in the portfolio (`tileTreatment`). */
export const SITS = [['mark', 'With room around it'], ['bleed', 'Edge to edge']] as const

/*
  Title and Address, for a page and a piece alike: the address follows the title until it is edited, or the document is on
  the site with one. `addressed` false: the thing has no address (a sketch), and none is written.
*/
export function useTitleAddress(doc: any, published: boolean, write: (change: Change) => unknown, addressed = true) {
  const slugNow: string = doc?.slug?.current ?? ''
  const [title, setTitle] = useState<string>(doc?.title ?? '')
  const [addr, setAddr] = useState<string>(slugNow)
  /* follows the title until Chris edits the address (an address that already differs from its title is his) */
  const [asIs, setFollows] = useState<boolean>(!slugNow || slugNow === slugify(doc?.title ?? ''))
  const follows = asIs && !(published && slugNow)
  useEffect(() => { setTitle(doc?.title ?? '') }, [doc?.title])
  useEffect(() => { setAddr(slugNow) }, [slugNow])
  const shownAddr = follows ? slugify(title) : addr
  const commitTitle = () => {
    if (title === (doc?.title ?? '')) return
    const fields: Record<string, any> = {title}
    if (follows && addressed) fields.slug = {_type: 'slug', current: slugify(title)}
    write(fields)
  }
  const commitAddr = () => {
    const next = slugify(addr)
    if (next === slugNow || !addressed) return
    write({slug: {_type: 'slug', current: next}})
  }
  const typeAddr = (v: string) => { setFollows(false); setAddr(v) }
  return {title, setTitle, slugNow, follows, shownAddr, typeAddr, commitTitle, commitAddr}
}

export function PageSettings({doc, published = false, open, write, onClose, onEditForm, onCopy, onTakeOff, onDelete, phone = false, bad = null}: {doc: any; /** it is on the site, so its address is one people have */ published?: boolean; open: boolean; write: (change: Change) => unknown; onClose: () => void; onEditForm?: () => void; onCopy?: () => void; onTakeOff?: () => void; onDelete?: () => void; phone?: boolean; bad?: Problem}) {
  /* a post's is called something else: the site reads each by its own name (src/lib/meta.ts) */
  const DESC = doc?._type === 'blogPost' ? 'metaDescription' : 'seoDescription'
  const {title, setTitle, slugNow, follows, shownAddr, typeAddr, commitTitle, commitAddr} = useTitleAddress(doc, published, write)
  const [desc, setDesc] = useState<string>(doc?.[DESC] ?? '')
  const listed = doc?._type === 'caseStudy' || doc?._type === 'blogPost'
  const {projectId, dataset} = useClient({apiVersion: '2024-01-01'}).config()
  /* a post's header image; a case study's picture in the portfolio, which is its main picture until another is chosen */
  const PICTURE = doc?._type === 'blogPost' ? 'mainImage' : 'thumbnail'
  const [choosing, setChoosing] = useState(false)
  const pictureRef = doc?.[PICTURE]?.asset?._ref ?? doc?.mainImage?.asset?._ref
  const picture = cdnSrc(pictureRef, projectId as string, dataset as string, 720)
  const setPicture = (id: string) => write((d) => ({[PICTURE]: newPicture(id, d[PICTURE])}))
  useEffect(() => { setDesc(doc?.[DESC] ?? '') }, [doc?.[DESC]])

  const boxes = {title: useRef<HTMLInputElement>(null), address: useRef<HTMLInputElement>(null)}
  useEffect(() => {
    const at = bad ?? (doc?.title ? null : 'title')
    if (open && at) boxes[at].current?.focus({preventScroll: true})
  }, [open, bad])
  const field = (name: Problem) => (bad === name ? {...FIELD, border: `2px solid ${ALERT}`} : FIELD)

  const path = pathFor({...doc, slug: {current: slugify(shownAddr)}})
  const commitDesc = () => { if (desc !== (doc?.[DESC] ?? '')) write({[DESC]: desc}) }
  const study = doc?._type === 'caseStudy'
  const pictureName = study ? 'In the portfolio' : 'Header image'
  const [client, setClient] = useState<string>(doc?.client ?? '')
  const [color, setColor] = useState<string>(doc?.accentColor ?? '')
  const [password, setPassword] = useState<string>(doc?.accessPassword ?? '')
  const [wrongColor, setWrongColor] = useState(false)
  useEffect(() => { setClient(doc?.client ?? '') }, [doc?.client])
  useEffect(() => { setColor(doc?.accentColor ?? ''); setWrongColor(false) }, [doc?.accentColor])
  useEffect(() => { setPassword(doc?.accessPassword ?? '') }, [doc?.accessPassword])
  /* an emptied box takes its field away */
  const commitText = (field: string, value: string) => { if (value !== (doc?.[field] ?? '')) write({[field]: value || undefined}) }
  const commitColor = (typed: string = color) => {
    if (typed === (doc?.accentColor ?? '')) return
    const hex = hexOf(typed)
    setWrongColor(hex === null)
    if (hex === null) return
    setColor(hex)
    commitText('accentColor', hex)
  }
  /* the picker says `change` once, when it closes; React's onChange is every move of it */
  const picker = useRef<HTMLInputElement>(null)
  const picked = useRef(commitColor)
  picked.current = commitColor
  useEffect(() => {
    const el = picker.current
    if (!el) return
    const done = () => picked.current(el.value)
    el.addEventListener('change', done)
    return () => el.removeEventListener('change', done)
  }, [])

  /* the page left with the cursor still in a box: what is in it is kept */
  const commit = useRef(() => {})
  commit.current = () => { commitTitle(); commitAddr(); commitDesc(); if (study) { commitText('client', client); commitColor(); commitText('accessPassword', password) } }
  useLayoutEffect(() => () => commit.current(), [])

  /* Enter in a one-line box: done here, on to the page */
  const enter = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; e.preventDefault(); e.currentTarget.blur(); onClose() }
  /* a keyboard covers the end of the form: it can be scrolled up over it */
  const panel = useRef<HTMLDivElement>(null)
  const covered = useKeyboard(panel)

  return (
    <>
    <div ref={panel} data-page-settings data-phone-settings={phone || undefined} aria-hidden={!open} style={{position: 'absolute', top: 0, right: 0, bottom: 0, width: phone ? '100%' : 360, zIndex: 80, background: '#fff', borderLeft: phone ? 0 : `1px solid ${NAVY}`, boxSizing: 'border-box', padding: `8px 16px ${16 + (phone ? covered : 0)}px`, transform: `translateX(${open ? 0 : phone ? '101%' : '361px'})`, transition: 'transform 180ms ease', overflowY: 'auto', visibility: open ? 'visible' : 'hidden'}}>
      <label style={FIELD_LABEL} htmlFor="ps-title">Title</label>
      <input id="ps-title" ref={boxes.title} data-field="title" aria-invalid={bad === 'title' || undefined} style={field('title')} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={commitTitle} onKeyDown={enter} />
      <label style={FIELD_LABEL} htmlFor="ps-addr">Address</label>
      <input id="ps-addr" ref={boxes.address} data-field="address" aria-invalid={bad === 'address' || undefined} style={field('address')} value={shownAddr} onChange={(e) => typeAddr(e.target.value)} onFocus={(e) => { if (follows) e.currentTarget.select() }} onBlur={commitAddr} onKeyDown={enter} />
      <div data-path style={{marginTop: 6, font: '400 14px/20px "Gothic A1", sans-serif', color: INK, minHeight: 20}}>{slugify(shownAddr) && path?.path /* a grid item has no page: the grid it is in */}</div>
      {bad === 'address' && slugNow && slugify(shownAddr) === slugNow && <div data-address-taken role="alert" style={{marginTop: 2, font: '700 14px/20px "Gothic A1", sans-serif', color: ALERT}}>Already used by another page</div>}
      <label style={FIELD_LABEL} htmlFor="ps-desc">Description</label>
      <textarea id="ps-desc" data-field="description" style={{...FIELD, height: 160, padding: '8px 10px', lineHeight: '24px', resize: 'none'}} value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={commitDesc} />
      {listed && <>
        <div style={FIELD_LABEL}>{pictureName}</div>
        <button type="button" data-listed-picture={PICTURE} aria-label={pictureName} onClick={() => setChoosing(true)} style={{display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 160, padding: 0, boxSizing: 'border-box', background: study && picture ? COLOR.gray : '#fff', border: picture ? 0 : '2px dashed #8fa5e6', borderRadius: 0, cursor: 'pointer', overflow: 'hidden'}}>
          {picture ? <img src={picture} alt="" style={{display: 'block', width: '100%', height: '100%', objectFit: study ? 'contain' : 'cover'}} /> : <Plus />}
        </button>
        {study && <Choices label="How it sits" field="tileTreatment" value={doc.tileTreatment} options={SITS} onPick={(v) => write({tileTreatment: doc.tileTreatment === v ? undefined : v})} />}
        <label style={FIELD_LABEL} htmlFor="ps-cat">Category</label>
        <select id="ps-cat" data-field="category" style={FIELD} value={doc.category ?? ''} onChange={(e) => write({category: e.target.value || undefined})}>
          <option value=""></option>
          {[...new Set([...(doc._type === 'blogPost' ? POST_CATEGORIES : WORK_CATEGORIES), ...(doc.category ? [doc.category] : [])])].map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </>}
      {doc?._type === 'blogPost' && <PostSettings doc={doc} write={write} enter={enter} phone={phone} />}
      {study && <>
        <label style={FIELD_LABEL} htmlFor="ps-client">Client</label>
        <input id="ps-client" data-field="client" style={FIELD} value={client} onChange={(e) => setClient(e.target.value)} onBlur={() => commitText('client', client)} onKeyDown={enter} />
        <label style={FIELD_LABEL} htmlFor="ps-color">Color</label>
        <div style={{display: 'flex', gap: 8}}>
          <style>{SWATCH_CSS}</style>
          <input ref={picker} type="color" data-field="color-pick" aria-label="Choose a color" value={sixOf(color)} onChange={(e) => { setColor(e.target.value); setWrongColor(false) }} style={{flex: 'none', width: 40, height: 40, boxSizing: 'border-box', padding: 0, border: `1px solid ${INK}`, borderRadius: 0, background: '#fff', appearance: 'none', cursor: 'pointer'}} />
          <input id="ps-color" data-field="color" aria-invalid={wrongColor || undefined} autoCapitalize="none" autoCorrect="off" spellCheck={false} style={wrongColor ? {...FIELD, border: `2px solid ${ALERT}`} : FIELD} value={color} onChange={(e) => { setColor(e.target.value); setWrongColor(false) }} onBlur={() => commitColor()} onKeyDown={enter} />
        </div>
        <label style={FIELD_LABEL} htmlFor="ps-password">Password</label>
        <input id="ps-password" data-field="password" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" style={FIELD} value={password} onChange={(e) => setPassword(e.target.value)} onBlur={() => commitText('accessPassword', password)} onKeyDown={enter} />
      </>}
      <div style={{display: 'flex', gap: 8, marginTop: 16}}>
        <RButton edge data-settings-close onClick={onClose}>Close</RButton>
        {onEditForm && <RButton data-settings-edit onClick={onEditForm}>Edit</RButton>}
      </div>
      {(onCopy || onTakeOff || onDelete) && <div data-whole-page style={{display: 'flex', gap: 8, marginTop: 8}}>
        {onCopy && <RButton edge data-page-copy onClick={onCopy}>Duplicate</RButton>}
        {onTakeOff && <RButton data-page-off onClick={onTakeOff}>Unpublish</RButton>}
        {onDelete && <RButton takesAway data-page-delete onClick={onDelete}>Delete</RButton>}
      </div>}
    </div>
    {choosing && <Pictures now={pictureRef} phone={phone} onClose={() => setChoosing(false)} onPick={setPicture} />}
    </>
  )
}
