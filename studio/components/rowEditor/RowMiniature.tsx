import {useRef, useState} from 'react'
import {TEXT_ITEM, textItemAspect} from '../../../src/lib/rowText'
import {slotRatio} from '../../lib/rowShapes'
import {imageUrl, itemAspect, videoStill} from './media'

/*
  THE ROW, DRAWN AS ITSELF (Studio stage 2).

  Each item at the proportions the site gives it: equal slots share the row
  and take the slot's shape; by shape, each takes its own; text takes the
  average of the others (src/lib/rowText.ts, the same rule the site uses).

  Tap or click an item to open it. Reorder by dragging its numbered handle -
  never the item itself, so dragging cannot fight scrolling on a phone - or
  with a long press on touch, or with the Move buttons the editor shows for
  the selected item. Keyboard: arrows choose, Alt+arrow moves, Enter opens.
*/
type Item = {_key: string; _type: string; [k: string]: any}
type Props = {
  items: Item[]
  rowLayout?: string
  cellShape?: string
  panel?: string
  projectId: string
  dataset: string
  selected: string | null
  onSelect: (key: string) => void
  onOpen: (key: string) => void
  onMove: (key: string, to: number) => void
  onStep: (key: string, delta: -1 | 1) => void
}

const PANEL_BG: Record<string, string> = {light: '#e9e6df', dark: '#1c1d22'}

function firstLine(item: Item): string {
  for (const b of item.body ?? []) {
    const t = (b.children ?? []).map((c: any) => c.text ?? '').join('').trim()
    if (t) return t
  }
  return 'Text'
}

export function RowMiniature(p: Props) {
  const equal = Boolean(p.rowLayout) && p.rowLayout !== 'shape'
  const known = p.items.map(itemAspect).filter((r): r is number => r !== null)
  const slot = slotRatio(p.cellShape) ?? (known.length ? Math.max(...known) : 1)
  const textAr = textItemAspect(known)
  const aspectOf = (item: Item) => (item._type === TEXT_ITEM ? textAr : itemAspect(item) ?? 1)

  const cells = useRef<Record<string, HTMLDivElement | null>>({})
  const [drag, setDrag] = useState<{key: string; to: number} | null>(null)
  /*
    A long press arms a drag only if the finger stays put. Scrolling the page
    (pointercancel), sliding more than a few pixels, or leaving the item all
    cancel it - otherwise the drag would switch on later, unseen, and the next
    tap would reorder the row. The armed drag captures the pointer so lifting
    the finger anywhere ends it.
  */
  const longPress = useRef<{timer: number; x: number; y: number} | null>(null)
  const cancelPress = () => {
    if (longPress.current) window.clearTimeout(longPress.current.timer)
    longPress.current = null
  }

  const targetIndex = (x: number) => {
    let to = 0
    p.items.forEach((item, i) => {
      const r = cells.current[item._key]?.getBoundingClientRect()
      if (r && x > r.left + r.width / 2) to = i + 1
    })
    return to
  }
  const startDrag = (key: string, e: React.PointerEvent) => {
    e.preventDefault()
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    setDrag({key, to: p.items.findIndex((i) => i._key === key)})
  }
  const moveDrag = (e: React.PointerEvent) => {
    if (drag) setDrag({key: drag.key, to: targetIndex(e.clientX)})
  }
  const endDrag = () => {
    if (!drag) return
    const from = p.items.findIndex((i) => i._key === drag.key)
    // Dropping to the right of itself: the slot it left closes up first.
    const to = drag.to > from ? drag.to - 1 : drag.to
    if (to !== from) p.onMove(drag.key, to)
    setDrag(null)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = p.items.findIndex((it) => it._key === p.selected)
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const delta = e.key === 'ArrowRight' ? 1 : -1
      if (e.altKey && p.selected) p.onStep(p.selected, delta)
      else {
        const next = p.items[Math.max(0, Math.min(p.items.length - 1, (i < 0 ? 0 : i + delta)))]
        if (next) p.onSelect(next._key)
      }
    } else if (e.key === 'Enter' && p.selected) {
      e.preventDefault()
      p.onOpen(p.selected)
    }
  }

  if (p.items.length === 0) {
    return (
      <div style={{padding: 24, border: '1px dashed var(--card-border-color)', textAlign: 'center', fontSize: 13, opacity: 0.7}}>
        An empty row. Add an image, a video or text below.
      </div>
    )
  }

  return (
    <div
      role="listbox"
      aria-label="The row's items, in order"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={() => setDrag(null)}
      style={{
        display: 'flex',
        gap: 6,
        alignItems: 'flex-start',
        padding: p.panel && PANEL_BG[p.panel] ? 10 : 0,
        background: (p.panel && PANEL_BG[p.panel]) || 'transparent',
        outline: 'none',
        touchAction: drag ? 'none' : 'pan-y',
      }}
    >
      {p.items.map((item, i) => {
        const ar = equal ? slot : aspectOf(item)
        const isSel = p.selected === item._key
        const dropBefore = drag && drag.key !== item._key && drag.to === i
        return (
          <div
            key={item._key}
            ref={(el) => {
              cells.current[item._key] = el
            }}
            role="option"
            aria-selected={isSel}
            onClick={() => (isSel ? p.onOpen(item._key) : p.onSelect(item._key))}
            onPointerDown={(e) => {
              if (e.pointerType !== 'touch') return
              cancelPress()
              const target = e.currentTarget as Element
              const pointerId = e.pointerId
              longPress.current = {
                x: e.clientX,
                y: e.clientY,
                timer: window.setTimeout(() => {
                  longPress.current = null
                  try {
                    target.setPointerCapture?.(pointerId)
                  } catch {
                    // The pointer is already gone; the drag ends on the next up.
                  }
                  setDrag({key: item._key, to: i})
                }, 400),
              }
            }}
            onPointerMove={(e) => {
              const p0 = longPress.current
              if (p0 && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 8) cancelPress()
            }}
            onPointerUp={cancelPress}
            onPointerCancel={cancelPress}
            onPointerLeave={cancelPress}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              position: 'relative',
              flex: equal ? '1 1 0' : `${ar} 1 0`,
              minWidth: 0,
              aspectRatio: String(ar),
              cursor: 'pointer',
              outline: isSel ? '1px solid var(--card-fg-color)' : '1px solid transparent',
              outlineOffset: 2,
              boxShadow: dropBefore ? '-5px 0 0 -3px var(--card-fg-color)' : undefined,
              opacity: drag?.key === item._key ? 0.5 : 1,
              background: 'var(--card-muted-bg-color, rgba(127,127,127,.12))',
              WebkitTouchCallout: 'none',
              userSelect: 'none',
              overflow: 'hidden',
            }}
          >
            <Cell item={item} projectId={p.projectId} dataset={p.dataset} fit={p.rowLayout === 'fill' ? 'cover' : 'contain'} />
            <button
              type="button"
              aria-label={`Drag to move item ${i + 1}`}
              onPointerDown={(e) => {
                e.stopPropagation()
                startDrag(item._key, e)
              }}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                minWidth: 28,
                minHeight: 28,
                border: 'none',
                background: 'rgba(255,255,255,.88)',
                color: '#111',
                font: '600 11px/1 ui-monospace, monospace',
                cursor: 'grab',
                touchAction: 'none',
              }}
            >
              ⋮⋮ {i + 1}
            </button>
          </div>
        )
      })}
    </div>
  )
}

export function Cell({item, projectId, dataset, fit}: {item: Item; projectId: string; dataset: string; fit: 'cover' | 'contain'}) {
  const media: React.CSSProperties = {width: '100%', height: '100%', objectFit: fit, display: 'block'}
  if (item._type === TEXT_ITEM) {
    const notes = (item.notes ?? []).map((n: any) => imageUrl(n, projectId, dataset, 120)).filter(Boolean) as string[]
    return (
      <div style={{padding: '30px 8px 8px', height: '100%', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, lineHeight: 1.35}}>
        <div style={{fontWeight: 600, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical'}}>{firstLine(item)}</div>
        {notes.length > 0 && (
          <div style={{display: 'flex', gap: 4, marginTop: 'auto'}}>
            {notes.map((u) => (
              <img key={u} src={u} alt="" style={{flex: '1 1 0', minWidth: 0, maxHeight: 40, objectFit: 'contain'}} />
            ))}
          </div>
        )}
      </div>
    )
  }
  if (item._type === 'mediaVideo') {
    const still = videoStill(item, projectId, dataset)
    if (still.kind === 'image') return <img src={still.url} alt="" style={media} />
    if (still.kind === 'frame') return <video src={still.url} muted playsInline preload="metadata" style={media} />
    return <Placeholder label={still.label} />
  }
  const url = imageUrl(item.image, projectId, dataset)
  return url ? <img src={url} alt="" style={media} /> : <Placeholder label="Image - add a picture" />
}

function Placeholder({label}: {label: string}) {
  return (
    <div style={{height: '100%', display: 'grid', placeItems: 'center', fontSize: 11, opacity: 0.7, padding: 8, textAlign: 'center'}}>
      {label}
    </div>
  )
}
