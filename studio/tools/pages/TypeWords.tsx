/*
  PAGES: words typed where they stand. All the paragraphs of a text are one place to type in: Enter makes a paragraph,
  what is pasted comes in as plain words, bold, italic and links stay (Cmd or Ctrl B and I, or the buttons). While it is
  typed in the browser owns what is inside, so React is given the same words every time and leaves them alone; what was typed is read back when the typing stops.
*/
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {flushSync} from 'react-dom'
import type {ClipboardEvent, CSSProperties, FormEvent, KeyboardEvent, ReactNode} from 'react'
import {IconButton} from '../button'
import {fromTyped, toHtml} from '../../../src/lib/builder/words'
import type {Run, Typed} from '../../../src/lib/builder/words'
import {buttonLink} from '../../../src/lib/button'
import {FINGER} from '../buttonStyle'
import {ALERT, INK, NAVY} from '../look'
import {caretToTap} from './caret'

const MARK: Record<string, string> = {B: 'strong', STRONG: 'strong', I: 'em', EM: 'em'}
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
      open = {key: el.dataset.para ?? null, runs: [], head: 'h' in el.dataset, list: 'list' in el.dataset}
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
export const drawnRuns = (runs: Run[]): ReactNode => runs.map((r, i) => (r.marks.length ? <span key={i} style={{fontWeight: r.marks.includes('strong') ? 700 : undefined, fontStyle: r.marks.includes('em') ? 'italic' : undefined, textDecoration: r.marks.some((m) => m !== 'strong' && m !== 'em') ? 'underline' : undefined}}>{r.text}</span> : r.text))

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

/** The paragraph a heading, or words again. A heading is no line of a list. */
const setHead = (p: HTMLElement, on: boolean) => { if (on) { p.dataset.h = ''; delete p.dataset.list } else delete p.dataset.h }
/** The paragraphs the cursor or the chosen words are in. */
const linesHere = (): HTMLElement[] => {
  const s = document.getSelection(), box = caretLine()?.closest('[data-typing]')
  return !s?.rangeCount || !box ? [] : [...box.querySelectorAll<HTMLElement>('[data-para]')].filter((p) => p === caretLine() || (!s.isCollapsed && s.getRangeAt(0).intersectsNode(p)))
}

/** Bold, Italic and Link, while words are typed. Pressed without taking the cursor out of the words. Link: the words chosen, or
    the one the cursor is in, and where they go, typed in the bar; empty takes the link away. */
export function WordTools({onAdd, heads}: {/** a paragraph can be made a heading */ heads?: boolean; /** a plus: something between these paragraphs */ onAdd?: () => void}) {
  const [link, setLink] = useState<{key: string; fresh: boolean; href: string} | null>(null)
  const [bad, setBad] = useState(false)
  const [head, setHeadOn] = useState(false)
  useEffect(() => {
    if (!heads) return
    const look = () => { const p = caretLine(); if (p) setHeadOn('h' in p.dataset) }
    look()
    document.addEventListener('selectionchange', look)
    return () => document.removeEventListener('selectionchange', look)
  }, [heads])
  const toggleHead = () => {
    const lines = linesHere()
    lines.forEach((p) => setHead(p, !head))
    if (!lines.length) return
    setHeadOn(!head)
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
    <span style={{display: 'flex'}} onMouseDown={(e) => e.preventDefault()}>
      <IconButton icon="bold" label="Bold" onPress={() => document.execCommand('bold')} data-bold="" />
      <IconButton icon="italic" label="Italic" onPress={() => document.execCommand('italic')} data-italic="" />
      {heads && <IconButton icon="heading" label="Heading" on={head} onPress={toggleHead} data-heading="" />}
      <IconButton icon="link" label="Link" onPress={open} data-link="" />
      {onAdd && <IconButton icon="plus" label="Add here" onPress={onAdd} data-add-here="" />}
    </span>
  )
}

/** `gap`: the space between paragraphs, px (none: the page's own styles say). `plain`: words stored as a string, so no
    bold, italic or link. `line`: one line of them, which Enter ends. */
interface Props {body: any[]; at: string; gap?: number; plain?: boolean; line?: boolean; /** `# ` at the start of a line makes it a heading, as in the form */ heads?: boolean; look?: CSSProperties; /** Escape leaves the words as they were, instead of keeping what was typed */ escapeDrops?: boolean; onDone: (body: any[]) => void; onType?: (body: any[]) => void; onStop: () => void}
export function TypeWords({body, at, gap, plain, line, heads, look, escapeDrops, onDone, onType, onStop}: Props) {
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
    const unmarked = (e: Event) => { if (plain && (e as InputEvent).inputType.startsWith('format')) e.preventDefault() }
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
  /* Enter after a heading begins a plain paragraph */
  const typed = (e: FormEvent<HTMLDivElement>) => {
    const here = heads ? caretLine(e.currentTarget.ownerDocument) : null
    if (here && /^#{1,3}[ \u00a0]$/.test(here.textContent ?? '')) {
      setHead(here, true)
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
      onPaste={(e: ClipboardEvent<HTMLDivElement>) => { e.preventDefault(); const doc = e.currentTarget.ownerDocument; const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '\n').trim(); (line ? [t.replace(/\n/g, ' ')] : t.split('\n')).forEach((words, i) => { if (i) doc.execCommand('insertParagraph'); if (words) doc.execCommand('insertText', false, words) }) }}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape' && escapeDrops) over.current = true
        if (e.key === 'Escape' || (line && e.key === 'Enter')) { e.preventDefault(); e.currentTarget.blur(); return }
        if (plain && (e.metaKey || e.ctrlKey) && /^[biu]$/i.test(e.key)) { e.preventDefault(); return }
        /* Enter in an empty line of a list ends the list */
        const p = e.key === 'Enter' ? caretLine(e.currentTarget.ownerDocument) : null
        if (p && 'list' in p.dataset && !p.textContent) { e.preventDefault(); delete p.dataset.list }
      }} />
  )
}
