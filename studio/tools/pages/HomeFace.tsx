/*
  PAGES: Home's own pieces (src/lib/homeBlocks.ts), drawn as the site draws them (components/home/*, 15-homepage.css).
  Their words are typed in place, a line at a time; a picture is changed from the bar; the row and the field of work are
  chosen by pictures of the projects (ProjectPicks), numbered in the order they come.

  The field is a picture of itself: the same work in the same order, in plain squares. How the site fits the pieces
  together is worked out when the site is built.
*/
import {useEffect, useRef, useState} from 'react'
import type {CSSProperties, ReactNode} from 'react'
import {useClient} from 'sanity'
import {HOME_HEADLINE, HOME_ROW_MAX} from '../../../src/lib/homeBlocks'
import {caretToTap} from './caret'
import {composeParagraph} from '../../../src/lib/compose/paragraph'
import {hyphenateSync} from 'hyphen/en-us'
import {INK, NAVY} from '../look'

const HEAD = '"Inter Tight Variable", "Inter Tight", sans-serif'
const BODY = '"Gothic A1", sans-serif'
const PER = 7 // HomeField.astro: how many of a project's pieces show beside its own picture

interface Piece {_id: string; title?: string; own: boolean; project: string | null; ref: string}
/* a piece's picture and the project it belongs to, never a sketch: published ones only, since only those can be on Home */
export const WORK_QUERY = `*[_type == "caseStudy" && pageType in ["Case Study", "Grid Item"] && !(category == "Sketch") && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(pageType asc, title asc){
  _id, title, "own": pageType == "Case Study",
  "project": select(pageType == "Case Study" => _id, parentBrand->pageType == "Case Study" => parentBrand._ref, parentBrand->parentBrand._ref),
  "ref": select(pageType == "Case Study" => coalesce(mainImage.asset._ref, thumbnail.asset._ref), coalesce(thumbnail.asset._ref, mainImage.asset._ref))}`

function useWork(): Piece[] {
  const client = useClient({apiVersion: '2024-01-01'})
  const [work, setWork] = useState<Piece[]>([])
  useEffect(() => {
    let live = true
    let again: ReturnType<typeof setTimeout> | undefined
    const get = () => { Promise.resolve(client.fetch(WORK_QUERY)).then((rows: any) => { if (live && Array.isArray(rows)) setWork(rows.filter((r) => r?.ref)) }).catch(() => { if (live) again = setTimeout(get, 3000) }) }
    get()
    return () => { live = false; clearTimeout(again) }
  }, [client])
  return work
}
const idsOf = (item: any): string[] => (Array.isArray(item?.projects) ? item.projects : []).map((p: any) => p?._ref).filter(Boolean)

/** One line of words, typed where it stands. Enter or a click elsewhere ends it; Escape puts it back. */
function Line({name, value, say, on, style, onDone, compose}: {/** set as the site sets it on a phone */ compose?: boolean; name: string; value: string; say: string; on: boolean; style: CSSProperties; onDone: (text: string | null) => void}) {
  const el = useRef<HTMLDivElement>(null)
  /* an empty line keeps the height of what it says until something is typed: shrunk under the finger, the end of the same tap fell on the page and ended the typing */
  const tall = useRef(0)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const e = el.current
    if (!on || !e) return
    e.textContent = value
    e.focus()
    caretToTap(e)
    const text = () => (e.textContent ?? '').replace(/\s+/g, ' ').trim()
    let over = false
    const end = (keep: boolean) => { if (over) return; over = true; done.current(keep && text() !== value ? text() : null) }
    const blur = () => end(true)
    const key = (k: KeyboardEvent) => { if (k.key === 'Enter') { k.preventDefault(); end(true) } if (k.key === 'Escape') end(false) }
    const paste = (p: ClipboardEvent) => { p.preventDefault(); document.execCommand('insertText', false, (p.clipboardData?.getData('text/plain') ?? '').replace(/\s+/g, ' ')) }
    e.addEventListener('blur', blur); e.addEventListener('keydown', key); e.addEventListener('paste', paste)
    return () => { e.removeEventListener('blur', blur); e.removeEventListener('keydown', key); e.removeEventListener('paste', paste); end(true) } // the page left while typing keeps the words
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on])
  const off = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const e = off.current
    if (on || !compose || !e || !value) return
    let live = true
    const set = () => { if (live) composeParagraph(e, hyphenateSync, true) }
    set()
    void document.fonts?.ready.then(set)
    return () => { live = false }
  })
  if (on) return <div key="on" ref={el} data-line={name} data-line-on="" contentEditable suppressContentEditableWarning aria-label={say} onPointerDown={(e) => e.stopPropagation()} style={{...style, minHeight: value ? '1em' : tall.current || '1em', outline: 'none', cursor: 'text', userSelect: 'text', WebkitUserSelect: 'text', background: '#dfe7fa'}} />
  /* its own element for each text and width: the composer changes what is in it, which React must not then reuse */
  return <div key={compose ? `off ${value} ${style.maxWidth}` : 'off'} ref={(e) => { off.current = e; if (e) tall.current = e.offsetHeight }} data-line={name} style={{...style, cursor: 'text', ...(value ? {} : {color: '#8fa5e6'})}}>{value || say}</div>
}

const button = (words: string, line = false): ReactNode => (
  <span style={{display: 'inline-block', boxSizing: 'border-box', whiteSpace: 'nowrap', padding: '10px 22px 7px', background: line ? '#fff' : NAVY, color: line ? NAVY : '#fff', border: `2px solid ${NAVY}`, borderBottom: `5px solid ${line ? NAVY : '#001c5e'}`, font: `700 16px/24px ${HEAD}`}}>{words}</span>
)

export function HomeFace({item, phone, width, src, typing, onWords, onTall}: {
  item: any; phone: boolean; width: number; src: (ref: unknown, w: number) => string | null
  /** The line being typed. */
  typing: string | null
  onWords: (name: string, text: string | null) => void
  /** How tall it is drawn: the page below stands under it. */
  onTall: (h: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const tall = useRef(onTall)
  tall.current = onTall
  const work = useWork()
  useEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => tall.current(el.offsetHeight)
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const line = (name: string, say: string, style: CSSProperties) => <Line key={`${name} ${width}`} compose={phone && name === 'text'} name={name} value={String(item[name] ?? '')} say={say} on={typing === name} style={style} onDone={(t) => onWords(name, t)} />
  const face = src(item.image?.asset?._ref, 640)
  const img = (from: string | null, style: CSSProperties) => (from ? <img src={from} alt="" draggable={false} style={{display: 'block', ...style}} /> : null)
  const picked = idsOf(item)
  let body: ReactNode = null
  if (item._type === 'homeTopSection') {
    const side = phone ? Math.max(104, Math.min(160, width - 16 - 8.1 * (28))) : Math.max(160, Math.min(240, (width + 96) * 0.17))
    const words = line('text', 'Words', {maxWidth: '46ch', marginTop: 16, font: `400 16px/24px ${BODY}`, color: INK})
    const go = <div style={{display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 24}}>{button("Let's Work")}{button('Portfolio', true)}</div>
    const title = line('heading', HOME_HEADLINE, {flex: phone ? '1 1 0' : undefined, minWidth: phone ? 0 : 240, maxWidth: '20ch', font: `700 28px/28px ${HEAD}`, letterSpacing: '-0.02em', color: NAVY})
    const portrait = img(face, {width: side, height: side, objectFit: 'cover', flex: 'none', alignSelf: 'center'})
    body = phone
      ? <div style={{padding: '24px 0 16px'}}><div style={{display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'space-between'}}>{title}{portrait}</div>{words}{go}</div>
      : <div style={{padding: '48px 0 24px', display: 'flex', gap: 32, justifyContent: 'space-between', alignItems: 'flex-start'}}><div>{title}{words}{go}</div>{portrait}</div>
  } else if (item._type === 'homeRowSection') {
    const shown = picked.map((id) => work.find((w) => w._id === id)).filter((w): w is Piece => !!w)
    body = shown.length ? (
      <div style={{display: 'grid', gap: 3, gridTemplateColumns: phone ? 'minmax(0, 1fr)' : `repeat(${shown.length}, minmax(0, 1fr))`, marginTop: 16}}>
        {shown.map((w) => <div key={w._id} data-home-tile={w._id} style={{position: 'relative', aspectRatio: '4 / 3', overflow: 'hidden', background: '#f4f4f4'}}>{img(src(w.ref, 800), {width: '100%', height: '100%', objectFit: 'cover'})}<span style={{position: 'absolute', left: 0, bottom: 0, padding: '8px 12px', background: '#fff', color: NAVY, font: `700 13px/16px ${HEAD}`, letterSpacing: '0.06em', textTransform: 'uppercase'}}>{w.title}</span></div>)}
      </div>
    ) : <div data-home-empty style={{height: 72, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, border: '2px dashed #8fa5e6', boxSizing: 'border-box', color: NAVY, font: `400 15px ${BODY}`}}>Case studies</div>
  } else if (item._type === 'homeWorkSection') {
    const projects = [...picked, ...work.filter((w) => w.own && !picked.includes(w._id)).map((w) => w._id)]
    const pieces = projects.flatMap((id) => { const all = work.filter((w) => w.project === id); return [...all.filter((w) => w.own), ...all.filter((w) => !w.own).slice(0, PER)] })
    const n = phone ? 3 : 7
    body = (
      <div style={{position: 'relative', height: phone ? 640 : 760, overflow: 'hidden'}}>
        <div style={{display: 'grid', gap: 3, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`}}>{pieces.map((w) => <div key={w._id} data-home-piece={w.project} style={{aspectRatio: '1', gridArea: w.own ? 'span 2 / span 2' : undefined, overflow: 'hidden', background: '#f4f4f4'}}>{img(src(w.ref, 400), {width: '100%', height: '100%', objectFit: 'cover'})}</div>)}</div>
        <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', justifyContent: 'center', padding: '20px 0', background: '#fff'}}>{button('See all the work')}</div>
      </div>
    )
  } else {
    const card = <div style={{position: 'relative', boxSizing: 'border-box', maxWidth: 480, padding: 24, background: '#fff', border: `2px solid ${NAVY}`, borderBottomWidth: 8, ...(phone ? {margin: '-72px 0 0 32px'} : {marginLeft: face ? -80 : 0})}}>{line('heading', 'Closing words', {maxWidth: '24ch', ...(phone ? {padding: '12px 0', margin: '-12px 0 12px'} : {marginBottom: 24}), font: `700 16px/19px ${HEAD}`, color: NAVY})}{button("Let's Work")}</div>
    body = <div style={{padding: phone ? '48px 0 64px' : '64px 0 72px', ...(phone ? {} : {display: 'flex', alignItems: 'flex-end'})}}>{img(face, {width: phone ? 272 : 340, maxWidth: '100%', height: 'auto'})}{card}</div>
  }
  return <div ref={box} data-home-face={item._type} style={{display: 'flow-root', background: '#fff'}}>{body}</div>
}

/** The projects as pictures: a press puts one on the end, a second press takes it off. The number is its place. */
export function ProjectPicks({item, src, onChange}: {item: any; src: (ref: unknown, w: number) => string | null; onChange: (next: any) => void}) {
  const work = useWork().filter((w) => w.own)
  /* one that is not on the site any more is not counted, and goes when another is pressed */
  const picked = idsOf(item).filter((id) => !work.length || work.some((w) => w._id === id))
  /* taller once the projects are there: brought up into view again */
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => { el.current?.closest('[data-block-fields]')?.scrollIntoView({block: 'nearest'}) }, [work.length])
  const full = item._type === 'homeRowSection' && picked.length >= HOME_ROW_MAX
  const press = (id: string) => {
    if (picked.includes(id)) onChange({...item, projects: item.projects.filter((p: any) => p?._ref !== id)})
    else if (!full) onChange({...item, projects: [...(item.projects ?? []).filter((p: any) => picked.includes(p?._ref)), {_type: 'reference', _key: `p${Date.now().toString(36)}${picked.length}`, _ref: id}]})
  }
  return (
    <div ref={el} data-project-picks style={{display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', alignItems: 'start', gap: 8, padding: 2, maxHeight: 336, overflowY: 'auto', overscrollBehavior: 'contain'}}>
      {work.map((w) => {
        const at = picked.indexOf(w._id)
        return (
          <button key={w._id} type="button" data-project={w._id} aria-pressed={at >= 0} aria-label={w.title} disabled={at < 0 && full} onClick={() => press(w._id)}
            style={{position: 'relative', minWidth: 0, padding: 0, border: 0, borderRadius: 0, background: '#fff', textAlign: 'left', cursor: at < 0 && full ? 'default' : 'pointer', boxShadow: at >= 0 ? `0 0 0 2px ${NAVY}` : undefined}}>
            <span style={{display: 'block', aspectRatio: '4 / 3', background: '#f4f4f4', overflow: 'hidden'}}><img src={src(w.ref, 240) ?? undefined} alt="" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: 'cover'}} /></span>
            <span style={{display: 'block', padding: '4px 4px 2px', font: `400 13px/16px ${BODY}`, color: at < 0 && full ? '#8fa5e6' : NAVY, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{w.title}</span>
            {at >= 0 && <span data-place style={{position: 'absolute', left: 0, top: 0, width: 24, height: 24, background: NAVY, color: '#fff', font: `700 14px/24px ${HEAD}`, textAlign: 'center'}}>{at + 1}</span>}
          </button>
        )
      })}
    </div>
  )
}
