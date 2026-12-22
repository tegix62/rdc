/*
  PAGES: a blog post on the canvas. The post's real words and pictures on its layout, placed by the same function the
  site uses (postCells in src/lib/layout/postFlow.ts) and drawn on the page at the width a case study has, with the grid
  behind it. A post with no layout is drawn as the site draws it, one running column (stackLayout); looking writes
  nothing. Moved here from the Layout view in Structure, which this tool replaces.

  Pick: click a box, shift-click for more. Shuffle lays the post out again in reading order (readingLayout.ts): only
  the picked boxes get a new place, or every box when none is picked. A grid keeps the layout and moves each box to
  that grid's nearest columns. Drag a box to move it, an edge or corner to
  resize it, snapped to the grid (src/lib/layout/edit.ts); drag from inside a picture to put it on another picture. Every
  change is one patch to the draft's layoutSpec, made through `write`, so Undo takes it back in one step. Words are not
  typed here: Edit opens the post's form in Structure at that paragraph.
*/
import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties, MutableRefObject} from 'react'
import {useClient} from 'sanity'
import {fitPostBaselines} from '../../../src/lib/layout/postBaseline'
import {setSpots, gridSpots} from '../../../src/lib/layout/postSet'
import {LAYOUT_PX, LAYOUT_TEXT_PX, hasWords, inReadingOrder, parsePostLayout, pictureFit, pinTakes, placedBoxes, postCells, withHeader} from '../../../src/lib/layout/postFlow'
import type {Cell, Piece} from '../../../src/lib/layout/postFlow'
import {moveBox, resizeBox, resizeCorner} from '../../../src/lib/layout/edit'
import type {Corner, Edge} from '../../../src/lib/layout/edit'
import {serializeLayout} from '../../../src/lib/layout/spec'
import type {Layout} from '../../../src/lib/layout/types'
import {GREY, INK, typeStyles} from '../../../src/lib/layout/render'
import {LATTICES} from '../../../src/lib/layout/lattices'
import {postInventory} from '../../../src/lib/layout/postInventory'
import {blankLayout, stackLayout} from '../../../src/lib/layout/pageBody'
import {ADD_CHOICES} from '../../../src/lib/blocks'
import {readingLayout} from '../../../src/lib/layout/readingLayout'
import {embedWidth, parseEmbed} from '../../../src/lib/embed'
import {itemAspect, itemKind, plainText} from '../../../src/lib/builder/rows'
import {aspectNumber, cellAspect, hasSlots} from '../../../src/lib/slotShape'
import {layoutLattice} from '../../lib/layoutsModel'
import {measureFromDom} from '../../lib/measureDom'
import {addBoxAt, bakeView, deleteBox, ensureIds, pinItem, pinsKeepTaking, unpinItem} from '../../lib/postLayoutOps'
import {addContent, textPatch} from '../../../src/lib/layout/pageBody'
import type {NewKind} from '../../../src/lib/layout/pageBody'
import {Chooser} from './Chooser'
import {createPortal} from 'react-dom'
import {useKeepTyping} from './useKeepTyping'
import {IconButton, KeyboardDown, RemoveButton} from './PhoneChrome'
import {caretToTap, tappedAt} from './caret'
import {Pictures} from './Pictures'
import {Plus} from './Plus'
import {VideoSettings} from './VideoSettings'
import {BlockFace, BlockFields, hasFields} from './BlockFace'
import {setImage, setItemField} from '../../../src/lib/builder/edit'
import {PAPER, btn, label} from '../ui'
import {DealsStrip} from './DealsStrip'
import {pageSize} from './PageCanvas'
import {useDeleteKey} from './useDeleteKey'
import type {GridId} from './gridLines'
import {LATTICE_OF, columnLines} from './gridLines'
import {insertInPost, layoutForOrder, moveInPost} from '../../../src/lib/layout/postOrder'

const GREY_FILL = '#f4f4f4'
const NAVY = '#002885'

/* Typing in a paragraph: the canvas provides it; a box drawn without it (the list below) only shows. */
interface EditApi {
  selected: number | null            // the selected box (a second click on a paragraph in it starts typing)
  editing: string | null             // the paragraph being typed in
  setEditing: (key: string | null) => void
  canType: (key: string) => boolean  // plain words only: bold, italic and links are left to Edit
  commit: (key: string, text: string) => void
  phone?: boolean                    // on a phone typing starts on a double tap, not on the second tap
}
const EditContext = createContext<EditApi | null>(null)

const HEADING = /^h[1-6]$/
/* The page's faces (src/styles/parts/01-base.css): Gothic A1 for reading, Inter Tight for headings; loaded in sanity.config.ts */
const BODY_FACE = "'Gothic A1', sans-serif"
const HEADING_FACE = "'Inter Tight Variable', 'Inter Tight', sans-serif"
const plain = (b: any): string => (Array.isArray(b?.children) ? b.children : []).map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join('')

/* image-<id>-<W>x<H>-<ext> to a CDN address, by hand: no dependency, nothing stored. */
export function imageSrc(item: any, projectId: string, dataset: string): string | null {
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
const PROSE: CSSProperties = {position: 'relative', maxWidth: '62ch', lineHeight: 'calc(3 * var(--b))', top: 'calc(round(nearest, var(--bb), var(--b)) - var(--bb))', ['--bb' as any]: 'var(--base-body, calc(1.5 * var(--b) + 0.3em))'}
const HEAD_LINE: CSSProperties = {fontSize: 'inherit', lineHeight: 'calc(3 * var(--b))', fontWeight: 700, fontFamily: HEADING_FACE}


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
            key={`${b._key ?? i}${typing ? ' typing' : ''}`} data-key={b._key} /* drawn anew after typing: the browser's own text would stay beside it */
            {...(typing ? {contentEditable: true, suppressContentEditableWarning: true, 'data-typing': ''} : {})}
            ref={typing ? (el) => { if (el && document.activeElement !== el) { el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r); caretToTap(el) } } : undefined}
            onPointerDownCapture={() => { was.current = !!edit && cellIndex !== undefined && edit.selected === cellIndex }}
            onPointerDown={typing ? (e) => e.stopPropagation() : undefined}
            onClick={() => { if (edit && !typing && was.current && !edit.phone && typeof b._key === 'string' && edit.canType(b._key)) edit.setEditing(b._key) }}
            onBlur={typing ? (e) => { edit!.commit(b._key, e.currentTarget.textContent ?? ''); edit!.setEditing(null) } : undefined}
            onKeyDown={typing ? (e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } else if (e.key === 'Escape') { e.currentTarget.textContent = text; e.currentTarget.blur() } } : undefined}
            style={{...style, ...(typing ? {userSelect: 'text', cursor: 'text', outline: `2px solid ${INK}`, outlineOffset: 2} : {})}}
          >{b.listItem ? '– ' : ''}{text || (edit && !typing && i === 0 && !items.some(hasWords) ? <span style={{borderBottom: `1px solid ${INK}`}}>Type here</span> : '')}</p>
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


/* A page-builder block drawn in its box: a media row's pictures, the Mosaic's pictures, or an empty one asking for its first. */
function Block({item, src}: {item: any; src: (i: any) => string | null}) {
  const frame: CSSProperties = {position: 'relative', height: '100%', boxSizing: 'border-box', padding: 8, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start', justifyContent: 'center', background: GREY_FILL}
  if (item._type === 'mediaRowSection') {
    /* the row's pictures at the shapes the site gives them (pageRows): their own, or the row's one shape in equal slots */
    const parts: any[] = (Array.isArray(item.items) ? item.items : []).filter((x: any) => x && typeof x._type === 'string')
    const fileOf = (x: any) => src(itemKind(x) === 'video' ? x.videoPoster : x.image)
    if (parts.some((x) => fileOf(x) || itemKind(x) !== 'image')) {
      const slot = hasSlots(item) ? aspectNumber(cellAspect(item, parts)) : null
      return (
        <div data-block-pictures style={{display: 'flex', gap: 8}}>
          {parts.map((x, i) => {
            const a = slot ?? itemAspect(x) ?? 1
            const file = fileOf(x)
            const shape: CSSProperties = {flex: `${a} 1 0`, minWidth: 0, aspectRatio: String(a), boxSizing: 'border-box'}
            if (file) return <img key={x._key ?? i} src={file} alt="" style={{...shape, objectFit: item.rowLayout === 'fit' ? 'contain' : 'cover', display: 'block'}} />
            if (itemKind(x) === 'text') return <div key={x._key ?? i} style={{...shape, aspectRatio: undefined}}>{plainText(x.body)}</div>
            return <div key={x._key ?? i} style={{...shape, background: GREY_FILL, font: '12px/18px sans-serif', padding: 8}}>{itemKind(x) === 'video' ? 'Video' : ''}</div>
          })}
        </div>
      )
    }
    return <div data-block-empty style={{...frame, alignItems: 'center', minHeight: 96}}><Plus /></div>
  }
  if (hasFields(item._type)) return <BlockFace item={item} s="var(--s, 1)" />
  if (item._type === 'gridSection') {
    const tiles: any[] = (Array.isArray(item.tiles) ? item.tiles : []).filter((t: any) => src(t?.image))
    return (
      <div style={{...frame, justifyContent: 'flex-start', padding: 0}}>
        {tiles.length > 0 && <div style={{display: 'flex', flexWrap: 'wrap', gap: 4, width: '100%', height: '100%', overflow: 'hidden'}}>{tiles.map((t) => <img key={t._key} src={src(t.image)!} alt="" style={{height: '45%', minWidth: 0, flex: '1 1 20%', objectFit: 'cover'}} />)}</div>}
        {!tiles.length && <div style={boxLabel}>Mosaic</div>}
      </div>
    )
  }
  return <div style={boxLabel}>{ADD_CHOICES.find((b) => b.type === item._type)?.label ?? 'Block'}</div>
}


/* The one picture a box holds (an image in the text, or a media row of one, which is what Place here makes), if it holds one. */
const ANY = {} // no layout is this: what follows does not wait for a new one
const NEW_ITEM = '+' // a row with nothing in it: the picture picked becomes its first
const pictureIn = (i: any): {key: string; item?: string; asset?: unknown} | null => {
  if (typeof i?._key !== 'string') return null
  if (i._type === 'image') return {key: i._key, asset: i.asset}
  if (i._type === 'mediaRowSection' && !i.items?.length) return {key: i._key, item: NEW_ITEM}
  const only = i._type === 'mediaRowSection' && i.items?.length === 1 ? i.items[0] : null
  return only?._type === 'mediaImage' ? {key: i._key, item: only._key, asset: only.image?.asset} : null
}

export function Content({piece, opening, src, inline = false, set, cellIndex}: {piece: Piece; opening: boolean; src: (i: any) => string | null; inline?: boolean; set?: Cell['set']; cellIndex?: number}) {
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


export interface PostState {hasContent: boolean; picked: number}
export interface PostCtl {shuffle: () => void; regrid: (g: GridId) => void}

export function PostCanvas({doc, write, grid, gridOn, free = false, zoomOut, projectId, dataset, ctlRef, onState, onEdit, onTitle, phone, zoomedIn, slot, onLaid}: {
  doc: any
  write: (fields: Record<string, any>, before?: Record<string, any>) => unknown
  grid: GridId; gridOn: boolean; free?: boolean; zoomOut: boolean; projectId: string; dataset: string
  ctlRef: MutableRefObject<PostCtl | null>
  onState: (s: PostState) => void
  onEdit: (key: string, itemKey?: string) => void
  onTitle: () => void
  /** On a phone: 'phone' stacks the post's boxes in reading order as a phone sees them; 'wide' draws the computer page at the phone's width (full size, scrolled sideways, with `zoomedIn`). A pick's actions go into `slot`. */
  phone?: 'phone' | 'wide'
  zoomedIn?: boolean
  slot?: HTMLElement | null
  /** Shuffle, a grid or a thumbnail changed the layout: on Phone that does not show, so the tool turns to Computer. */
  onLaid?: () => void
}) {
  const client = useClient({apiVersion: '2024-01-01'})
  const content = doc.body
  const list: any[] = Array.isArray(doc.body) ? doc.body : []
  const headerImage = doc.mainImage
  const spec: unknown = doc.layoutSpec
  const saved = useMemo(() => parsePostLayout(spec), [spec])
  const gridId = LATTICE_OF[grid]
  /* The header image is the post's first picture (withHeader): the deal counts it whatever the layout is. */
  const dealBody = useMemo(() => withHeader(content, headerImage, doc.title), [content, headerImage, doc.title])
  const hasContent = useMemo(() => { const i = postInventory(dealBody).inventory; return i.text + i.image + i.video > 0 }, [dealBody])
  const stacked = useMemo(() => (saved || spec ? null : hasContent ? stackLayout(dealBody, gridId) : blankLayout(gridId)), [saved, spec, hasContent, dealBody, gridId])
  const layout = saved ?? stacked
  /* the post with no layout, one running column: the strip's first thumbnail */
  const column = useMemo(() => (hasContent ? stackLayout(dealBody, gridId) : blankLayout(gridId)), [hasContent, dealBody, gridId])
  const body = useMemo(() => withHeader(content, headerImage, doc.title, layout), [content, headerImage, doc.title, layout])

  /* how wide the area is, and the page in it (the width a case study has) */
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
  const full = pageSize(area.w).width
  const [ratio, setRatio] = useState(0) // grid height / drawn width, measured
  const sized = useRef<{model: unknown; area: unknown; out: boolean} | null>(null) // what `ratio` was last measured for
  const dw = phone === 'phone' ? area.w : phone === 'wide' ? (zoomedIn ? 1200 : area.w) : zoomOut && ratio > 0 ? Math.max(240, Math.min(full, (area.h - 48) / ratio)) : full
  const out = zoomOut && !phone

  /* Which pictures have transparency, so the page crops and shows whole as the site does (pictureFit) */
  const refs = useMemo(() => (Array.isArray(body) ? [...new Set(body.flatMap((i: any) => (i?._type === 'image' && typeof i.asset?._ref === 'string' ? [i.asset._ref as string] : [])))].sort() : []), [body])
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

  const [editing, setEditing] = useState<string | null>(null) // the paragraph being typed in
  const [fieldsAt, setFieldsAt] = useState<{x: number; y: number; width: number} | null>(null) // under a picked Button or Embed
  const [fresh, setFresh] = useState<string | null>(null) // the one just placed: its first field takes the cursor
  const [typingField, setTypingField] = useState(false)
  /* Placement: at most once a frame */
  const [model, setModel] = useState<ReturnType<typeof postCells> | null>(null)
  useEffect(() => {
    if (!layout) { setModel(null); return }
    const id = requestAnimationFrame(() => {
      const withAlpha = Array.isArray(body) ? body.map((i: any) => (i?._type === 'image' ? {...i, hasAlpha: alpha[i.asset?._ref] === true} : editing && i?._key === editing ? {...i, typing: true} : i)) : body
      setModel(postCells(layout, withAlpha))
    })
    return () => cancelAnimationFrame(id)
  }, [layout, body, alpha, editing])
  useLayoutEffect(() => {
    const g = scroller.current?.querySelector('[data-grid]') as HTMLElement | null
    if (!g) return
    const r = g.getBoundingClientRect()
    if (!(r.width > 0)) return
    const q = r.height / r.width
    /* Zoomed out, the size follows the ratio and, as lines round to a third of a pixel, the ratio follows the size: two
       sizes could ask for each other for ever. So for one post in one window it only ever gets smaller. */
    const same = sized.current
    const settled = out && same?.model === model && same.area === area && same.out === out
    if (settled ? q > ratio * 1.01 : Math.abs(q - ratio) > 0.01 * Math.max(q, 0.01)) setRatio(q)
    sized.current = {model, area, out}
  })

  /* where the fonts' baselines fall in their lines, as the site measures it, at the size drawn */
  const type = useRef<HTMLDivElement>(null)
  const [fontsIn, setFontsIn] = useState(0)
  const [live, setLive] = useState<Layout | null>(null) // the layout while a drag is going
  useEffect(() => { let on = true; document.fonts?.ready.then(() => { if (on) setFontsIn((n) => n + 1) }); return () => { on = false } }, [])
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

  /* ---- picks, deals, saving ---- */
  const [picked, setPicked] = useState<number[]>([])
  const selected: number | null = picked.length === 1 ? picked[0] : null
  const [deals, setDeals] = useState<Layout[]>([])
  const [follow, setFollow] = useState<{keys: string[]; from: unknown} | null>(null) // the pieces that were picked, found again in the next deal
  const [ghost, setGhost] = useState<{x: number; y: number; label: string; over: number | 'rest' | null} | null>(null)
  const [asked, setAsked] = useState<{key: string; item?: string; poster?: boolean} | null>(null) // the box the pictures are shown for
  const closePictures = useCallback(() => setAsked(null), [])
  const [chooser, setChooser] = useState<{x: number; y: number; before?: string} | null>(null) // `before`: a plus between two pieces, in front of this block
  const [lift, setLift] = useState<{index: number; dx: number; dy: number; at: string; scale: number; line: number | null} | null>(null) // Phone: the piece under the finger, and where it would land
  const docId = String(doc._id ?? '').replace(/^drafts\./, '')
  useEffect(() => { setPicked([]); setDeals([]); setAsked(null) }, [docId])
  const fingers = useMemo(coarse, [])
  const justDragged = useRef(false) // a drag just ended: the tap it ends with is not a pick
  const lastTap = useRef<{index: number; t: number} | null>(null)
  const titleDown = useRef(false) // the press began on the title while nothing was being typed

  /* one change, one patch: the layout as the draft's layoutSpec; Undo (the tool's) puts the earlier one back */
  const save = (next: Layout | undefined, dealt = false) => {
    if (next) write({layoutSpec: serializeLayout(dealt || !next.forPost ? next : {...next, forPost: undefined})}, {layoutSpec: spec})
    else write({layoutSpec: undefined}, {layoutSpec: spec})
  }
  /* A band of the page no box covers, across its whole width, is closed up: everything below it moves up, leaving the layout's own gap. */
  const closeHoles = (l: Layout): Layout => {
    const GAP = 2
    let boxes = l.boxes
    for (let n = 0; n < 100; n++) {
      const sorted = boxes.filter((b) => b.kind !== 'head').sort((a, b) => a.y - b.y)
      if (!sorted.length) break
      let reach = sorted[0].y
      let moved = false
      for (const b of sorted) {
        if (b.y - reach > GAP) {
          const d = b.y - reach - GAP
          const from = b.y
          boxes = boxes.map((x) => (x.kind !== 'head' && x.y >= from ? {...x, y: x.y - d} : x))
          moved = true
          break
        }
        reach = Math.max(reach, b.y + b.h)
      }
      if (!moved) break
    }
    return boxes === l.boxes ? l : {...l, boxes, heightUnits: Math.max(l.headerUnits, ...boxes.map((b) => b.y + b.h)) + 2}
  }
  const current = deals.findIndex((d) => !!layout && d.latticeId === layout.latticeId && JSON.stringify(d.boxes) === JSON.stringify(layout.boxes))
  /* a new layout goes on the page and into the strip */
  const take = (next: Layout) => {
    setDeals((d) => [...(d.length ? d : saved ? [saved] : []), next])
    save(next, true)
    onLaid?.()
  }
  /* Shuffle gives the picked boxes a new place; with nothing picked, or on a layout not in reading order yet, every box */
  const shuffle = () => {
    if (!layout || !hasContent) return
    const base = inReadingOrder(saved) ? bakeView(saved!) : null
    const ids = new Set(picked.flatMap((i) => (base?.boxes[i]?.id ? [base.boxes[i].id as string] : [])))
    const now = JSON.stringify(layout.boxes)
    let next: Layout | null = null
    for (let n = 0; n < 12; n++) { // never the layout it already has, when there is another
      next = readingLayout(dealBody, layoutLattice(layout), Math.floor(Math.random() * 1e9), ids.size ? base : null, ids)
      if (JSON.stringify(next.boxes) !== now) break
    }
    if (picked.length) setFollow({keys: (model?.cells ?? []).filter((c) => picked.includes(c.index)).flatMap((c) => c.piece.items.map((i: any) => String(i?._key))), from: spec})
    take(next!)
  }
  /* the picks stay on the same pieces after a deal, so Shuffle can be pressed again */
  useEffect(() => {
    if (!follow || !model || spec === follow.from) return
    const keys = new Set(follow.keys)
    const there = model.cells.filter((c) => c.piece.items.some((i: any) => keys.has(String(i?._key))))
    if (!there.length) return // not drawn yet
    setPicked(there.map((c) => c.index))
    setFollow(null)
  }, [model, follow, spec])
  const regrid = (g: GridId) => {
    if (!saved || !hasContent || saved.latticeId === LATTICE_OF[g]) return // before a layout is saved the grid only changes how the page is drawn
    setPicked([])
    const next = readingLayout(dealBody, LATTICES[LATTICE_OF[g]], Math.floor(Math.random() * 1e9), bakeView(saved))
    if (current < 0) { take(next); return }
    setDeals((d) => d.map((l, i) => (i === current ? next : l))) // the same layout on another grid: its thumbnail stays where it is
    save(next, true)
    onLaid?.()
  }
  ctlRef.current = {shuffle, regrid}
  useEffect(() => { onState({hasContent, picked: picked.length}) }, [hasContent, picked.length])

  const remove = () => {
    if (!layout || selected === null) return
    const cell = model?.cells.find((c) => c.index === selected)
    let next = deleteBox(layout, selected)
    for (const i of cell?.piece.items ?? []) if (typeof i?._key === 'string') next = unpinItem(next, i._key)
    setPicked([])
    save(next)
  }
  /* Delete or Backspace: every picked box goes, in one change (from the last, so the others keep their places). */
  const removePicked = () => {
    if (!layout || !picked.length) return
    let next = layout
    for (const index of [...picked].sort((a, b) => b - a)) {
      const cell = model?.cells.find((c) => c.index === index)
      next = deleteBox(next, index)
      for (const i of cell?.piece.items ?? []) if (typeof i?._key === 'string') next = unpinItem(next, i._key)
    }
    setPicked([])
    save(next)
  }
  useDeleteKey(!zoomOut && !editing && !asked && picked.length ? removePicked : null)
  /* Double click on a box of words: typing, as far as words are typed here; else what Edit does. */
  const typeAt = (e: React.MouseEvent, c: Cell) => {
    if (out || (e.target as HTMLElement).closest('[contenteditable]') || !c.piece.items.every((i: any) => i?._type === 'block')) return
    const paras = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('p[data-key]')]
    const under = paras.find((p) => { const b = p.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom })
    const key = (under ?? paras[0])?.dataset.key
    if (!key) return
    if (edit.canType(key)) setEditing(key)
    else onEdit(key)
  }
  /* A tap on a phone adds the box to the pick, or drops it from the pick if it is in it. Two taps in a row on words type in them. */
  const tapCell = (e: React.MouseEvent, c: Cell) => {
    if (justDragged.current || (e.target as HTMLElement).closest('[contenteditable]')) return
    /* on the click, not the press: under a finger the click would land on the pictures */
    if (!phone) { if (!e.shiftKey && !out) askEmpty(c); return }
    const now = Date.now()
    const before = lastTap.current
    lastTap.current = {index: c.index, t: now}
    /* in Phone view one tap on words types there; words with bold, italic or links are only picked, for Edit */
    if (phone === 'phone' && c.piece.items.every((i: any) => i?._type === 'block')) {
      const paras = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('p[data-key]')]
      const key = (paras.find((p) => { const b = p.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom }) ?? paras[0])?.dataset.key
      setPicked([c.index])
      if (key && edit.canType(key)) { tappedAt(e.clientX, e.clientY); typeAt(e, c) }
      return
    }
    if (before && before.index === c.index && now - before.t < 380 && c.piece.items.every((i: any) => i?._type === 'block')) { lastTap.current = null; setPicked([c.index]); typeAt(e, c); return }
    if (!picked.length) askEmpty(c)
    setPicked((p) => (p.includes(c.index) ? p.filter((x) => x !== c.index) : [...p, c.index]))
  }
  const changeImage = (assetId: string, key: string, itemKey?: string) => {
    if (itemKey === NEW_ITEM) {
      const item = {_type: 'mediaImage', _key: `${key}i`, image: {_type: 'image', asset: {_type: 'reference', _ref: assetId}}}
      write({body: list.map((i: any) => (i?._key === key ? {...i, items: [item]} : i))}, {body: list})
      return
    }
    if (itemKey) { const next = setImage(list, key, itemKey, assetId); if (next !== list) write({body: next}, {body: list}); return }
    const ref = {_type: 'reference', _ref: assetId}
    if (key === 'header') write({mainImage: {...(headerImage ?? {_type: 'image'}), asset: ref}}, {mainImage: headerImage})
    else write({body: list.map((i: any) => (i?._key === key ? {...i, asset: ref} : i))}, {body: list})
  }
  /* Typing: one patch when the typing stops. Only plain words: a paragraph with bold, italic or a link is left to Edit. */
  const edit: EditApi = {
    selected, editing, setEditing, phone: !!phone,
    canType: (key) => textPatch(list, 'body', key, '') !== null,
    commit: (key, text) => {
      const was = list.find((b: any) => b?._key === key)
      const old = (Array.isArray(was?.children) ? was.children : []).map((c: any) => c?.text ?? '').join('')
      if (!was || old === text || textPatch(list, 'body', key, text) === null) return
      write({body: list.map((b: any) => (b?._key === key ? {...b, children: [{...b.children[0], text}]} : b))}, {body: list})
    },
  }
  /* a post in reading order takes a new box below everything, where its words come */
  const atTheEnd = (l: Layout, id: string): Layout => {
    const y = Math.max(l.headerUnits, ...l.boxes.filter((b) => b.id !== id).map((b) => b.y + b.h)) + 4
    const boxes = l.boxes.map((b) => (b.id === id ? {...b, y, from: 'post' as const} : b))
    return {...l, boxes, heightUnits: Math.max(...boxes.map((b) => b.y + b.h)) + 2}
  }
  /* a Button or an Embed just placed is picked as soon as it is drawn, with the cursor in its first field */
  const showFields = (key: string) => { setFresh(key); setFollow({keys: [key], from: ANY}) }
  /* The post in a new order, and its layout made again for it (the other boxes keep their columns), in one patch. */
  const reorder = (next: any[], moved: string[]) => {
    if (!saved) { write({body: next}, {body: list}); return }
    const laid = layoutForOrder(withHeader(next, headerImage, doc.title), layoutLattice(saved), Math.floor(Math.random() * 1e9), bakeView(saved), moved)
    write({layoutSpec: serializeLayout(laid), body: next}, {layoutSpec: spec, body: list})
  }
  /* A Button or an Embed as its fields now make it. In a post in reading order an embed that has just become a player
     (or a Video) gets a place that suits it. */
  const setBlock = (next: any) => {
    const was = list.find((b) => b?._key === next._key)
    if (!was) return
    const body = list.map((b) => (b === was ? next : b))
    if (next._type !== was._type) setPicked([])
    const shape = (b: any) => (b._type === 'embed' ? JSON.stringify([embedWidth(b.code), parseEmbed(b.code)?.height]) : b._type)
    if (inReadingOrder(saved) && shape(next) !== shape(was)) { setFollow({keys: [next._key], from: spec}); reorder(body, [next._key]) }
    else write({body}, {body: list})
  }
  const askAdded = (added: {list: any[]; key: string}) => { const at = pictureIn(added.list[added.list.length - 1]); if (at) setAsked(at) }
  /* Add a box: a box in the layout and the block that fills it in the post, in one patch (so one Undo). A post with no
     layout is one running column (a new post is): the block goes at its end. */
  const addBox = (kind: NewKind) => {
    const before = chooser?.before
    setChooser(null)
    if (before) { // a plus between two pieces, on Phone
      const {list: [item], key} = addContent([], kind, true)
      reorder(insertInPost(list, item, before), [key])
      setPicked([])
      if (hasFields(item._type)) { showFields(key); return }
      if (kind === 'image') askAdded({list: [item], key})
      else setEditing(key)
      return
    }
    if (kind === 'button' || kind === 'embed') {
      const {list: [item], key} = addContent([], kind, true)
      if (!saved || inReadingOrder(saved)) { reorder(insertInPost(list, item, null), [key]); showFields(key); return }
    }
    if (!saved) {
      const added = addContent(list, kind, true)
      write({body: added.list}, {body: list})
      if (kind === 'image') askAdded(added)
      else setEditing(added.key)
      return
    }
    const m = measureFromDom(layoutLattice(saved).unitPx, typeStyles('site'))
    try {
      const base = ensureIds(bakeView(saved))
      const grown = addBoxAt(base, kind === 'text' ? 'text' : 'image', m, Math.floor(Math.random() * 1e9))
      if (!grown) return
      const next = ensureIds(grown)
      const had = new Set(base.boxes.map((b) => b.id))
      const box = next.boxes.find((b) => b.id && !had.has(b.id)) ?? next.boxes[next.boxes.length - 1]
      const added = addContent(list, kind, true)
      const pinned = pinItem(next, added.key, box.id as string)
      const done = inReadingOrder(base) ? atTheEnd(pinned, box.id as string) : closeHoles(pinned)
      write({layoutSpec: serializeLayout(done.forPost ? {...done, forPost: undefined} : done), body: added.list}, {layoutSpec: spec, body: list})
      setPicked([])
      if (kind === 'image') askAdded(added)
      if (hasFields(added.list[added.list.length - 1]?._type)) showFields(added.key)
      if (kind === 'text') setEditing(added.key) // the cursor is in the new box at once
    } finally {
      ;(m as typeof m & {dispose?: () => void}).dispose?.()
    }
  }
  /* the bar sits above the box, below it when there is no room above (the top of the page) */
  const [barBelow, setBarBelow] = useState(false)
  useLayoutEffect(() => {
    if (selected === null) return
    const el = scroller.current?.querySelector(`[data-cell][data-index="${selected}"]`) as HTMLElement | null
    const page = scroller.current?.querySelector('[data-page]') as HTMLElement | null
    if (!el || !page) return
    const below = el.getBoundingClientRect().top - page.getBoundingClientRect().top < 52
    if (below !== barBelow) setBarBelow(below)
  })
  const setVideo = (field: string, value: unknown) => {
    const rowKey = pickedFirst?._key
    if (typeof rowKey !== 'string' || !pickedVideo) return
    const next = setItemField(list, rowKey, pickedVideo._key, field, value)
    if (next !== list) write({body: next}, {body: list})
  }
  const changePoster = (assetId: string, rowKey: string) => {
    if (!pickedVideo) return
    const next = setItemField(list, rowKey, pickedVideo._key, 'videoPoster', {_type: 'image', asset: {_type: 'reference', _ref: assetId}})
    if (next !== list) write({body: next}, {body: list})
  }
  const pickedCell = selected !== null ? model?.cells.find((c) => c.index === selected) : undefined
  const pickedFirst = pickedCell?.piece.items[0]
  const pickedIsText = pickedFirst?._type === 'block'
  const pickedPicture = pictureIn(pickedFirst)
  /* a video in a row: its settings go in the bar */
  const pickedVideo = pickedFirst?._type === 'mediaRowSection' ? (pickedFirst.items ?? []).find((i: any) => i?._type === 'mediaVideo') : undefined
  const pickedFields = picked.length === 1 && hasFields(pickedFirst?._type)
  const askPicture = (poster = false) => { const at = poster ? {key: pickedFirst?._key} : pickedPicture; if (typeof at?.key === 'string') setAsked({...(at as {key: string; item?: string}), poster}) }
  /* an empty picture shows the pictures at once */
  const askEmpty = (c: Cell) => { const at = pictureIn(c.piece.items[0]); if (at && !at.asset) setAsked(at) }

  /* ---- hand editing ---- */
  const drag = useRef<boolean>(false)
  const begin = (e: React.PointerEvent, index: number, mode: Mode) => {
    if (!layout) return
    e.preventDefault(); e.stopPropagation()
    if (e.shiftKey && !fingers && mode === 'move') { setPicked((p) => (p.includes(index) ? p.filter((x) => x !== index) : [...p, index])); return }
    const base = bakeView(layout)
    setPicked([index])
    const d: Drag = {mode, x: e.clientX, y: e.clientY, base, index, moved: false, next: base}
    drag.current = true
    const unit = dw / (model?.units ?? 52)
    const lattice = layoutLattice(base)
    const move = (ev: PointerEvent) => {
      if (ev.buttons === 0) { finish(false); return }
      if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 3) return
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
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel)
      drag.current = false
      setLive(null)
      if (d.moved) { justDragged.current = true; setTimeout(() => { justDragged.current = false }, 60) }
      if (!commit || !d.moved) return
      const next = clearOfOthers(d.next, d.index, d.mode === 'move')
      if (next && JSON.stringify(next) !== JSON.stringify(d.base)) save(ensureIds(next)) // a drag that ends where it began writes nothing
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel)
  }
  /* The box where it was dropped, never over another: a moved box is pushed down to the first free spot, a resize that would cover another is refused (null). */
  function clearOfOthers(next: Layout, index: number, push: boolean): Layout | null {
    const hit = (b: Layout['boxes'][number], o: Layout['boxes'][number]) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h
    let box = next.boxes[index]
    for (let n = 0; n < 200; n++) {
      const over = next.boxes.filter((o, i) => i !== index && hit(box, o))
      if (!over.length) break
      if (!push) return null
      box = {...box, y: Math.max(...over.map((o) => o.y + o.h)) + 2}
    }
    return {...next, boxes: next.boxes.map((b, i) => (i === index ? box : b)), heightUnits: Math.max(next.heightUnits, box.y + box.h + 2)}
  }
  /* A picture dragged from inside it: dropped on another picture's box they swap; a click picks it. */
  const beginPicture = (e: React.PointerEvent, c: Cell) => {
    if (!layout) return
    e.preventDefault(); e.stopPropagation()
    const key = c.piece.items[0]?._key
    if (typeof key !== 'string') return
    const start = {x: e.clientX, y: e.clientY}
    let moved = false
    const find = (x: number, y: number) => {
      const stack = document.elementsFromPoint(x, y)
      const el = stack.map((n) => n.closest('[data-cell]')).find(Boolean) as HTMLElement | undefined
      const idx = el ? Number(el.dataset.index) : -1
      return {cell: model?.cells.find((k) => k.index === idx) ?? null, rest: stack.some((n) => n.closest('[data-rest]'))}
    }
    const label = 'Image'
    const move = (ev: PointerEvent) => {
      if (ev.buttons === 0) { stop(); return }
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return
      moved = true
      const hit = find(ev.clientX, ev.clientY)
      setGhost({x: ev.clientX, y: ev.clientY, label, over: hit.rest ? 'rest' : hit.cell && hit.cell !== c ? hit.cell.index : null})
    }
    const up = (ev: PointerEvent) => {
      const hit = find(ev.clientX, ev.clientY)
      stop()
      if (!moved) { setPicked((p) => (e.shiftKey ? (p.includes(c.index) ? p.filter((x) => x !== c.index) : [...p, c.index]) : [c.index])); return }
      if (hit.rest) { if (layout.pins && key in layout.pins) save(unpinItem(bakeView(layout), key)); return }
      const target = hit.cell
      if (!target || target === c || target.piece.kind === 'set' || target.piece.items[0]?._type === 'block') return
      const base = ensureIds(bakeView(layout))
      const idOf = (i: number) => base.boxes[i].id as string
      let next = pinItem(base, key, idOf(target.index))
      const swapKey = target.piece.items[0]?._key
      if (typeof swapKey === 'string' && swapKey !== key) next = pinItem(next, swapKey, idOf(c.index))
      if (!pinTakes(next, body, key) || (typeof swapKey === 'string' && swapKey !== key && !pinTakes(next, body, swapKey))) return // the site would not show it there
      if (!pinsKeepTaking(layout, next, body)) return
      save(next)
    }
    const stop = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop)
      setGhost(null)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop)
  }
  /*
    Phone: the picked piece follows the finger, drawn small so the page shows behind it, and a line shows where it would
    land: between two pieces, or between two paragraphs. Near the top or bottom of the screen the page scrolls.
  */
  const beginLift = (e: React.PointerEvent, c: Cell) => {
    const sc = scroller.current
    const page = sc?.querySelector<HTMLElement>('[data-phone-post]')
    const keys = c.piece.items.map((i: any) => i?._key).filter((k: any) => typeof k === 'string' && list.some((b) => b?._key === k)) as string[]
    if (!sc || !page || !keys.length) return // the header image is the post's first picture: it stays first
    e.stopPropagation()
    const top = page.getBoundingClientRect().top
    const spots: {y: number; next: any[]}[] = []
    const add = (y: number, before: string | null) => { const next = moveInPost(list, keys, before); if (next !== list) spots.push({y: y - top, next}) }
    let end = top
    page.querySelectorAll<HTMLElement>('[data-cell]').forEach((el) => {
      const paras = [...el.querySelectorAll<HTMLElement>('p[data-key]')]
      const first = model?.cells.find((k) => k.index === Number(el.dataset.index))?.piece.items[0]?._key
      const r = el.getBoundingClientRect()
      if (paras.length) paras.forEach((p, i) => add((i ? p.getBoundingClientRect().top : r.top) - 14, p.dataset.key!))
      else if (typeof first === 'string') add(r.top - 14, first)
      end = r.bottom
    })
    add(end + 10, null)
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const from = {x: e.clientX, y: e.clientY, scroll: sc.scrollTop}
    const at = `${from.x - box.left}px ${from.y - box.top}px`
    const scale = Math.min(1, 140 / box.height)
    let now = {x: from.x, y: from.y}
    let moved = false
    let frame = 0
    let spot: (typeof spots)[number] | null = null
    const draw = () => {
      const y = now.y - page.getBoundingClientRect().top
      spot = spots.reduce<(typeof spots)[number] | null>((a, b) => (!a || Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a), null)
      /* over its own place it goes back where it was */
      const own = {top: box.top - top, bottom: box.bottom - top}
      if (spot && y > own.top && y < own.bottom && Math.abs(spot.y - y) > Math.min(y - own.top, own.bottom - y)) spot = null
      setLift({index: c.index, dx: now.x - from.x, dy: now.y - from.y + sc.scrollTop - from.scroll, at, scale, line: spot ? spot.y : null})
    }
    const tick = () => {
      const b = sc.getBoundingClientRect()
      const by = now.y > b.bottom - 56 ? 10 : now.y < b.top + 56 ? -10 : 0
      if (by) { const was = sc.scrollTop; sc.scrollTop += by; if (sc.scrollTop !== was) draw() }
      frame = requestAnimationFrame(tick)
    }
    const move = (ev: PointerEvent) => {
      now = {x: ev.clientX, y: ev.clientY}
      if (!moved && Math.hypot(now.x - from.x, now.y - from.y) < 8) return
      if (!moved) { moved = true; frame = requestAnimationFrame(tick) }
      draw()
    }
    const stop = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop)
      if (moved) { justDragged.current = true; setTimeout(() => { justDragged.current = false }, 60) }
      setLift(null)
    }
    const up = () => {
      stop()
      if (!moved || !spot) return
      setPicked([]) // the tools come back, Undo with them
      reorder(spot.next, keys)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop)
  }
  /* inside a picture the picture moves; on its edge the box does */
  const cellDown = (e: React.PointerEvent, c: Cell) => {
    if (out) return
    /* a phone: only a picked box takes the finger, any other lets the page scroll; a tap picks, in tapCell */
    if (phone) { if (!picked.includes(c.index) || editing) return; if (phone === 'wide') begin(e, c.index, 'move'); else beginLift(e, c); return }
    const first = c.piece.items[0]
    const isPicture = c.piece.kind !== 'set' && first?._type !== 'block'
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const edge = 10
    const onEdge = e.clientX - r.left < edge || r.right - e.clientX < edge || e.clientY - r.top < edge || r.bottom - e.clientY < edge
    if (isPicture && !onEdge) beginPicture(e, c)
    else begin(e, c.index, 'move')
  }

  /* a phone: what a pick can do, in the tools row (the computer shows the same over the box) */
  const phoneActions = !(phone && picked.length) ? null : (
    <>
      {picked.length === 1 && pickedVideo && typeof pickedFirst?._key === 'string' && <VideoSettings variant="row" item={pickedVideo} onSet={setVideo} onPoster={() => { askPicture(true) }} onEdit={() => onEdit(pickedFirst._key, pickedVideo._key)} />}
      {picked.length === 1 && pickedIsText && typeof pickedFirst?._key === 'string' && (editing ? <KeyboardDown /> : <IconButton icon="edit" label="Edit" onPress={() => onEdit(pickedFirst._key)} data-bar-edit="" />)}
      {picked.length === 1 && pickedPicture && <IconButton icon="picture" label="Change image" onPress={() => { askPicture() }} data-change-image="" />}
      <RemoveButton onPress={() => { setEditing(null); removePicked() }} />
    </>
  )
  const kbPad = useKeepTyping(!!phone && (!!editing || typingField), scroller, () => scroller.current?.querySelector<HTMLElement>('p[contenteditable], [data-block-fields] :focus') ?? null, [editing, typingField])
  /* a picked Button or Embed shows what it is made of under it: where that is, measured on the page */
  useLayoutEffect(() => {
    const cell = pickedFields && !out && !live && !lift ? scroller.current?.querySelector<HTMLElement>(`[data-cell][data-index="${picked[0]}"]`) : null
    const wrap = scroller.current?.querySelector<HTMLElement>('[data-page-wrap]')
    if (!cell || !wrap) { if (fieldsAt) setFieldsAt(null); return }
    const c = cell.getBoundingClientRect(), w = wrap.getBoundingClientRect()
    const width = Math.min(360, w.width - 16)
    const next = {x: Math.round(Math.max(8, Math.min(c.left - w.left, w.width - width - 8))), y: Math.round(c.bottom - w.top + 8 + (barBelow && !phone ? 48 : 0)), width}
    if (JSON.stringify(next) !== JSON.stringify(fieldsAt)) setFieldsAt(next)
  })
  const src = (i: any) => imageSrc(i, projectId, dataset)
  const firstText = model?.cells.find((c) => c.piece.items.some((i: any) => i?._type === 'block'))
  const baseline = gridOn
  return (
    <EditContext.Provider value={edit}>
    <div style={{position: 'absolute', inset: 0, ...(phone ? {display: 'flex', flexDirection: 'column'} : {})}}>
      <div ref={scroller} data-canvas data-post data-phone={phone} onPointerDownCapture={closePictures} style={{...(phone ? {position: 'relative', flex: '1 1 0', minHeight: 0} : {position: 'absolute', inset: 0}), overflowX: phone === 'wide' && zoomedIn ? 'auto' : 'hidden', overflowY: 'auto', background: '#f4f4f4', paddingBottom: kbPad || (phone && chooser ? 320 : undefined), boxSizing: 'border-box', overscrollBehavior: phone ? 'contain' : undefined}} onPointerDown={(e) => { if (e.target === e.currentTarget) setPicked([]) }}>
        <div data-page-wrap style={{position: 'relative', width: dw, margin: phone ? '0 auto 140px' : '24px auto 176px' /* the plus at the end scrolls clear of the deals strip */, background: '#fff', outline: phone ? 'none' : `1px solid ${INK}`}}>
          <div data-page ref={type} onPointerDown={() => setPicked([])} style={{position: 'relative', containerType: 'inline-size', width: dw, ['--s' as any]: phone === 'phone' ? 1 : dw / LAYOUT_PX, ['--b' as any]: phone === 'phone' ? '8px' : `${Math.round(dw * 3 / (model?.units ?? 52) / 2) / 3}px`, padding: '24px 0'}}>
            <div data-post-title onPointerDown={() => { titleDown.current = editing === null }} onClick={() => { if (titleDown.current && !out) onTitle() }} style={{cursor: out ? undefined : 'pointer', font: phone === 'phone' ? `700 28px / 1.1 ${HEADING_FACE}` : `700 calc(36px * var(--s)) / 1.1 ${HEADING_FACE}`, color: INK, padding: phone === 'phone' ? '0 16px 24px' : '0 0 calc(24px * var(--s))', margin: 0}}>{doc.title || 'Untitled'}</div>
            <div style={{position: 'relative'}}>
              {gridOn && layout && phone !== 'phone' && (() => {
                const lat = layoutLattice(layout)
                const u = lat.widthUnits
                const edges = [...new Set([...lat.starts, ...lat.ends])].sort((a, b) => a - b)
                return (
                  <div data-columns aria-hidden="true" style={{position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, pointerEvents: 'none', zIndex: 0}}>
                    {edges.map((e) => <div key={e} style={{position: 'absolute', top: 0, bottom: 0, left: `${(e / u) * 100}%`, width: 1, background: '#8fa5e6'}} />)}
                  </div>
                )
              })()}
              {!layout ? <div style={{...label, width: 'auto'}}>This layout could not be read.</div> : phone === 'phone' ? (
                /* the boxes as a phone stacks them, in reading order, a column wide; a tap picks, or types in words */
                <div data-phone-post style={{position: 'relative', display: 'grid', gap: 24, padding: '0 16px', fontSize: 16, color: INK, fontFamily: BODY_FACE}}>
                  {gridOn && <div data-columns aria-hidden="true" style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>{columnLines(grid, area.w, area.w - 32).map((x) => <div key={x} style={{position: 'absolute', top: 0, bottom: 0, left: x, width: 1, background: '#8fa5e6'}} />)}</div>}
                  {model?.cells.map((c: Cell, i: number) => (
                    <div key={c.index} data-cell data-index={c.index} data-selected={picked.includes(c.index) ? '' : undefined} onPointerDown={(e) => cellDown(e, c)} onClick={(e) => tapCell(e, c)}
                      style={{position: 'relative', minWidth: 0, background: '#fff', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: picked.includes(c.index) && editing === null ? 'none' : 'pan-y', ...(lift?.index === c.index ? {zIndex: 60, transform: `translate(${lift.dx}px, ${lift.dy}px) scale(${lift.scale})`, transformOrigin: lift.at} : {}), ...(c.set ? {aspectRatio: `${c.set.w} / ${c.set.h}`} : {})}}>
                      <Content piece={c.piece} opening={false} src={src} set={c.set} cellIndex={c.index} inline={!c.set} />
                      {picked.includes(c.index) && !editing && <span data-pick style={{position: 'absolute', inset: c.piece.items.every((i: any) => i?._type === 'block') ? -8 : 0, border: `3px solid ${NAVY}`, boxSizing: 'border-box', pointerEvents: 'none'}} />}
                      {/* the plus between this piece and the one before it */}
                      {i > 0 && !lift && !editing && (!saved || inReadingOrder(saved)) && typeof c.piece.items[0]?._key === 'string' && list.some((b) => b?._key === c.piece.items[0]._key) && (
                        <button type="button" data-add-zone data-plus-spot="gap" data-plus-open={chooser?.before === c.piece.items[0]._key ? '' : undefined} aria-label="Place here" onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => { e.stopPropagation(); const r = scroller.current!.getBoundingClientRect(); setPicked([]); setChooser({x: 8, y: Math.max(8, e.currentTarget.getBoundingClientRect().bottom - r.top), before: c.piece.items[0]._key}) }}
                          style={{position: 'absolute', left: 'calc(50% - 28px)', top: -34, width: 56, height: 44, zIndex: 5, margin: 0, padding: 0, border: 0, borderRadius: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', touchAction: 'manipulation'}}>
                          <span style={{display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff', width: 32, height: 20}}><Plus /></span>
                        </button>
                      )}
                    </div>
                  ))}
                  {lift && lift.line !== null && <div data-drop-line style={{position: 'absolute', left: 16, right: 16, top: lift.line, height: 4, background: NAVY, zIndex: 61, pointerEvents: 'none'}} />}
                </div>
              ) : live ? <Wireframe layout={live} selected={selected} w={dw} /> : (
                <div data-grid lang="en" {...(baseline ? {'data-baseline': ''} : {})}
                  style={{position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: `repeat(${model?.units ?? 52}, 1fr)`, gridAutoRows: 'minmax(calc(2 * var(--b)), auto)', fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, color: INK, columnGap: 0, background: baseline ? `repeating-linear-gradient(to bottom, transparent 0 calc(var(--b) - 1px), #c3cde8 calc(var(--b) - 1px) var(--b))` : undefined, fontFamily: BODY_FACE, fontVariantLigatures: 'common-ligatures contextual', fontVariantNumeric: 'oldstyle-nums', fontKerning: 'normal'}}>
                  {model?.cells.map((c: Cell, i: number) => (
                    <div key={i} data-cell data-index={c.index} data-style={c.style} data-selected={picked.includes(c.index) ? '' : undefined}
                      onPointerDown={(e) => cellDown(e, c)}
                      onClick={(e) => tapCell(e, c)}
                      onDoubleClick={(e) => typeAt(e, c)}
                      style={{...css(c.style), position: 'relative', minWidth: 0, background: c.piece.items.every((i: any) => i?._type === 'block') ? '#fff' : undefined, cursor: 'move', userSelect: 'none', pointerEvents: out ? 'none' : undefined, touchAction: picked.includes(c.index) ? 'none' : undefined, outline: picked.includes(c.index) ? `3px solid ${NAVY}` : ghost && ghost.over === c.index ? `3px solid ${NAVY}` : `1px solid ${GREY}`, outlineOffset: -1}}
                      {...(ghost && ghost.over === c.index ? {'data-drop': ''} : {})}>
                      <Content piece={c.piece} opening={c === firstText} src={src} set={c.set} cellIndex={c.index} />
                      {selected === c.index && !phone && EDGES.map((h) => (
                        <div key={h.mode} data-handle={h.mode} onPointerDown={(e) => begin(e, c.index, h.mode)} style={{position: 'absolute', cursor: h.cursor, touchAction: 'none', zIndex: 2, background: PAPER, border: h.mode.length === 2 ? `1px solid ${INK}` : undefined, boxSizing: 'border-box', ...(fingers ? fat(h.style) : h.style)}} />
                      ))}
                      {/* a phone: the two sides, at finger size, for how wide the box is */}
                      {selected === c.index && phone && !editing && (['left', 'right'] as const).map((side) => (
                        <div key={side} data-handle={side} onPointerDown={(e) => begin(e, c.index, side)} style={{position: 'absolute', [side]: 0, top: 0, bottom: 0, width: 28, zIndex: 3, touchAction: 'none', display: 'flex', alignItems: 'center', justifyContent: side === 'left' ? 'flex-start' : 'flex-end'}}><span style={{width: 8, height: 32, background: NAVY}} /></div>
                      ))}
                      {selected === c.index && !live && !phone && (
                        <div data-bar onPointerDown={(e) => e.stopPropagation()} style={{position: 'absolute', left: 4, ...(barBelow ? {top: 'calc(100% + 4px)'} : {bottom: 'calc(100% + 4px)'}), zIndex: 70, display: 'flex', alignItems: 'center', background: NAVY, height: 40, border: `2px solid ${NAVY}`, boxSizing: 'content-box'}}>
                          {pickedVideo && typeof pickedFirst?._key === 'string' && <VideoSettings item={pickedVideo} onSet={setVideo} onPoster={() => { askPicture(true) }} onEdit={() => onEdit(pickedFirst._key, pickedVideo._key)} />}
                          {pickedIsText && typeof pickedFirst?._key === 'string' && <button type="button" data-bar-edit style={barBtn} onClick={() => onEdit(pickedFirst._key)}>Edit</button>}
                          {pickedPicture && <button type="button" data-change-image style={barBtn} onClick={() => { askPicture() }}>Change image</button>}
                          <button type="button" data-bar-remove style={{...barBtn, borderRight: 0}} onClick={remove}>Remove</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {(saved || !spec) && !out && (
                <div data-add-zone onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { const r = scroller.current!.getBoundingClientRect(); setChooser({x: Math.max(8, Math.min(e.clientX - r.left, r.width - 316)), y: Math.max(8, e.clientY - r.top - 120)}) }} style={{marginTop: 16, height: 48, border: `2px dashed #8fa5e6`, color: NAVY, font: '700 13px "Inter Tight", sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: '#fff'}} aria-label="Place here"><Plus /></div>
              )}
              {model && model.rest.length > 0 && (
                <div data-rest {...(ghost?.over === 'rest' ? {'data-drop': ''} : {})} style={{marginTop: 24, borderTop: `1px solid ${INK}`, paddingTop: 12, fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`}}>
                  {model.rest.map((p, i) => <div key={i} data-piece><Content piece={p} opening={false} src={src} inline /></div>)}
                </div>
              )}
            </div>
          </div>
          {fieldsAt && pickedFields && pickedFirst && <BlockFields key={pickedFirst._key} item={list.find((b) => b?._key === pickedFirst._key) ?? pickedFirst} {...fieldsAt} focus={fresh === pickedFirst._key} onChange={setBlock} onTyping={setTypingField} />}
        </div>
      </div>
      {ghost && <div data-ghost style={{position: 'fixed', left: ghost.x + 8, top: ghost.y + 8, border: `1px solid ${INK}`, background: PAPER, font: '12px/18px sans-serif', color: INK, padding: '0 6px', pointerEvents: 'none', zIndex: 10}}>{ghost.label}</div>}
      {phoneActions && slot && createPortal(phoneActions, slot)}
      {asked && <Pictures phone={!!phone} onClose={closePictures} onPick={(id) => (asked.poster ? changePoster(id, asked.key) : changeImage(id, asked.key, asked.item))} />}
      {chooser && <div style={{position: 'absolute', left: 0, top: 0}}><Chooser reveal={!!phone} x={chooser.x} y={chooser.y} only onCancel={() => setChooser(null)} onChoose={(k) => addBox(k as NewKind)} /></div>}
      {(hasContent || !!spec) && phone !== 'phone' && <DealsStrip bar={!!phone} rows={{sections: Array.isArray(body) ? body : [], layout: column}} rowsOn={!spec} onRows={() => { if (spec) { setPicked([]); save(undefined) } }} deals={deals.map((d) => ({sections: Array.isArray(body) ? body : [], layout: d}))} current={!spec || current < 0 ? -1 : current} onPick={(i) => { setPicked([]); save(ensureIds(deals[i]), true); onLaid?.() }} latticeId={layout?.latticeId ?? gridId} />}
    </div>
    </EditContext.Provider>
  )
}

const barBtn: CSSProperties = {height: 40, padding: '0 14px', background: NAVY, color: '#fff', border: 0, borderRight: '1px solid #8fa5e6', borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', whiteSpace: 'nowrap', cursor: 'pointer'}
