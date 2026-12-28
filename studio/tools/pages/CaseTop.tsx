/*
  PAGES: the top of a case study, drawn as the site draws it (src/pages/work/[slug].astro, 06-case-study.css) and changed
  where it stands: the opening picture or video, the headline, the summary, the result, the client's logo, the credits.
  A press on words types in them; a press on the picture or the logo gives its buttons. What is not there yet is a dashed
  spot with the icon of what goes in it: the site shows nothing there.

  Rare things (the client's name, the color, the password) are in Page settings. The heading is the case study's title
  until one is typed here: then the page has its own and the title stays the name it goes by everywhere else.
*/
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {CSSProperties, ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {useClient} from 'sanity'
import {canType, listCss, plainBody, plainText, runsOf, styleAttrs} from '../../../src/lib/builder/words'
import {Icon, type IconName} from '../icons'
import {Group, IconButton} from '../button'
import {INK, NAVY} from '../look'
import {BlockFields} from './BlockFace'
import {tappedAt} from './caret'
import {Clip} from './Clip'
import {KeyboardDown, OnPiece, RemoveButton} from './PhoneChrome'
import {slugify} from './PageSettings'
import {Pictures} from './Pictures'
import {say} from './saving'
import {drawnRuns, TypeWords, WordTools} from './TypeWords'
import {useDeleteKey} from './useDeleteKey'
import {PlaybackChoice} from './VideoSettings'
import type {Change} from './usePageDoc'

const HEAD = '"Inter Tight Variable", "Inter Tight", sans-serif'
const BODY = '"Gothic A1", sans-serif'
/* the site's whites on navy, as solid colors */
const SOFT = '#bfc9e0', FAINTER = '#a6b3d4', STRONG = '#e5e9f3'
const SIZE = /-(\d+)x(\d+)-[a-z0-9]+$/
const shapeOf = (ref: unknown): number | null => { const m = SIZE.exec(String(ref ?? '')); return m && +m[2] > 0 ? +m[1] / +m[2] : null }

type Part = 'opening' | 'headline' | 'summary' | 'stat' | 'logo' | 'credits'
const SAID: Record<Part, string> = {opening: 'Opening picture or video', headline: 'Headline', summary: 'Summary', stat: 'Result', logo: "Client's logo", credits: 'Credits'}
const WORDS = new Set<Part>(['headline', 'summary', 'stat', 'credits'])
const blank = (): any[] => [{_type: 'block', _key: `w${Date.now().toString(36)}`, style: 'normal', markDefs: [], children: [{_type: 'span', _key: `w${Date.now().toString(36)}s`, text: '', marks: []}]}]
const wordsIn = (body: any): boolean => Array.isArray(body) && body.some((b) => runsOf(b).some((r) => r.text.trim()))
/* the summary was one string and is paragraphs now; with none, the site shows the one line summary */
const bodyOf = (v: unknown): any[] => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? plainBody(v) : [])

/** What the heading typed on the page is saved as. A new case study takes its name, and its address, from it. */
export function headlineChange(doc: any, typed: string): Record<string, any> | null {
  const text = typed.trim()
  if (text === (doc.headline ?? doc.title ?? '')) return null
  if (!String(doc.title ?? '').trim()) return {title: text, ...(doc.slug?.current ? {} : {slug: {_type: 'slug', current: slugify(text)}})}
  return {headline: text && text !== doc.title ? text : undefined}
}

export function CaseTop({doc, write, src, width, scale, phoneView, onPhone, beside, quiet, slot, away, onPick, onTyping}: {
  doc: any
  write: (change: Change) => unknown
  src: (ref: unknown, w: number) => string | null
  /** the page's own width, and how big a pixel of it is drawn */ width: number; scale: number
  /** drawn as a phone sees it */ phoneView: boolean
  /** a finger works it: the buttons go in the bar at the bottom (`slot`) */ onPhone: boolean
  beside: boolean
  /** the page beside this one is in hand: this one only shows */ quiet: boolean
  slot?: HTMLElement | null
  /** a piece of the page below is picked: nothing here is */ away: boolean
  /** something here was picked, or no longer is */ onPick: (on: boolean) => void
  onTyping: (on: boolean) => void
}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState(0)
  const [on, setOn] = useState<Part | null>(null)
  const [at, setAt] = useState('')
  const [asking, setAsking] = useState<Part | null>(null)
  const [linking, setLinking] = useState(false) // the video's link is open under the picture
  const [spot, setSpot] = useState({x: 0, y: 0, low: 0})
  const typing = !!on && WORDS.has(on)

  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const read = () => setTall(el.offsetHeight)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const tell = useRef({onPick, onTyping})
  tell.current = {onPick, onTyping}
  useEffect(() => { tell.current.onPick(!!on) }, [on])
  useEffect(() => { tell.current.onTyping(typing) }, [typing])
  useEffect(() => { if (away || quiet) { setOn(null); setLinking(false) } }, [away, quiet])
  /* a press anywhere but here and its buttons leaves it */
  useEffect(() => {
    if (!on || asking) return
    const down = (e: Event) => { if (!(e.target as HTMLElement).closest?.('[data-top-part], [data-bar], [data-block-fields], [data-phone-tools], [data-tool-bar]')) { setOn(null); setLinking(false) } }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOn(null); setLinking(false) } }
    document.addEventListener('pointerdown', down, true); window.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key) }
  }, [on, asking])
  /* where the picked part stands, for its buttons: they are drawn at their own size, outside the scaled page */
  useLayoutEffect(() => {
    const part = on && box.current?.querySelector(`[data-top-part="${on}"]`)
    if (!part || !box.current) return
    const p = part.getBoundingClientRect(), b = box.current.getBoundingClientRect()
    const next = {x: Math.round(p.left - b.left), y: Math.round(p.top - b.top), low: Math.round(p.bottom - b.top)}
    setSpot((s) => (s.x === next.x && s.y === next.y && s.low === next.low ? s : next))
  })

  const film = {_type: 'mediaVideo', _key: 'opening', url: doc.heroVideo, videoSrc: doc.heroVideoSrc, videoPlayback: doc.heroVideoPlayback ?? 'autoplay'}
  const isFilm = !!(doc.heroVideo || doc.heroVideoSrc)
  const picture = doc.mainImage?.asset?._ref
  const whole = doc.heroFit === 'whole' && !isFilm
  const logo = doc.clientLogo?.asset?._ref

  const setPicture = (field: 'mainImage' | 'clientLogo', id: string) => write((d) => { const {asset: _a, hotspot: _h, crop: _c, ...rest} = d[field] ?? {}; return {[field]: {...rest, _type: 'image', asset: {_type: 'reference', _ref: id}}} })
  const dropped = (field: 'mainImage' | 'clientLogo') => ({
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      const f = e.dataTransfer.files?.[0]
      if (f?.type.startsWith('image/')) Promise.resolve((client as any).assets.upload('image', f, {filename: f.name})).then((a: any) => setPicture(field, a._id)).catch(() => say('The picture was not added. Try it again'))
    },
  })
  const setFilm = (next: any) => { if (next.url !== doc.heroVideo || next.videoSrc !== doc.heroVideoSrc) write({heroVideo: next.url, heroVideoSrc: next.videoSrc}) }
  /* a video goes first and its picture is there again; then the picture */
  const remove = () => {
    if (on === 'opening') { if (isFilm) { write({heroVideo: undefined, heroVideoSrc: undefined}); setLinking(false) } else if (picture) write({mainImage: undefined}) }
    else if (on === 'logo' && logo) { write({clientLogo: undefined}); setOn(null) }
  }
  useDeleteKey(on && !typing && !asking && !quiet ? remove : null)

  const press = (part: Part) => (e: React.MouseEvent) => {
    e.stopPropagation()
    if (quiet || on === part) return
    tappedAt(e.clientX, e.clientY)
    setAt((e.target as HTMLElement).closest<HTMLElement>('[data-para]')?.dataset.para ?? '')
    setLinking(false); setOn(part)
    if (part === 'logo' && !logo) setAsking('logo')
  }
  const part = (name: Part, gap = 8) => ({
    'data-top-part': name, 'data-on': on === name ? '' : undefined, title: on === name ? undefined : SAID[name],
    onClick: press(name),
    style: {position: 'relative', cursor: typing && on === name ? 'text' : 'pointer', ...(on === name ? {outline: `calc(1.5px / ${scale}) solid ${name === 'opening' ? NAVY : '#fff'}`, outlineOffset: name === 'opening' ? `calc(-1.5px / ${scale})` : gap} : {})} as CSSProperties,
  })
  const empty = (icons: IconName[], style: CSSProperties) => <div data-top-empty style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, boxSizing: 'border-box', border: '1.5px dashed #fff', color: '#fff', ...style}}>{icons.map((i) => <Icon key={i} name={i} />)}</div>

  /* words: typed in when picked, else drawn; `gap` is the site's space between paragraphs */
  const stop = () => setOn((o) => (o && WORDS.has(o) ? null : o))
  const plainLine = (name: 'headline' | 'stat', value: string, done: (text: string) => void): ReactNode => (on === name
    ? <TypeWords key={name} body={value ? plainBody(value.replace(/\n+/g, ' ')) : blank()} at="p0" plain line onStop={stop} onDone={(b) => done(plainText(b))} />
    : value)
  const rich = (name: 'summary' | 'credits', body: any[], gap: number, field: string): ReactNode => (on === name && (!body.length || canType(body))
    ? <TypeWords key={name} body={body.length ? body : blank()} at={at} gap={gap} onStop={stop} onDone={(b) => write({[field]: wordsIn(b) ? b : undefined})} />
    : body.map((b, i) => <p key={b._key ?? i} data-para={b._key ?? i} {...styleAttrs(b)} style={{margin: 0, marginTop: i ? gap : 0, minHeight: 24, whiteSpace: 'pre-wrap'}}>{drawnRuns(runsOf(b))}</p>))

  const summary = bodyOf(wordsIn(doc.summary) || typeof doc.summary === 'string' ? doc.summary : doc.oneLineSummary)
  const credits = wordsIn(doc.creditsText) ? doc.creditsText : []
  const headline = String(doc.headline ?? doc.title ?? '')
  const show = (name: Part, has: boolean) => has || on === name

  const high = phoneView ? 675 : 720 // the site stops the picture at 80% of the window: the same window as the page is drawn for
  const poster = src(picture ?? (isFilm ? doc.thumbnail?.asset?._ref : null), phoneView ? 1000 : 2400)
  const ratio = shapeOf(picture)
  const opening = (
    <div {...part('opening')} {...dropped('mainImage')}>
      {isFilm ? (
        <div style={{aspectRatio: '16 / 9', maxHeight: high, width: '100%', overflow: 'hidden', background: INK}}><Clip key={doc.heroVideoSrc ?? ''} src={doc.heroVideoSrc}>{poster && <img src={poster} alt="" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: 'cover'}} />}</Clip></div>
      ) : poster ? (
        <div style={{background: INK}}><img data-opening-picture src={poster} alt="" draggable={false} style={{display: 'block', margin: '0 auto', ...(whole
          ? {width: '100%', maxWidth: ratio ? Math.min(1600, Math.round(high * ratio)) : 1600, aspectRatio: ratio ?? undefined, objectFit: 'contain'}
          : {width: '100%', maxWidth: 1600, maxHeight: high, aspectRatio: ratio ?? undefined, objectFit: 'cover'})}} /></div>
      ) : (
        <div data-top-empty style={{height: phoneView ? 220 : 360, background: '#f4f4f4', color: NAVY, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8}}>
          <IconButton icon="picture" label="Add a picture" onPress={() => { setOn('opening'); setAsking('opening') }} data-opening-add="picture" />
          <IconButton icon="film" label="Add a video" onPress={() => { setOn('opening'); setLinking(true) }} data-opening-add="video" />
        </div>
      )}
    </div>
  )
  const h1 = (
    <div {...part('headline')} data-headline style={{...part('headline').style, minWidth: headline ? 0 : 120, minHeight: 28, font: `700 28px/${phoneView ? '33.6px' : '28px'} ${HEAD}`, letterSpacing: '-0.02em', color: '#fff', textWrap: 'balance'}}>
      {show('headline', !!headline) ? plainLine('headline', headline, (t) => { const c = headlineChange(doc, t); if (c) write(c) }) : empty(['text'], {height: 44})}
    </div>
  )
  const prose = {font: `400 16px/24px ${BODY}`} as const
  const sum = (
    <div {...part('summary')} style={{...part('summary').style, ...prose, color: SOFT, maxWidth: phoneView ? undefined : 544, marginTop: phoneView ? 0 : 24}}>
      {show('summary', summary.length > 0) ? rich('summary', summary, 16, 'summary') : empty(['text'], {height: 96})}
    </div>
  )
  const stat = (
    <div {...part('stat')} style={{...part('stat').style, font: `700 16px/19.2px ${BODY}`, letterSpacing: '-0.02em', color: '#fff', marginTop: phoneView ? 0 : 24, maxWidth: phoneView ? undefined : 544}}>
      {show('stat', !!doc.resultStat) ? plainLine('stat', String(doc.resultStat ?? ''), (t) => { if (t.trim() !== (doc.resultStat ?? '')) write({resultStat: t.trim() || undefined}) }) : empty(['stat'], {height: 40})}
    </div>
  )
  /* the site sizes a logo by its area: a wide one is set lower (markStyle in work/[slug].astro) */
  const wide = shapeOf(logo) ?? 1
  const markH = (phoneView ? 72 : 112) * (wide > 1 ? 1 / Math.sqrt(wide) : 1)
  const mark = (
    <div {...part('logo')} {...dropped('clientLogo')}>
      {logo ? <img data-client-logo src={src(logo, 680) ?? undefined} alt="" draggable={false} style={{display: 'block', width: Math.min(340, markH * wide, phoneView ? width * 0.3 : Infinity), aspectRatio: wide, filter: 'url(#case-mark-light)', mixBlendMode: 'screen'}} />
        : empty(['picture'], {width: phoneView ? 88 : 140, height: phoneView ? 56 : 72})}
    </div>
  )
  const cred = (
    <div {...part('credits')} data-credits style={{...part('credits').style, ...prose, color: FAINTER, textAlign: phoneView ? 'left' : 'right', ...(credits.length ? {} : {width: phoneView ? undefined : 280})}}>
      {show('credits', credits.length > 0) ? rich('credits', credits, 2, 'creditsText') : empty(['text'], {height: 72})}
    </div>
  )

  const tools: ReactNode = !on || quiet ? null : typing ? (on === 'summary' || on === 'credits' || (onPhone && !beside) ? <>
    {(on === 'summary' || on === 'credits') && <WordTools />}
    {onPhone && !beside && <KeyboardDown />}
  </> : null) : on === 'logo' ? (logo ? <>
    <IconButton icon="picture" label="Change the logo" onPress={() => setAsking('logo')} data-change-logo="" />
    <RemoveButton onPress={remove} />
  </> : null) : isFilm || picture || linking ? <>
    <IconButton icon="picture" label={isFilm ? 'Change the picture before it plays' : 'Change the picture'} onPress={() => setAsking('opening')} data-change-opening="" />
    <IconButton icon="film" label="Video" on={isFilm} onPress={() => setLinking(!linking)} data-opening-video="" />
    {isFilm ? <PlaybackChoice value={film.videoPlayback} onSet={(v) => write({heroVideoPlayback: v})} /> : picture && <Group>
      <IconButton icon="band" label="Crop to a band" on={!whole} onPress={() => { if (whole) write({heroFit: 'band'}) }} data-opening-fit="band" />
      <IconButton icon="whole" label="Show it whole" on={whole} onPress={() => { if (!whole) write({heroFit: 'whole'}) }} data-opening-fit="whole" />
    </Group>}
    {(isFilm || picture) && <RemoveButton onPress={remove} />}
  </> : null
  const fieldW = Math.min(360, width * scale - 16)

  return (
    <div ref={box} data-case-top style={{position: 'relative', zIndex: 2, width: width * scale, height: tall * scale, margin: onPhone ? '0 auto' : '24px auto 0'}}>
      <style>{`${listCss('[data-case-top]')}[data-case-top] [data-h]{font-family:${HEAD};font-weight:700}[data-case-top] [data-credits] [data-list]{margin-left:0!important;list-style-position:inside!important}[data-case-top] [data-typing]>*{margin:0;min-height:24px}[data-case-top] [data-typing]>*+*{margin-top:var(--gap)}[data-case-top] [data-headline] [data-typing]>*{min-height:28px}[data-case-top] [data-credits] b,[data-case-top] [data-credits] span[style*="700"]{color:${STRONG}}`}</style>
      {/* the logo made light, as InkFilters.astro does on the site */}
      <svg aria-hidden="true" width="0" height="0" style={{position: 'absolute'}}><filter id="case-mark-light" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB"><feComponentTransfer><feFuncR type="table" tableValues="0 1 1" /><feFuncG type="table" tableValues="0 1 1" /><feFuncB type="table" tableValues="0 1 1" /></feComponentTransfer><feColorMatrix type="saturate" values="0" /></filter></svg>
      <div ref={inner} style={{position: 'absolute', left: 0, top: 0, width, transform: `scale(${scale})`, transformOrigin: '0 0', overflowWrap: 'break-word', userSelect: typing ? undefined : 'none', WebkitUserSelect: typing ? undefined : 'none'}}>
        {opening}
        <div data-case-band style={{background: NAVY, padding: phoneView ? '32px 0' : '48px 0'}}>
          {phoneView
            ? <div style={{padding: '0 16px', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 24, rowGap: 16, alignItems: 'start'}}>
                {h1}<div style={{alignSelf: 'center'}}>{mark}</div>
                {[sum, stat, cred].map((x, i) => <div key={i} style={{gridColumn: '1 / -1', minWidth: 0}}>{x}</div>)}
              </div>
            : <div style={{maxWidth: 1152, boxSizing: 'border-box', margin: '0 auto', padding: '0 24px', display: 'grid', gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 4fr)', gap: 48, alignItems: 'start'}}>
                <div style={{minWidth: 0}}>{h1}{sum}{stat}</div>
                <div style={{minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 32}}>{mark}{cred}</div>
              </div>}
        </div>
      </div>
      {tools && !onPhone && <OnPiece x={on === 'opening' ? spot.x + 12 : Math.max(4, spot.x - 8)} place={{top: on === 'opening' ? spot.y + 12 : on === 'logo' ? spot.y - 58 /* over it: under it are the credits */ : spot.low + 14}} room="[data-case-top]">{tools}</OnPiece>}
      {tools && onPhone && slot && createPortal(tools, slot)}
      {on === 'opening' && linking && <BlockFields item={film} src={src} x={onPhone ? 8 : spot.x + 12} y={onPhone ? 12 : spot.y + 68} width={fieldW} focus={!isFilm} onTyping={onTyping} onChange={setFilm} />}
      {asking && box.current && createPortal(<Pictures now={(asking === 'logo' ? doc.clientLogo : doc.mainImage)?.asset?._ref} phone={onPhone} onClose={() => setAsking(null)} onPick={(id) => setPicture(asking === 'logo' ? 'clientLogo' : 'mainImage', id)} />, box.current.closest('[data-canvas]')?.parentElement ?? document.body)}
    </div>
  )
}
