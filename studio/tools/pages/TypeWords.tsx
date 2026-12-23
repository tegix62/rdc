/*
  PAGES: words typed where they stand. All the paragraphs of a text are one place to type in: Enter makes a paragraph,
  what is pasted comes in as plain words, bold, italic and links stay (Cmd or Ctrl B and I, or the buttons). While it is
  typed in the browser owns what is inside, so React is given the same words every time and leaves them alone; what was typed is read back when the typing stops.
*/
import {useLayoutEffect, useRef} from 'react'
import type {ClipboardEvent, CSSProperties, FormEvent, KeyboardEvent, ReactNode} from 'react'
import {IconButton} from './PhoneChrome'
import {fromTyped, toHtml} from '../../../src/lib/builder/words'
import type {Run, Typed} from '../../../src/lib/builder/words'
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

/** Bold, Italic and Link, while words are typed. Pressed without taking the cursor out of the words; a link is made in the form, at the paragraph. */
export function WordTools({onLink}: {onLink: (para: string | null) => void}) {
  return (
    <span style={{display: 'flex'}} onMouseDown={(e) => e.preventDefault()}>
      <IconButton icon="bold" label="Bold" onPress={() => document.execCommand('bold')} data-bold="" />
      <IconButton icon="italic" label="Italic" onPress={() => document.execCommand('italic')} data-italic="" />
      <IconButton icon="link" label="Link" onPress={() => { const p = caretLine()?.dataset.para ?? null; (document.activeElement as HTMLElement | null)?.blur?.(); onLink(p) }} data-link-form="" />
    </span>
  )
}

/** `gap`: the space between paragraphs, px (none: the page's own styles say). `plain`: words stored as a string, so no
    bold, italic or link. `line`: one line of them, which Enter ends. */
interface Props {body: any[]; at: string; gap?: number; plain?: boolean; line?: boolean; look?: CSSProperties; onDone: (body: any[]) => void; onType?: (body: any[]) => void; onStop: () => void}
export function TypeWords({body, at, gap, plain, line, look, onDone, onType, onStop}: Props) {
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
      onBlur={(e) => { const box = e.currentTarget; onStop(); finish(box) }}
      onPaste={(e: ClipboardEvent<HTMLDivElement>) => { e.preventDefault(); const doc = e.currentTarget.ownerDocument; const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '\n').trim(); (line ? [t.replace(/\n/g, ' ')] : t.split('\n')).forEach((words, i) => { if (i) doc.execCommand('insertParagraph'); if (words) doc.execCommand('insertText', false, words) }) }}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Escape' || (line && e.key === 'Enter')) { e.preventDefault(); e.currentTarget.blur(); return }
        if (plain && (e.metaKey || e.ctrlKey) && /^[biu]$/i.test(e.key)) { e.preventDefault(); return }
        /* Enter in an empty line of a list ends the list */
        const p = e.key === 'Enter' ? caretLine(e.currentTarget.ownerDocument) : null
        if (p && 'list' in p.dataset && !p.textContent) { e.preventDefault(); delete p.dataset.list }
      }} />
  )
}
