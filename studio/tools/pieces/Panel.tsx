/*
  PIECES: the panel beside the wall (all of the wall on a phone). A piece: its picture and what is known about it, each
  saved when left, as Page settings does. A picture that needs alt text: the picture, the words, and where it is used.
*/
import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode} from 'react'
import {ASSET_TYPES, WORK_CATEGORIES} from '../../lib/categories'
import {isSketch, isVideo, matchPieces, pictureOf, type Piece} from '../../lib/pieces'
import {Group, RButton} from '../button'
import {Icon} from '../icons'
import {cdnSrc} from '../pages/PageCanvas'
import type {Problem} from '../pages/newPage'
import {FIELD, FIELD_LABEL, useTitleAddress} from '../pages/PageSettings'
import {useKeyboard} from '../pages/PhoneChrome'
import type {Change} from '../pages/usePageDoc'
import {ALERT, COLOR, FONT, INK, NAVY} from '../look'

const PICTURE: CSSProperties = {display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 240, padding: 0, border: 0, borderRadius: 0, background: COLOR.gray, color: NAVY, overflow: 'hidden', flex: 'none'}
const IMG: CSSProperties = {display: 'block', width: '100%', height: '100%', objectFit: 'contain'}

function Frame({phone, children, data}: {phone: boolean; children: ReactNode; data: {[k: `data-${string}`]: string}}) {
  const panel = useRef<HTMLDivElement>(null)
  const covered = useKeyboard(panel) // a keyboard covers the end of the form: it can be scrolled up over it
  return (
    <div ref={panel} data-panel {...data} style={{position: 'absolute', top: 0, right: 0, bottom: 0, width: phone ? '100%' : 360, zIndex: 80, background: COLOR.white, borderLeft: phone ? 0 : `1px solid ${NAVY}`, boxSizing: 'border-box', padding: `16px 16px ${16 + (phone ? covered : 0)}px`, overflowY: 'auto', overscrollBehavior: 'contain'}}>
      {children}
    </div>
  )
}

/* a box left, or the panel left with the cursor still in it: what is in it is kept */
function useKept(commit: () => void) {
  const now = useRef(commit)
  now.current = commit
  useLayoutEffect(() => () => now.current(), [])
}

/* Alt text is the picture's own (the asset's), so one description serves every place it is used. Enter saves. */
function AltBox({value, onSave, onEnter}: {value: string; onSave: (text: string) => void; onEnter?: () => void}) {
  const [text, setText] = useState(value)
  useEffect(() => { setText(value) }, [value])
  const commit = () => { if (text.trim() !== value) onSave(text.trim()) }
  useKept(commit)
  return <>
    <label style={FIELD_LABEL} htmlFor="pc-alt">Alt text</label>
    <textarea id="pc-alt" data-field="alt" style={{...FIELD, height: 96, padding: '8px 10px', lineHeight: '24px', resize: 'none'}} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; e.preventDefault(); e.currentTarget.blur(); onEnter?.() }} />
  </>
}

function Choices({label, field, value, options, onPick}: {label: string; field: string; value: string | undefined; options: [string, string][]; onPick: (v: string) => void}) {
  return <>
    <div style={FIELD_LABEL} id={`pc-${field}`}>{label}</div>
    <div role="group" aria-labelledby={`pc-${field}`} data-field={field} style={{display: 'flex', flexWrap: 'wrap', marginLeft: -12 /* the first word under its name */}}>
      <Group>{options.map(([v, words]) => <RButton key={v} data-choice={v} aria-pressed={value === v} style={{minHeight: 44}} onClick={() => onPick(v)}>{words}</RButton>)}</Group>
    </div>
  </>
}

export function PiecePanel({doc, published, projects, others, parentName, picture, alt, bad, phone, onWrite, onAlt, onPicture, onParent, onClose, onEdit, onCopy, onTakeOff, onDelete}: {
  doc: any; published: boolean
  projects: {id: string; title: string}[]
  /** the pieces this one can hang off (never itself, a sketch, or what hangs off it) */ others: (Piece & {ref: string | null})[]
  parentName: string
  picture: (ref: string, w: number) => string | null
  alt: string
  bad: Problem; phone: boolean
  onWrite: (change: Change) => void
  onAlt: (assetId: string, text: string) => void
  onPicture: () => void
  onParent: (id: string | null) => void
  onClose: () => void; onEdit: () => void; onCopy: () => void; onTakeOff?: () => void; onDelete: () => void
}) {
  const sketch = isSketch(doc)
  const box = phone ? {...FIELD, height: 44} : FIELD // a finger's height
  const {title, setTitle, slugNow, follows, shownAddr, typeAddr, commitTitle, commitAddr} = useTitleAddress(doc, published, onWrite, !sketch)
  const [year, setYear] = useState<string>(String(doc.year ?? ''))
  const [medium, setMedium] = useState<string>(doc.medium ?? '')
  const [wrongYear, setWrongYear] = useState(false)
  useEffect(() => { setYear(String(doc.year ?? '')); setWrongYear(false) }, [doc.year])
  useEffect(() => { setMedium(doc.medium ?? '') }, [doc.medium])
  const commitYear = () => {
    const typed = year.trim(), n = Number(typed)
    if (typed === String(doc.year ?? '')) return
    const wrong = !!typed && !(Number.isInteger(n) && n >= 1990 && n <= 2100)
    setWrongYear(wrong)
    if (!wrong) onWrite({year: typed ? n : undefined})
  }
  const commitMedium = () => { if (medium !== (doc.medium ?? '')) onWrite({medium: medium || undefined}) }
  useKept(() => { commitTitle(); if (!sketch) commitAddr(); commitYear(); commitMedium() })
  const enter = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur() } }

  const boxes = {title: useRef<HTMLInputElement>(null), address: useRef<HTMLInputElement>(null)}
  useEffect(() => { if (bad) boxes[bad].current?.focus() }, [bad])
  const red = (on: boolean) => (on ? {...box, border: `2px solid ${ALERT}`} : box)

  const parent: string | undefined = doc.parentBrand?._ref
  const isProject = !parent || projects.some((p) => p.id === parent)
  const [choosing, setChoosing] = useState(false) // the list of pieces to hang off
  const [search, setSearch] = useState('')
  useEffect(() => { setChoosing(false); setSearch('') }, [parent])
  const found = choosing ? matchPieces(others, {query: search}).slice(0, 30) as typeof others : []
  const shot = pictureOf(doc).ref
  const src = shot ? picture(shot, 720) : null

  return (
    <Frame phone={phone} data={{'data-piece-panel': doc._id.replace(/^drafts\./, '')}}>
      <button type="button" data-rfocus data-piece-picture aria-label="Change the picture" title="Change the picture" onClick={onPicture} style={{...PICTURE, cursor: 'pointer'}}>
        {src ? <img src={src} alt="" style={IMG} /> : <Icon name={isVideo(doc) ? 'film' : 'picture'} />}
      </button>
      <label style={FIELD_LABEL} htmlFor="pc-title">Title</label>
      <input id="pc-title" ref={boxes.title} data-field="title" aria-invalid={bad === 'title' || undefined} style={red(bad === 'title')} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={commitTitle} onKeyDown={enter} />
      {shot && <AltBox key={shot} value={alt} onSave={(text) => onAlt(shot, text)} />}

      <label style={FIELD_LABEL} htmlFor="pc-project">Project</label>
      <select id="pc-project" data-field="project" style={box} value={choosing || !isProject ? 'piece' : parent ?? ''} onChange={(e) => {
        const v = e.target.value
        if (v === 'piece') { setChoosing(true); return }
        setChoosing(false)
        onParent(v || null)
      }}>
        <option value=""></option>
        {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        <option value="piece">Another piece</option>
      </select>
      {!isProject && !choosing && <RButton edge data-parent-change onClick={() => setChoosing(true)} style={{maxWidth: '100%', marginTop: 4}}><span style={{overflow: 'hidden', whiteSpace: 'normal', textAlign: 'left'}}>{parentName}</span></RButton>}
      {choosing && (
        <div data-parent-list>
          <label style={FIELD_LABEL} htmlFor="pc-find">Search</label>
          <input id="pc-find" data-field="parent-search" autoFocus style={box} value={search} onChange={(e) => setSearch(e.target.value)} />
          <div style={{maxHeight: 264, overflowY: 'auto', borderBottom: `1px solid ${INK}`}}>
            {found.map((o) => (
              <button key={o._id} type="button" data-rfocus data-parent={o._id} onClick={() => { setChoosing(false); onParent(o._id) }} style={{display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 48, padding: '2px 0', border: 0, borderRadius: 0, background: COLOR.white, color: INK, textAlign: 'left', cursor: 'pointer', fontFamily: FONT.body, fontSize: 15}}>
                <span style={{width: 44, height: 44, flex: 'none', background: COLOR.gray}}>{o.ref && <img src={picture(o.ref, 88) ?? undefined} alt="" loading="lazy" style={IMG} />}</span>
                <span>{o.title || 'Untitled'}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <label style={FIELD_LABEL} htmlFor="pc-category">Category</label>
      <select id="pc-category" data-field="category" style={box} value={doc.category ?? ''} onChange={(e) => onWrite({category: e.target.value || undefined})}>
        <option value=""></option>
        {[...new Set([...WORK_CATEGORIES, 'Sketch', ...(doc.category ? [doc.category] : [])])].map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <label style={FIELD_LABEL} htmlFor="pc-what">What it is</label>
      <select id="pc-what" data-field="assetType" style={box} value={doc.assetType ?? ''} onChange={(e) => onWrite({assetType: e.target.value || undefined})}>
        <option value=""></option>
        {[...new Set([...ASSET_TYPES, ...(doc.assetType ? [doc.assetType] : [])])].map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <div style={{display: 'flex', gap: 8}}>
        <div style={{width: 96, flex: 'none'}}>
          <label style={FIELD_LABEL} htmlFor="pc-year">Year</label>
          <input id="pc-year" data-field="year" inputMode="numeric" aria-invalid={wrongYear || undefined} style={red(wrongYear)} value={year} onChange={(e) => { setYear(e.target.value); setWrongYear(false) }} onBlur={commitYear} onKeyDown={enter} />
        </div>
        <div style={{flex: 1, minWidth: 0}}>
          <label style={FIELD_LABEL} htmlFor="pc-medium">Medium</label>
          <input id="pc-medium" data-field="medium" style={box} value={medium} onChange={(e) => setMedium(e.target.value)} onBlur={commitMedium} onKeyDown={enter} />
        </div>
      </div>
      <Choices label="Size" field="tileSize" value={doc.tileSize ?? 'auto'} options={[['auto', 'Auto'], ['small', 'Small'], ['large', 'Large']]} onPick={(v) => onWrite({tileSize: v})} />
      {/* the chosen one pressed again lets the site decide */}
      <Choices label="How it sits" field="tileTreatment" value={doc.tileTreatment} options={[['mark', 'With room around it'], ['bleed', 'Edge to edge']]} onPick={(v) => onWrite({tileTreatment: doc.tileTreatment === v ? undefined : v})} />
      {doc.category === 'Merch & Apparel' && <Choices label="Merch view" field="merchPlacement" value={doc.merchPlacement} options={[['lead', 'Front'], ['later', 'Back']]} onPick={(v) => onWrite({merchPlacement: doc.merchPlacement === v ? undefined : v})} />}
      {!sketch && <>
        <label style={FIELD_LABEL} htmlFor="pc-addr">Address</label>
        <input id="pc-addr" ref={boxes.address} data-field="address" aria-invalid={bad === 'address' || undefined} autoCapitalize="none" autoCorrect="off" spellCheck={false} style={red(bad === 'address')} value={shownAddr} onChange={(e) => typeAddr(e.target.value)} onFocus={(e) => { if (follows) e.currentTarget.select() }} onBlur={commitAddr} onKeyDown={enter} />
        {bad === 'address' && slugNow && <div data-address-taken role="alert" style={{marginTop: 2, font: `700 14px/20px ${FONT.body}`, color: ALERT}}>Already used by another piece</div>}
      </>}

      <div style={{display: 'flex', gap: 8, marginTop: 16}}>
        <RButton edge data-panel-close onClick={onClose}>Close</RButton>
        <RButton data-panel-edit onClick={onEdit}>Edit</RButton>
      </div>
      <div data-whole-page style={{display: 'flex', gap: 8, marginTop: 8}}>
        <RButton edge data-page-copy onClick={onCopy}>Duplicate</RButton>
        {onTakeOff && <RButton data-page-off onClick={onTakeOff}>Unpublish</RButton>}
        <RButton takesAway data-page-delete onClick={onDelete}>Delete</RButton>
      </div>
    </Frame>
  )
}

export function AssetPanel({id, src, name, alt, used, phone, onAlt, onNext, onClose}: {id: string; src: string | null; name: string; alt: string; used: string[]; phone: boolean; onAlt: (assetId: string, text: string) => void; onNext: () => void; onClose: () => void}) {
  return (
    <Frame phone={phone} data={{'data-asset-panel': id}}>
      <div style={PICTURE}>{src ? <img src={src} alt={name} style={IMG} /> : <Icon name="picture" />}</div>
      <AltBox value={alt} onSave={(text) => onAlt(id, text)} onEnter={onNext} />
      <div data-used style={{marginTop: 16, font: `400 15px/22px ${FONT.body}`, color: INK, overflowWrap: 'break-word'}}>
        {used.map((u, i) => <div key={i}>{u}</div>)}
      </div>
      <div style={{display: 'flex', marginTop: 16}}><RButton edge data-panel-close onClick={onClose}>Close</RButton></div>
    </Frame>
  )
}
