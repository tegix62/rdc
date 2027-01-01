/*
  Present, from the Studio: the update as it stands, sent or not, over the whole window. The pages, the keys and the
  swipes are the client's own (src/lib/rooms/deck/present.ts, renderPresent); a sketch opens large as it does for them.
  Nothing is picked or answered from here: that is the client's.
*/
import {COLOR} from '../look'
import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {fitRoomBaselines} from '../../../src/lib/rooms/deck/baseline'
import {composeRoom, tilesFor} from '../../../src/lib/rooms/deck/compose'
import {attachPresent, moveTo, presentFormat, takeScreen} from '../../../src/lib/rooms/deck/present'
import {renderPresent, renderViewer, type Ctx} from '../../../src/lib/rooms/deck/render'
import type {Tile} from '../../../src/lib/rooms/deck/types'
import {COPY} from './ui/copy'
import {DOC, roomPictures} from './Preview'

export function Present({ctx: full, update, start, roomSlug, blob, onClose}: {
  ctx: Ctx; update: number; start: number; roomSlug: string; blob: (path: string) => Promise<string>
  /** the page it was left on */
  onClose: (at: number) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const close = useRef(onClose)
  close.current = onClose
  const shown = useRef({ctx: full, update, roomSlug, blob})
  shown.current = {ctx: full, update, roomSlug, blob}

  useEffect(() => {
    const f = frame.current, doc = f?.contentDocument, root = doc?.getElementById('r')
    if (!ready || !f || !doc || !root) return
    let at = start
    let large: {tiles: Tile[]; at: number} | null = null
    const win = doc.defaultView!
    const ctx = (): Ctx => ({...shown.current.ctx, canWrite: false})
    const pages = () => composeRoom(ctx().room, ctx().updates, presentFormat(win.innerWidth, win.innerHeight)).filter((p) => p.update === shown.current.update)
    const draw = (dir: -1 | 0 | 1 = 0) => {
      const ps = pages()
      at = Math.min(at, ps.length - 1)
      root.innerHTML = renderPresent(ps, at, ctx(), dir) + (large ? renderViewer(large.tiles, large.at, ctx(), win.innerWidth < 700) : '')
      fitRoomBaselines(root)
      roomPictures(root, shown.current.roomSlug, shown.current.blob)
      root.querySelector<HTMLElement>(large ? '.room-viewer [data-close]' : '.room-present')?.focus({preventScroll: true})
    }
    const step = (d: number) => { if (large && large.tiles[large.at + d]) { large.at += d; draw() } }
    const move = (m: Parameters<typeof moveTo>[2] | 'close') => {
      if (m === 'close') return close.current(at)
      const was = at
      at = moveTo(at, pages().length, m)
      if (at !== was) draw(Math.sign(at - was) as -1 | 1)
    }
    const click = (e: MouseEvent) => {
      const b = (e.target as Element).closest<HTMLElement>('button,[data-close-stage]')
      if (!b) return
      const d = b.dataset
      if (d.presentGo) move(d.presentGo as 'next')
      else if (d.tile) {
        const c = ctx(), u = c.updates.find((x) => x.number === shown.current.update)!
        const tiles = [tilesFor(u, c.room), tilesFor(u, c.room, 'board')].find((ts) => ts.some((t) => t.key === d.tile)) ?? []
        large = tiles.length ? {tiles, at: tiles.findIndex((t) => t.key === d.tile)} : null
        draw()
      } else if (d.step) step(Number(d.step))
      else if (d.close !== undefined || d.closeStage !== undefined) { large = null; draw() }
    }
    const key = (e: KeyboardEvent) => {
      if (!large) return
      if (e.key === 'Escape') { large = null; draw(); e.stopImmediatePropagation() }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') step(e.key === 'ArrowRight' ? 1 : -1)
    }
    // first, so a sketch open large has its keys before the pages do
    doc.addEventListener('keydown', key)
    const keys = attachPresent(doc, {move, draw: () => draw(), busy: () => !!large})
    doc.addEventListener('click', click)
    const screen = takeScreen(document, () => { if (large) { large = null; draw() } else close.current(at) })
    draw()
    void (doc as any).fonts?.ready.then(() => fitRoomBaselines(root))
    return () => { keys(); screen(); doc.removeEventListener('keydown', key); doc.removeEventListener('click', click) }
  }, [ready]) // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <div data-present role="dialog" aria-label={COPY.layout.present} style={{position: 'fixed', inset: 0, zIndex: 2000, background: COLOR.white}}>
      <iframe ref={frame} title={COPY.layout.present} srcDoc={DOC} onLoad={() => setReady(true)} style={{display: 'block', width: '100%', height: '100%', border: 0}} />
    </div>,
    document.body,
  )
}
