/*
  PIECES: the wall. Square cells with the whole picture, no captions (the name is each cell's label), the plus first.
  Only as many cells as have been scrolled to are drawn: there are hundreds.
*/
import {useEffect, useRef, type ReactNode} from 'react'
import {Icon} from '../icons'
import {Plus} from '../pages/Plus'
import {cdnSrc} from '../pages/PageCanvas'
import {COLOR, NAVY} from '../look'

export type Cell = {key: string; name: string; ref: string | null; video?: boolean; changed?: boolean; data: {[k: `data-${string}`]: string}}
export type Going = {key: string; name: string; part: number}
export const STEP = 60

const SQUARE = {display: 'block', position: 'relative', width: '100%', aspectRatio: '1 / 1', boxSizing: 'border-box', padding: 0, border: 0, borderRadius: 0, background: COLOR.gray, overflow: 'hidden'} as const
const MIDDLE = {display: 'flex', alignItems: 'center', justifyContent: 'center'} as const

export function Wall({cells, going, open, onOpen, onPlus, limit, onMore, projectId, dataset, narrow, room, empty}: {
  cells: Cell[]; going: Going[]; open: string | null; onOpen: (key: string) => void; onPlus?: () => void
  limit: number; onMore: () => void; projectId: string; dataset: string; narrow: boolean
  /** kept clear at the right, where the panel lies over the wall */ room: number
  empty?: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const more = useRef(onMore)
  more.current = onMore
  const left = cells.length > limit
  useEffect(() => {
    if (!left || !end.current) return
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more.current() }, {root: scroller.current, rootMargin: '600px'})
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [left, limit])
  /* the open one stays in sight, as arrows go along and as the panel takes its room */
  useEffect(() => { if (open) scroller.current?.querySelector(`[data-cell="${open}"]`)?.scrollIntoView({block: 'nearest'}) }, [open, room, limit])

  return (
    <div ref={scroller} data-wall style={{position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', boxSizing: 'border-box', padding: 4, paddingRight: 4 + room}}>
      <div style={{display: 'grid', gridTemplateColumns: narrow ? 'repeat(3, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(208px, 1fr))', gap: 4}}>
        {onPlus && <button type="button" data-rfocus data-plus-cell aria-label="Upload" title="Upload" onClick={onPlus} style={{...SQUARE, ...MIDDLE, border: `1px solid ${NAVY}`, background: COLOR.white, cursor: 'pointer'}}><Plus /></button>}
        {going.map((g) => (
          <div key={g.key} data-adding={g.name} role="progressbar" aria-label={`Adding ${g.name}`} aria-valuenow={Math.round(g.part * 100)} title={g.name} style={{...SQUARE, ...MIDDLE, color: NAVY}}>
            <Icon name="picture" />
            <span style={{position: 'absolute', left: 0, bottom: 0, height: 4, width: `${Math.round(Math.max(0.05, g.part) * 100)}%`, background: NAVY}} />
          </div>
        ))}
        {cells.slice(0, limit).map((c) => {
          const src = cdnSrc(c.ref, projectId, dataset, narrow ? 260 : 440)
          const label = c.changed ? `${c.name}, Not published` : c.name
          return (
            <button key={c.key} type="button" data-rfocus data-cell={c.key} {...c.data} aria-label={label} title={label} aria-current={open === c.key || undefined} onClick={() => onOpen(c.key)}
              style={{...SQUARE, ...MIDDLE, cursor: 'pointer', color: NAVY, outline: open === c.key ? `2px solid ${NAVY}` : undefined, scrollMargin: 4}}>
              {src
                ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false} style={{position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />
                : <Icon name={c.video ? 'film' : 'picture'} />}
              {c.changed && <span data-not-published aria-hidden="true" style={{position: 'absolute', top: 0, right: 0, width: 12, height: 12, background: NAVY, border: `2px solid ${COLOR.white}`, borderTop: 0, borderRight: 0}} />}
            </button>
          )
        })}
      </div>
      {!cells.length && !going.length && empty}
      {left && <div ref={end} data-more style={{height: 1}} />}
    </div>
  )
}
