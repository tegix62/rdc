/*
  The composer's live preview: the client's own drawing code (compose + render,
  src/lib/rooms/deck) laid into an iframe that carries the room's stylesheet,
  so what Chris sees is what the client sees. Desktop is the pages stacked;
  phone is the phone column at phone width.
*/
import {useCallback, useEffect, useRef, useState} from 'react'
import {fitRoomBaselines} from '../../../src/lib/rooms/deck/baseline'
import {renderPages, renderPhone, type Ctx} from '../../../src/lib/rooms/deck/render'
import type {Page, HandPage} from '../../../src/lib/rooms/deck/types'
import type {BlockSpec} from '../../../src/lib/rooms/deck/blocks'
import {moveHandBox, resizeHandBox, resizeHandCorner, overlaps} from '../../../src/lib/rooms/deck/hand'
import {stretchWith, unstretchWith, LATTICES, M, type LatticeName} from '../../../src/lib/rooms/deck/grid'
import roomCss from '../../../src/styles/room.css?raw'
import {passUndoKeys} from '../undo'
import {useDrag} from '../useDrag'
import {freeSpace} from './spaceKey'
import {HOLD_MS, TAP_PX} from '../pages/hold'
import {markPageWords, markPhoneWords, useTypeOnPreview, wordsAt, WORDS_CSS, type Aim, type PreviewWords} from './previewWords'
import {COLOR, FAINT} from '../look'

const TOKENS = `:root{--color-navy:${COLOR.navy};--color-navy-dark:${COLOR.navyDark};--color-white:${COLOR.white};--color-gray-light:${COLOR.gray};--color-gray:#666;--color-border:#e5e5e5;--color-ink:${COLOR.ink};
--font-heading:'Inter Tight','Helvetica Neue',Arial,sans-serif;--font-body:'Gothic A1','Helvetica Neue',Arial,sans-serif;color-scheme:light}
html,body{margin:0;background:${COLOR.white}}
.room-deck{padding-top:8px!important}
/* the preview frame is as tall as its pages, so a page fills the column's width */
.room-deck .fr{width:100%!important}
/* the baselines, when asked for: half a unit apart */
.lines .fr{background-image:repeating-linear-gradient(to bottom,rgba(0,102,255,.28) 0 1px,transparent 1px calc(100cqw / 62 / 2))}
.lines .ph{background-image:repeating-linear-gradient(to bottom,rgba(0,102,255,.28) 0 1px,transparent 1px calc(100cqw / 32 / 2))}`

const OVERLAY = `.hand-ov{position:absolute;z-index:5}
.hand-ov .hb{position:absolute;box-sizing:border-box;outline:1px dashed rgba(0,102,255,.45);cursor:move;touch-action:none}
.hand-ov .hb:hover{outline:1px solid #0066ff;background:rgba(0,102,255,.06)}
/* names and grips show on the box under the pointer, so the page itself stays readable */
.hand-ov .hb .nm,.hand-ov .hb .hd{opacity:0}.hand-ov .hb:hover .nm,.hand-ov .hb:hover .hd,.hand-ov .hb.ov .nm{opacity:1}
.hand-ov .hb.ov{outline:2px solid #e0457b}
.hand-ov .hb .nm{position:absolute;left:0;top:0;font:600 11px system-ui,sans-serif;background:#0066ff;color:${COLOR.white};padding:1px 4px;pointer-events:none}
.hand-ov .hb.ov .nm{background:#e0457b}
.hand-ov .hb.sel{outline:3px solid ${COLOR.navy}}.hand-ov .hb.sel .nm{opacity:1;background:${COLOR.navy}}
.hand-ov .hb .hd{position:absolute;background:#0066ff;touch-action:none}
.hand-ov .hd[data-h=left],.hand-ov .hd[data-h=right]{top:8px;bottom:8px;width:6px;cursor:ew-resize}
.hand-ov .hd[data-h=top],.hand-ov .hd[data-h=bottom]{left:8px;right:8px;height:6px;cursor:ns-resize}
.hand-ov .hd[data-h=left]{left:-3px}.hand-ov .hd[data-h=right]{right:-3px}.hand-ov .hd[data-h=top]{top:-3px}.hand-ov .hd[data-h=bottom]{bottom:-3px}
.hand-ov .hd[data-h=tl],.hand-ov .hd[data-h=tr],.hand-ov .hd[data-h=bl],.hand-ov .hd[data-h=br]{width:10px;height:10px}
.hand-ov .hd[data-h=tl]{left:-5px;top:-5px;cursor:nwse-resize}.hand-ov .hd[data-h=tr]{right:-5px;top:-5px;cursor:nesw-resize}
.hand-ov .hd[data-h=bl]{left:-5px;bottom:-5px;cursor:nesw-resize}.hand-ov .hd[data-h=br]{right:-5px;bottom:-5px;cursor:nwse-resize}
/* a finger has no hover: names always show, only the selected box blocks scrolling and wears grips, and they are bigger */
@media (hover:none){.hand-ov.pick .hb{touch-action:auto}.hand-ov.pick .hb.sel{touch-action:none}.hand-ov.pick .hb .nm{opacity:1}.hand-ov.pick .hb:not(.sel) .hd{display:none}.hand-ov.pick .hb.sel .hd{opacity:1}.hand-ov.pick .hd[data-h=left],.hand-ov.pick .hd[data-h=right]{width:14px;top:14px;bottom:14px}.hand-ov.pick .hd[data-h=top],.hand-ov.pick .hd[data-h=bottom]{height:14px;left:14px;right:14px}.hand-ov.pick .hd[data-h=left]{left:-7px}.hand-ov.pick .hd[data-h=right]{right:-7px}.hand-ov.pick .hd[data-h=top]{top:-7px}.hand-ov.pick .hd[data-h=bottom]{bottom:-7px}.hand-ov.pick .hd[data-h=tl],.hand-ov.pick .hd[data-h=tr],.hand-ov.pick .hd[data-h=bl],.hand-ov.pick .hd[data-h=br]{width:22px;height:22px}.hand-ov.pick .hd[data-h=tl]{left:-11px;top:-11px}.hand-ov.pick .hd[data-h=tr]{right:-11px;top:-11px}.hand-ov.pick .hd[data-h=bl]{left:-11px;bottom:-11px}.hand-ov.pick .hd[data-h=br]{right:-11px;bottom:-11px}}`

export const DOC = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Gothic+A1:wght@400;500;700&display=swap">
<style>${TOKENS}\n${roomCss}\n${OVERLAY}\n${WORDS_CSS}</style></head><body><div class="room" id="r"></div></body></html>`

/** A page being edited by hand: its boxes get handles on the preview. A dealt page gets them too: the first drag makes it hand-made. */
export type HandEdit = {/** the frame's module row height: 8 (16:9) or 10 (3:2); boxes are kept in 16:9 units and drawn stretched */ rowH?: number; /** where the field starts: 5 under a room's top line, 2 in a deck */ top?: number; /** a drawn-out area (in 16:9 units) the page is asked to fill, and where on screen to ask what it is */ onDraw?: (rect: {x: number; y: number; w: number; h: number}, at: {left: number; top: number; cell?: boolean}) => void; key: string; hand: HandPage; blocks: BlockSpec[]; lattice: LatticeName; name: (blockId: string) => string; onChange: (h: HandPage) => void; /** the box the phone's Arrange panel has selected: drawn with its name and an outline */ selected?: number; /** a finger tapped a box that is not selected: make it the selected one (a phone) */ onSelectBox?: (i: number) => void}

/** Editing the phone's own layout by touch (the Phone preview): tap a block to select it, drag the selected one to a new place in the scroll. */
export type PhoneEdit = {
  selected: string | null
  onSelect: (id: string | null) => void
  /** can this block be dragged (the cover cannot) */
  canMove: (id: string) => boolean
  onMove: (id: string, targetId: string, where: 'before' | 'after') => void
}

type Props = {
  /** typing on the page: where the words are read from and go to */
  words?: PreviewWords
  phoneEdit?: PhoneEdit | null
  edit?: HandEdit | null
  ctx: Ctx
  pages: Page[]
  phone: boolean
  lines: boolean
  /** the grid the pages are on: Lines draws its columns as well as the baseline */
  lattice?: LatticeName
  /** resolves a room file path (e.g. /files/3) to something an <img> can show */
  blob: (path: string) => Promise<string>
  roomSlug: string
  /** the page shown large (an index into pages) */
  selected: number
  onSelect: (i: number) => void
  /** something on the large page was clicked: its piece (the data-piece it draws) and the page's key */
  onPiece?: (pieceKind: string, pageKey: string, blockId?: string) => void
  /** the phone shows this update alone (the client's phone scrolls them all; the editor is about one) */
  only?: number
  /** a thumbnail was dragged: pages[from] now goes before pages[to] (to = pages.length: last) */
  onMovePage?: (from: number, to: number) => void
  /** a phone: the selected page alone, no rail */
  compact?: boolean
  /** the plus under a thumbnail in the rail: add a page after pages[i] */
  onAddAfter?: (i: number) => void
}

const RAIL = `.room-deck{padding-top:0!important}.room-deck .fr{cursor:pointer;margin-bottom:10px!important}.room-deck .fr *{pointer-events:none}
.room-deck .fr.sel{outline:3px solid #0066ff;outline-offset:-3px}
.room-deck .fr[data-order-row]{cursor:grab;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.room-deck .add-after{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:100%;height:28px;margin:-2px 0 8px;background:${COLOR.white};border:2px solid ${COLOR.navy};color:${COLOR.navy};cursor:pointer}.room-deck .add-after:hover{background:${COLOR.navy};color:${COLOR.white}}.room-deck .add-after:focus-visible{outline:2px solid ${COLOR.navy};outline-offset:2px}`

/* not instanceof: an element of a frame is not this window's Element */
const typing = (t: EventTarget | null) => !!(t as Element | null)?.closest?.('input,textarea,select,[contenteditable]')

/* Lines: the columns of the grid in use, solid, over the pages (a page is 62 units wide: the 58 of the grid and a margin of 2 each side). */
function columnsCss(name: LatticeName | undefined): string {
  const cols = LATTICES[name ?? 'six'].cols
  const edges = [...new Set(cols.flatMap((c) => [M + c.s, M + c.s + c.w]))].sort((a, b) => a - b)
  const line = (e: number) => `linear-gradient(to right,transparent calc(${e}*100%/62),${FAINT} calc(${e}*100%/62),${FAINT} calc(${e}*100%/62 + 1px),transparent calc(${e}*100%/62 + 1px))`
  return `.lines .fr{background-image:${edges.map(line).join(',')},repeating-linear-gradient(to bottom,rgba(0,102,255,.28) 0 1px,transparent 1px calc(100cqw / 62 / 2))}`
}

export function Preview({words, ctx, pages, phone, lines, lattice, blob, roomSlug, edit, selected, onSelect, onPiece, only, onMovePage, compact, onAddAfter, phoneEdit}: Props) {
  // true while words are typed on the preview: neither frame is drawn again until it stops
  const hold = useRef(false)
  const addRef = useRef(onAddAfter)
  addRef.current = onAddAfter
  const peRef = useRef<PhoneEdit | null | undefined>(phoneEdit)
  peRef.current = phoneEdit
  // one function for the life of the frame: a new one each render made the frame redraw (and fetch every picture again) on every tap
  const drawPhone = useCallback((doc: Document) => { if (peRef.current) wirePhoneEdit(doc, peRef) }, [])
  const editRef = useRef<HandEdit | null | undefined>(edit)
  editRef.current = edit
  const nav = useRef({selected, n: pages.length, onSelect})
  nav.current = {selected, n: pages.length, onSelect}
  const moveRef = useRef(onMovePage)
  moveRef.current = onMovePage
  const drag = useDrag()
  const dragRef = useRef(drag)
  dragRef.current = drag
  const railDoc = useRef<Document | null>(null)
  // the thumbnails are in a frame, so what the drag shows (the carried one, the others making room) is put on them here
  useEffect(() => {
    railDoc.current?.querySelectorAll<HTMLElement>('section.fr[data-order-row]').forEach((el) => {
      Object.assign(el.style, {position: '', zIndex: '', transform: '', transition: '', outline: '', cursor: '', touchAction: ''}, drag.look(el.dataset.key!))
    })
  })
  const sel = pages[Math.max(0, Math.min(selected, pages.length - 1))]

  // up and down step through the pages, wherever the focus is but a field
  const onKey = useCallback((e: KeyboardEvent) => {
    if (typing(e.target) || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    const {selected: s, n, onSelect: go} = nav.current
    const next = Math.max(0, Math.min(n - 1, s + (e.key === 'ArrowUp' ? -1 : 1)))
    if (next === s) return
    e.preventDefault()
    go(next)
  }, [])
  useEffect(() => {
    if (phone) return
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phone, onKey])

  const shownCtx = phone && only != null ? {...ctx, updates: ctx.updates.filter((u) => u.number === only)} : ctx
  const mark = (doc: Document) => (phone ? markPhoneWords(doc, shownCtx, words) : markPageWords(doc, pages, ctx, words))
  const deckHtml = phone ? null : renderPages(pages, ctx, {inert: true})
  if (phone) {
    return <DeckFrame key="phone" data="preview" words={words} mark={mark} hold={hold} html={`<div class="room-phone">${renderPhone(shownCtx)}</div>`} lines={lines} blob={blob} roomSlug={roomSlug} width={390}
      css={`[data-bid]>.c6:not(.pcover){outline-offset:0!important}[data-bid]>:has([data-typing]){outline:0!important}[data-bid]{-webkit-touch-callout:none}[data-bid] *{-webkit-user-select:none;user-select:none}[data-bid] img{-webkit-user-drag:none;user-drag:none}[data-bid]>*{cursor:pointer}${phoneEdit?.selected ? `[data-bid="${CSS.escape(phoneEdit.selected)}"]>*{outline:3px solid ${COLOR.navy};outline-offset:-3px}` : ''}`}
      draw={drawPhone} />
  }
  return (
    <div style={{display: 'flex', gap: 12, alignItems: 'flex-start'}}>
      {/* compact (a phone): the large page only, no rail of thumbnails */}
      {!compact && (
      <div data-rail-col style={{width: 170, flex: 'none', position: 'sticky', top: 0, maxHeight: 'calc(100vh - 120px)', overflow: 'auto'}}>
        <DeckFrame data="rail" title="Pages" hold={hold} html={renderPages(pages, ctx)} lines={false} blob={blob} roomSlug={roomSlug} css={RAIL} width="100%" onKey={onKey}
          draw={(doc) => {
            doc.querySelectorAll<HTMLElement>('section.fr').forEach((el, i) => {
              el.classList.toggle('sel', el.dataset.key === sel?.key)
              el.title = `Page ${i + 1}`
              el.addEventListener('click', () => { if (!dragRef.current.ended()) nav.current.onSelect(i) })
              // the plus under the thumbnail: a new page after this one (a drawn plus, no words on it)
              if (addRef.current) {
                const b = doc.createElement('button')
                b.type = 'button'
                b.className = 'add-after'
                b.title = `Add a page after page ${i + 1}`; b.setAttribute('aria-label', b.title)
                b.setAttribute('data-add-after', String(i))
                b.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>'
                b.addEventListener('click', () => addRef.current?.(i))
                el.after(b)
              }
              if (i === 0) return // the cover stays first
              // carried as the block list's blocks are (useDrag): a mouse at once, a finger held still a moment
              const key = el.dataset.key!
              el.setAttribute('data-order-row', '')
              el.addEventListener('dragstart', (ev) => ev.preventDefault())
              el.addEventListener('pointerdown', (ev) => {
                const keys = pages.slice(1).map((p) => p.key)
                dragRef.current.on(key, keys, (next, moved) => {
                  const from = pages.findIndex((p) => p.key === moved), now = next.indexOf(moved) + 1
                  moveRef.current?.(from, now > from ? now + 1 : now) // "before pages[to]", as the move counts
                }).onPointerDown(ev as any)
              })
            })
            const live = doc as any
            railDoc.current = doc
            // while a thumbnail is carried the finger does not scroll, and a held one brings up no menu of the phone's
            if (!live.__wired) {
              live.__wired = true
              doc.addEventListener('touchmove', (ev) => { if (dragRef.current.holding() && ev.cancelable) ev.preventDefault() }, {passive: false})
              doc.addEventListener('contextmenu', (ev) => ev.preventDefault())
            }
            // the rail alone scrolls to the picked page: scrollIntoView would move the whole Studio under the pointer
            const on = doc.querySelector<HTMLElement>('section.fr.sel')
            const col = doc.defaultView?.frameElement?.closest<HTMLElement>('[data-rail-col]')
            if (on && col) col.scrollTop = Math.min(on.offsetTop, Math.max(col.scrollTop, on.offsetTop + on.offsetHeight - col.clientHeight))
          }} />
      </div>
      )}
      <div style={{flex: 1, minWidth: 0}}>
        <DeckFrame key="pages" data="preview" words={words} mark={mark} hold={hold} html={deckHtml!} lines={lines} blob={blob} roomSlug={roomSlug} width="100%" onKey={onKey} onPiece={onPiece}
          css={`.room-deck .fr iframe{pointer-events:none}${columnsCss(lattice)}${sel ? `.room-deck .fr:not([data-key="${CSS.escape(sel.key)}"]){display:none}` : ''}`}
          draw={(doc) => { if (edit && sel && edit.key === sel.key) drawHandles(doc, sel, editRef) }} />
      </div>
    </div>
  )
}

/** The pictures of a room are behind the admin login: read as the Studio, not by the frame. */
export function roomPictures(root: HTMLElement, roomSlug: string, blob: Props['blob']): Promise<unknown>[] {
  const prefix = `/for/${roomSlug}/`
  const got: Promise<unknown>[] = []
  for (const img of root.querySelectorAll<HTMLImageElement>('img')) {
    const src = img.getAttribute('src') || ''
    if (!src.startsWith(prefix)) continue
    img.removeAttribute('src')
    const one = blob(src.slice(prefix.length - 1)).then((u) => { img.src = u })
    one.catch(() => {}) // who draws a page to look at leaves the space empty; a PDF asks (deck/pdf.ts)
    got.push(one)
  }
  return got
}

/** One iframe with the room's stylesheet, drawn with the given html; pictures behind the admin login are fetched as the Studio. */
function DeckFrame({words, mark, hold, data, title, html, lines, blob, roomSlug, css = '', width, draw, onKey, onPiece}: {
  words?: PreviewWords; mark?: (doc: Document) => void; hold?: {current: boolean}
  data: 'preview' | 'rail'; title?: string; html: string; lines: boolean; blob: Props['blob']; roomSlug: string; css?: string; width: number | string
  draw?: (doc: Document) => void; onKey?: (e: KeyboardEvent) => void; onPiece?: (pieceKind: string, pageKey: string, blockId?: string) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const drawRef = useRef(draw)
  drawRef.current = draw
  const markRef = useRef(mark)
  markRef.current = mark
  const {start, aim, onTo, begin, editor, drawn, kbPad} = useTypeOnPreview(words, frame, hold)
  /* a press on the frame that ends the typing elsewhere: drawing it again before the press is over would lose the click */
  const press = useRef({down: false, owed: false})
  const [again, setAgain] = useState(0)
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!ready || !doc || data !== 'rail') return
    const down = () => { press.current.down = true }
    const up = () => setTimeout(() => { press.current.down = false; if (press.current.owed) { press.current.owed = false; setAgain((n) => n + 1) } })
    doc.addEventListener('pointerdown', down, true)
    for (const n of ['pointerup', 'pointercancel']) doc.addEventListener(n, up, true)
    return () => { doc.removeEventListener('pointerdown', down, true); for (const n of ['pointerup', 'pointercancel']) doc.removeEventListener(n, up, true) }
  }, [ready, data])

  useEffect(() => {
    const f = frame.current
    if (!f || !ready || hold?.current) return
    if (press.current.down) { press.current.owed = true; return }
    const doc = f.contentDocument!
    const root = doc.getElementById('r')!
    let st = doc.getElementById('extra')
    if (!st) { st = doc.createElement('style'); st.id = 'extra'; doc.head.appendChild(st) }
    st.textContent = css
    root.className = `room${lines ? ' lines' : ''}`
    root.innerHTML = html.startsWith('<div class="room-phone">') ? html : `<div class="room-deck">${html}</div>`
    const fit = () => {
      fitRoomBaselines(root)
      f.style.height = `${Math.ceil(root.getBoundingClientRect().bottom + 8)}px`
    }
    fit()
    Object.assign(doc, {__type: start, __aim: aim, __onTo: onTo})
    markRef.current?.(doc)
    drawRef.current?.(doc)
    queueMicrotask(begin) // not inside the drawing itself: React would put the typing off
    ;(doc as any).fonts?.ready.then(() => { if (hold?.current) return; fit() })
    roomPictures(root, roomSlug, blob)
  }, [html, lines, ready, blob, roomSlug, draw, drawn, again]) // eslint-disable-line react-hooks/exhaustive-deps

  // the style changes without drawing the page again (choosing a block must not make every picture load afresh)
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!ready || !doc) return
    let st = doc.getElementById('extra')
    if (!st) { st = doc.createElement('style'); st.id = 'extra'; doc.head.appendChild(st) }
    st.textContent = css
  }, [css, ready])

  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!ready || !doc || !onKey) return
    doc.addEventListener('keydown', onKey)
    return () => doc.removeEventListener('keydown', onKey)
  }, [ready, onKey])

  useEffect(() => { const f = frame.current; if (ready && f?.contentDocument) return passUndoKeys(f.contentDocument, f, freeSpace) }, [ready])

  // a click on a piece of the page goes to the block behind it
  const pieceRef = useRef(onPiece)
  pieceRef.current = onPiece
  useEffect(() => {
    const doc = frame.current?.contentDocument as (Document & {__ended?: boolean}) | null | undefined
    if (!ready || !doc) return
    // a press that began while words were being typed ends the typing; on other words of his it goes on there
    let from = {x: 0, y: 0}, next: Aim | null = null
    const down = (e: PointerEvent) => {
      from = {x: e.clientX, y: e.clientY}
      doc.__ended = !!hold?.current && !(e.target as HTMLElement).closest?.('[data-typing]')
      next = doc.__ended ? aim(e.clientX, e.clientY) : null
    }
    // the typing ends with the click, not before: the page drawn afresh under a press would lose the click
    const hold1 = (e: MouseEvent) => { if (next) e.preventDefault() }
    const click = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest?.('[data-typing]')) return
      if (doc.__ended) { if (!next || !onTo(next)) (doc.activeElement as HTMLElement | null)?.blur(); return }
      // an overlay (the drag handles) may sit over the piece: look through to what is under the pointer
      const under = doc.elementsFromPoint(e.clientX, e.clientY) as HTMLElement[]
      // a click on his own words types there (a drag that ends over them does not)
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < 5 && start(e.clientX, e.clientY)) return
      const box = under.find((x) => x.dataset?.block) // a hand page's box already names its block
      const piece = under.find((x) => x.dataset?.piece)
      const fr = (piece ?? box)?.closest<HTMLElement>('section.fr') ?? under.find((x) => x.matches?.('section.fr'))
      if (box) pieceRef.current?.('', fr?.dataset.key ?? '', box.dataset.block)
      else if (piece && fr) pieceRef.current?.(piece.dataset.piece!, fr.dataset.key!)
    }
    doc.addEventListener('pointerdown', down, true)
    doc.addEventListener('mousedown', hold1)
    doc.addEventListener('click', click)
    return () => { doc.removeEventListener('pointerdown', down, true); doc.removeEventListener('mousedown', hold1); doc.removeEventListener('click', click) }
  }, [ready, !!onPiece])

  // the room's width decides its type size: fit again whenever it changes
  useEffect(() => {
    const f = frame.current
    if (!f || !ready || typeof ResizeObserver === 'undefined') return
    const root = f.contentDocument!.getElementById('r')!
    let w = -1
    let raf = 0
    // refit on the next frame, not inside the observer: resizing the frame while it reports made WebKit warn of a resize loop
    const ro = new ResizeObserver(() => {
      if (root.clientWidth === w || hold?.current) return
      w = root.clientWidth
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        fitRoomBaselines(root)
        f.style.height = `${Math.ceil(root.getBoundingClientRect().bottom + 8)}px`
      })
    })
    ro.observe(root)
    return () => { ro.disconnect(); cancelAnimationFrame(raf) }
  }, [ready])

  const attr = data === 'rail' ? {'data-rail': ''} : {'data-preview': ''}
  return (
    <>
    {editor}
    <iframe
      ref={frame}
      {...attr}
      title={title ?? 'Preview'}
      srcDoc={DOC}
      onLoad={() => setReady(true)}
      style={{border: data === 'rail' ? 0 : `1px solid ${COLOR.ink}`, width, maxWidth: '100%', height: 300, display: 'block', margin: '0 auto', background: COLOR.white, boxSizing: 'border-box', minHeight: data === 'rail' ? 'calc(100vh - 160px)' : undefined, marginBottom: kbPad || undefined}}
    />
    </>
  )
}

/** Handles over the hand page: the middle moves a box, an edge or corner resizes it. Units are the frame's (62 across). */
function drawHandles(doc: Document, page: Page | undefined, ref: {current: HandEdit | null | undefined}) {
  const e = ref.current
  const sec = page && doc.querySelector<HTMLElement>(`section.fr[data-key="${CSS.escape(page.key)}"]`)
  if (!e || !page || !sec) return
  // pages are inert, so the handles sit beside them in the deck, laid over the page by its measured place
  const deck = sec.parentElement!
  deck.style.position = 'relative'
  const ov = doc.createElement('div')
  // with the phone's Arrange panel open (a box is selected) a finger selects first, and only the selected box takes a drag
  ov.className = e.onSelectBox && e.selected !== undefined ? 'hand-ov pick' : 'hand-ov'
  ov.setAttribute('data-hand-ov', '')
  ov.style.cssText = `left:${sec.offsetLeft}px;top:${sec.offsetTop}px;width:${sec.offsetWidth}px;height:${sec.offsetHeight}px`
  const unit = () => sec.clientWidth / 62
  const rowH = e.rowH ?? 8
  const top = e.top ?? 5
  const frameH = rowH < 10 ? 35 : 41
  // heights in the frame being drawn and the 16:9 units the boxes are kept in
  const toFrame = (y: number) => stretchWith(rowH, y)
  const fromFrame = (y: number) => unstretchWith(rowH, y)
  const marked = new Set(overlaps(e.hand, e.blocks))
  e.hand.boxes.forEach((b, i) => {
    const el = doc.createElement('div')
    const piece = page.lay.find((l) => l.R.x - 2 === b.x && l.R.y - top === b.y)
    const spec = e.blocks.find((x) => x.id === b.block)
    el.className = `hb${marked.has(i) ? ' ov' : ''}${e.selected === i ? ' sel' : ''}${['words', 'note', 'next'].includes(spec?.type ?? '') ? ' wd' : ''}`
    el.setAttribute('data-hbox', String(i))
    el.style.cssText = `left:${((b.x + 2) / 62) * 100}%;top:${((toFrame(b.y) + top) / frameH) * 100}%;width:${(b.w / 62) * 100}%;height:${((toFrame(b.y + b.h) - toFrame(b.y)) / frameH) * 100}%`
    el.innerHTML = `<span class="nm">${(e.name(b.block) || '').replace(/</g, '&lt;')}${piece?.continues ? ', continues' : ''}</span>` +
      ['left', 'right', 'top', 'bottom', 'tl', 'tr', 'bl', 'br'].map((h) => `<i class="hd" data-h="${h}"></i>`).join('')
    el.dataset.type = spec?.type ?? ''
    if (b.block) el.dataset.block = b.block
    el.addEventListener('pointerdown', (ev) => {
      if (ev.button) return
      // a finger on a box that is not selected selects it; the page still scrolls under the finger
      if (ev.pointerType === 'touch' && e.onSelectBox && e.selected !== undefined && e.selected !== i) {
        const tap = () => { el.removeEventListener('pointerup', tap); ref.current?.onSelectBox?.(i) }
        el.addEventListener('pointerup', tap)
        el.addEventListener('pointercancel', () => el.removeEventListener('pointerup', tap), {once: true})
        return
      }
      ev.preventDefault()
      const grip = (ev.target as HTMLElement).dataset.h ?? ''
      const x0 = ev.clientX, y0 = ev.clientY
      try { el.setPointerCapture(ev.pointerId) } catch { /* no active pointer: the events still reach this box */ }
      const move = (m: PointerEvent) => { if (!grip) el.style.transform = `translate(${m.clientX - x0}px,${m.clientY - y0}px)` }
      // the browser took the gesture (a pan, a call): put the box back and drop the listeners, so a later tap is not mistaken for this drag
      const cancel = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); el.style.transform = '' }
      const up = (u: PointerEvent) => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerup', up)
        el.removeEventListener('pointercancel', cancel)
        el.style.transform = ''
        if (Math.hypot(u.clientX - x0, u.clientY - y0) < 5) return // a click, not a drag
        const k = unit()
        const cur = ref.current!
        // pointer travel in frame units; a box's own heights are in 16:9 units, so each edge is mapped back through its own place
        const dxf = (u.clientX - x0) / k, dyf = (u.clientY - y0) / k
        const dx = dxf
        const b0 = cur.hand.boxes[i]
        const top = fromFrame(toFrame(b0.y) + dyf) - b0.y, bot = fromFrame(toFrame(b0.y + b0.h) + dyf) - (b0.y + b0.h)
        const dy = !grip ? top : grip === 'top' || grip === 'tl' || grip === 'tr' ? top : bot
        const h = !grip ? moveHandBox(cur.hand, cur.blocks, i, dx, dy, cur.lattice)
          : grip.length === 2 ? resizeHandCorner(cur.hand, cur.blocks, i, grip as 'tl', dx, dy, cur.lattice)
          : resizeHandBox(cur.hand, cur.blocks, i, grip as 'left', grip === 'left' || grip === 'right' ? dx : dy, cur.lattice)
        if (h !== cur.hand) cur.onChange(h)
      }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', cancel)
    })
    ov.appendChild(el)
  })
  // a click or a tap on the empty page asks what goes there, in the cell it landed on (a box two columns wide, one row tall)
  const askAt = (clientX: number, clientY: number) => {
    const r = ov.getBoundingClientRect()
    const x = (clientX - r.left) / unit() - 2
    const y = fromFrame((clientY - r.top) / (ov.clientHeight / frameH) - top)
    const fr = doc.defaultView?.frameElement?.getBoundingClientRect()
    ref.current?.onDraw?.({x: x - 9, y: y - 4, w: 18, h: 8}, {left: (fr?.left ?? 0) + clientX, top: (fr?.top ?? 0) + clientY, cell: true})
  }
  // a finger drags the page, so on a touch screen a tap is the way in (the mouse and pen do it on pointer up, below)
  ov.addEventListener('click', (ev) => {
    if (ev.target !== ov || !ref.current?.onDraw || wordsAt(doc, ev.clientX, ev.clientY)) return
    const touch = (ev as PointerEvent).pointerType === 'touch' || !!doc.defaultView?.matchMedia('(hover: none)').matches
    if (touch) askAt(ev.clientX, ev.clientY)
  })
  // drag out an area on the empty page: a rubber band, then the page is asked what goes there (a mouse or pen; a finger scrolls)
  ov.style.cursor = 'crosshair'
  // words he wrote that no box covers are typed in, not drawn over
  ov.addEventListener('pointermove', (ev) => { ov.style.cursor = ev.target === ov && wordsAt(doc, ev.clientX, ev.clientY) ? 'text' : 'crosshair' })
  ov.addEventListener('pointerdown', (ev) => {
    if (ev.target !== ov || ev.button || ev.pointerType === 'touch' || !ref.current?.onDraw || wordsAt(doc, ev.clientX, ev.clientY)) return
    ev.preventDefault()
    const r = ov.getBoundingClientRect()
    const x0 = ev.clientX - r.left, y0 = ev.clientY - r.top
    const band = doc.createElement('div')
    band.className = 'band'
    band.style.cssText = `position:absolute;left:${x0}px;top:${y0}px;width:0;height:0;border:2px solid ${COLOR.navy};background:${COLOR.white};box-sizing:border-box;pointer-events:none;z-index:6`
    ov.appendChild(band)
    try { ov.setPointerCapture(ev.pointerId) } catch { /* the events still arrive */ }
    const rect = (m: PointerEvent) => { const x = Math.min(x0, m.clientX - r.left), y = Math.min(y0, m.clientY - r.top); return {x, y, w: Math.abs(m.clientX - r.left - x0), h: Math.abs(m.clientY - r.top - y0)} }
    const move = (m: PointerEvent) => { const b = rect(m); band.style.cssText += `;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px` }
    const end = () => { ov.removeEventListener('pointermove', move); ov.removeEventListener('pointerup', up); ov.removeEventListener('pointercancel', cancel) }
    const cancel = () => { end(); band.remove() }
    const up = (u: PointerEvent) => {
      end()
      band.remove()
      const b = rect(u)
      const k = unit()
      const fy = ov.clientHeight / frameH
      // from pixels to the frame's units, then the field's (2 across, `top` down), then 16:9 units
      const x = b.x / k - 2, w = b.w / k
      const y1 = fromFrame(b.y / fy - top), y2 = fromFrame((b.y + b.h) / fy - top)
      if (w < 3 || y2 - y1 < 3) { askAt(u.clientX, u.clientY); return } // a click, not an area: one cell where it landed
      const fr = doc.defaultView?.frameElement?.getBoundingClientRect()
      ref.current?.onDraw?.({x, y: y1, w, h: y2 - y1}, {left: (fr?.left ?? 0) + u.clientX, top: (fr?.top ?? 0) + u.clientY})
    }
    ov.addEventListener('pointermove', move)
    ov.addEventListener('pointerup', up)
    ov.addEventListener('pointercancel', cancel)
  })
  deck.appendChild(ov)
}


/**
 * The Phone preview is touched like the pages are: a tap picks the block under the finger, a second tap (or a tap off any
 * block) puts it down. A block is carried by a mouse at once, by a finger held still a moment (a swipe scrolls), and the
 * page is carried along while it is near the top or foot of the screen. Wired once on the frame; it reads the latest props.
 */
function wirePhoneEdit(doc: Document, ref: {current: PhoneEdit | null | undefined}) {
  const live = doc as any
  if (live.__pe) return
  live.__pe = true
  const win = doc.defaultView!
  const wrap = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.('[data-bid]') as HTMLElement | null
  // iOS sends no click for a tap on text or a picture, so a tap is read from the finger itself: down and up in the same place, quickly
  doc.addEventListener('click', (ev) => { if (wrap(ev.target) || (ev.target as HTMLElement | null)?.closest?.('a')) ev.preventDefault() }, true) // a link or a button in the preview is not for pressing while editing
  doc.addEventListener('dragstart', (ev) => { if (wrap(ev.target)) ev.preventDefault() }) // not the browser's own picture drag
  // while a block is carried the finger does not scroll; and a held picture brings up no menu of the phone's
  doc.addEventListener('touchmove', (ev) => { if (live.__carried && ev.cancelable) ev.preventDefault() }, {passive: false})
  doc.addEventListener('contextmenu', (ev) => { if (wrap(ev.target)) ev.preventDefault() })
  doc.addEventListener('pointerdown', (ev) => {
    const pe = ref.current
    if (!pe || ev.button) return
    const w = wrap(ev.target)
    const x0 = ev.clientX, y0 = ev.clientY, t0 = Date.now(), id = w?.dataset.bid
    // a press that began while words were being typed ends the typing, and goes on in other words of his (one inside them is the cursor's)
    const inWords = !!(ev.target as HTMLElement).closest('[data-typing]')
    const busy = !!doc.querySelector('[data-typing]')
    let timer: number | undefined
    let carrying = false
    const off = () => {
      win.clearTimeout(timer)
      doc.removeEventListener('pointerup', done)
      doc.removeEventListener('pointercancel', off)
      doc.removeEventListener('pointermove', far)
    }
    const lift = (first?: PointerEvent) => { off(); carrying = true; carry(doc, ref, w!, ev, first) }
    const far = (m: PointerEvent) => {
      if (m.pointerId !== ev.pointerId) return
      const d = Math.hypot(m.clientX - x0, m.clientY - y0)
      if (ev.pointerType !== 'mouse') { if (d > 8) win.clearTimeout(timer) } // a swipe: it scrolls
      else if (d > TAP_PX) lift(m)
    }
    const done = (u: PointerEvent) => {
      off()
      if (carrying) return
      if (Math.hypot(u.clientX - x0, u.clientY - y0) > 10 || Date.now() - t0 > 600) return
      if (inWords) return
      if (!id) { if (!busy) ref.current?.onSelect(null); return }
      const next: Aim | null = busy ? live.__aim?.(u.clientX, u.clientY) : null
      if (busy && !next) { (doc.activeElement as HTMLElement | null)?.blur(); return }
      const tapped = () => {
        const cur = ref.current
        if (next) { if (live.__onTo(next, () => ref.current?.onSelect(id))) cur?.onSelect(null); return }
        // a tap on his own words types there, with nothing over them; the block is picked (to be moved) when the typing stops
        if (live.__type?.(u.clientX, u.clientY, () => ref.current?.onSelect(id))) cur?.onSelect(null)
        else cur?.onSelect(cur.selected === id ? null : id)
      }
      if (u.pointerType !== 'touch' || !wordsAt(doc, u.clientX, u.clientY)) return tapped()
      // a finger on words: at the touch's own end, and no stand-in mouse press after it, which would take the cursor back out
      doc.addEventListener('touchend', (t) => { t.preventDefault(); tapped() }, {once: true, passive: false})
    }
    doc.addEventListener('pointerup', done)
    doc.addEventListener('pointercancel', off)
    if (!w || busy || !pe.canMove(id!)) return
    doc.addEventListener('pointermove', far)
    if (ev.pointerType !== 'mouse') timer = win.setTimeout(() => lift(), HOLD_MS)
  })
}

const span = (w: HTMLElement) => {
  const rs = [...w.children].map((k) => k.getBoundingClientRect()).filter((r) => r.height > 0)
  return rs.length ? {top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom))} : {top: 0, bottom: 0}
}

/* The block in the hand: it follows the pointer until it is let go, before the first other block whose middle is below it. */
function carry(doc: Document, ref: {current: PhoneEdit | null | undefined}, w: HTMLElement, press: PointerEvent, first?: PointerEvent) {
  const live = doc as any
  const win = doc.defaultView!
  const id = w.dataset.bid!
  const frame = win.frameElement as HTMLElement | null
  const top = () => (frame ? frame.getBoundingClientRect().top : 0)
  const kids = [...w.children] as HTMLElement[]
  const start = top() + press.clientY
  let last = start
  let moved = false
  live.__carried = true
  if (ref.current?.selected !== id) ref.current?.onSelect(id) // the one carried is the one picked
  const apply = () => {
    if (Math.abs(last - start) > TAP_PX) moved = true
    // the frame is carried up the screen as the page scrolls: the finger's place in the page takes that up
    const dy = last - top() - press.clientY
    kids.forEach((k) => { k.style.transform = `translateY(${dy}px)`; k.style.position = 'relative'; k.style.zIndex = '40'; k.style.opacity = '.85' })
  }
  // what scrolls the page: the window on a phone, the Rooms pane on a desktop
  const scroller = (() => {
    for (let el = frame?.parentElement ?? null; el; el = el.parentElement) {
      const o = win.parent.getComputedStyle(el).overflowY
      if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight) return el
    }
    return null
  })()
  const tick = setInterval(() => {
    const box = scroller ? scroller.getBoundingClientRect() : {top: 0, bottom: win.parent.innerHeight}
    const bottomBar = scroller ? 0 : 60 // the phone's bottom bar
    const dir = last < box.top + 110 ? -1 : last > box.bottom - 110 - bottomBar ? 1 : 0
    if (!dir || !moved) return
    if (scroller) scroller.scrollBy(0, dir * 14); else win.parent.scrollBy(0, dir * 14)
    apply()
  }, 16)
  const move = (m: PointerEvent) => { if (m.pointerId === press.pointerId) { last = top() + m.clientY; apply() } }
  const stop = () => {
    clearInterval(tick)
    doc.removeEventListener('pointermove', move)
    doc.removeEventListener('pointerup', up)
    doc.removeEventListener('pointercancel', stop)
    live.__carried = false
    kids.forEach((k) => { k.style.transform = ''; k.style.position = ''; k.style.zIndex = ''; k.style.opacity = '' })
  }
  const up = (u: PointerEvent) => {
    if (u.pointerId !== press.pointerId) return
    last = top() + u.clientY
    const y = last - top()
    const was = moved
    stop()
    if (!was) return
    const others = [...doc.querySelectorAll<HTMLElement>('[data-bid]')].filter((o) => o.dataset.bid !== id).map((o) => ({id: o.dataset.bid!, ...span(o)}))
    const below = others.find((o) => (o.top + o.bottom) / 2 > y)
    if (below) ref.current?.onMove(id, below.id, 'before')
    else if (others.length) ref.current?.onMove(id, others[others.length - 1].id, 'after')
  }
  doc.addEventListener('pointermove', move)
  doc.addEventListener('pointerup', up)
  doc.addEventListener('pointercancel', stop)
  if (first) move(first)
}
