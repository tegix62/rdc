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
import {FORMATS, stretchIn, unstretchIn, type LatticeName} from '../../../src/lib/rooms/deck/grid'
import roomCss from '../../../src/styles/room.css?raw'

const TOKENS = `:root{--color-navy:#002885;--color-navy-dark:#001c5e;--color-white:#fff;--color-gray-light:#f4f4f4;--color-gray:#666;--color-border:#e5e5e5;--color-ink:#1a1a1a;
--font-heading:'Inter Tight','Helvetica Neue',Arial,sans-serif;--font-body:'Gothic A1','Helvetica Neue',Arial,sans-serif;color-scheme:light}
html,body{margin:0;background:#fff}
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
.hand-ov .hb .nm{position:absolute;left:0;top:0;font:600 11px system-ui,sans-serif;background:#0066ff;color:#fff;padding:1px 4px;pointer-events:none}
.hand-ov .hb.ov .nm{background:#e0457b}
.hand-ov .hb.sel{outline:3px solid #002885}.hand-ov .hb.sel .nm{opacity:1;background:#002885}
.hand-ov .hb .hd{position:absolute;background:#0066ff;touch-action:none}
.hand-ov .hd[data-h=left],.hand-ov .hd[data-h=right]{top:8px;bottom:8px;width:6px;cursor:ew-resize}
.hand-ov .hd[data-h=top],.hand-ov .hd[data-h=bottom]{left:8px;right:8px;height:6px;cursor:ns-resize}
.hand-ov .hd[data-h=left]{left:-3px}.hand-ov .hd[data-h=right]{right:-3px}.hand-ov .hd[data-h=top]{top:-3px}.hand-ov .hd[data-h=bottom]{bottom:-3px}
.hand-ov .hd[data-h=tl],.hand-ov .hd[data-h=tr],.hand-ov .hd[data-h=bl],.hand-ov .hd[data-h=br]{width:10px;height:10px}
.hand-ov .hd[data-h=tl]{left:-5px;top:-5px;cursor:nwse-resize}.hand-ov .hd[data-h=tr]{right:-5px;top:-5px;cursor:nesw-resize}
.hand-ov .hd[data-h=bl]{left:-5px;bottom:-5px;cursor:nesw-resize}.hand-ov .hd[data-h=br]{right:-5px;bottom:-5px;cursor:nwse-resize}`

const DOC = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Gothic+A1:wght@400;500;700&display=swap">
<style>${TOKENS}\n${roomCss}\n${OVERLAY}</style></head><body><div class="room" id="r"></div></body></html>`

/** A page being edited by hand: its boxes get handles on the preview. A dealt page gets them too: the first drag makes it hand-made. */
export type HandEdit = {key: string; hand: HandPage; blocks: BlockSpec[]; lattice: LatticeName; name: (blockId: string) => string; onChange: (h: HandPage) => void; /** the box the phone's Arrange panel has selected: drawn with its name and an outline */ selected?: number}

type Props = {
  edit?: HandEdit | null
  ctx: Ctx
  pages: Page[]
  phone: boolean
  lines: boolean
  /** resolves a room file path (e.g. /files/3) to something an <img> can show */
  blob: (path: string) => Promise<string>
  roomSlug: string
  /** the page shown large (an index into pages) */
  selected: number
  onSelect: (i: number) => void
  /** something on the large page was clicked: its piece (the data-piece it draws) and the page's key */
  onPiece?: (pieceKind: string, pageKey: string, blockId?: string) => void
  /** the phone preview: a touch on a block (its id), and the one that is selected */
  onPhoneBlock?: (blockId: string) => void
  phoneSel?: string | null
  /** the phone shows this update alone (the client's phone scrolls them all; the editor is about one) */
  only?: number
  /** a thumbnail was dragged: pages[from] now goes before pages[to] (to = pages.length: last) */
  onMovePage?: (from: number, to: number) => void
  /** a phone: the selected page alone, no rail */
  compact?: boolean
}

const RAIL = `.room-deck{padding-top:0!important}.room-deck .fr{cursor:pointer;margin-bottom:10px!important}.room-deck .fr *{pointer-events:none}
.room-deck .fr.sel{outline:3px solid #0066ff;outline-offset:-3px}
.room-deck .fr[draggable=true]{cursor:grab}.room-deck .fr.dragging{opacity:.35}
.room-deck .fr.drop-before{box-shadow:0 -7px 0 -1px #0066ff}.room-deck .fr.drop-after{box-shadow:0 7px 0 -1px #0066ff}`

const typing = (t: EventTarget | null) => !!t && t instanceof Element && !!t.closest('input,textarea,select,[contenteditable="true"]')

export function Preview({ctx, pages, phone, lines, blob, roomSlug, edit, selected, onSelect, onPiece, only, onMovePage, compact, onPhoneBlock, phoneSel}: Props) {
  const editRef = useRef<HandEdit | null | undefined>(edit)
  editRef.current = edit
  const nav = useRef({selected, n: pages.length, onSelect})
  nav.current = {selected, n: pages.length, onSelect}
  const moveRef = useRef(onMovePage)
  moveRef.current = onMovePage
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

  const deckHtml = phone ? null : renderPages(pages, ctx, {inert: true})
  if (phone) {
    const mark = !!onPhoneBlock
    return <DeckFrame data="preview" html={`<div class="room-phone">${renderPhone(only == null ? ctx : {...ctx, updates: ctx.updates.filter((u) => u.number === only)}, {mark})}</div>`} lines={lines} blob={blob} roomSlug={roomSlug} width={390}
      onPhoneBlock={onPhoneBlock} css={phoneSel ? `[data-pblock="${phoneSel.replace(/["\\]/g, '')}"]>*{outline:3px solid #002885!important;outline-offset:-3px}` : ''} />
  }
  return (
    <div style={{display: 'flex', gap: 12, alignItems: 'flex-start'}}>
      {/* compact (a phone): the large page only, no rail of thumbnails */}
      {!compact && (
      <div data-rail-col style={{width: 170, flex: 'none', position: 'sticky', top: 0, maxHeight: 'calc(100vh - 120px)', overflow: 'auto'}}>
        <DeckFrame data="rail" title="Pages" html={renderPages(pages, ctx)} lines={false} blob={blob} roomSlug={roomSlug} css={RAIL} width="100%" onKey={onKey}
          draw={(doc) => {
            doc.querySelectorAll<HTMLElement>('section.fr').forEach((el, i) => {
              el.classList.toggle('sel', el.dataset.key === sel?.key)
              el.title = `Page ${i + 1}`
              el.addEventListener('click', () => nav.current.onSelect(i))
              if (i === 0) return // the cover stays first
              el.draggable = true
              el.addEventListener('dragstart', (ev) => { ev.dataTransfer?.setData('text/plain', String(i)); el.classList.add('dragging'); (doc as any).__from = i })
              el.addEventListener('dragend', () => { el.classList.remove('dragging'); doc.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after')) })
            })
            // the pages are drawn again after every change, but the frame stays: listeners go on the frame once and read the pages as they are now
            const live = doc as any
            live.__secs = [...doc.querySelectorAll<HTMLElement>('section.fr')]
            if (!live.__wired) {
              live.__wired = true
              const secs = () => live.__secs as HTMLElement[]
              const clear = () => secs().forEach((x) => x.classList.remove('drop-before', 'drop-after'))
              // anywhere in the rail is a drop spot (the gaps and the empty space below too): the slot is where the pointer is among the pages
              const slot = (y: number) => { const l = secs(); for (let j = 0; j < l.length; j++) { const r = l[j].getBoundingClientRect(); if (y < r.top + r.height / 2) return j } return l.length }
              const mark = (to: number) => { clear(); const l = secs(); if (to < 1 || !l.length) return; if (to < l.length) l[to].classList.add('drop-before'); else l[l.length - 1].classList.add('drop-after') }
              // the rail scrolls in the Studio around this frame, so carry it along when the pointer nears its top or bottom edge
              const carry = (ev: DragEvent) => {
                const fr = doc.defaultView?.frameElement as HTMLElement | null
                const col = fr?.closest<HTMLElement>('[data-rail-col]')
                if (!fr || !col) return
                const y = fr.getBoundingClientRect().top + ev.clientY
                const c = col.getBoundingClientRect()
                if (y < c.top + 48) col.scrollBy(0, -16)
                else if (y > c.bottom - 48) col.scrollBy(0, 16)
              }
              doc.addEventListener('dragover', (ev) => {
                if (live.__from == null) return
                ev.preventDefault()
                mark(slot(ev.clientY))
                carry(ev)
              })
              doc.addEventListener('drop', (ev) => {
                const from = live.__from as number | undefined
                if (from == null) return
                ev.preventDefault()
                clear()
                live.__from = null
                const to = slot(ev.clientY)
                if (to >= 1) moveRef.current?.(from, to)
              })
            }
            doc.querySelector<HTMLElement>('section.fr.sel')?.scrollIntoView({block: 'nearest'})
          }} />
      </div>
      )}
      <div style={{flex: 1, minWidth: 0}}>
        <DeckFrame data="preview" html={deckHtml!} lines={lines} blob={blob} roomSlug={roomSlug} width="100%" onKey={onKey} onPiece={onPiece}
          css={`.room-deck .fr iframe{pointer-events:none}${sel ? `.room-deck .fr:not([data-key="${CSS.escape(sel.key)}"]){display:none}` : ''}`}
          draw={(doc) => { if (edit && sel && edit.key === sel.key) drawHandles(doc, sel, editRef) }} />
      </div>
    </div>
  )
}

/** One iframe with the room's stylesheet, drawn with the given html; pictures behind the admin login are fetched as the Studio. */
export function DeckFrame({data, title, html, lines, blob, roomSlug, css = '', width, draw, onKey, onPiece, onPhoneBlock}: {
  data: 'preview' | 'rail'; title?: string; html: string; lines: boolean; blob: Props['blob']; roomSlug: string; css?: string; width: number | string
  draw?: (doc: Document) => void; onKey?: (e: KeyboardEvent) => void; onPiece?: (pieceKind: string, pageKey: string, blockId?: string) => void; onPhoneBlock?: (blockId: string) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const drawRef = useRef(draw)
  drawRef.current = draw

  useEffect(() => {
    const f = frame.current
    if (!f || !ready) return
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
    drawRef.current?.(doc)
    ;(doc as any).fonts?.ready.then(fit)
    const prefix = `/for/${roomSlug}`
    for (const img of root.querySelectorAll<HTMLImageElement>('img')) {
      const src = img.getAttribute('src') || ''
      if (!src.startsWith(prefix + '/')) continue
      img.removeAttribute('src')
      blob(src.slice(prefix.length)).then((u) => (img.src = u), () => {})
    }
  }, [html, css, lines, ready, blob, roomSlug, draw])

  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!ready || !doc || !onKey) return
    doc.addEventListener('keydown', onKey)
    return () => doc.removeEventListener('keydown', onKey)
  }, [ready, onKey])

  // a click on a piece of the page goes to the block behind it
  const pieceRef = useRef(onPiece)
  pieceRef.current = onPiece
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!ready || !doc || !onPiece) return
    const click = (e: MouseEvent) => {
      // an overlay (the drag handles) may sit over the piece: look through to what is under the pointer
      const under = doc.elementsFromPoint(e.clientX, e.clientY) as HTMLElement[]
      const box = under.find((x) => x.dataset?.block) // a hand page's box already names its block
      const piece = under.find((x) => x.dataset?.piece)
      const fr = (piece ?? box)?.closest<HTMLElement>('section.fr') ?? under.find((x) => x.matches?.('section.fr'))
      if (box) pieceRef.current?.('', fr?.dataset.key ?? '', box.dataset.block)
      else if (piece && fr) pieceRef.current?.(piece.dataset.piece!, fr.dataset.key!)
    }
    doc.addEventListener('click', click)
    return () => doc.removeEventListener('click', click)
  }, [ready, !!onPiece])

  // the phone preview: a touch on a block selects it
  const blockRef = useRef(onPhoneBlock)
  blockRef.current = onPhoneBlock
  useEffect(() => {
    const doc = frame.current?.contentDocument
    if (!ready || !doc || !onPhoneBlock) return
    const tap = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-pblock]')
      if (!el) return
      e.preventDefault()
      blockRef.current?.(el.dataset.pblock!)
    }
    doc.addEventListener('click', tap)
    return () => doc.removeEventListener('click', tap)
  }, [ready, !!onPhoneBlock])

  // the room's width decides its type size: fit again whenever it changes
  useEffect(() => {
    const f = frame.current
    if (!f || !ready || typeof ResizeObserver === 'undefined') return
    const root = f.contentDocument!.getElementById('r')!
    let w = -1
    let raf = 0
    // refit on the next frame, not inside the observer: resizing the frame while it reports made WebKit warn of a resize loop
    const ro = new ResizeObserver(() => {
      if (root.clientWidth === w) return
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
    <iframe
      ref={frame}
      {...attr}
      title={title ?? 'Preview'}
      srcDoc={DOC}
      onLoad={() => setReady(true)}
      style={{border: data === 'rail' ? 0 : '1px solid #1a1a1a', width, maxWidth: '100%', height: 300, display: 'block', margin: '0 auto', background: '#fff', boxSizing: 'border-box', minHeight: data === 'rail' ? 'calc(100vh - 160px)' : undefined}}
    />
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
  ov.className = 'hand-ov'
  ov.setAttribute('data-hand-ov', '')
  ov.style.cssText = `left:${sec.offsetLeft}px;top:${sec.offsetTop}px;width:${sec.offsetWidth}px;height:${sec.offsetHeight}px`
  const unit = () => sec.clientWidth / 62
  // a page in 3:2 has taller rows; the hand page is stored in 16:9's units, so positions go through the stretch and drags come back
  const f = page.format === 'standard' ? FORMATS.standard : {rh: 8, frameH: 35}
  const top = (y: number) => 5 + stretchIn(f.rh, y)
  const back = (y: number, d: number) => unstretchIn(f.rh, stretchIn(f.rh, y) + d) - y
  const marked = new Set(overlaps(e.hand, e.blocks))
  e.hand.boxes.forEach((b, i) => {
    const el = doc.createElement('div')
    const piece = page.lay.find((l) => l.R.x - 2 === b.x && Math.abs(l.R.y - top(b.y)) < 0.01)
    el.className = `hb${marked.has(i) ? ' ov' : ''}${e.selected === i ? ' sel' : ''}`
    el.setAttribute('data-hbox', String(i))
    el.style.cssText = `left:${((b.x + 2) / 62) * 100}%;top:${(top(b.y) / f.frameH) * 100}%;width:${(b.w / 62) * 100}%;height:${((top(b.y + b.h) - top(b.y)) / f.frameH) * 100}%`
    const spec = e.blocks.find((x) => x.id === b.block)
    el.innerHTML = `<span class="nm">${(e.name(b.block) || '').replace(/</g, '&lt;')}${piece?.continues ? ' · continues' : ''}</span>` +
      ['left', 'right', 'top', 'bottom', 'tl', 'tr', 'bl', 'br'].map((h) => `<i class="hd" data-h="${h}"></i>`).join('')
    el.dataset.type = spec?.type ?? ''
    if (b.block) el.dataset.block = b.block
    el.addEventListener('pointerdown', (ev) => {
      if (ev.button) return
      ev.preventDefault()
      const grip = (ev.target as HTMLElement).dataset.h ?? ''
      const x0 = ev.clientX, y0 = ev.clientY
      el.setPointerCapture(ev.pointerId)
      const move = (m: PointerEvent) => { if (!grip) el.style.transform = `translate(${m.clientX - x0}px,${m.clientY - y0}px)` }
      const up = (u: PointerEvent) => {
        el.removeEventListener('pointermove', move)
        el.removeEventListener('pointerup', up)
        el.style.transform = ''
        const k = unit()
        const dx = (u.clientX - x0) / k, dyS = (u.clientY - y0) / k
        const cur = ref.current!
        // the edge that moves decides which row the drag is measured in
        const edgeY = !grip || grip === 'top' || grip === 'tl' || grip === 'tr' ? b.y : b.y + b.h
        const dy = back(edgeY, dyS)
        const h = !grip ? moveHandBox(cur.hand, cur.blocks, i, dx, dy, cur.lattice)
          : grip.length === 2 ? resizeHandCorner(cur.hand, cur.blocks, i, grip as 'tl', dx, dy, cur.lattice)
          : resizeHandBox(cur.hand, cur.blocks, i, grip as 'left', grip === 'left' || grip === 'right' ? dx : dy, cur.lattice)
        if (h !== cur.hand) cur.onChange(h)
      }
      el.addEventListener('pointermove', move)
      el.addEventListener('pointerup', up)
    })
    ov.appendChild(el)
  })
  deck.appendChild(ov)
}
