/*
  PAGES: the page drawn as its rows on the grid. Gray canvas, the page white and centred, the grid behind everything
  (z-index 0), real pictures in the boxes, words in Gothic A1 on an opaque fill so grid lines never run through them.
  Sizes come from src/lib/builder/rows.ts, which is the site's own arithmetic at this width.
*/
import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties, ReactNode} from 'react'
import {roomAt} from '../../../src/lib/measure'
import {pageRows} from '../../../src/lib/builder/rows'
import type {RowBox, RowItem} from '../../../src/lib/builder/rows'

export type GridId = 'gerstner' | 'six' | 'tufte'
const NAVY = '#002885'
const INK = '#1a1a1a'
const GRID_BLUE = '#8fa5e6'
const BASE_BLUE = '#c3cde8'
/* Columns drawn every this many of the twelve: Gerstner 3, Six 2, Tufte 1 (R4-01). */
export const GRID_STEP: Record<GridId, number> = {gerstner: 3, six: 2, tufte: 1}
const SIDE = 48 // never wider than the area less 48px each side
const MAX_PAGE = 1512

export const ASPECT = {w: 1512, h: 900}

/** The page's width on this screen, and the window it stands for (which decides the site's height ceilings). */
export function pageSize(areaWidth: number) {
  const width = Math.max(480, Math.min(MAX_PAGE, Math.floor(areaWidth - 2 * SIDE)))
  return {width, viewport: {width, height: Math.round((width * ASPECT.h) / ASPECT.w)}}
}

export function cdnSrc(ref: unknown, projectId: string, dataset: string, w = 800): string | null {
  const m = typeof ref === 'string' ? /^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/.exec(ref) : null
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=${w}&auto=format` : null
}

const plain = (body: any): string[] =>
  (Array.isArray(body) ? body : []).map((b: any) => (Array.isArray(b?.children) ? b.children.map((c: any) => c?.text ?? '').join('') : ''))

const BLOCK_NAMES: Record<string, string> = {
  videoHeroSection: 'Video hero', statCalloutSection: 'Stat callout', achievementsSection: 'Achievements', aestheticRangeSection: 'Icon tray',
  gridSection: 'Mosaic', gatherSection: 'Gather', layoutSection: 'Layout',
}
export const blockName = (type: string) => BLOCK_NAMES[type] ?? type

function itemOf(sec: any, key: string): any {
  if (sec?._type === 'mediaRowSection') return (sec.items ?? []).find((i: any) => i._key === key)
  return sec
}

export interface CanvasProps {
  sections: any[]
  grid: GridId
  gridOn: boolean
  projectId: string
  dataset: string
  /** extra layers drawn on the page above the rows (Task 4's outlines, bars, strips) */
  overlay?: (ctx: {rows: RowBox[]; width: number; scale: number}) => ReactNode
  /** scale 1, or less when zoomed out to fit */
  zoomOut?: boolean
  onBackground?: (x: number, y: number, e: React.PointerEvent) => void
}

export function PageCanvas({sections, grid, gridOn, projectId, dataset, overlay, zoomOut, onBackground}: CanvasProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [area, setArea] = useState({w: 1200, h: 800})
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const read = () => setArea({w: el.clientWidth, h: el.clientHeight})
    read()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  const {width, viewport} = pageSize(area.w)
  const rows = useMemo(() => pageRows(sections, width, viewport), [sections, width, viewport.height])
  const last = rows.length ? rows[rows.length - 1] : null
  const pageH = Math.max(viewport.height, last ? last.y + last.h : 0) + 320
  const scale = zoomOut ? Math.min(1, (area.h - 48) / pageH) : 1
  const step = GRID_STEP[grid]
  const C = width / 12
  const cols: number[] = []
  for (let c = 0; c <= 12; c += step) cols.push(Math.min(Math.round(c * C), width - 1))

  const itemFace = (row: RowBox, it: RowItem, sec: any): ReactNode => {
    const src = it.kind === 'image' ? cdnSrc(itemOf(sec, it.key)?.image?.asset?._ref, projectId, dataset) : it.kind === 'video' ? cdnSrc(itemOf(sec, it.key)?.videoPoster?.asset?._ref, projectId, dataset) : null
    if (it.kind === 'text') {
      const item = itemOf(sec, it.key)
      const lines = plain(row.kind === 'text' ? sec.body : item?.body)
      const inRow = row.kind === 'pictures'
      return (
        <div style={{width: '100%', height: '100%', overflow: 'hidden', background: row.panel === 'dark' ? INK : row.panel === 'light' ? '#f4f4f4' : '#fff', color: row.panel === 'dark' ? '#fff' : INK, font: `400 ${inRow ? 18 : 16}px/${inRow ? 28 : 24}px "Gothic A1", sans-serif`}}>
          {row.kind === 'text' && sec.heading ? <div style={{font: '700 28px/48px "Inter Tight", sans-serif'}}>{sec.heading}</div> : null}
          {lines.map((l, i) => <p key={i} style={{margin: 0}}>{l}</p>)}
        </div>
      )
    }
    if (src) return <img src={src} alt="" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: 'cover'}} />
    const label = row.kind === 'block' ? blockName(row.type) : it.kind === 'video' ? 'Video' : 'Image'
    return <div style={{width: '100%', height: '100%', background: '#c3cde8', color: NAVY, font: '700 14px "Inter Tight", sans-serif', padding: '10px 12px', boxSizing: 'border-box'}}>{label}</div>
  }

  const pageStyle: CSSProperties = {position: 'absolute', left: 0, top: 0, width, height: pageH, overflow: 'hidden', background: '#fff', transform: `scale(${scale})`, transformOrigin: '0 0'}
  return (
    <div ref={scroller} data-canvas style={{position: 'absolute', inset: 0, overflowX: 'hidden', overflowY: 'auto', background: '#f4f4f4'}}>
      <div data-page-wrap style={{position: 'relative', width: width * scale, height: pageH * scale, margin: '24px auto 96px', background: '#fff', outline: `1px solid ${INK}`}}>
        <div data-page style={pageStyle} onPointerDown={(e) => { if (e.target === e.currentTarget && onBackground) { const b = e.currentTarget.getBoundingClientRect(); onBackground((e.clientX - b.left) / scale, (e.clientY - b.top) / scale, e) } }}>
          {gridOn && (
            <>
              <div data-baseline style={{position: 'absolute', left: 0, top: 0, width, height: pageH, zIndex: 0, backgroundImage: `repeating-linear-gradient(to bottom, ${BASE_BLUE} 0px, ${BASE_BLUE} 1px, #ffffff 1px, #ffffff 8px)`, pointerEvents: 'none'}} />
              {cols.map((x) => <div key={x} data-grid-column style={{position: 'absolute', top: 0, left: x, width: 1, height: pageH, zIndex: 0, background: GRID_BLUE, pointerEvents: 'none'}} />)}
            </>
          )}
          {rows.map((r) => {
            const sec = sections.find((s: any) => s._key === r.key)
            const pad = r.panel === 'none' ? 0 : 32
            return (
              <div key={r.key} data-row={r.key} data-kind={r.kind} data-edge={r.edge || undefined} data-panel={r.panel} style={{position: 'absolute', left: 0, top: r.y, width, height: r.h, zIndex: 1}}>
                {r.panel !== 'none' && <div data-panel-band style={{position: 'absolute', left: r.edge ? 0 : Math.round((width - roomAt(width)) / 2), top: 0, width: r.edge ? width : roomAt(width), height: r.h, background: r.panel === 'dark' ? INK : '#f4f4f4'}} />}
                {r.items.map((it) => (
                  <div key={it.key} data-item={it.key} data-kind={it.kind} style={{position: 'absolute', left: it.x, top: pad, width: it.w, height: it.h, zIndex: 2, overflow: 'hidden'}}>{itemFace(r, it, sec)}</div>
                ))}
              </div>
            )
          })}
          {overlay?.({rows, width, scale})}
        </div>
      </div>
    </div>
  )
}
