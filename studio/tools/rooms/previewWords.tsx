/*
  WORDS TYPED ON A ROOM'S PREVIEW, the way Pages does it (pages/TypeWords.tsx is the typing). What Chris can change in
  this update can be typed: Your words (on their page or on the cover), a note's heading and text, the next steps, the
  cover title, the headings and button words of each block (WORD_PLACES), a question not yet sent and a final file's
  name. The client's words, counts, dates and words with a number in them give no sign of it. Everything here is done to the preview's own document in
  the Studio; the client's drawing code (deck/render.ts) is not told anything. The words are stored as plain strings, and
  what is typed replaces only the paragraphs the piece shows.
*/
import {NEW_NOTE} from '../../../src/lib/rooms/deck/elements'
import {useCallback, useRef, useState} from 'react'
import {createPortal, flushSync} from 'react-dom'
import {TypeWords, caretLine} from '../pages/TypeWords'
import {tappedAt} from '../pages/caret'
import {useKeepTyping} from '../pages/useKeepTyping'
import {plainBody, plainText} from '../../../src/lib/builder/words'
import {noteParts, wordParts} from '../../../src/lib/rooms/deck/compose'
import {labelsFor, wordsOnCover, type BlockType} from '../../../src/lib/rooms/deck/blocks'
import type {LabelKey} from '../../../src/lib/rooms/deckData'
import type {Ctx} from '../../../src/lib/rooms/deck/render'
import type {DeckUpdate, Page} from '../../../src/lib/rooms/deck/types'
import {isNarrow} from './narrow'
import {COLOR, GUIDE} from '../look'

export type WordsAt = 'words' | 'next' | `note:${string}:heading` | `note:${string}:text`
  | `title:${string}` | `word:${string}:${LabelKey}` | `question:${number}` | `file:${number}`
export type PreviewWords = {
  /** the string as it is stored */
  source: (at: WordsAt) => string
  /** while typing: what the panel shows too; null when the typing stops */
  type: (at: WordsAt, value: string | null) => void
  /** the typing has stopped with other words: one change */
  done: (at: WordsAt, value: string) => void
  /** false: it can no longer be changed (a question already sent or answered) */
  editable?: (at: WordsAt) => boolean
  /** a text just put on the page: the cursor goes into it once it is drawn */
  begin?: {at: WordsAt | null}
}

/** One element of the preview that shows words Chris wrote: `from`, `to` say which of the drawn paragraphs (`parts`) it holds. */
type Target = {el: HTMLElement; at: WordsAt; parts?: string[]; from?: number; to?: number; line?: boolean; /** what stands there while the update has no words of its own: the room's note at the top. It goes with the first letter. */ standIn?: string}
type Doc = Document & {__words?: Target[]; __ended?: boolean}

const all = <T extends Element = HTMLElement>(el: ParentNode, q: string) => [...el.querySelectorAll<T>(q)]
/** The element holding just these paragraphs; where other things stand beside them, a box of their own. */
function holding(ps: HTMLElement[]): HTMLElement | null {
  const up = ps[0]?.parentElement
  if (!up || up.children.length === ps.length) return up ?? null
  const box = up.ownerDocument.createElement('div')
  up.insertBefore(box, ps[0])
  box.append(...ps)
  return box
}

/** Where each block's own headings and button words are drawn, on the computer's pages and the phone's. */
const WORD_PLACES: [BlockType, LabelKey, string][] = [
  ['questions', 'questionsOne', 'h3'], ['questions', 'questionsMany', 'h3'], ['questions', 'yes', '[data-v="yes"]'], ['questions', 'no', '[data-v="no"]'],
  ['asked', 'youAsked', 'h3'], ['agreed', 'agreed', 'h3'],
  ['progress', 'whereWeAre', 'h2, h3'], ['progress', 'done', '.prow > span:last-child'], ['progress', 'now', '.prow > span:last-child'],
  ['next', 'next', '.pnext > h3, .panel > h2'],
  ['files', 'files', 'h3'], ['files', 'downloadAll', 'a[href$="/files.zip"] > b'],
  ['ask', 'review', '.links a'], ['ask', 'refer', '[data-open="referral"]'],
  ['set', 'tapToEnlarge', '.dim'], ['board', 'boardTitle', '.bname, h3.ph2'], ['board', 'tapToEnlarge', '.dim'],
]

/**
 * The title, words, questions and file names within one part of the page: a computer's page, or a phone's block
 * (`only`, its type). A place is a block's word only where it reads exactly what that block's wording says.
 */
function more(el: ParentNode, u: DeckUpdate, ctx: Ctx, only?: BlockType): Target[] {
  const found: Target[] = []
  const reads = (e: HTMLElement, at: WordsAt) => found.push({el: e, at, line: true, standIn: (e.textContent ?? '').replace(/\u00a0/g, ' ') /* a heading's small words are tied on the page */})
  for (const [type, key, sel] of WORD_PLACES) {
    const b = u.blocks?.find((x) => x.type === type)
    if (!b || (only && only !== type)) continue
    const says = labelsFor(ctx.labels, u.blocks, type)[key]
    if (says.includes('{')) continue // a number goes in: the form's field has the chips for it
    for (const e of all(el, sel)) if (e.textContent === says) reads(e, `word:${b.id}:${key}`)
  }
  const cover = u.blocks?.find((x) => x.type === 'cover')
  const title = cover && el.querySelector<HTMLElement>(only ? '.pcover > h2' : ':scope > .cv-t > h2')
  if (cover && title) reads(title, `title:${cover.id}`)
  for (const q of all(el, '.q[id^="q"]')) {
    const body = q.querySelector<HTMLElement>(':scope > .qb')
    if (body) found.push({el: body, at: `question:${Number(q.id.slice(1))}`, line: true})
  }
  for (const a of all(el, '.links a[download]')) {
    const file = ctx.room.files.find((f) => f.src === a.getAttribute('href'))
    if (file) found.push({el: a, at: `file:${file.number}`, line: true})
  }
  return found
}

function marked(doc: Doc, targets: (Target | null | false)[], words?: PreviewWords) {
  doc.__words = targets.filter((t): t is Target => !!t && !!t.el && words?.editable?.(t.at) !== false)
  for (const t of doc.__words) t.el.setAttribute('data-words-at', t.at)
  // a link or a button in the preview is for the client, not for pressing here
  if (!(doc as any).__held) {
    ;(doc as any).__held = true
    doc.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest?.('a, button')) e.preventDefault() }, true)
    doc.addEventListener('submit', (e) => e.preventDefault(), true)
  }
}

/** The computer's pages, as drawn: each piece is found by its place in the page's own list. */
export function markPageWords(doc: Document, pages: Page[], ctx: Ctx, words?: PreviewWords): void {
  const found: (Target | null | false)[] = []
  for (const p of pages) {
    const sec = doc.querySelector<HTMLElement>(`section.fr[data-key="${CSS.escape(p.key)}"]`)
    const u = ctx.updates.find((x) => x.number === p.update)
    if (!sec || !u) continue
    // inert keeps a client's page from being pressed; here it would also keep the cursor out of the words
    sec.removeAttribute('inert')
    found.push(...more(sec, u, ctx))
    if (p.type === 'cover') {
      const el = sec.querySelector<HTMLElement>(':scope > [data-piece="cover-words"]')
      if (el && p.cover!.words && (u.words.length || ctx.room.intro)) found.push({el, at: 'words', ...(u.words.length ? {} : {standIn: ctx.room.intro!})})
      continue
    }
    const drawn = all(sec, ':scope > .pz')
    p.lay.forEach((l, i) => {
      const piece = drawn[i]
      if (!piece) return
      const [from, to] = l.para ?? [0, 0]
      if (l.kind === 'words') {
        const el = piece.querySelector<HTMLElement>(':scope > .t')!
        // the top note standing in is typed over as it is on the cover; cut over two pages, it is left to the form
        if (u.words.length) found.push({el, at: 'words', parts: wordParts(u), from, to})
        else if (to - from === wordParts(u, ctx.room).length) found.push({el, at: 'words', standIn: ctx.room.intro!})
      }
      if (l.kind === 'next') found.push({el: piece.querySelector<HTMLElement>('.panel > p')!, at: 'next', line: true})
      if (l.kind === 'note') {
        const b = u.blocks?.find((x) => x.id === l.block)
        if (!b) return
        found.push({el: piece.querySelector<HTMLElement>(':scope > h2')!, at: `note:${b.id}:heading`, line: true})
        found.push({el: piece.querySelector<HTMLElement>(':scope > .t')!, at: `note:${b.id}:text`, parts: noteParts(b), from, to})
      }
    })
  }
  marked(doc as Doc, found, words)
}

/** The phone page, whose blocks carry their ids in the Studio (Ctx.tagBlocks). */
export function markPhoneWords(doc: Document, ctx: Ctx, words?: PreviewWords): void {
  const u = ctx.updates[ctx.updates.length - 1]
  const found: (Target | null | false)[] = []
  for (const w of all(doc, '[data-bid]')) {
    const b = u?.blocks?.find((x) => x.id === w.dataset.bid)
    if (u && b) found.push(...more(w, u, ctx, b.type))
    const at = (q: string, field: WordsAt, line?: boolean) => { const el = w.querySelector<HTMLElement>(q); if (el) found.push({el, at: field, line}) }
    const ps = (q: string, field: WordsAt, standIn?: string) => { const el = holding(all(w, q)); if (el) found.push({el, at: field, standIn}) }
    if (b?.type === 'words') ps(':scope > .c6 > p', 'words')
    if (b?.type === 'next') at('.pnext > p', 'next', true)
    if (b?.type === 'note') { at('.ph2', `note:${b.id}:heading`, true); ps(':scope > .c6 > p', `note:${b.id}:text`) }
    if (b?.type === 'cover' && wordsOnCover(u!.blocks!) && (u!.words.length || ctx.room.intro)) ps('.pcover > div:last-child > p', 'words', u!.words.length ? undefined : ctx.room.intro!)
  }
  marked(doc as Doc, found, words)
}

/** His words under this point of the preview, if any: what stands there yields to the typing. */
export const wordsAt = (doc: Document, x: number, y: number) =>
  (doc as Doc).__words?.find((w) => { const r = w.el.getBoundingClientRect(); return r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom })

/** Where the piece's paragraphs begin and end in the stored string. */
function sliceOf(source: string, t: Target): [number, number] | null {
  if (!t.parts || (t.from === 0 && t.to! >= t.parts.length)) return [0, source.length]
  let pos = 0, start = -1, end = 0
  t.parts.forEach((part, i) => {
    const at = source.indexOf(part, pos)
    if (at < 0) return
    pos = at + part.length
    if (i === t.from) start = at
    if (i < t.to!) end = pos
  })
  return start < 0 || end < start ? null : [start, end]
}
const putSlice = (before: string, after: string, typed: string) => (typed ? before + typed + after : [before.trimEnd(), after.trimStart()].filter(Boolean).join('\n\n'))

/** The nearest ground behind an element, so words that outgrow their piece stay readable over what is under it. */
function groundOf(el: HTMLElement): string {
  for (let x: HTMLElement | null = el; x; x = x.parentElement) {
    const c = x.ownerDocument.defaultView!.getComputedStyle(x).backgroundColor
    if (c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)') return c
  }
  return COLOR.white
}
const dark = (rgb: string) => { const [r, g, b] = (rgb.match(/\d+/g) ?? ['255', '255', '255']).map(Number); return r * 0.3 + g * 0.6 + b * 0.1 < 128 }

function scrollerOf(el: HTMLElement | null): HTMLElement {
  for (let x = el?.parentElement ?? null; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight) return x
  return (document.scrollingElement ?? document.documentElement) as HTMLElement
}

export type Aim = {at: WordsAt; from?: number; dx: number; dy: number}
type Typing = {at: WordsAt; line?: boolean; /** what stood there with nothing of his own stored: left as it was, nothing is stored */ drawn?: string; text: string; before: string; after: string; host: HTMLElement; ground: string; moved: string[]; n: number}

/**
 * The typing in one preview frame. `hold` is true while words are typed: the frame must not be drawn again then, or the
 * cursor would be lost; `drawn` changes when it stops, which draws it afresh.
 */
export function useTypeOnPreview(words: PreviewWords | undefined, frame: {current: HTMLIFrameElement | null}, hold?: {current: boolean}) {
  const [typing, setTyping] = useState<Typing | null>(null)
  const [drawn, setDrawn] = useState(0)
  const n = useRef(0)
  const scroller = useRef<HTMLElement | null>(null)
  const api = useRef(words)
  api.current = words
  const after = useRef<(() => void) | undefined>(undefined)

  /** A click or a tap: types there if the words under it are his. Gives back true if it did; `then` runs when the typing stops. */
  const start = useCallback((x: number, y: number, then?: () => void): boolean => {
    const doc = frame.current?.contentDocument as Doc | null | undefined
    if (!doc || !api.current || hold?.current) return false
    const t = wordsAt(doc, x, y)
    if (!t) return false
    const own = api.current.source(t.at), source = own || t.standIn || ''
    const slice = sliceOf(source, t)
    if (!slice) return false
    if (hold) hold.current = true
    after.current = then
    const moved = all(t.el, ':scope > p').map((p) => p.style.translate) // the lines stay on the baselines they stood on
    const host = doc.createElement('div')
    host.style.display = 'contents'
    const ground = groundOf(t.el)
    t.el.textContent = ''
    t.el.append(host)
    // inside a button, Safari takes the space bar as a press of the button: the space is put in by hand
    if (t.el.closest('button')) {
      host.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); doc.execCommand('insertText', false, ' ') } })
      host.addEventListener('keyup', (e) => { if (e.key === ' ') e.preventDefault() })
    }
    // words that grow past the page are seen while they are typed; the pages are dealt again when the typing stops
    for (let up: HTMLElement | null = t.el; up && !up.matches('.room-deck, .room'); up = up.parentElement) up.style.overflow = 'visible'
    const overlay = doc.querySelector<HTMLElement>('[data-hand-ov]')
    if (overlay) overlay.style.display = 'none'
    doc.querySelectorAll('[data-grip]').forEach((g) => g.remove())
    tappedAt(x, y)
    scroller.current = scrollerOf(frame.current)
    // at once, inside the tap: a phone only brings its keyboard up for that
    flushSync(() => setTyping({at: t.at, line: t.line, drawn: own ? undefined : t.standIn, text: source.slice(...slice), before: source.slice(0, slice[0]), after: source.slice(slice[1]), host, ground, moved, n: ++n.current}))
    const typed = host.firstElementChild
    if (typed && (Object.values(NEW_NOTE).includes(source) || (!own && t.standIn))) doc.getSelection()?.selectAllChildren(typed) // what a new text says goes with the first letter
    all(host, '[data-para]').forEach((p, i) => { p.style.translate = moved[i] ?? moved[moved.length - 1] ?? '' })
    return true
  }, [frame, hold])

  /** A press on other words of his while some are typed: which, and where in them. Asked before the typing ends, for the page is drawn afresh then. */
  const aim = useCallback((x: number, y: number): Aim | null => {
    const doc = frame.current?.contentDocument as Doc | null | undefined
    const t = doc && hold?.current ? wordsAt(doc, x, y) : undefined
    if (!t || t.el.querySelector('[data-typing]')) return null
    const r = t.el.getBoundingClientRect()
    return {at: t.at, from: t.from, dx: x - r.left, dy: y - r.top}
  }, [frame, hold])
  /** Ends what is typed, keeping it, and goes on typing there. */
  const onTo = useCallback((a: Aim, then?: () => void): boolean => {
    const doc = frame.current?.contentDocument as Doc | null | undefined
    if (!doc) return false
    after.current = undefined
    flushSync(() => (doc.activeElement as HTMLElement | null)?.blur())
    const t = doc.__words?.find((w) => w.at === a.at && w.from === a.from) ?? doc.__words?.find((w) => w.at === a.at)
    if (!t) return false
    const r = t.el.getBoundingClientRect()
    return start(r.left + Math.min(a.dx, r.width - 1), r.top + Math.min(a.dy, r.height - 1), then)
  }, [frame, start])

  /** After a drawing: into the text that was just added. */
  const begin = () => {
    const want = api.current?.begin, doc = frame.current?.contentDocument as Doc | null | undefined
    const r = want?.at && doc?.__words?.find((w) => w.at === want.at)?.el.getBoundingClientRect()
    if (!want || !r || !r.height) return
    want.at = null
    start(r.left + r.width / 2, r.top + r.height / 2)
  }

  const stop = () => {
    if (hold) hold.current = false
    if (typing) api.current?.type(typing.at, null)
    setTyping(null)
    setDrawn((d) => d + 1)
    after.current?.()
  }
  /** the frame grows with the words, so it never scrolls inside itself */
  const grow = (el: HTMLElement) => {
    const f = frame.current
    if (!f) return
    const need = Math.ceil(el.getBoundingClientRect().bottom + 8)
    if (need > f.clientHeight) f.style.height = `${need}px`
  }

  const kbPad = useKeepTyping(!!typing && isNarrow(), scroller, () => {
    const line = caretLine(frame.current?.contentDocument ?? undefined)
    if (!line) return null
    return {getBoundingClientRect: () => { const r = line.getBoundingClientRect(), top = frame.current!.getBoundingClientRect().top; return {top: r.top + top, bottom: r.bottom + top} }} as HTMLElement
  }, [typing?.n])

  const editor = typing && createPortal(
    <TypeWords key={typing.n} plain line={typing.line} body={plainBody(typing.text)} at={`p${plainBody(typing.text).length - 1}`}
      look={{position: 'relative', zIndex: 6, minHeight: '1em', background: typing.ground, outline: `1.5px solid ${dark(typing.ground) ? GUIDE : COLOR.navy}`}}
      onType={(body) => {
        api.current?.type(typing.at, putSlice(typing.before, typing.after, plainText(body)))
        const box = typing.host.firstElementChild as HTMLElement | null
        if (box) grow(box)
      }}
      onDone={(body) => { const v = putSlice(typing.before, typing.after, plainText(body)); api.current?.done(typing.at, v === typing.drawn ? '' : v) }}
      onStop={stop} />,
    typing.host)

  return {start, aim, onTo, begin, editor, drawn, kbPad}
}

/** The look of what can be typed in: the cursor says so, nothing is drawn until it is. */
export const WORDS_CSS = `[data-words-at]{cursor:text}
.hand-ov .hb.wd{cursor:text}.hand-ov .hb.wd:hover{background:none}.hand-ov .hb.wd:hover:not(.ov):not(.sel) .nm{opacity:0}
[data-typing],[data-typing] *{-webkit-user-select:text!important;user-select:text!important;cursor:text!important;pointer-events:auto!important}`
