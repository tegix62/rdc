/*
  PAGES: a Button, an Embed and a Video's link on the page. BlockFace draws the piece as the site does. BlockFields is what a picked one
  is made of, right under it: a button's words, its link and its look; an embed's code. There is no form to open.

  Every change gives back the whole piece (`onChange`), one change at a time: when a field is left, on Enter, or for an
  embed the moment what is pasted is a player. A YouTube or Vimeo link pasted into an Embed makes it a Video, which is
  what plays those.
*/
import {useEffect, useRef, useState} from 'react'
import type {CSSProperties} from 'react'
import {buttonLink, buttonProblem, buttonWords} from '../../../src/lib/button'
import {VIDEO_HOSTS, embedHtml, embedProblem, embedSrc, parseEmbed} from '../../../src/lib/embed'
import {embedUrl} from '../../../src/lib/video'
import {stripStegaKey} from '../../../src/lib/stega'
import {RButton} from '../button'
import {ProjectPicks} from './HomeFace'
import {Plus} from './Plus'
import {ALERT, INK, NAVY, NAVY_DARK} from '../look'

export const hasFields = (type: unknown): boolean => type === 'buttonSection' || type === 'embed' || type === 'workSection' || type === 'homeRowSection' || type === 'homeWorkSection'

/** The button is the live site's (.button in 16-plain.css: square, 2px round, 5px under). `s`: how big a pixel of the site is drawn here. */
export function BlockFace({item, s = '1'}: {item: any; s?: string}) {
  if (item._type === 'buttonSection') {
    const words = buttonWords(item.label)
    const line = item.outline === true || !words
    return (
      <span data-button-face style={{display: 'inline-block', boxSizing: 'border-box', whiteSpace: 'nowrap', padding: `calc(10px * ${s}) calc(22px * ${s}) calc(7px * ${s})`, background: line ? '#fff' : NAVY, color: line ? NAVY : '#fff', border: `calc(2px * ${s}) ${words ? 'solid' : 'dashed'} ${NAVY}`, borderBottom: `calc(5px * ${s}) ${words ? 'solid' : 'dashed'} ${line ? NAVY : NAVY_DARK}`, font: `700 calc(16px * ${s}) / 1.5 "Inter Tight Variable", "Inter Tight", sans-serif`}}>{words || 'Button'}</span>
    )
  }
  const e = parseEmbed(item.code)
  /* the player itself, as the site draws it; it is not played here, so a click picks its box */
  if (e) return <div data-embed style={{pointerEvents: 'none', overflow: 'hidden'}} dangerouslySetInnerHTML={{__html: embedHtml(e).replace('<figure ', '<figure style="margin:0" ').replace('style="height', 'style="display:block;width:100%;border:0;height')}} />
  return <div data-embed-empty style={{boxSizing: 'border-box', height: '100%', minHeight: `calc(96px * ${s})`, background: '#f4f4f4', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Plus /></div>
}

/** What a paste into an Embed makes of it: a Video for YouTube and Vimeo, else the embed with that code. */
export function withCode(item: any, code: string): any {
  const src = embedSrc(code)
  let host = ''
  try { host = src ? new URL(src).hostname : '' } catch { /* not an address yet */ }
  if (src && VIDEO_HOSTS.includes(host)) {
    const [, kind, id] = /\/(embed|shorts|live)\/([\w-]+)/.exec(src) ?? []
    const url = id && host.includes('youtube') ? `https://www.youtube.com/${kind === 'shorts' ? 'shorts/' : 'watch?v='}${id}` : src
    if (embedUrl(url)) return {_type: 'mediaRowSection', _key: item._key, items: [{_type: 'mediaVideo', _key: `${item._key}v`, url}]}
  }
  return {...item, code}
}

/* a YouTube or Vimeo address, or that of a video file */
const videoAddress = (v: string) => { const t = v.trim(); return t && !/^https?:/i.test(t) ? `https://${t}` : t }
const isFile = (v: string) => /^https:\/\/[^\s?#]+\.(mp4|webm|mov|m4v)([?#]\S*)?$/i.test(v)
export const videoProblem = (v: string) => { const a = videoAddress(v); return !a || embedUrl(a) || isFile(a) ? null : 'A YouTube or Vimeo link, or a link to a video file (.mp4)' }
/** The video with this address and no other: one video, so an upload it had gives way. An address that cannot play changes nothing. */
export function withVideo(item: any, v: string): any {
  if (videoProblem(v)) return item
  const a = videoAddress(v), {url: _u, videoSrc: _s, videoFile, videoWebm, ...rest} = item
  if (!a) return {...rest, ...(videoFile && {videoFile}), ...(videoWebm && {videoWebm})}
  return {...rest, ...(embedUrl(a) ? {url: a} : {videoSrc: a})}
}

/** A media row's box (in a page's sections or a post's body) as the video at this address: its place and caption stay,
    the picture goes. The same list back when there is no such box or the address cannot play. */
export function videoInRow(list: any[], rowKey: string, itemKey: string, address: string): any[] {
  const row = list.find((s) => s?._key === rowKey)
  const was = row?.items?.find((i: any) => i?._key === itemKey)
  if (!was || !address || videoProblem(address)) return list
  const {image: _i, linkTo: _l, ...kept} = was
  const next = withVideo({...kept, _type: 'mediaVideo'}, address)
  return list.map((s) => (s === row ? {...s, items: s.items.map((i: any) => (i === was ? next : i))} : s))
}

/* 16px: any smaller and an iPhone zooms the page in when the field is tapped */
const FIELD: CSSProperties = {display: 'block', width: '100%', height: 44, padding: '0 10px', boxSizing: 'border-box', background: '#fff', color: INK, border: `1px solid ${INK}`, borderRadius: 0, font: '400 16px "Gothic A1", sans-serif', userSelect: 'text', WebkitUserSelect: 'text', appearance: 'none'}

/* A field that keeps what is typed until it is left; leaving the piece while typing keeps it too. */
export function Field({name, value, say, onDone, problem, focus, area, now, paste, onFocus, list, words, named}: {/** its name stands over it, so the box is left empty */ named?: boolean; /** a datalist's id */ list?: string; /** words, not an address or code */ words?: boolean; /** what is pasted counts at once */ paste?: boolean; name: string; value: string; say: string; onDone: (v: string) => void; problem: (v: string) => string | null; focus?: boolean; area?: boolean; now?: (v: string) => boolean; onFocus: (on: boolean) => void}) {
  const [text, setText] = useState(value)
  const [left, setLeft] = useState(!!value)
  const kept = useRef(value)
  const latest = useRef({text, onDone})
  latest.current = {text, onDone}
  useEffect(() => { kept.current = value; setText(value) }, [value])
  const keep = (v: string) => { if (v !== kept.current) { kept.current = v; latest.current.onDone(v) } }
  useEffect(() => () => keep(latest.current.text), []) // eslint-disable-line react-hooks/exhaustive-deps
  const wrong = left ? problem(text) : null
  const plain = words || name === 'label' || name === 'heading' // words, not an address or code
  const props = {
    'data-field': name, list, 'aria-label': say, placeholder: named ? undefined : say, value: text, autoFocus: focus, autoCapitalize: plain ? undefined : 'none', autoCorrect: plain ? undefined : 'off', spellCheck: plain, autoComplete: 'off',
    onChange: (e: any) => { const v = e.target.value; latest.current = {...latest.current, text: v}; setText(v); if (now?.(v) || (paste && e.nativeEvent?.inputType === 'insertFromPaste' && !problem(v))) keep(v) },
    onFocus: () => onFocus(true),
    onBlur: () => { onFocus(false); setLeft(true); keep(latest.current.text) },
    onKeyDown: (e: any) => { if (e.key === 'Enter' && !area) e.currentTarget.blur(); if (e.key === 'Escape') { latest.current = {...latest.current, text: kept.current}; setText(kept.current); e.currentTarget.blur() } },
  }
  return (
    <div style={{marginTop: name === 'link' ? 8 : 0}}>
      {area ? <textarea {...props} rows={3} style={{...FIELD, height: 88, padding: '8px 10px', resize: 'none'}} /> : <input type="text" inputMode={name === 'link' || name === 'video' ? 'url' : undefined} {...props} style={{...FIELD, border: `1px solid ${wrong ? ALERT : INK}`}} />}
      {wrong && <div data-field-problem style={{font: '400 14px/20px "Gothic A1", sans-serif', color: ALERT, padding: '6px 0 0'}}>{wrong}</div>}
    </div>
  )
}

export function BlockFields({item, src, x, y, width, focus, onChange, onTyping}: {item: any; src: (ref: unknown, w: number) => string | null; x: number; y: number; width: number; focus?: boolean; onChange: (next: any) => void; onTyping: (on: boolean) => void}) {
  /* the last piece given back, until it comes round again: two fields left at once must not undo each other */
  const latest = useRef(item)
  useEffect(() => { latest.current = item }, [item])
  const give = (next: any) => { latest.current = next; onChange(next) }
  /* opened under a piece low on the screen: brought up into view */
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollIntoView({block: 'nearest'}) }, [])
  const stop = (e: {stopPropagation: () => void}) => e.stopPropagation()
  const look = (outline: boolean) => {
    const on = (item.outline === true) === outline
    return (
      <RButton key={String(outline)} data-look={outline ? 'outline' : 'solid'} aria-label={outline ? 'Outlined' : 'Solid'} aria-pressed={on} onClick={() => { if (!on) give({...latest.current, outline}) }}
        style={{flex: '1 1 0'}}>
        <span aria-hidden="true" style={{width: 56, height: 18, boxSizing: 'border-box', background: outline ? '#fff' : NAVY, border: `2px solid ${NAVY}`}} />
      </RButton>
    )
  }
  return (
    <div ref={box} data-block-fields onPointerDown={stop} onClick={stop} onDoubleClick={stop} style={{position: 'absolute', left: x, top: y, width, zIndex: 75, scrollMargin: 12, boxSizing: 'border-box', padding: 8, background: '#fff', outline: `2px solid ${NAVY}`, pointerEvents: 'auto', cursor: 'default'}}>
      {item._type === 'homeRowSection' || item._type === 'homeWorkSection' ? <ProjectPicks item={item} src={src} onChange={give} /> : item._type === 'workSection' ? (
        <Field name="heading" say="Heading" value={item.heading ?? ''} focus={focus} problem={() => null} onDone={(heading) => give({...latest.current, heading})} onFocus={onTyping} />
      ) : item._type === 'mediaVideo' ? (
        <Field name="video" say="YouTube, Vimeo or video file link" value={stripStegaKey(item.url ?? item.videoSrc) ?? ''} focus={focus} problem={videoProblem} paste onDone={(v) => { const next = withVideo(latest.current, v); if (next !== latest.current) give(next) }} onFocus={onTyping} />
      ) : item._type === 'buttonSection' ? (
        <>
          <Field name="label" say="Words" value={item.label ?? ''} focus={focus} problem={() => null} onDone={(label) => give({...latest.current, label})} onFocus={onTyping} />
          <Field name="link" say="Link" value={item.link ?? ''} problem={buttonProblem} onDone={(link) => give({...latest.current, link: buttonLink(link) ?? link})} onFocus={onTyping} />
          <div style={{display: 'flex', gap: 8, marginTop: 8}}>{look(false)}{look(true)}</div>
        </>
      ) : (
        <Field name="code" area say="Paste the embed code or link" value={item.code ?? ''} focus={focus} problem={(v) => (v.trim() ? embedProblem(v) : null)} now={(v) => !!parseEmbed(v) || withCode(item, v)._type !== 'embed'} onDone={(code) => give(withCode(latest.current, code))} onFocus={onTyping} />
      )}
    </div>
  )
}
