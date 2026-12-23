/*
  PAGES: words typed where they stand. All the paragraphs of a text are one place to type in: Enter makes a paragraph,
  what is pasted comes in as plain words, bold, italic and links stay (Cmd or Ctrl B and I, or the buttons). While it is
  typed in the browser owns what is inside, so React draws it once; what was typed is read back when the typing stops.
*/
import {memo, useLayoutEffect, useRef} from 'react'
import type {ClipboardEvent, CSSProperties, KeyboardEvent} from 'react'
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
      open = {key: el.dataset.para ?? null, runs: []}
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

/** Bold or italic for what is selected, from a button: pressed with the mouse down, so the words keep the cursor. */
export const mark = (kind: 'bold' | 'italic') => document.execCommand(kind)

interface Props {body: any[]; at: string; gap: number; onDone: (body: any[]) => void; onType: (body: any[]) => void; onStop: () => void}
export const TypeWords = memo(function TypeWords({body, at, gap, onDone, onType, onStop}: Props) {
  const el = useRef<HTMLDivElement>(null)
  const html = useRef({__html: toHtml(body)})
  const was = useRef(body)
  useLayoutEffect(() => {
    const box = el.current!
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, 'false') } catch { /* the browser's own way */ }
    box.focus({preventScroll: true})
    const p = [...box.querySelectorAll<HTMLElement>('[data-para]')].find((x) => x.dataset.para === at) ?? box
    const r = document.createRange(); r.selectNodeContents(p); r.collapse(false)
    const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r)
    caretToTap(box)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const style: CSSProperties = {outline: 'none', cursor: 'text', whiteSpace: 'pre-wrap', minHeight: 24, ['--gap' as any]: `${gap}px`}
  return (
    <div ref={el} data-typing contentEditable suppressContentEditableWarning style={style} dangerouslySetInnerHTML={html.current}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { /* three clicks take the paragraph; the browser's own reach into the next one, which typing would then swallow */
        const p = e.detail === 3 && (e.target as HTMLElement).closest('[data-para]')
        if (p) window.getSelection()?.selectAllChildren(p)
      }}
      onInput={(e) => onType(fromTyped(was.current, readTyped(e.currentTarget), newKey))}
      onBlur={(e) => { const next = fromTyped(was.current, readTyped(e.currentTarget), newKey); onStop(); if (next !== was.current) onDone(next) }}
      onPaste={(e: ClipboardEvent) => { e.preventDefault(); const t = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '\n').trim(); t.split('\n').forEach((line, i) => { if (i) document.execCommand('insertParagraph'); if (line) document.execCommand('insertText', false, line) }) }}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { if (e.key === 'Escape') e.currentTarget.blur() }} />
  )
}, () => true)
