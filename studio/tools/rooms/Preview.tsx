/*
  The composer's live preview: the client's own drawing code (compose + render,
  src/lib/rooms/deck) laid into an iframe that carries the room's stylesheet,
  so what Chris sees is what the client sees. Desktop is the pages stacked;
  phone is the phone column at phone width.
*/
import {useEffect, useRef, useState} from 'react'
import {fitRoomBaselines} from '../../../src/lib/rooms/deck/baseline'
import {renderPages, renderPhone, type Ctx} from '../../../src/lib/rooms/deck/render'
import type {Page} from '../../../src/lib/rooms/deck/types'
import roomCss from '../../../src/styles/room.css?raw'

const TOKENS = `:root{--color-navy:#002885;--color-navy-dark:#001c5e;--color-white:#fff;--color-gray-light:#f4f4f4;--color-gray:#666;--color-border:#e5e5e5;--color-ink:#1a1a1a;
--font-heading:'Inter Tight','Helvetica Neue',Arial,sans-serif;--font-body:'Gothic A1','Helvetica Neue',Arial,sans-serif;color-scheme:light}
html,body{margin:0;background:#fff}
.room-deck{padding-top:8px!important}
/* the baselines, when asked for: half a unit apart */
.lines .fr{background-image:repeating-linear-gradient(to bottom,rgba(0,102,255,.28) 0 1px,transparent 1px calc(100cqw / 62 / 2))}
.lines .ph{background-image:repeating-linear-gradient(to bottom,rgba(0,102,255,.28) 0 1px,transparent 1px calc(100cqw / 32 / 2))}`

const DOC = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Gothic+A1:wght@400;500;700&display=swap">
<style>${TOKENS}\n${roomCss}</style></head><body><div class="room" id="r"></div></body></html>`

type Props = {
  ctx: Ctx
  pages: Page[]
  phone: boolean
  lines: boolean
  /** resolves a room file path (e.g. /files/3) to something an <img> can show */
  blob: (path: string) => Promise<string>
  roomSlug: string
}

export function Preview({ctx, pages, phone, lines, blob, roomSlug}: Props) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const f = frame.current
    if (!f || !ready) return
    const doc = f.contentDocument!
    const root = doc.getElementById('r')!
    root.className = `room${lines ? ' lines' : ''}`
    root.innerHTML = phone ? `<div class="room-phone">${renderPhone(ctx)}</div>` : `<div class="room-deck">${renderPages(pages, ctx, {inert: true})}</div>`
    const fit = () => {
      fitRoomBaselines(root)
      f.style.height = `${Math.ceil(doc.documentElement.scrollHeight)}px`
    }
    fit()
    ;(doc as any).fonts?.ready.then(fit)
    // the room's pictures live behind the admin login: fetch them as the Studio and hand the page a local copy
    const prefix = `/for/${roomSlug}`
    for (const img of root.querySelectorAll<HTMLImageElement>('img')) {
      const src = img.getAttribute('src') || ''
      if (!src.startsWith(prefix + '/')) continue
      img.removeAttribute('src')
      blob(src.slice(prefix.length)).then((u) => (img.src = u), () => {})
    }
  }, [ctx, pages, phone, lines, ready, blob, roomSlug])

  // the room's width decides its type size: fit again whenever it changes
  useEffect(() => {
    const f = frame.current
    if (!f || !ready || typeof ResizeObserver === 'undefined') return
    const root = f.contentDocument!.getElementById('r')!
    let w = -1
    const ro = new ResizeObserver(() => {
      if (root.clientWidth === w) return
      w = root.clientWidth
      fitRoomBaselines(root)
      f.style.height = `${Math.ceil(f.contentDocument!.documentElement.scrollHeight)}px`
    })
    ro.observe(root)
    return () => ro.disconnect()
  }, [ready])

  return (
    <iframe
      ref={frame}
      data-preview
      title="Preview"
      srcDoc={DOC}
      onLoad={() => setReady(true)}
      style={{border: 0, width: phone ? 390 : '100%', maxWidth: '100%', height: 600, display: 'block', margin: '0 auto', background: '#fff'}}
    />
  )
}
