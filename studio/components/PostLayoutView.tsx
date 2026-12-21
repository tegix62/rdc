import {createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties} from 'react'
import {useClient, useDocumentOperation} from 'sanity'
import type {UserViewComponent} from 'sanity/structure'
import {fitPostBaselines} from '../../src/lib/layout/postBaseline'
import {setSpots, gridSpots} from '../../src/lib/layout/postSet'
import {LAYOUT_PX, LAYOUT_TEXT_PX, parsePostLayout, pictureFit, pinTakes, placedBoxes, postCells, withHeader} from '../../src/lib/layout/postFlow'
import type {Cell, Piece} from '../../src/lib/layout/postFlow'
import {moveBox, resizeBox, resizeCorner} from '../../src/lib/layout/edit'
import type {Corner, Edge} from '../../src/lib/layout/edit'
import {serializeLayout} from '../../src/lib/layout/spec'
import type {Lattice, Layout} from '../../src/lib/layout/types'
import {GREY, INK, typeStyles} from '../../src/lib/layout/render'
import {LATTICES, buildLattice, cleanLatticeSpec} from '../../src/lib/layout/lattices'
import {postInventory} from '../../src/lib/layout/postInventory'
import {addContent, blankLayout, removeContent, sectionsToBody, stackLayout, textPatch} from '../../src/lib/layout/pageBody'
import type {NewKind} from '../../src/lib/layout/pageBody'
import {ADD_CHOICES} from '../../src/lib/blocks'
import {dealCandidates, heldBoxes} from '../lib/postDeal'
import {startCounts, textCharsPerBox} from '../lib/dealDefaults'
import {layoutLattice} from '../lib/layoutsModel'
import {measureFromDom} from '../lib/measureDom'
import {addBoxAt, bakeView, deleteBox, dragUnit, ensureIds, pinItem, pinsKeepTaking, unpinItem} from '../lib/postLayoutOps'
import {PAPER, btn, label} from '../tools/ui'

const GREY_FILL = '#f4f4f4'

/*
  THE LAYOUT VIEW (stage 1, read-only). A blog post's real words and pictures
  on its layout, placed by the same function the page uses (postCells), drawn
  with the page's own grid at the pane's width. The text is the page's text
  size scaled by pane width / LAYOUT_PX, so the rows the estimate gives are the
  rows the view shows. It follows the draft being edited, one placement per
  animation frame at most, so typing is not slowed.

  Stage 2: a box is selected by a click, moved by dragging its middle and
  resized by an edge or corner, with the Layouts tool's snapping (edit.ts) and
  its Free toggle. While a drag is going the boxes are drawn as the layout drew
  them (a wireframe), because a drag is in the layout's units and the page's
  fitted heights are not one to one with them; on drop the edit is written once,
  to the post's draft only, and the view returns to the post.

  Stage 3: in Content mode a drag moves what is in a box instead of the box.
  Dropped on another box of its kind the item is pinned there (a picture dropped
  on a picture swaps the two, both pinned); dropped on the list below it is let
  go. A text drag moves a unit (dragUnit): a paragraph, a heading with its
  paragraph, or a whole list. A drop is saved only if the page would honour it
  (pinTakes), so what is arranged here is what the page shows. See
  docs/superpowers/specs/2026-12-07-post-layout-view-design.md.
*/

const HEADING = /^h[1-6]$/
/* The page's faces (src/styles/parts/01-base.css): Gothic A1 for reading, Inter Tight for headings; loaded in sanity.config.ts */
const BODY_FACE = "'Gothic A1', sans-serif"
const HEADING_FACE = "'Inter Tight Variable', 'Inter Tight', sans-serif"
const plain = (b: any): string => (Array.isArray(b?.children) ? b.children : []).map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join('')

/* image-<id>-<W>x<H>-<ext> to a CDN address, by hand: no dependency, nothing stored. */
function imageSrc(item: any, projectId: string, dataset: string): string | null {
  const ref = item?.asset?._ref
  const m = typeof ref === 'string' ? /^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/.exec(ref) : null
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=800&auto=format` : null
}

const css = (s: string): CSSProperties =>
  Object.fromEntries(s.split(';').filter(Boolean).map((d) => {
    const [k, v] = d.split(':')
    return [k.trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v.trim()]
  }))

type Mode = 'move' | Edge | Corner
interface Drag {mode: Mode; x: number; y: number; base: Layout; index: number; moved: boolean; next: Layout}

const EDGES: {mode: Edge | Corner; style: CSSProperties; cursor: string}[] = [
  {mode: 'left', style: {left: -3, top: 10, bottom: 10, width: 6}, cursor: 'ew-resize'},
  {mode: 'right', style: {right: -3, top: 10, bottom: 10, width: 6}, cursor: 'ew-resize'},
  {mode: 'top', style: {top: -3, left: 10, right: 10, height: 6}, cursor: 'ns-resize'},
  {mode: 'bottom', style: {bottom: -3, left: 10, right: 10, height: 6}, cursor: 'ns-resize'},
  {mode: 'tl', style: {left: -4, top: -4, width: 10, height: 10}, cursor: 'nwse-resize'},
  {mode: 'tr', style: {right: -4, top: -4, width: 10, height: 10}, cursor: 'nesw-resize'},
  {mode: 'bl', style: {left: -4, bottom: -4, width: 10, height: 10}, cursor: 'nesw-resize'},
  {mode: 'br', style: {right: -4, bottom: -4, width: 10, height: 10}, cursor: 'nwse-resize'},
]

/* A finger needs more to hold than a pointer does */
const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
const fat = (style: CSSProperties): CSSProperties => {
  const out: Record<string, any> = {...style}
  for (const k of ['left', 'right', 'top', 'bottom'] as const) if (typeof out[k] === 'number' && out[k] < 0) out[k] = out[k] - 8
  if (typeof out.width === 'number') out.width += 16
  if (typeof out.height === 'number') out.height += 16
  return out
}

const boxLabel: CSSProperties = {border: `1px solid ${INK}`, font: '12px/18px sans-serif', color: INK, padding: '2px 6px', boxSizing: 'border-box', height: '100%'}

/*
  The page's baseline (03-blog.css, THE BASELINE), with the same numbers: --b is half a lattice unit; a line is 3
  baselines, a paragraph's space 4, a heading 6 above and none below; the first line is moved to land on a baseline,
  using where the fonts' baselines fall in their lines as measured at run time (--base-body, --base-head; see
  lib/layout/postBaseline.ts), or the large-size fractions until then.
*/
const PROSE: CSSProperties = {position: 'relative', lineHeight: 'calc(3 * var(--b))', top: 'calc(round(nearest, var(--bb), var(--b)) - var(--bb))', ['--bb' as any]: 'var(--base-body, calc(1.5 * var(--b) + 0.3em))'}
const HEAD_LINE: CSSProperties = {fontSize: 'inherit', lineHeight: 'calc(3 * var(--b))', fontWeight: 700, fontFamily: HEADING_FACE}

/*
  What the boxes can do besides show: type in a paragraph, add a picture, give a video's address. The view provides it;
  a box drawn without it (the phone's stack, the list below) only shows.
*/
interface EditApi {
  selected: number | null            // the selected box (a click on a paragraph in it starts typing)
  editing: string | null             // the paragraph being typed in
  setEditing: (key: string | null) => void
  canType: (key: string) => boolean  // plain words only: bold, italic and links are left to the Page tab
  commit: (key: string, text: string) => void
  pictures: (sectionKey: string, itemKey: string | null, files: File[]) => void // a media row's picture, or the Mosaic's pictures
  video: (sectionKey: string, itemKey: string, url: string) => void
}
const EditContext = createContext<EditApi | null>(null)

function Words({items, cellIndex}: {items: any[]; opening: boolean; cellIndex?: number}) {
  const edit = useContext(EditContext)
  const was = useRef(false) // was the box already selected when this press began? The press that selects it does not start typing.
  return (
    <div data-prose style={PROSE}>
      {items.map((b, i) => {
        const heading = HEADING.test(b.style ?? '')
        const last = i === items.length - 1
        const style: CSSProperties = heading
          ? {...HEAD_LINE, margin: `${i > 0 ? 'calc(6 * var(--b))' : '0'} 0 0`, position: 'relative', top: 'calc(var(--bb) - var(--base-head, calc(1.5 * var(--b) + 0.36em)))', textWrap: 'balance'} as CSSProperties
          : {margin: last || (b.listItem && items[i + 1]?.listItem) ? 0 : '0 0 calc(4 * var(--b))', paddingLeft: b.listItem ? '1.25em' : 0, hyphens: 'auto', textWrap: 'pretty'} as CSSProperties // as the page's .prose p
        const typing = !!edit && edit.editing === b._key
        const text = plain(b)
        return (
          <p
            key={b._key ?? i} data-key={b._key}
            {...(typing ? {contentEditable: true, suppressContentEditableWarning: true, 'data-typing': ''} : {})}
            ref={typing ? (el) => { if (el && document.activeElement !== el) { el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r) } } : undefined}
            onPointerDownCapture={() => { was.current = !!edit && cellIndex !== undefined && edit.selected === cellIndex }}
            onPointerDown={typing ? (e) => e.stopPropagation() : undefined}
            onClick={() => { if (edit && !typing && was.current && typeof b._key === 'string' && edit.canType(b._key)) edit.setEditing(b._key) }}
            onBlur={typing ? (e) => { edit!.commit(b._key, e.currentTarget.textContent ?? ''); edit!.setEditing(null) } : undefined}
            onKeyDown={typing ? (e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } else if (e.key === 'Escape') { e.currentTarget.textContent = text; e.currentTarget.blur() } } : undefined}
            style={{...style, ...(typing ? {userSelect: 'text', cursor: 'text', outline: `2px solid ${INK}`, outlineOffset: 2} : {})}}
          >{b.listItem ? '– ' : ''}{text || (edit && !typing ? <span style={{borderBottom: `1px solid ${INK}`}}>Type here</span> : '')}</p>
        )
      })}
    </div>
  )
}

function Picture({item, src, inline = false}: {item: any; src: string | null; inline?: boolean}) {
  const whole = pictureFit(item) === 'whole'
  const dims = typeof item?.asset?._ref === 'string' ? /-(\d+)x(\d+)-[a-z0-9]+$/.exec(item.asset._ref) : null
  const wrap: CSSProperties = {position: 'relative', ...(inline ? {aspectRatio: dims ? `${dims[1]} / ${dims[2]}` : '4 / 3'} : {height: '100%'}), background: src ? undefined : GREY, border: whole ? `1px solid ${GREY}` : undefined, boxSizing: 'border-box'}
  const fill: CSSProperties = {position: 'absolute', inset: whole ? 'calc(16px * var(--s))' : 0, width: '100%', height: '100%', objectFit: whole ? 'contain' : 'cover', display: 'block'}
  if (whole) { fill.width = 'calc(100% - 2 * 16px * var(--s))'; fill.height = 'calc(100% - 2 * 16px * var(--s))' }
  return <div style={wrap}>{src && <img src={src} alt="" style={fill} />}</div>
}

/* A sketches box's pictures at their own shapes, as the page draws them (setSpots), or the plain grid. */
function SetTiles({piece, set, src}: {piece: Piece; set: NonNullable<Cell['set']>; src: (i: any) => string | null}) {
  const ratio = (i: any) => { const d = typeof i?.asset?._ref === 'string' ? /-(\d+)x(\d+)-[a-z0-9]+$/.exec(i.asset._ref) : null; return d ? Number(d[1]) / Number(d[2]) : 1 }
  const spots = setSpots(set.mode, piece.items.map(ratio), set.w, set.h)
  const tile = (i: any, k: number, pos: CSSProperties) => (
    <div key={k} data-tile style={{background: GREY, boxSizing: 'border-box', ...pos}}>
      {src(i) && <img src={src(i)!} alt="" style={{display: 'block', width: '100%', height: '100%', objectFit: 'contain'}} />}
    </div>
  )
  const where = spots?.pct ?? gridSpots(piece.items.length)
  return <div data-set-tiles style={{position: 'relative', height: '100%'}}>{piece.items.map((i, k) => { const q = where.find((x) => x.i === k)!; return tile(i, k, {position: 'absolute', left: `${q.x}%`, top: `${q.y}%`, width: `${q.w}%`, height: `${q.h}%`}) })}</div>
}

/* A button that opens the file picker, for an empty picture box. */
function PickPictures({label, multiple, onFiles}: {label: string; multiple?: boolean; onFiles: (files: File[]) => void}) {
  return (
    <label data-pick style={{...btn(false), display: 'inline-block', cursor: 'pointer'}} onPointerDown={(e) => e.stopPropagation()}>
      {label}
      <input type="file" accept="image/*" multiple={multiple} hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f) }} />
    </label>
  )
}

/* A page-builder block drawn in its box: a media row's pictures, the Mosaic's pictures, or an empty one asking for its first. */
function Block({item, src}: {item: any; src: (i: any) => string | null}) {
  const edit = useContext(EditContext)
  const key = String(item._key ?? '')
  const frame: CSSProperties = {position: 'relative', height: '100%', boxSizing: 'border-box', padding: 8, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start', justifyContent: 'center', background: GREY_FILL}
  if (item._type === 'mediaRowSection') {
    const parts: any[] = Array.isArray(item.items) ? item.items : []
    const pics = parts.filter((x) => x?._type === 'mediaImage' && src(x.image))
    if (pics.length) {
      return <div data-block-pictures style={{display: 'flex', gap: 4, height: '100%'}}>{pics.map((x) => <img key={x._key} src={src(x.image)!} alt="" style={{flex: `${1} 1 0`, minWidth: 0, height: '100%', objectFit: 'cover', display: 'block'}} />)}</div>
    }
    const first = parts.find((x) => x?._type === 'mediaImage' || x?._type === 'mediaVideo')
    if (edit && first?._type === 'mediaImage') return <div style={frame}><PickPictures label="Add a picture" onFiles={(f) => edit.pictures(key, String(first._key), f)} /></div>
    if (edit && first?._type === 'mediaVideo' && !first.url) return <VideoAddress onAddress={(u) => edit.video(key, String(first._key), u)} />
    if (first?._type === 'mediaVideo') return <div style={boxLabel}>video{typeof first.url === 'string' ? ` ${first.url}` : ''}</div>
  }
  if (item._type === 'gridSection') {
    const tiles: any[] = (Array.isArray(item.tiles) ? item.tiles : []).filter((t: any) => src(t?.image))
    return (
      <div style={{...frame, justifyContent: 'flex-start', padding: 0}}>
        {tiles.length > 0 && <div style={{display: 'flex', flexWrap: 'wrap', gap: 4, width: '100%', height: edit ? 'calc(100% - 40px)' : '100%', overflow: 'hidden'}}>{tiles.map((t) => <img key={t._key} src={src(t.image)!} alt="" style={{height: '45%', minWidth: 0, flex: '1 1 20%', objectFit: 'cover'}} />)}</div>}
        {edit && <div style={{padding: 8}}><PickPictures label={tiles.length ? 'Add more' : 'Add pictures'} multiple onFiles={(f) => edit.pictures(key, null, f)} /></div>}
        {!edit && !tiles.length && <div style={boxLabel}>Mosaic</div>}
      </div>
    )
  }
  return <div style={boxLabel}>{item._type ?? 'block'}</div>
}

function VideoAddress({onAddress}: {onAddress: (u: string) => void}) {
  const [v, setV] = useState('')
  const sent = useRef(false) // Enter and then leaving the field is one address, not two
  const send = () => { const u = v.trim(); if (u && !sent.current) { sent.current = true; onAddress(u) } }
  return (
    <div style={{padding: 8, boxSizing: 'border-box', height: '100%', background: GREY_FILL}} onPointerDown={(e) => e.stopPropagation()}>
      <input data-video-address value={v} placeholder="Video address" onChange={(e) => { sent.current = false; setV(e.target.value) }} onKeyDown={(e) => { if (e.key === 'Enter') send() }} onBlur={send} style={{width: '100%', boxSizing: 'border-box', border: `1px solid ${INK}`, borderRadius: 0, padding: '6px 8px', font: '14px sans-serif', color: INK}} />
    </div>
  )
}

function Content({piece, opening, src, inline = false, set, cellIndex}: {piece: Piece; opening: boolean; src: (i: any) => string | null; inline?: boolean; set?: Cell['set']; cellIndex?: number}) {
  const first = piece.items[0]
  if (piece.kind === 'set' && set) return <SetTiles piece={piece} set={set} src={src} />
  if (first?._type === 'image') return <Picture item={first} src={src(first)} inline={inline} />
  if (piece.items.every((i) => i?._type === 'block')) return <Words items={piece.items} opening={opening} cellIndex={cellIndex} />
  return <Block item={first} src={src} />
}

/* The boxes as the layout drew them, while a drag is going: exact, so what is dragged is what is saved. */
function Wireframe({layout, selected, w}: {layout: Layout; selected: number | null; w: number}) {
  const {boxes, units, indexes} = placedBoxes(layout)
  const unit = w / units
  const top = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
  const bottom = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) : 0
  return (
    <div style={{position: 'relative', height: (bottom - top) * unit}}>
      {boxes.map((b, i) => (
        <div
          key={indexes[i]} data-wire
          style={{position: 'absolute', left: b.x * unit, top: (b.y - top) * unit, width: b.w * unit, height: b.h * unit, boxSizing: 'border-box', border: `1px solid ${indexes[i] === selected ? INK : GREY}`, background: PAPER, font: '12px/18px sans-serif', color: indexes[i] === selected ? INK : GREY, padding: '2px 6px'}}
        >
          {b.kind}
        </div>
      ))}
    </div>
  )
}

/*
  The panel for a post, a case study, a page or the home page. There is nothing to set: a page opens drawn as it looks on
  the site (stackLayout) and nothing is written until you change it. Shuffle deals the layout from how much text and how many
  pictures the page has and saves it; the grid is Gerstner, Six or Tufte.
*/
const GRID_CHOICES: {id: string; label: string}[] = [{id: 'mobile', label: 'Gerstner'}, {id: 'six', label: 'Six'}, {id: 'rail', label: 'Tufte'}]
/* the grids Chris built in the old Layouts tool follow the three, by name */

function PagePanel({body, saved, grid, own, onGrid, onUse, onShuffle, onSelectAll, picks}: {
  body: unknown; saved: Layout | null; grid: string; picks: number; own: Lattice[]
  onGrid: (id: string) => void; onUse: (l: Layout) => void; onShuffle: () => void; onSelectAll: () => void
}) {
  const hasContent = useMemo(() => { const i = postInventory(body).inventory; return i.text + i.image + i.video > 0 }, [body])
  const holds = heldBoxes(saved, body).length > 0
  const deal = (gridId = grid): Layout | null => {
    const lat = holds && saved ? layoutLattice(saved) : own.find((l) => l.id === gridId) ?? LATTICES[gridId] ?? LATTICES.six
    const counts = startCounts(body)
    const m = measureFromDom(lat.unitPx, typeStyles('site'), {textChars: textCharsPerBox(body, counts.inventory.text, counts.amount)})
    try {
      const cands = dealCandidates(saved, body, lat, m, Math.floor(Math.random() * 1e9), {inventory: counts.inventory, amount: counts.amount, loose: 0})
      return (cands.find((c) => c.fits) ?? cands[0])?.layout ?? null
    } finally {
      ;(m as typeof m & {dispose?: () => void}).dispose?.()
    }
  }
  /* Before a layout is saved the grid choice only changes how the page is drawn; once one is saved, a new grid deals on it */
  const pick = (id: string) => { onGrid(id); if (saved && !holds && hasContent) { const next = deal(id); if (next) onUse(next) } }
  const current = holds && saved ? saved.latticeId : saved?.latticeId ?? grid
  return (
    <div data-page-panel style={{display: 'contents'}}>
      <button data-shuffle {...(picks === 0 ? {"data-off": ""} : {})} style={btn(picks > 0)} onClick={onShuffle}>Shuffle</button>
      <button data-select-all disabled={!hasContent} style={{...btn(false, !hasContent), marginRight: 16}} onClick={onSelectAll}>Select all</button>
      {[...GRID_CHOICES, ...own.map((l) => ({id: l.id, label: l.name}))].map((g) => (
        <button key={g.id} data-grid-pick={g.id} aria-pressed={current === g.id} disabled={holds} style={btn(current === g.id, holds)} onClick={() => !holds && pick(g.id)}>{g.label}</button>
      ))}
      {holds && <span style={{font: '12px/18px sans-serif', color: INK, marginLeft: 16}}>Kept boxes hold the grid.</span>}
    </div>
  )
}

/* One deal as a small drawing: the boxes as plain fills (pictures navy, words light gray), so the strip stays light. */
function DealThumb({layout, n, on, onPick}: {layout: Layout; n: number; on: boolean; onPick: () => void}) {
  const {boxes, units} = placedBoxes(layout)
  const top = boxes.length ? Math.min(...boxes.map((b) => b.y)) : 0
  const bottom = boxes.length ? Math.max(...boxes.map((b) => b.y + b.h)) : 1
  const W = 60
  const k = W / units
  return (
    <button data-deal={n} aria-pressed={on} onClick={onPick} style={{position: 'relative', display: 'block', width: W + 4, height: Math.max(12, Math.round((bottom - top) * k)) + 4, padding: 0, marginRight: 4, background: PAPER, border: `${on ? 2 : 1}px solid ${on ? '#002885' : INK}`, borderRadius: 0, cursor: 'pointer', boxSizing: 'content-box'}}>
      {boxes.map((b, i) => (
        <span key={i} style={{position: 'absolute', left: b.x * k, top: (b.y - top) * k, width: Math.max(1, b.w * k), height: Math.max(1, b.h * k), background: b.kind === 'text' ? '#d4d4d4' : '#002885'}} />
      ))}
    </button>
  )
}

/* The phone's format of a page: the blocks in the order the page stacks them. Move up and Move down change that order. */
const ARRANGEMENTS: {id: string; label: string}[] = [{id: 'row', label: 'Row'}, {id: 'grid', label: 'Grid'}, {id: 'cluster', label: 'Cluster'}, {id: 'gather', label: 'Gather'}, {id: 'gatherL', label: 'Gather lead left'}, {id: 'gatherR', label: 'Gather lead right'}]

function PhoneStack({sections, src, onMove, onSet}: {sections: any[]; src: (i: any) => string | null; onMove: (index: number, by: -1 | 1) => void; onSet: (key: string, field: string, value: unknown) => void}) {
  const [sel, setSel] = useState<number | null>(null)
  const [looks, setLooks] = useState(false)
  const rows = (Array.isArray(sections) ? sections : []).filter((x) => x && typeof x._type === 'string')
  const piece = (sec: any): Piece => {
    const flat = sectionsToBody([sec])
    return flat.every((i) => i?._type === 'block') ? {kind: 'prose', items: flat} : {kind: 'blocks', items: [sec]}
  }
  return (
    <div data-phone-stack style={{width: 'min(390px, 100%)', ['--s' as any]: 390 / LAYOUT_PX, ['--b' as any]: '5px'}}>
      {rows.map((sec, i) => (
        <div key={sec._key ?? i} data-phone-row={i} onClick={() => setSel(i)} style={{position: 'relative', padding: '8px 0', outline: sel === i ? '2px solid #002885' : undefined, cursor: 'pointer', fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, fontFamily: BODY_FACE}}>
          <Content piece={piece(sec)} opening={false} src={src} inline />
        </div>
      ))}
      {looks && sel !== null && rows[sel]?._type === 'mediaRowSection' && (
        <div data-looks-panel style={{background: PAPER, borderTop: '2px solid #002885', padding: '8px 0', display: 'flex', flexWrap: 'wrap', gap: 0}}>
          {ARRANGEMENTS.map((a) => <button key={a.id} data-arrangement={a.id} aria-pressed={(rows[sel].arrangement ?? 'row') === a.id} style={btn((rows[sel].arrangement ?? 'row') === a.id)} onClick={() => onSet(rows[sel]._key, 'arrangement', a.id)}>{a.label}</button>)}
          <button data-edge aria-pressed={rows[sel].edgeToEdge === true} style={{...btn(rows[sel].edgeToEdge === true), marginLeft: 8}} onClick={() => onSet(rows[sel]._key, 'edgeToEdge', rows[sel].edgeToEdge !== true)}>Edge to edge</button>
        </div>
      )}
      <div style={{position: 'sticky', bottom: 0, background: PAPER, borderTop: '2px solid #002885', padding: '8px 0', display: 'flex', gap: 0}}>
        <button data-move-up disabled={sel === null || sel === 0} style={btn(false, sel === null || sel === 0)} onClick={() => { if (sel !== null) { onMove(sel, -1); setSel(sel - 1) } }}>Move up</button>
        <button data-move-down disabled={sel === null || sel >= rows.length - 1} style={btn(false, sel === null || sel >= rows.length - 1)} onClick={() => { if (sel !== null) { onMove(sel, 1); setSel(sel + 1) } }}>Move down</button>
        {sel !== null && rows[sel]?._type === 'mediaRowSection' && <button data-looks aria-pressed={looks} style={btn(looks)} onClick={() => setLooks(!looks)}>Looks</button>}
        {sel === null && <span style={{font: '12px/18px sans-serif', color: INK, marginLeft: 12, alignSelf: 'center'}}>Tap a block</span>}
      </div>
    </div>
  )
}

/** An empty page on a grid; one Chris built carries its definition, as every layout on it does. */
const blankOn = (id: string, own?: Lattice): Layout => (own ? {...blankLayout(id), headerUnits: own.headerUnits, latticeDef: own.def} : blankLayout(id))

export const PostLayoutView: UserViewComponent = (props) => {
  const doc = (props.document.displayed ?? {}) as any
  /* The view serves posts (the words in `body`, the header image) and, now, case studies and pages (`sections`). */
  const docType: string = (props as any).schemaType?.name ?? 'blogPost'
  const isPost = docType === 'blogPost'
  const content = useMemo(() => (isPost ? doc.body : sectionsToBody(doc.sections)), [isPost, doc.body, doc.sections])
  const headerImage = isPost ? doc.mainImage : undefined
  const field: 'body' | 'sections' = isPost ? 'body' : 'sections'
  const list: any[] = (isPost ? doc.body : doc.sections) ?? []
  const [format, setFormat] = useState<'desktop' | 'phone'>('desktop')
  const [editing, setEditing] = useState<string | null>(null) // the paragraph being typed in
  const [more, setMore] = useState(false) // the rarely used controls, folded away
  const [chooser, setChooser] = useState(false) // Add a box: what goes in it
  const [note, setNote] = useState('')
  const layoutSpec: unknown = doc.layoutSpec
  const saved = useMemo(() => parsePostLayout(layoutSpec), [layoutSpec])
  /* The header image is the post's first picture: the layout's picture boxes take it like any other (withHeader).
     The deal counts it whatever the layout on the post is; placement and pins see it only if the layout has a picture box. */
  const dealBody = useMemo(() => withHeader(content, headerImage, doc.title), [content, headerImage, doc.title])
  /* A page with no saved layout is drawn as the site draws it, its blocks in order (stackLayout). Looking writes nothing:
     the first change saves what is drawn, with the change in it. A layout that cannot be read is not replaced by it. */
  const client = useClient({apiVersion: '2024-01-01'})
  const [grid, setGrid] = useState('six')
  /* The grids Chris built (latticeDef documents), read once when the view opens; one whose spec does not check is left out. */
  const [custom, setCustom] = useState<Lattice[]>([])
  useEffect(() => {
    let live = true
    Promise.resolve(client.fetch<{_id: string; spec?: string}[]>('*[_type == "latticeDef" && !(_id in path("drafts.**"))] | order(_createdAt asc){_id, spec}'))
      .then((rows) => {
        if (!live) return
        const out: Lattice[] = []
        for (const r of rows ?? []) {
          try { out.push(buildLattice(cleanLatticeSpec({...JSON.parse(r.spec ?? ''), id: r._id}))) } catch { /* left out */ }
        }
        setCustom(out)
      })
      .catch(() => undefined)
    return () => { live = false }
  }, [client])
  const hasContent = useMemo(() => { const i = postInventory(dealBody).inventory; return i.text + i.image + i.video > 0 }, [dealBody])
  const stacked = useMemo(() => (saved || layoutSpec ? null : hasContent ? stackLayout(dealBody, grid, custom.find((l) => l.id === grid)) : blankOn(grid, custom.find((l) => l.id === grid))), [saved, layoutSpec, hasContent, dealBody, grid, custom])
  const layout = saved ?? stacked
  const body = useMemo(() => withHeader(content, headerImage, doc.title, layout), [content, headerImage, doc.title, layout])
  const {projectId, dataset} = client.config() as {projectId: string; dataset: string}

  /* How wide the pane is */
  const pane = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(LAYOUT_PX)
  useEffect(() => {
    const el = pane.current
    if (!el) return
    const read = () => setW(el.getBoundingClientRect().width || LAYOUT_PX)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /*
    The width the layout is drawn at. Text is scaled with it, so the layout keeps its shape at any width and its
    height is a fixed ratio of its width. Zoomed out, it is drawn small enough for all of it to fit the window's height
    (never wider than the pane). Otherwise, as it opens, it is the pane's width, or on a phone twice that, panned
    sideways: a whole layout on a phone is too small to read or hold. A click on the small page zooms back in there.
  */
  const [out, setOut] = useState(false) // Zoom out: the whole page drawn small enough to fit the pane's height
  const zoom = !out
  const [ratio, setRatio] = useState(0) // grid height / drawn width, measured
  const [avail, setAvail] = useState(0) // the window's height below the controls
  const fitW = ratio > 0 && avail > 0 ? Math.max(240, Math.min(w, avail / ratio)) : w
  const dw = zoom ? (w < 600 ? Math.min(LAYOUT_PX, 2 * w) : w) : fitW

  /* Which pictures have transparency, so the view crops and shows whole as the page does (pictureFit) */
  const refs = useMemo(
    () => (Array.isArray(body) ? [...new Set(body.flatMap((i: any) => (i?._type === 'image' && typeof i.asset?._ref === 'string' ? [i.asset._ref as string] : [])))].sort() : []),
    [body],
  )
  const refKey = refs.join('|')
  const [alpha, setAlpha] = useState<Record<string, boolean>>({})
  useEffect(() => {
    if (!refs.length) return
    let live = true
    Promise.resolve(client.fetch<{_id: string; hasAlpha?: boolean}[]>('*[_id in $refs]{_id, "hasAlpha": metadata.hasAlpha}', {refs}))
      .then((rows) => { if (live) setAlpha(Object.fromEntries((rows ?? []).map((r) => [r._id, r.hasAlpha === true]))) })
      .catch(() => undefined)
    return () => { live = false }
  }, [refKey, client])

  /* Placement: at most once a frame, however fast the draft changes */
  const [model, setModel] = useState<ReturnType<typeof postCells> | null>(null)
  useEffect(() => {
    if (!layout) { setModel(null); return }
    const id = requestAnimationFrame(() => {
      if (process.env.NODE_ENV !== 'production') (window as any).__placements = ((window as any).__placements ?? 0) + 1
      const withAlpha = Array.isArray(body) ? body.map((i: any) => (i?._type === 'image' ? {...i, hasAlpha: alpha[i.asset?._ref] === true} : i)) : body
      setModel(postCells(layout, withAlpha))
    })
    return () => cancelAnimationFrame(id)
  }, [layout, body, alpha])

  /* Fit: measure the grid's shape and the room the window leaves for it */
  const [tick, setTick] = useState(0)
  const fitMoves = useRef(0)
  useEffect(() => { fitMoves.current = 0 }, [layout, body, w, zoom, avail])
  useEffect(() => { const on = () => setTick((t) => t + 1); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  useLayoutEffect(() => {
    const grid = pane.current?.querySelector('[data-grid]') as HTMLElement | null
    if (!grid) return
    const r = grid.getBoundingClientRect()
    if (r.width > 0) { const q = r.height / r.width; if (Math.abs(q - ratio) > 0.01 * Math.max(q, 0.01)) {
      /* the grid's height steps with its width (whole text rows), so fitting by it can chase its own tail: after a few moves only growth is taken, which settles on the tallest shape */
      if (fitMoves.current < 6 || q > ratio) { fitMoves.current++; setRatio(q) }
    } }
    let sp: HTMLElement | null = grid.parentElement
    while (sp && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight)) sp = sp.parentElement
    const room = sp
      ? sp.clientHeight - (r.top - sp.getBoundingClientRect().top + sp.scrollTop)
      : window.innerHeight - (r.top + window.scrollY)
    const a = Math.max(0, room - 16)
    if (Math.abs(a - avail) > 2) setAvail(a)
  })

  /* Editing */
  const publishedId = String(props.documentId ?? '').replace(/^drafts\./, '')
  const {patch} = useDocumentOperation(publishedId, docType)
  const fingers = useMemo(coarse, [])
  /* Boxes picked, by index; the first is the one the bars act on. Shuffle deals the picked boxes and holds the rest. */
  const [picked, setPicked] = useState<number[]>([])
  const selected: number | null = picked.length ? picked[0] : null
  const setSelected = (i: number | null) => setPicked(i === null ? [] : [i])
  /* The deals of this session, first to last: the page as it opened, then each Shuffle. Nothing of it is stored. */
  const [deals, setDeals] = useState<Layout[]>([])
  const dealsFor = useRef('')
  const [follow, setFollow] = useState<{keys: string[]; from: unknown} | null>(null) // the pieces that were picked, found again in the next deal
  const [free, setFree] = useState(false)
  const [lines, setLines] = useState(false) // the baseline drawn, as ?baseline draws it on the page
  const [mode, setMode] = useState<'boxes' | 'content'>('boxes')
  const [ghost, setGhost] = useState<{x: number; y: number; label: string; over: number | 'rest' | 'unpin' | null} | null>(null)
  const [live, setLive] = useState<Layout | null>(null) // the layout while a drag is going
  const drag = useRef<Drag | null>(null)
  /* Where the fonts' baselines fall in their lines, measured as the page measures it, at the size drawn */
  const type = useRef<HTMLDivElement>(null)
  const [fontsIn, setFontsIn] = useState(0)
  useEffect(() => { let live = true; document.fonts?.ready.then(() => { if (live) setFontsIn((n) => n + 1) }); return () => { live = false } }, [])
  useLayoutEffect(() => {
    const wrap = type.current
    const host = wrap?.querySelector<HTMLElement>('[data-prose]')
    if (!wrap || !host) return
    fitPostBaselines(wrap, host, (kind) => {
      const e = document.createElement('p')
      if (kind === 'head') Object.assign(e.style, {fontFamily: HEADING_FACE, fontWeight: '700', lineHeight: 'calc(3 * var(--b))'})
      return e
    })
  }, [model, dw, live, fontsIn])

  const removeRef = useRef<() => void>(() => undefined) // the Delete key calls whatever remove is now
  useEffect(() => {
    if (selected === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null)
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !(e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || (e.target as HTMLElement)?.isContentEditable)) removeRef.current()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [selected])
  /* Steps taken, newest last: the post's layoutSpec as it was before each one */
  const history = useRef<{spec: unknown; list?: unknown}[]>([])
  const future = useRef<{spec: unknown; list?: unknown}[]>([]) // steps undone, newest last: Redo takes them again until something new is done
  const [depth, setDepth] = useState(0)
  const [ahead, setAhead] = useState(0)
  useEffect(() => { history.current = []; future.current = []; setDepth(0); setAhead(0) }, [publishedId])
  const forget = () => { future.current = []; setAhead(0) }
  /* A layout dealt for the post says so (forPost); a hand edit makes it the author's own, so the counts note goes. */
  /* `list`: the page's blocks as they were, when the step changed them too (a box added or removed), so Undo puts both back. */
  const save = (next: Layout | undefined, dealt = false, newList?: any[]) => {
    if (patch.disabled) return
    history.current.push({spec: layoutSpec, ...(newList ? {list} : {})})
    setDepth(history.current.length)
    forget()
    const ops: any[] = []
    if (newList) ops.push({set: {[field]: newList}})
    ops.push(next ? {set: {layoutSpec: serializeLayout(dealt || !next.forPost ? next : {...next, forPost: undefined})}} : {unset: ['layoutSpec']})
    patch.execute(ops)
  }
  /* Undo and Redo move between the page as it is and a step's other side; each puts back the layout, and the page's blocks when the step changed them */
  const step = (to: {spec: unknown; list?: unknown}, from: typeof history) => {
    const here = {spec: layoutSpec, ...(to.list !== undefined ? {list} : {})}
    from.current.push(here)
    setSelected(null)
    const ops: any[] = []
    if (to.list !== undefined) ops.push(to.list === null ? {unset: [field]} : {set: {[field]: to.list}})
    ops.push(to.spec === undefined ? {unset: ['layoutSpec']} : {set: {layoutSpec: to.spec}})
    patch.execute(ops)
  }
  const undo = () => {
    if (patch.disabled || !history.current.length) return
    step(history.current.pop()!, future)
    setDepth(history.current.length)
    setAhead(future.current.length)
  }
  const redo = () => {
    if (patch.disabled || !future.current.length) return
    step(future.current.pop()!, history)
    setDepth(history.current.length)
    setAhead(future.current.length)
  }
  const useDealt = (next: Layout) => { setSelected(null); save(ensureIds(next), true) } // a new grid deals the page afresh
  const clearLayout = () => {
    if (patch.disabled || !window.confirm(isPost ? 'Go back to one plain column? The saved layout is cleared.' : 'Go back to the page builder\'s own layout? The saved layout is cleared.')) return
    setSelected(null)
    save(undefined as any)
  }
  const moveSection = (index: number, by: -1 | 1) => {
    const list: any[] = Array.isArray(doc.sections) ? doc.sections.filter((x: any) => x && typeof x._type === 'string') : []
    const to = index + by
    if (patch.disabled || to < 0 || to >= list.length) return
    const next = [...list]
    ;[next[index], next[to]] = [next[to], next[index]]
    patch.execute([{set: {sections: next}}])
  }
  /* Add a box: a block is added to the page and a box for it to the layout, pinned together, in one step */
  const addBox = (kind: NewKind) => {
    setChooser(false)
    if (!layout || patch.disabled) return
    const m = measureFromDom(layoutLattice(layout).unitPx, typeStyles('site'))
    try {
      const base = ensureIds(bakeView(layout))
      const grown = addBoxAt(base, kind === 'text' ? 'text' : 'image', m, Math.floor(Math.random() * 1e9))
      if (!grown) { setNote('There is no room for another box. Make one smaller or take one away.'); return }
      const next = ensureIds(grown)
      const had = new Set(base.boxes.map((b) => b.id))
      const box = next.boxes.find((b) => b.id && !had.has(b.id)) ?? next.boxes[next.boxes.length - 1]
      const added = addContent(list, kind, isPost)
      setNote('')
      setSelected(next.boxes.indexOf(box))
      save(pinItem(next, added.key, box.id as string), false, added.list)
    } finally {
      ;(m as typeof m & {dispose?: () => void}).dispose?.()
    }
  }
  /* Remove a box takes what is in it off the page too, after asking when there is something in it */
  const remove = () => {
    if (!layout || selected === null || patch.disabled) return
    const cell = model?.cells.find((c) => c.index === selected)
    const keys = cell ? cell.piece.items.map((i: any) => String(i?._key)).filter(Boolean) : []
    if (keys.length && !window.confirm('Remove this box and what is in it from the page?')) return
    let next = deleteBox(layout, selected)
    for (const k of keys) next = unpinItem(next, k)
    setSelected(null)
    save(next, false, keys.length ? removeContent(list, keys) : undefined)
  }
  /* Shuffle: only the picked boxes are dealt again; every other box stays exactly where it is. Nothing picked, nothing happens. */
  const shuffle = () => {
    if (!layout || patch.disabled || !picked.length) return
    const base = ensureIds(bakeView(layout))
    const ids = picked.flatMap((i) => (base.boxes[i]?.id ? [base.boxes[i].id as string] : []))
    if (!ids.length) return
    const lat = layoutLattice(base)
    const counts = startCounts(dealBody)
    const m = measureFromDom(lat.unitPx, typeStyles('site'), {textChars: textCharsPerBox(dealBody, counts.inventory.text, counts.amount)})
    let next: Layout | null = null
    try {
      const cands = dealCandidates(base, dealBody, lat, m, Math.floor(Math.random() * 1e9), {inventory: counts.inventory, amount: counts.amount, loose: 0, picked: ids})
      next = (cands.find((c) => c.fits) ?? cands[0])?.layout ?? null
    } finally {
      ;(m as typeof m & {dispose?: () => void}).dispose?.()
    }
    if (!next) return
    const keys = (model?.cells ?? []).filter((c) => picked.includes(c.index)).flatMap((c) => c.piece.items.map((i: any) => String(i?._key)))
    const ready = ensureIds(next)
    setDeals((d) => [...d, ready])
    setFollow({keys, from: layoutSpec})
    save(ready, true)
  }
  useEffect(() => {
    if (layout && dealsFor.current !== publishedId) { dealsFor.current = publishedId; setDeals([layout]) }
  }, [layout, publishedId])
  /* the picks stay on the same pieces after a deal, so Shuffle can be pressed again */
  useEffect(() => {
    if (!follow || !model || layoutSpec === follow.from) return
    const keys = new Set(follow.keys)
    setPicked(model.cells.filter((c) => c.piece.items.some((i: any) => keys.has(String(i?._key)))).map((c) => c.index))
    setFollow(null)
  }, [model, follow, layoutSpec])
  /* a step that changes the words or pictures only: Undo puts the page's blocks back as they were */
  const remember = () => { history.current.push({spec: layoutSpec, list}); setDepth(history.current.length); forget() }
  const edit: EditApi = {
    selected, editing, setEditing,
    canType: (key) => textPatch(list, field, key, '') !== null,
    commit: (key, text) => {
      const was = content.find((b: any) => b?._key === key)
      if (patch.disabled || (was && plain(was) === text)) return
      const p = textPatch(list, field, key, text)
      if (p) { remember(); patch.execute([{set: {[p.path]: p.value}}]) }
    },
    pictures: async (sectionKey, itemKey, files) => {
      try {
        const refs: string[] = []
        for (const f of files) refs.push((await (client as any).assets.upload('image', f, {filename: f.name}))._id)
        const image = (id: string) => ({_type: 'image', asset: {_type: 'reference', _ref: id}})
        const at = `${field}[_key=="${sectionKey}"]`
        remember()
        if (itemKey) patch.execute([{set: {[`${at}.items[_key=="${itemKey}"].image`]: image(refs[0])}}])
        else {
          const sec = list.find((x: any) => x?._key === sectionKey)
          const stamp = Date.now().toString(36)
          patch.execute([{set: {[`${at}.tiles`]: [...(sec?.tiles ?? []), ...refs.map((id, n) => ({_type: 'gridPicture', _key: `t${stamp}${n}`, image: image(id)}))]}}])
        }
        setNote('')
      } catch { setNote('The picture could not be added. Try again.') }
    },
    video: (sectionKey, itemKey, url) => { remember(); patch.execute([{set: {[`${field}[_key=="${sectionKey}"].items[_key=="${itemKey}"].url`]: url}}]) },
  }
  removeRef.current = remove
  const beginContent = (e: React.PointerEvent, c: Cell) => {
    if (!layout) return
    e.preventDefault()
    if (c.piece.kind === 'set') return // a set is moved as a box, not by its pictures
    const first = c.piece.items[0]
    const isText = first?._type === 'block'
    const items: any[] = Array.isArray(body) ? body : []
    const under = ((e.target as HTMLElement).closest('[data-key]') as HTMLElement | null)?.dataset.key
    const key = isText ? dragUnit(items, under ?? first._key) : first?._key
    if (typeof key !== 'string') return
    const start = {x: e.clientX, y: e.clientY}
    let moved = false
    const find = (x: number, y: number): {cell: Cell | null; rest: boolean; unpin: boolean} => {
      const stack = document.elementsFromPoint(x, y)
      const el = stack.map((n) => n.closest('[data-cell]')).find(Boolean) as HTMLElement | undefined
      const idx = el ? Number(el.dataset.index) : -1
      return {cell: model?.cells.find((k) => k.index === idx) ?? null, rest: stack.some((n) => n.closest('[data-rest]')), unpin: stack.some((n) => n.closest('[data-unpin]'))}
    }
    const label = isText ? 'text' : String(first?._type ?? 'block')
    const move = (ev: PointerEvent) => {
      if (ev.buttons === 0) { stop(); return }
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return
      moved = true
      const hit = find(ev.clientX, ev.clientY)
      setGhost({x: ev.clientX, y: ev.clientY, label, over: hit.unpin ? 'unpin' : hit.rest ? 'rest' : hit.cell && hit.cell !== c ? hit.cell.index : null})
    }
    const up = (ev: PointerEvent) => {
      const hit = find(ev.clientX, ev.clientY)
      stop()
      if (!moved) return
      if (hit.rest || hit.unpin) {
        if (layout.pins && key in layout.pins) save(unpinItem(bakeView(layout), key))
        return
      }
      const target = hit.cell
      if (!target || target === c) return
      if (target.piece.kind === 'set') return // a set holds a run of pictures; nothing is dropped on it
      const targetIsText = target.piece.items[0]?._type === 'block'
      if (targetIsText !== isText) return // text goes to text boxes, everything else to the others
      const base = ensureIds(bakeView(layout))
      const idOf = (i: number) => base.boxes[i].id as string
      let next = pinItem(base, key, idOf(target.index))
      const swapKey = !isText ? target.piece.items[0]?._key : undefined
      if (typeof swapKey === 'string' && swapKey !== key) next = pinItem(next, swapKey, idOf(c.index))
      if (!pinTakes(next, body, key) || (typeof swapKey === 'string' && swapKey !== key && !pinTakes(next, body, swapKey))) return // the page would not show it there
      if (!pinsKeepTaking(layout, next, body)) return // it would quietly switch an earlier pin off
      save(next)
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
      setGhost(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop) // the browser took the finger to scroll
  }
  const begin = (e: React.PointerEvent, index: number, mode: Mode) => {
    if (!layout) return
    e.preventDefault()
    e.stopPropagation()
    if (e.shiftKey && !fingers && mode === 'move') { setPicked((p) => (p.includes(index) ? p.filter((x) => x !== index) : [...p, index])); return } // shift adds or takes away a pick; a phone picks one box at a time
    const base = bakeView(layout)
    setSelected(index)
    const d: Drag = {mode, x: e.clientX, y: e.clientY, base, index, moved: false, next: base}
    drag.current = d
    const unit = dw / (model?.units ?? 52)
    const lattice = layoutLattice(base)
    const move = (ev: PointerEvent) => {
      if (ev.buttons === 0) { finish(false); return }
      if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 3) return // a click is not a drag
      d.moved = true
      const dx = (ev.clientX - d.x) / unit
      const dy = (ev.clientY - d.y) / unit
      const opts = {free}
      d.next =
        d.mode === 'move' ? moveBox(d.base, lattice, d.index, dx, dy, opts)
        : d.mode === 'left' || d.mode === 'right' ? resizeBox(d.base, lattice, d.index, d.mode, dx, opts)
        : d.mode === 'top' || d.mode === 'bottom' ? resizeBox(d.base, lattice, d.index, d.mode, dy, opts)
        : resizeCorner(d.base, lattice, d.index, d.mode, dx, dy, opts)
      setLive(d.next)
    }
    const up = () => finish(true)
    const cancel = () => finish(false)
    const finish = (commit: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      drag.current = null
      setLive(null)
      if (commit && d.moved && JSON.stringify(d.next) !== JSON.stringify(d.base)) save(d.next) // a drag that ends where it began writes nothing
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }

  /* The item that opens a cell is pinned to that cell's box, and the page honours it */
  const isPinned = (c: Cell) => {
    const key = c.piece.items[0]?._key
    return !!layout?.pins && typeof key === 'string' && layout.pins[key] !== undefined && layout.pins[key] === layout.boxes[c.index]?.id
  }
  const dealPanel = <PagePanel body={dealBody} saved={saved} grid={grid} own={custom} onGrid={setGrid} onUse={useDealt} onShuffle={shuffle} onSelectAll={() => setPicked(layout ? layout.boxes.map((_, i) => i) : [])} picks={picked.length} />
  /* A click on the zoomed-out page zooms in there: scrolled so the spot clicked is near the top of the pane. Nothing is written. */
  const zoomIn = (e: React.MouseEvent) => {
    const grid = pane.current?.querySelector('[data-grid]') as HTMLElement | null
    if (!grid) { setOut(false); return }
    const r = grid.getBoundingClientRect()
    const spot = Math.max(0, e.clientY - r.top)
    const scale = (w < 600 ? Math.min(LAYOUT_PX, 2 * w) : w) / Math.max(1, r.width)
    let sp: HTMLElement | null = grid.parentElement
    while (sp && !(/(auto|scroll)/.test(getComputedStyle(sp).overflowY) && sp.scrollHeight > sp.clientHeight)) sp = sp.parentElement
    const pageTop = sp ? r.top - sp.getBoundingClientRect().top + sp.scrollTop : r.top + window.scrollY
    setOut(false)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const to = Math.max(0, pageTop + spot * scale - 24)
      if (sp) sp.scrollTop = to
      else window.scrollTo(0, to)
    }))
  }
  const src = (i: any) => imageSrc(i, projectId, dataset)
  const firstText = model?.cells.find((c) => c.piece.items.some((i: any) => i?._type === 'block'))
  return (
    <EditContext.Provider value={edit}>
    <div ref={pane} style={{padding: '16px 0 96px', boxSizing: 'border-box', width: '100%'}}>
      {!isPost && (
        <div style={{display: 'flex', marginBottom: 8}}>
          <button data-format="desktop" aria-pressed={format === 'desktop'} style={btn(format === 'desktop')} onClick={() => setFormat('desktop')}>Desktop</button>
          <button data-format="phone" aria-pressed={format === 'phone'} style={btn(format === 'phone')} onClick={() => setFormat('phone')}>Phone</button>
        </div>
      )}
      {(isPost || format === 'desktop') && (
      <>
      <div data-controls style={{display: 'flex', flexWrap: 'wrap', rowGap: 4, alignItems: 'center', marginBottom: 8, position: 'sticky', top: 0, zIndex: 5, background: PAPER, padding: '4px 0'}}>
        {dealPanel}
        <button data-lines aria-pressed={lines} style={{...btn(lines), marginLeft: 16}} onClick={() => setLines(!lines)}>Grid</button>
        <button data-zoom-out aria-pressed={out} style={btn(out)} onClick={() => setOut(!out)}>Zoom out</button>
        <span style={{position: 'relative', marginLeft: 16}}>
          <button data-add aria-expanded={chooser} style={btn(chooser)} onClick={() => setChooser(!chooser)}>+ Add a box</button>
          {chooser && (
            <span data-chooser style={{position: 'absolute', left: 0, top: '100%', zIndex: 6, display: 'flex', background: PAPER, border: `1px solid ${INK}`}}>
              {ADD_CHOICES.map((c) => [c.id, c.label] as [NewKind, string]).map(([k, l]) => <button key={k} data-add-kind={k} style={btn(false)} onClick={() => addBox(k)}>{l}</button>)}
            </span>
          )}
        </span>
        <button data-undo disabled={depth === 0} style={{...btn(false, depth === 0), marginLeft: 16}} onClick={undo}>Undo</button>
        <button data-redo disabled={ahead === 0} style={btn(false, ahead === 0)} onClick={redo}>Redo</button>
        <button data-more aria-expanded={more} style={{...btn(more), marginLeft: 16}} onClick={() => setMore(!more)}>More</button>
      </div>
      {more && (
        <div data-more-panel style={{display: 'flex', flexWrap: 'wrap', rowGap: 4, alignItems: 'center', marginBottom: 8}}>
          <button style={btn(mode === 'boxes')} onClick={() => setMode('boxes')}>Boxes</button>
          <button style={btn(mode === 'content')} onClick={() => { setMode('content'); setSelected(null) }}>Content</button>
          {mode === 'boxes' && <button style={{...btn(free), marginLeft: 16}} onClick={() => setFree(!free)}>Free</button>}
          {saved && <button data-clear-layout style={{...btn(false), marginLeft: 16}} onClick={clearLayout}>{isPost ? 'Back to one plain column' : 'Back to the page builder\'s layout'}</button>}
          {mode === 'content' && (
            <div data-unpin {...(ghost?.over === 'unpin' ? {'data-drop': ''} : {})} style={{marginLeft: 16, border: `1px solid ${INK}`, padding: '2px 14px', font: '12px/18px sans-serif', color: INK, background: PAPER, outline: ghost?.over === 'unpin' ? `1px solid ${INK}` : undefined}}>Unpin</div>
          )}
        </div>
      )}
      {note && <div data-note style={{font: '12px/18px sans-serif', color: INK, marginBottom: 8}}>{note}</div>}
      {mode === 'boxes' && selected !== null && (
        <div data-box-bar style={{display: 'flex', alignItems: 'center', gap: 0, marginBottom: 8}}>
          <button data-remove style={{...btn(false), ...(fingers ? {height: 44} : {})}} onClick={remove}>Remove</button>
        </div>
      )}
      </>
      )}
      {!isPost && format === 'phone' ? (
        <PhoneStack sections={doc.sections} src={src} onMove={moveSection} onSet={(key, f, v) => { if (!patch.disabled) patch.execute([{set: {[`sections[_key=="${key}"].${f}`]: v}}]) }} />
      ) : !layout ? (
        <div style={{...label, width: 'auto'}}>This layout could not be read.</div>
      ) : (
      <>
      <div onPointerDown={() => setPicked([])} onClick={out ? zoomIn : undefined} style={{overflowX: zoom ? 'auto' : 'visible', ...(out ? {cursor: 'zoom-in'} : {})}}>
      <div ref={type} style={{position: 'relative', containerType: 'inline-size', width: dw, ['--s' as any]: dw / LAYOUT_PX, ['--b' as any]: `${Math.round(dw * 3 / (model?.units ?? 52) / 2) / 3}px`}}>
        {lines && layout && (() => {
          const lat = layoutLattice(layout)
          const u = lat.widthUnits
          const edges = [...new Set([...lat.starts, ...lat.ends])].sort((a, b) => a - b)
          return (
            <div data-columns aria-hidden="true" style={{position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none'}}>
              {edges.map((e) => <div key={e} style={{position: 'absolute', top: 0, bottom: 0, left: `${(e / u) * 100}%`, width: 1, background: '#8fa5e6'}} />)}
            </div>
          )
        })()}
        {live ? <Wireframe layout={live} selected={selected} w={dw} /> : (
        <div
          data-grid lang="en" {...(lines ? {'data-baseline': ''} : {})}
          style={{
            display: 'grid', gridTemplateColumns: `repeat(${model?.units ?? 52}, 1fr)`, gridAutoRows: 'minmax(calc(2 * var(--b)), auto)',
            fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, color: INK, columnGap: 0,
            background: lines ? `repeating-linear-gradient(to bottom, ${PAPER} 0 calc(var(--b) - 1px), #a8a8a8 calc(var(--b) - 1px) var(--b))` : undefined, fontFamily: BODY_FACE, fontVariantLigatures: 'common-ligatures contextual', fontVariantNumeric: 'oldstyle-nums', fontKerning: 'normal',
          }}
        >
          {model?.cells.map((c: Cell, i: number) => (
            <div
              key={i} data-cell data-index={c.index} data-style={c.style} data-selected={picked.includes(c.index) ? '' : undefined}
              onPointerDown={(e) => (mode === 'content' ? (e.pointerType !== 'touch' ? beginContent(e, c) : undefined) : begin(e, c.index, 'move'))}
              style={{...css(c.style), position: 'relative', minWidth: 0, cursor: mode === 'content' ? 'grab' : 'move', userSelect: 'none', pointerEvents: out ? 'none' : undefined, touchAction: mode === 'boxes' && selected === c.index ? 'none' : undefined, outline: picked.includes(c.index) || (ghost && ghost.over === c.index) ? `1px solid ${INK}` : mode === 'boxes' ? `1px solid ${GREY}` : undefined, outlineOffset: -1}}
              {...(ghost && ghost.over === c.index ? {'data-drop': ''} : {})}
            >
              <Content piece={c.piece} opening={c === firstText} src={src} set={c.set} cellIndex={c.index} />
              {isPinned(c) && <div data-pinned style={{position: 'absolute', left: 0, top: 0, width: 8, height: 8, background: INK, zIndex: 2}} />}
              {mode === 'content' && ( // top-left, on screen however far a zoomed layout is panned; black when pinned, over the pin mark
                <div data-grip onPointerDown={(e) => { e.stopPropagation(); beginContent(e, c) }} style={{position: 'absolute', left: 0, top: 0, width: fingers ? 36 : 24, height: fingers ? 36 : 24, boxSizing: 'border-box', border: `1px solid ${INK}`, background: isPinned(c) ? INK : PAPER, color: isPinned(c) ? PAPER : INK, font: '14px/22px sans-serif', textAlign: 'center', touchAction: 'none', cursor: 'grab', zIndex: 3}}>≡</div>
              )}
              {mode === 'boxes' && picked.length === 1 && selected === c.index && EDGES.map((h) => (
                <div key={h.mode} data-handle={h.mode} onPointerDown={(e) => begin(e, c.index, h.mode)} style={{position: 'absolute', cursor: h.cursor, touchAction: 'none', zIndex: 2, background: PAPER, border: h.mode.length === 2 ? `1px solid ${INK}` : undefined, boxSizing: 'border-box', ...(fingers ? fat(h.style) : h.style)}} />
              ))}
            </div>
          ))}
        </div>
        )}
        {mode === 'boxes' && model && !live && layout && (() => {
          const drawn = new Set(model.cells.map((c) => c.index))
          const empty = layout.boxes.flatMap((b, i) => (drawn.has(i) ? [] : [{b, i}]))
          return empty.length > 0 && (
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 12}}>
              {empty.map(({b, i}) => (
                <div
                  key={i} data-empty data-index={i} data-selected={picked.includes(i) ? '' : undefined}
                  onPointerDown={(e) => { e.stopPropagation(); setSelected(i) }}
                  style={{border: `1px solid ${selected === i ? INK : GREY}`, outline: selected === i ? `1px solid ${INK}` : undefined, outlineOffset: -2, font: '12px/18px sans-serif', color: selected === i ? INK : GREY, padding: '2px 8px', cursor: 'pointer', background: PAPER}}
                >
                  empty {b.kind === 'image' ? 'picture' : b.kind}
                </div>
              ))}
            </div>
          )
        })()}
        {model && model.rest.length > 0 && (
          <div data-rest {...(ghost?.over === 'rest' ? {'data-drop': ''} : {})} style={{marginTop: 24, borderTop: `1px solid ${INK}`, outline: ghost?.over === 'rest' ? `1px solid ${INK}` : undefined, paddingTop: 12, fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`}}>
            {model.rest.map((p, i) => (
              <div key={i} data-piece><Content piece={p} opening={false} src={src} inline /></div>
            ))}
          </div>
        )}
      </div>
      </div>
      {ghost && <div data-ghost style={{position: 'fixed', left: ghost.x + 8, top: ghost.y + 8, border: `1px solid ${INK}`, background: PAPER, font: '12px/18px sans-serif', color: INK, padding: '0 6px', pointerEvents: 'none', zIndex: 10}}>{ghost.label}</div>}
      </>
      )}
      {(isPost || format === 'desktop') && !fingers && layout && layout.boxes.length > 0 && deals.length > 0 && (
        <div data-deals style={{position: 'sticky', bottom: 8, left: 0, zIndex: 7, display: 'flex', alignItems: 'flex-end', width: 'fit-content', padding: '4px 8px', background: PAPER, border: `1px solid ${INK}`}}>
          <span style={{font: '12px/18px sans-serif', color: INK, marginRight: 8, alignSelf: 'center'}}>Deal</span>
          {deals.map((d, i) => ({d, i})).filter(({i}) => i === 0 || i >= deals.length - 4).map(({d, i}) => (
            <DealThumb key={i} layout={d} n={i + 1} on={JSON.stringify(d.boxes) === JSON.stringify(layout.boxes)} onPick={() => {
              if (patch.disabled || JSON.stringify(d.boxes) === JSON.stringify(layout.boxes)) return
              setSelected(null)
              save(ensureIds(d), true)
            }} />
          ))}
        </div>
      )}
    </div>
    </EditContext.Provider>
  )
}
