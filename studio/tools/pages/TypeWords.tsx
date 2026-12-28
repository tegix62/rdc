/*
  PAGES: words typed where they stand. All the paragraphs of a text are one place to type in: Enter makes a paragraph;
  bold, italic, links, two sizes of heading, lists and quotes (the buttons; Cmd or Ctrl B and I; `# `, `## `, `- ` and
  `1. ` at the start of a line). What is pasted keeps those and nothing else (words.ts reads it; a page's own HTML never goes in).
  Words stored as a string (`plain`, `line`) have none of it, and are pasted into as words alone. While it is
  typed in the browser owns what is inside, so React is given the same words every time and leaves them alone; what was typed is read back when the typing stops.
*/
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import type {ClipboardEvent, CSSProperties, FormEvent, KeyboardEvent, ReactNode} from 'react'
import {IconButton} from '../button'
import type {IconName} from '../icons'
import {fromPasted, fromTyped, runsHtml, toHtml} from '../../../src/lib/builder/words'
import type {Pasted, Run, Typed} from '../../../src/lib/builder/words'
import {buttonLink} from '../../../src/lib/button'
import {FINGER} from '../buttonStyle'
import {ALERT, INK, NAVY} from '../look'
import {caretToTap} from './caret'

const MARK: Record<string, string> = {B: 'strong', STRONG: 'strong', I: 'em', EM: 'em', U: 'underline', S: 'strike-through', STRIKE: 'strike-through', CODE: 'code'}
const BLOCK = new Set(['P', 'DIV'])

/** What the browser has, as paragraphs of runs. */
export function readTyped(root: HTMLElement): Typed[] {
  const out: Typed[] = []
  let open: Typed | null = null
  const walk = (n: Node, marks: string[]) => {
    if (n.nodeType === 3) { if (!open) { open = {key: null, runs: []}; out.push(open) } open.runs.push({text: n.textContent ?? '', marks}); return }
    if (n.nodeType !== 1) return
    const el = n as HTMLElement
    if (BLOCK.has(el.tagName)) {
      const d = el.dataset
      open = {key: d.para ?? null, runs: [], head: 'h' in d ? `h${d.h || 2}` : false, quote: 'q' in d, list: 'list' in d ? (d.list === 'number' ? 'number' : 'bullet') : false}
      out.push(open)
      el.childNodes.forEach((c) => walk(c, []))
      open = null
      return
    }
    /* a line break inside a paragraph; the one the browser keeps at the end of an empty line is nothing */
    if (el.tagName === 'BR') { if (el.nextSibling && open) (open as Typed).runs.push({text: '\n', marks}); return }
    const m = el.dataset.link ?? MARK[el.tagName]
    if (el.dataset.link && el.dataset.to && open) ((open as Typed).links ??= {})[el.dataset.link] = el.dataset.to
    el.childNodes.forEach((c) => walk(c, m && !marks.includes(m) ? [...marks, m] : marks))
  }
  root.childNodes.forEach((c) => walk(c, []))
  return out.map((t) => ({...t, runs: t.runs as Run[]}))
}

let made = 0
const newKey = () => `w${Date.now().toString(36)}${(made++).toString(36)}`

/** A paragraph's words as they look, when it is not being typed in. */
export const drawnRuns = (runs: Run[]): ReactNode => runs.map((r, i) => {
  if (!r.marks.length) return r.text
  const has = (m: string) => r.marks.includes(m), link = r.marks.some((m) => !['strong', 'em', 'underline', 'strike-through', 'code'].includes(m))
  const lines = [(link || has('underline')) && 'underline', has('strike-through') && 'line-through'].filter(Boolean).join(' ')
  return <span key={i} style={{fontWeight: has('strong') ? 700 : undefined, fontStyle: has('em') ? 'italic' : undefined, textDecoration: lines || undefined, fontFamily: has('code') ? 'monospace' : undefined}}>{r.text}</span>
})

const lineOf = (n: Node | null | undefined) => (n?.nodeType === 1 ? (n as HTMLElement) : n?.parentElement)?.closest<HTMLElement>('[data-typing] [data-para]') ?? null
/** The paragraph with the cursor in it: what the keyboard must not cover (a whole text can be taller than the screen). `doc`: the document typed in (a room's preview is its own). */
export const caretLine = (doc: Document = document) => lineOf(doc.getSelection()?.anchorNode)

/* the link the cursor is in or stands at the edge of, or that the chosen words have some of */
function linkHere(s: Selection | null): HTMLElement | undefined {
  const p = lineOf(s?.anchorNode)
  if (!s?.rangeCount || !p) return
  const r = s.getRangeAt(0), upTo = (n: Node, i: number) => { const b = document.createRange(); b.selectNodeContents(p); b.setEnd(n, i); return b.toString().length }
  const from = upTo(r.startContainer, r.startOffset), to = p.contains(r.endContainer) ? upTo(r.endContainer, r.endOffset) : Infinity
  return [...p.querySelectorAll<HTMLElement>('a[data-link]')].find((a) => { const x = upTo(a, 0), y = upTo(a, a.childNodes.length); return from === to ? from >= x && from <= y : from < y && to > x })
}

/** What a paragraph is besides words. A paragraph is one of these or none: each takes the place of the last. */
export type Kind = 'h2' | 'h3' | 'bullet' | 'number' | 'quote' | null
export const kindOf = (p: HTMLElement): Kind => ('h' in p.dataset ? (p.dataset.h === '' || p.dataset.h === '2' ? 'h2' : 'h3') : 'list' in p.dataset ? (p.dataset.list === 'number' ? 'number' : 'bullet') : 'q' in p.dataset ? 'quote' : null)
export const setKind = (p: HTMLElement, kind: Kind) => {
  delete p.dataset.h; delete p.dataset.list; delete p.dataset.q
  if (kind === 'h2' || kind === 'h3') p.dataset.h = kind === 'h2' ? '' : '3'
  else if (kind === 'quote') p.dataset.q = ''
  else if (kind) p.dataset.list = kind === 'number' ? 'number' : ''
}
/* at the start of a line: `# ` the big heading, `## ` the small one (`###` too, as the form took it) */
const SHORT: [RegExp, Kind][] = [[/^#$/, 'h2'], [/^###?$/, 'h3'], [/^[-*]$/, 'bullet'], [/^1[.)]$/, 'number']]

/* What is pasted, put in at the cursor with the browser's own typing, so its Undo knows it. */
function pasteIn(box: HTMLElement, pasted: Pasted[]) {
  const doc = box.ownerDocument, sel = doc.getSelection()!
  if (!sel.isCollapsed) doc.execCommand('delete')
  let line = caretLine(doc)
  if (!line) return false
  /* more than one paragraph into the middle of one: what stood after the cursor goes to a line of its own first, and stays what it was */
  const rest = doc.createRange(); rest.selectNodeContents(line); rest.setStart(sel.anchorNode!, sel.anchorOffset)
  if (pasted.length > 1 && rest.toString()) {
    doc.execCommand('insertParagraph')
    line = caretLine(doc)?.previousElementSibling as HTMLElement | null
    if (!line) return false
    const end = doc.createRange(); end.selectNodeContents(line); end.collapse(false)
    sel.removeAllRanges(); sel.addRange(end)
  }
  pasted.forEach((p, i) => {
    if (i) doc.execCommand('insertParagraph')
    const at = caretLine(doc), kind: Kind = p.head || (p.quote ? 'quote' : p.list || null)
    /* plain words put into an empty heading or list line take what that line is */
    if (at && (i || (kind && !at.textContent))) setKind(at, kind)
    doc.execCommand('insertHTML', false, runsHtml(p.runs, (m) => p.links[m] ?? ''))
  })
  doc.dispatchEvent(new Event('selectionchange'))
  box.dispatchEvent(new InputEvent('input', {bubbles: true}))
  return true
}

/** The paragraphs the cursor or the chosen words are in. */
const linesHere = (): HTMLElement[] => {
  const s = document.getSelection(), box = caretLine()?.closest('[data-typing]')
  return !s?.rangeCount || !box ? [] : [...box.querySelectorAll<HTMLElement>('[data-para]')].filter((p) => p === caretLine() || (!s.isCollapsed && s.getRangeAt(0).intersectsNode(p)))
}

const KINDS: [Exclude<Kind, null>, IconName, string][] = [['h2', 'heading', 'Heading'], ['h3', 'subheading', 'Smaller heading'], ['bullet', 'bullets', 'Bulleted list'], ['number', 'numbers', 'Numbered list'], ['quote', 'quote', 'Quote']]

/** Bold, Italic, the two headings, the two lists, Quote and Link, while words are typed. Pressed without taking the cursor
    out of the words. Link: the words chosen, or the one the cursor is in, and where they go, typed in the bar; empty takes
    the link away. The buttons stand in the bar itself, so where there is no room for all in a row (a phone), the bar takes two. */
export function WordTools({onAdd}: {/** a plus: something between these paragraphs */ onAdd?: () => void}) {
  const [link, setLink] = useState<{key: string; fresh: boolean; href: string} | null>(null)
  const [bad, setBad] = useState(false)
  const [kind, setKindOn] = useState<Kind>(null)
  useEffect(() => {
    const look = () => { const p = caretLine(); if (p) setKindOn(kindOf(p)) }
    look()
    document.addEventListener('selectionchange', look)
    return () => document.removeEventListener('selectionchange', look)
  }, [])
  const toggle = (k: Kind) => {
    const lines = linesHere(), next = kind === k ? null : k
    lines.forEach((p) => setKind(p, next))
    if (!lines.length) return
    setKindOn(next)
    words()?.dispatchEvent(new InputEvent('input', {bubbles: true}))
  }
  const field = useRef<HTMLInputElement>(null)
  const words = () => document.querySelector<HTMLElement>('[data-typing]')
  const drawn = (key: string) => [...(words()?.querySelectorAll<HTMLElement>('a[data-link]') ?? [])].filter((a) => a.dataset.link === key)
  const open = () => {
    const s = document.getSelection(), old = linkHere(s)
    const next = {key: old?.dataset.link ?? newKey(), fresh: !old, href: old?.dataset.to ?? ''}
    if (!old) {
      if (s?.isCollapsed) { s.modify('move', 'backward', 'word'); s.modify('extend', 'forward', 'word') }
      if (!s?.toString().trim()) return
      document.execCommand('createLink', false, '#')
      words()?.querySelectorAll<HTMLElement>('a[href]').forEach((a) => { a.removeAttribute('href'); a.dataset.link = next.key; a.style.textDecoration = 'underline' })
    }
    setBad(false)
    flushSync(() => setLink(next)) // at once, inside the press: a phone keeps its keyboard up only for that
    field.current?.focus()
  }
  /* `on`: the cursor goes back into the words; otherwise the typing is over too */
  const close = (value: string | null, on: boolean) => {
    if (!link) return
    const to = value?.trim() ? buttonLink(value) : null
    const good = !!to && /^(https?:|mailto:|\/)/i.test(to)
    if (value?.trim() && !good && on) { setBad(true); return }
    const as = drawn(link.key), box = words(), last = as[as.length - 1]
    if (good) as.forEach((a) => { a.dataset.to = to! })
    else if (link.fresh || value?.trim() === '') as.forEach((a) => a.replaceWith(...a.childNodes))
    setLink(null)
    if (!box) return
    if (on) {
      box.focus({preventScroll: true})
      if (last?.isConnected) { const r = document.createRange(); r.setStartAfter(last); r.collapse(true); const s = document.getSelection(); s?.removeAllRanges(); s?.addRange(r) }
      box.dispatchEvent(new InputEvent('input', {bubbles: true}))
    } else box.dispatchEvent(new FocusEvent('focusout', {bubbles: true}))
  }
  if (link) return (
    <span data-link-box style={{display: 'flex', flex: '1 1 auto', alignItems: 'center', position: 'relative'}}>
      <input ref={field} data-link-to aria-label="Link to" defaultValue={link.href} placeholder="Paste an address, or /about" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"
        onInput={() => setBad(false)}
        onKeyDown={(e) => { if (e.key !== 'Enter' && e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); close(e.key === 'Enter' ? e.currentTarget.value : null, true) }}
        onBlur={(e) => { if (!(e.relatedTarget as HTMLElement | null)?.closest?.('[data-typing], [data-link-box]')) close(e.currentTarget.value, false) }}
        style={{flex: '1 1 260px', minWidth: 0, width: 260, height: FINGER, boxSizing: 'border-box', padding: '0 12px', border: 0, borderRadius: 0, outline: 'none', background: '#fff', color: bad ? ALERT : INK, font: '400 16px/20px "Gothic A1", sans-serif'}} />
      {bad && <span role="alert" style={{position: 'absolute', left: 0, bottom: '100%', marginBottom: 4, padding: '4px 12px', background: '#fff', boxShadow: `0 0 0 1px ${NAVY}`, color: ALERT, font: '700 13px/18px "Inter Tight", sans-serif', whiteSpace: 'nowrap'}}>Paste a full address, or start with /</span>}
      {!link.fresh && <span onMouseDown={(e) => e.preventDefault()}><IconButton icon="remove" label="Remove the link" onPress={() => close('', true)} data-link-remove="" /></span>}
      {/* what else the piece's buttons do waits: its bin beside this field took the words, not the link */}
      <style>{'[data-link-box] ~ *{display:none!important}'}</style>
      <span onMouseDown={(e) => e.preventDefault()}><IconButton icon="check" label="Done" onPress={() => close(field.current?.value ?? '', true)} data-link-done="" /></span>
    </span>
  )
  return (
    <span data-word-tools style={{display: 'contents'}} onMouseDown={(e) => e.preventDefault()}>
      <IconButton icon="bold" label="Bold" onPress={() => document.execCommand('bold')} data-bold="" />
      <IconButton icon="italic" label="Italic" onPress={() => document.execCommand('italic')} data-italic="" />
      {KINDS.map(([k, icon, label]) => <IconButton key={k} icon={icon} label={label} on={kind === k} onPress={() => toggle(k)} {...{[`data-${icon}`]: ''}} />)}
      <IconButton icon="link" label="Link" onPress={open} data-link="" />
      {onAdd && <IconButton icon="plus" label="Add here" onPress={onAdd} data-add-here="" />}
    </span>
  )
}

/** `gap`: the space between paragraphs, px (none: the page's own styles say). `plain`: words stored as a string, so no
    bold, italic or link. `line`: one line of them, which Enter ends. */
interface Props {body: any[]; at: string; gap?: number; plain?: boolean; line?: boolean; look?: CSSProperties; /** Escape leaves the words as they were, instead of keeping what was typed */ escapeDrops?: boolean; onDone: (body: any[]) => void; onType?: (body: any[]) => void; onStop: () => void}
export function TypeWords({body, at, gap, plain, line, look, escapeDrops, onDone, onType, onStop}: Props) {
  const el = useRef<HTMLDivElement>(null)
  const html = useRef({__html: toHtml(body)})
  const was = useRef(body)
  /* the page left while typing keeps the words, as a click elsewhere does */
  const over = useRef(false)
  const done = useRef(onDone)
  done.current = onDone
  const stop = useRef(onStop)
  stop.current = onStop
  const finish = (box: HTMLElement) => { if (over.current) return; over.current = true; const next = fromTyped(was.current, readTyped(box), newKey); if (next !== was.current) done.current(next) }
  useLayoutEffect(() => {
    const box = el.current!
    const doc = box.ownerDocument
    try { doc.execCommand('defaultParagraphSeparator', false, 'p'); doc.execCommand('styleWithCSS', false, 'false') } catch { /* the browser's own way */ }
    const unmarked = (e: Event) => { const t = (e as InputEvent).inputType; if (plain ? t.startsWith('format') : t === 'formatUnderline' || t === 'formatStrikeThrough') e.preventDefault() }
    box.addEventListener('beforeinput', unmarked)
    doc.defaultView?.focus() // typed inside a frame (a room's preview): the frame takes the keys first
    box.focus({preventScroll: true})
    const p = [...box.querySelectorAll<HTMLElement>('[data-para]')].find((x) => x.dataset.para === at) ?? box
    const r = doc.createRange(); r.selectNodeContents(p); r.collapse(false)
    const s = doc.getSelection(); s?.removeAllRanges(); s?.addRange(r)
    caretToTap(box)
    return () => { box.removeEventListener('beforeinput', unmarked); if (!over.current) stop.current(); finish(box) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const style: CSSProperties = {outline: 'none', cursor: 'text', whiteSpace: 'pre-wrap', minHeight: 24, ...(gap !== undefined && {['--gap' as any]: `${gap}px`}), ...look}
  const rich = !plain && !line
  /* Enter after a heading begins a plain paragraph */
  const typed = (e: FormEvent<HTMLDivElement>) => {
    const here = rich ? caretLine(e.currentTarget.ownerDocument) : null
    const marker = here ? /^(\S+)[ \u00a0]$/.exec(here.textContent ?? '')?.[1] : undefined
    const short = marker ? SHORT.find(([m]) => m.test(marker)) : undefined
    if (here && short && !kindOf(here)) {
      setKind(here, short[1])
      here.replaceChildren(document.createElement('br'))
      document.getSelection()?.collapse(here, 0)
      document.dispatchEvent(new Event('selectionchange'))
    }
    if ((e.nativeEvent as InputEvent).inputType === 'insertParagraph') { const p = caretLine(e.currentTarget.ownerDocument); if (p && 'h' in p.dataset && !p.textContent) delete p.dataset.h }
    onType?.(fromTyped(was.current, readTyped(e.currentTarget), newKey))
  }
  return (
    <div ref={el} data-typing contentEditable suppressContentEditableWarning style={style} dangerouslySetInnerHTML={html.current}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { /* three clicks take the paragraph; the browser's own reach into the next one, which typing would then swallow */
        const p = e.detail === 3 && (e.target as HTMLElement).closest('[data-para]')
        if (p) window.getSelection()?.selectAllChildren(p)
      }}
      onInput={typed}
      onBlur={(e) => { if ((e.relatedTarget as HTMLElement | null)?.closest?.('[data-link-box]')) return; const box = e.currentTarget; onStop(); finish(box) }}
      onPaste={(e: ClipboardEvent<HTMLDivElement>) => {
        e.preventDefault()
        const box = e.currentTarget, doc = box.ownerDocument, html = rich ? e.clipboardData.getData('text/html') : ''
        const pasted = html ? fromPasted(new DOMParser().parseFromString(html, 'text/html').body) : []
        if (pasted.length && pasteIn(box, pasted)) return
        const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '\n').trim()
        ;(line ? [t.replace(/\n/g, ' ')] : t.split('\n')).forEach((words, i) => { if (i) doc.execCommand('insertParagraph'); if (words) doc.execCommand('insertText', false, words) })
      }}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape' && escapeDrops) over.current = true
        if (e.key === 'Escape' || (line && e.key === 'Enter')) { e.preventDefault(); e.currentTarget.blur(); return }
        if ((e.metaKey || e.ctrlKey) && (plain ? /^[biu]$/i : /^u$/i).test(e.key)) { e.preventDefault(); return }
        /* Enter in an empty line of a list or a quote ends it */
        const p = e.key === 'Enter' ? caretLine(e.currentTarget.ownerDocument) : null
        if (p && ('list' in p.dataset || 'q' in p.dataset) && !p.textContent) { e.preventDefault(); setKind(p, null); e.currentTarget.dispatchEvent(new InputEvent('input', {bubbles: true})) }
      }} />
  )
}
