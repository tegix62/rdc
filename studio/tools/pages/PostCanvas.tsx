/*
  PAGES: a blog post on the canvas. The post's real words and pictures on its layout, placed by the same function the
  site uses (postCells in src/lib/layout/postFlow.ts) and drawn on the page at the width a case study has, with the grid
  behind it. A post with no layout is drawn as the site draws it, one running column (stackLayout); looking writes
  nothing. Moved here from the Layout view in Structure, which this tool replaces.

  Pick: click a box, shift-click for more. Shuffle lays the post out again in reading order (readingLayout.ts): only
  the picked boxes get a new place, or every box when none is picked. A grid keeps the layout and moves each box to
  that grid's nearest columns. Drag a box from anywhere on it to move it (Steps, feel.ts, moved by the same code as a page's
  pieces: builder/loose.ts), an edge or corner to resize it (src/lib/layout/edit.ts). Every change is one patch to the
  draft's layoutSpec, made through `write`, so Undo takes it back in one step. Words are typed in place (TypeWords.tsx).
*/
import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties, MutableRefObject} from 'react'
import {useClient} from 'sanity'
import {fitPostBaselines} from '../../../src/lib/layout/postBaseline'
import {setSpots, gridSpots} from '../../../src/lib/layout/postSet'
import {LAYOUT_PX, LAYOUT_TEXT_PX, hasWords, inReadingOrder, parsePostLayout, pictureFit, postCells, withHeader} from '../../../src/lib/layout/postFlow'
import type {Cell, Piece} from '../../../src/lib/layout/postFlow'
import {resizeBox, resizeCorner} from '../../../src/lib/layout/edit'
import type {Corner, Edge} from '../../../src/lib/layout/edit'
import {serializeLayout} from '../../../src/lib/layout/spec'
import {refShape, refSize} from '../../../src/lib/assetSize'
import type {Layout} from '../../../src/lib/layout/types'
import {GREY, INK, typeStyles} from '../../../src/lib/layout/render'
import {LATTICES} from '../../../src/lib/layout/lattices'
import {postInventory} from '../../../src/lib/layout/postInventory'
import {blankLayout, stackLayout} from '../../../src/lib/layout/pageBody'
import {ADD_CHOICES} from '../../../src/lib/blocks'
import {readingLayout} from '../../../src/lib/layout/readingLayout'
import {embedWidth, parseEmbed} from '../../../src/lib/embed'
import {RowWordsTyping} from './RowWords'
import type {RowTyping} from './RowWords'
import {captionWords, itemAspect, itemKind, plainText} from '../../../src/lib/builder/rows'
import {aspectNumber, cellAspect, hasSlots} from '../../../src/lib/slotShape'
import {layoutLattice} from '../../lib/layoutsModel'
import {measureFromDom} from '../../lib/measureDom'
import {addBoxAt, bakeView, deleteBox, ensureIds, pinItem, unpinItem} from '../../lib/postLayoutOps'
import {addContent} from '../../../src/lib/layout/pageBody'
import type {NewKind} from '../../../src/lib/layout/pageBody'
import {Chooser} from './Chooser'
import {createPortal, flushSync} from 'react-dom'
import {useKeepTyping} from './useKeepTyping'
import {afterPress, OnPiece} from './PhoneChrome'
import type {Beside} from './PhoneChrome'
import {tappedAt} from './caret'
import {addOrDrop, oneOrNone, tapDoes, tappedTwice, type LastTap} from './taps'
import {cdnSrc, Pictures, sendFile} from './Pictures'
import {carry} from './carry'
import {useHold, type Press, TAP_PX, touchScreen} from './hold'
import {dashed, Plus, PlusButton} from './Plus'
import {Clip, useClips} from './Clip'
import {BlockFace, hasFields, videoInRow} from './BlockFace'
import {PickButtons, PieceFields, underPiece} from './PickedPiece'
import {newPicture, setHeading, setImage, setItemField, setRow as setRowField} from '../../../src/lib/builder/edit'
import {DealsStrip, useDeals} from './DealsStrip'
import {pageSize} from './PageCanvas'
import {useDeleteKey} from './useDeleteKey'
import type {GridId} from './gridLines'
import {FEEL_CSS, give, lean, step, useSlide, useArea} from './feel'
import type {Hold, Spot} from './feel'
import {makeRoom, moveLoose} from '../../../src/lib/builder/loose'
import {keyOf, drawnAt, tied, topsOf} from '../../../src/lib/builder/postMove'
import {TypeWords, caretLine} from './TypeWords'
import {DrawnWords} from './DrawnWords'
import {canType, isHead, putWords} from '../../../src/lib/builder/words'
import {LATTICE_OF, columnLines} from './gridLines'
import {insertInPost, layoutForOrder, moveInPost, removeFromPost} from '../../../src/lib/layout/postOrder'
import {COLOR, NAVY} from '../look'

const GREY_FILL = '#f4f4f4'

/* Typing in a box of words (TypeWords, as on every page): the canvas provides it; a box drawn without it only shows. */
interface EditApi {
  editing: string | null             // a paragraph of the box being typed in: the one with the cursor
  setEditing: (key: string | null) => void
  commit: (was: any[], next: any[]) => void
  /* a picture row's heading and its pictures' captions */
  row: RowTyping | null
  typeRow: ((e: React.MouseEvent | null, row: string, item: string | null) => void) | null
  stopRow: () => void
  setRow: (row: string, item: string | null, value: any) => void
}
const EditContext = createContext<EditApi | null>(null)

/* The page's faces (src/styles/parts/01-base.css): Gothic A1 for reading, Inter Tight for headings; loaded in sanity.config.ts */
const BODY_FACE = "'Gothic A1', sans-serif"
const HEADING_FACE = "'Inter Tight Variable', 'Inter Tight', sans-serif"

const css = (s: string): CSSProperties =>
  Object.fromEntries(s.split(';').filter(Boolean).map((d) => {
    const [k, v] = d.split(':')
    return [k.trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v.trim()]
  }))

type Mode = 'move' | Edge | Corner
type Laid = Spot & {lay: Layout}
/** A box in the hand: where it began, the spot it holds, and how far the hand is from where it took it. */
interface Moving {index: number; start: Spot; hold: Hold<Laid>; dx: number; dy: number}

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
const PROSE: CSSProperties = {overflowWrap: 'break-word', position: 'relative', maxWidth: '62ch', lineHeight: 'calc(3 * var(--b))', top: 'calc(round(nearest, var(--bb), var(--b)) - var(--bb))', ['--bb' as any]: 'var(--base-body, calc(1.5 * var(--b) + 0.3em))'}
const HEAD_LINE: CSSProperties = {fontSize: 'inherit', lineHeight: 'calc(3 * var(--b))', fontWeight: 700, fontFamily: HEADING_FACE}


/* the same places for the words while they are typed, where the browser owns the paragraphs */
const TYPE_CSS = `
[data-prose] [data-typing]>*{margin:0 0 calc(4*var(--b));min-height:calc(3*var(--b));hyphens:auto}
[data-prose] [data-typing]>[data-h]{margin:calc(6*var(--b)) 0 0;font-family:${HEADING_FACE};font-weight:700;position:relative;top:calc(var(--bb) - var(--base-head,calc(1.5*var(--b) + 0.36em)))}
[data-prose] [data-typing]>[data-h]:first-child{margin-top:0}
[data-prose]>[data-list],[data-prose] [data-typing]>[data-list]{position:relative;padding-left:1.25em}
[data-prose]>[data-list=number],[data-prose] [data-typing]>[data-list=number]{padding-left:calc(40px * var(--s))}
[data-prose]>[data-list]::before,[data-prose] [data-typing]>[data-list]::before{content:'\\2022';position:absolute;top:0;right:calc(100% - 1.25em);padding-right:.5em}
[data-prose]>*,[data-prose] [data-typing]>*{counter-reset:item}
[data-prose]>[data-list=number],[data-prose] [data-typing]>[data-list=number]{counter-reset:none;counter-increment:item}
[data-prose]>[data-list=number]::before,[data-prose] [data-typing]>[data-list=number]::before{content:counter(item) '.';right:calc(100% - 40px * var(--s))}
[data-prose]>[data-q],[data-prose] [data-typing]>[data-q]{border-left:calc(3px * var(--s)) solid ${NAVY};padding:0 calc(24px * var(--s));font-style:italic;color:#001c5e}
[data-prose] [data-typing]>[data-list=""]:has(+[data-list=""]),[data-prose] [data-typing]>[data-list=number]:has(+[data-list=number]),[data-prose] [data-typing]>:last-child{margin-bottom:0}
`

const allWords = (items: any[]) => items.every((i) => i?._type === 'block')
function Words({items}: {items: any[]}) {
  const edit = useContext(EditContext)
  if (edit && edit.editing !== null && items.some((b) => b._key === edit.editing) && canType(items)) {
    const body = items.map(({typing: _t, ...b}) => b)
    return <div data-prose style={PROSE}><TypeWords key={`typing ${items[0]._key}`} body={body} at={edit.editing} onStop={() => edit.setEditing(null)} onDone={(next) => edit.commit(body, next)} /></div>
  }
  return (
    <div data-prose style={PROSE}>
      <DrawnWords body={items} keyed="key" look={(b, i) => (isHead(b)
        ? {...HEAD_LINE, margin: `${i > 0 ? 'calc(6 * var(--b))' : '0'} 0 0`, position: 'relative', top: 'calc(var(--bb) - var(--base-head, calc(1.5 * var(--b) + 0.36em)))', textWrap: 'balance'} as CSSProperties
        : {margin: i === items.length - 1 || (b.listItem && items[i + 1]?.listItem === b.listItem) ? 0 : '0 0 calc(4 * var(--b))', hyphens: 'auto', textWrap: 'pretty'} as CSSProperties /* as the page's .prose p */)}
        empty={(_b, i) => (edit && i === 0 && !items.some(hasWords) ? <span style={{borderBottom: `1px solid ${INK}`}}>Type here</span> : '')} />
    </div>
  )
}

function Picture({item, src, inline = false}: {item: any; src: string | null; inline?: boolean}) {
  const whole = pictureFit(item) === 'whole'
  const dims = refSize(item?.asset?._ref)
  const wrap: CSSProperties = {position: 'relative', ...(inline ? {aspectRatio: dims ? `${dims.width} / ${dims.height}` : '4 / 3'} : {height: '100%'}), background: src ? undefined : GREY, border: whole ? `1px solid ${GREY}` : undefined, boxSizing: 'border-box'}
  const fill: CSSProperties = {position: 'absolute', inset: whole ? 'calc(16px * var(--s))' : 0, width: '100%', height: '100%', objectFit: whole ? 'contain' : 'cover', display: 'block'}
  if (whole) { fill.width = 'calc(100% - 2 * 16px * var(--s))'; fill.height = 'calc(100% - 2 * 16px * var(--s))' }
  return <div style={wrap}>{src && <img src={src} alt="" style={fill} />}</div>
}

/* A sketches box's pictures at their own shapes, as the page draws them (setSpots), or the plain grid. */
function SetTiles({piece, set, src}: {piece: Piece; set: NonNullable<Cell['set']>; src: (i: any) => string | null}) {
  const ratio = (i: any) => refShape(i?.asset?._ref) ?? 1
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
  useClips()
  const edit = useContext(EditContext)
  const typingHead = edit?.row?.row === item._key && edit!.row!.item === null
  const frame: CSSProperties = {position: 'relative', height: '100%', boxSizing: 'border-box', padding: 8, display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start', justifyContent: 'center', background: GREY_FILL}
  if (item._type === 'mediaRowSection') {
    /* the row's pictures at the shapes the site gives them (pageRows): their own, or the row's one shape in equal slots */
    const parts: any[] = (Array.isArray(item.items) ? item.items : []).filter((x: any) => x && typeof x._type === 'string')
    const fileOf = (x: any) => src(itemKind(x) === 'video' ? x.videoPoster : x.image)
    if (parts.some((x) => fileOf(x) || itemKind(x) !== 'image')) {
      const slot = hasSlots(item) ? aspectNumber(cellAspect(item, parts)) : null
      /* as the site: the row's heading over it, each picture's caption under it */
      const said: CSSProperties = {margin: 0, font: `400 calc(16px * var(--s))/1.5 'Gothic A1', sans-serif`, color: '#666666', overflowWrap: 'break-word'}
      const press = (x: string | null) => edit?.typeRow && {onClick: (e: React.MouseEvent) => { e.stopPropagation(); edit.typeRow!(e, item._key, x) }}
      return (<>
        {(item.heading || typingHead) && <h2 data-row-heading {...(!typingHead && press(null))} style={{margin: '0 0 calc(24px * var(--s))', font: `700 calc(16px * var(--s))/1.2 ${HEADING_FACE}`, color: NAVY, cursor: edit?.typeRow ? 'text' : undefined}}>{typingHead ? <RowWordsTyping value={item.heading} onStop={edit!.stopRow} onDone={(next) => edit!.setRow(item._key, null, next)} /> : item.heading}</h2>}
        <div data-block-pictures style={{display: 'flex', gap: 8, alignItems: 'flex-start'}}>
          {parts.map((x, i) => {
            const a = slot ?? itemAspect(x) ?? 1
            const file = fileOf(x)
            const shape: CSSProperties = {flex: `${a} 1 0`, minWidth: 0, aspectRatio: String(a), boxSizing: 'border-box'}
            const typingCaption = edit?.row?.row === item._key && edit!.row!.item === x._key
            const under = itemKind(x) === 'text' ? '' : captionWords(x.caption) || (typingCaption ? ' ' : '')
            const flat: CSSProperties = under ? {width: '100%', aspectRatio: String(a), boxSizing: 'border-box'} : shape
            const face = file ? <img key={x._key ?? i} data-row-item={x._key} src={file} alt="" style={{...flat, objectFit: item.rowLayout === 'fit' ? 'contain' : 'cover', display: 'block'}} />
              : itemKind(x) === 'text' ? <div key={x._key ?? i} style={{...shape, aspectRatio: undefined}}>{plainText(x.body)}</div>
              : <div key={x._key ?? i} data-row-item={x._key} style={{...flat, background: GREY_FILL, font: '12px/18px sans-serif', padding: x.videoSrc ? 0 : 8}}>{itemKind(x) === 'video' ? <Clip src={x.videoSrc}>Video</Clip> : ''}</div>
            if (!under) return face
            return (
              <figure key={x._key ?? i} style={{margin: 0, flex: `${a} 1 0`, minWidth: 0}}>
                {face}
                <figcaption data-caption={x._key} {...(!typingCaption && press(x._key))} style={{marginTop: 'calc(8px * var(--s))', cursor: edit?.typeRow ? 'text' : undefined}}>{typingCaption ? <RowWordsTyping caption value={x.caption} look={said} onStop={edit!.stopRow} onDone={(next) => edit!.setRow(item._key, x._key, next)} /> : Array.isArray(x.caption) ? <DrawnWords body={x.caption.filter((b: any) => captionWords([b]))} look={() => said} /> : <p style={said}>{under}</p>}</figcaption>
              </figure>
            )
          })}
        </div>
      </>)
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
const NEW_ITEM = '+' // a row with nothing in it: the picture picked becomes its first
/* a reference's id, or the id itself */
const assetOf = (a: any): string | undefined => (typeof a === 'string' ? a : a?._ref ?? a?.asset?._ref)
const pictureIn = (i: any): {key: string; item?: string; asset?: unknown} | null => {
  if (typeof i?._key !== 'string') return null
  if (i._type === 'image') return {key: i._key, asset: i.asset}
  if (i._type === 'mediaRowSection' && !i.items?.length) return {key: i._key, item: NEW_ITEM}
  const only = i._type === 'mediaRowSection' && i.items?.length === 1 ? i.items[0] : null
  return only?._type === 'mediaImage' ? {key: i._key, item: only._key, asset: only.image?.asset} : null
}

export function Content({piece, opening, src, inline = false, set}: {piece: Piece; opening: boolean; src: (i: any) => string | null; inline?: boolean; set?: Cell['set']}) {
  const first = piece.items[0]
  if (piece.kind === 'set' && set) return <SetTiles piece={piece} set={set} src={src} />
  if (first?._type === 'image') return <Picture item={first} src={src(first)} inline={inline} />
  if (piece.items.every((i) => i?._type === 'block')) return <Words items={piece.items} />
  return <Block item={first} src={src} />
}

export interface PostState {hasContent: boolean; picked: number}
export interface PostCtl {shuffle: () => void; regrid: (g: GridId) => void}

export function PostCanvas({doc, write, grid, gridOn, free = false, zoomOut, projectId, dataset, ctlRef, onState, onEdit, onTitle, phone, zoomedIn, slot, onLaid, beside, strip}: {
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
  /** The computer's page and the phone's stand side by side. */
  beside?: Beside
  /** On a computer: where in the bar the thumbnails go. */
  strip?: HTMLElement | null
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
  const {scroller, area} = useArea()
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
  const [rowTyping, setRowTyping] = useState<RowTyping | null>(null) // a row's heading or a picture's caption
  const [fieldsAt, setFieldsAt] = useState<{x: number; y: number; width: number} | null>(null) // under a picked Button or Embed
  const [fresh, setFresh] = useState<string | null>(null) // the one just placed: its first field takes the cursor
  const [typingField, setTypingField] = useState(false)
  /* What is dragged or resized is the page itself: its real words and pictures on the layout so far. A drop stays until the
     document says the same, so nothing jumps back meanwhile. */
  const [live, setLive] = useState<{lay: Layout; dropped?: unknown} | null>(null)
  const [hand, setHand] = useState<Moving | null>(null)
  const held = live && (!('dropped' in live) || live.dropped === spec) ? live.lay : null
  const moving = !!held && !('dropped' in live!)
  const model = useMemo<ReturnType<typeof postCells> | null>(() => {
    if (!layout) return null
    const withAlpha = Array.isArray(body) ? body.map((i: any) => (i?._type === 'image' ? {...i, hasAlpha: alpha[i.asset?._ref] === true} : editing && i?._key === editing ? {...i, typing: true} : i)) : body
    return postCells(held ?? layout, withAlpha)
  }, [layout, held, body, alpha, editing])
  useEffect(() => { if (!live || !('dropped' in live)) return; const t = setTimeout(() => setLive(null), 3000); return () => clearTimeout(t) }, [live])
  /* a box keeps its place in the list while it is moved past others: the finger or the mouse is on it */
  const order = useRef<number[]>([])
  if (!moving) order.current = model?.cells.map((c) => c.index) ?? []
  const drawnCells = moving && model ? [...model.cells].sort((a, b) => order.current.indexOf(a.index) - order.current.indexOf(b.index)) : model?.cells
  useSlide(scroller, model, `${doc._id.replace(/^drafts\./, '')} ${dw} ${phone ?? ''}`)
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
  }, [model, dw, fontsIn])

  /* ---- picks, deals, saving ---- */
  /* a pick is of the piece, not of its place in the list (the keys of what it held): Undo, a deal or a move leaves it on it */
  const [pickKeys, setPickKeys] = useState<string[][]>([])
  const keysOf = (c: Cell) => c.piece.items.map((i: any) => String(i?._key))
  const picked: number[] = []
  for (const keys of pickKeys) {
    const at = keys.reduce<Cell | undefined>((found, k) => found ?? model?.cells.find((c) => keysOf(c).includes(k)), undefined)
    if (at && !picked.includes(at.index)) picked.push(at.index)
  }
  const setPicked = (next: number[] | ((was: number[]) => number[])) => {
    const list = typeof next === 'function' ? next(picked) : next
    setPickKeys(list.flatMap((i) => { const c = model?.cells.find((k) => k.index === i); return c ? [keysOf(c)] : [] }))
  }
  const selected: number | null = picked.length === 1 ? picked[0] : null
  const [asked, setAsked] = useState<{key: string; item?: string; poster?: boolean; video?: boolean} | null>(null) // the box the pictures are shown for
  const closePictures = useCallback(() => setAsked(null), [])
  const [chooser, setChooser] = useState<{x: number; y: number; before?: string; after?: string} | null>(null) // `before`: a plus between two pieces, in front of this block; `after`: the plus of the words, behind this paragraph
  const [lift, setLift] = useState<{index: number; dx: number; dy: number; at: string; scale: number; line: number | null} | null>(null) // Phone: the piece under the finger, and where it would land
  const docId = String(doc._id ?? '').replace(/^drafts\./, '')
  const {list: deals, add: addDeal, keep: keepDeal} = useDeals<Layout>(docId)
  useEffect(() => { setPicked([]); setAsked(null) }, [docId])
  useEffect(() => () => carried.current?.(), [docId])
  /* the box that is typed in is the picked one, however the typing began (a new text's does by itself) */
  useEffect(() => {
    const at = editing === null || picked.length ? undefined : model?.cells.find((c) => c.piece.items.some((i) => i?._key === editing))
    if (at) setPicked([at.index])
  }, [editing, model])
  const fingers = useMemo(coarse, [])
  const justDragged = useRef(false) // a drag just ended: the tap it ends with is not a pick
  /* stops following the hand (carry.ts): a post left with a piece in the hand gives the drag up */
  const carried = useRef<(() => void) | null>(null)
  const byTouch = useRef(false) // the last press on a piece was a finger's
  const lastTap = useRef<LastTap>(null)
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
    addDeal(next, saved ?? undefined, -1) // a post's thumbnails stay as they were made: one moved by hand since lights none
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
    take(next!)
  }
  const regrid = (g: GridId) => {
    if (!saved || !hasContent || saved.latticeId === LATTICE_OF[g]) return // before a layout is saved the grid only changes how the page is drawn
    setPicked([])
    const next = readingLayout(dealBody, LATTICES[LATTICE_OF[g]], Math.floor(Math.random() * 1e9), bakeView(saved))
    if (current < 0) { take(next); return }
    keepDeal(current, next) // the same layout on another grid: its thumbnail stays where it is
    save(next, true)
    onLaid?.()
  }
  ctlRef.current = {shuffle, regrid}

  /* Delete or Backspace: every picked box goes, and what it held goes from the post, in one change (from the last, so the
     others keep their places). Off the layout alone, it would be back with the next Shuffle. */
  const removePicked = () => {
    if (!layout || !model || !picked.length) return
    const keys = model.cells.filter((c) => picked.includes(c.index)).flatMap((c) => c.piece.items.map((i: any) => String(i?._key)))
    /* from the post as it is now: words being typed when Remove is pressed have just gone in */
    const without = (d: any) => { const all: any[] = Array.isArray(d.body) ? d.body : []; const body = removeFromPost(all, keys); return body === all ? null : {body} }
    setPicked([])
    if (!saved && !keys.includes('header')) { write(without); return }
    /* the words left stay in the boxes they are in */
    let next = tied(ensureIds(bakeView(layout)), model.cells)
    for (const index of [...picked].sort((a, b) => b - a)) {
      const cell = model.cells.find((c) => c.index === index)
      next = deleteBox(next, index)
      for (const i of cell?.piece.items ?? []) if (typeof i?._key === 'string') next = unpinItem(next, i._key)
    }
    if (next.forPost) next = {...next, forPost: undefined}
    write((d: any) => ({layoutSpec: next.boxes.length ? serializeLayout(next) : undefined, ...without(d)}))
  }
  const quiet = beside === 'other'
  useEffect(() => { if (quiet) setPicked([]) }, [quiet])
  useDeleteKey(!zoomOut && !quiet && !editing && !rowTyping && !asked && picked.length ? removePicked : null)
  /* A click on words puts the cursor there (on a phone's Computer view, two taps). Words with something else among them are
     only picked by it; a double click (or two quick taps) opens the form (`open`), as on a page. */
  const typeAt = (e: React.MouseEvent, piece: Piece, open = false) => {
    if (out || (e.target as HTMLElement).closest('[contenteditable]') || !allWords(piece.items)) return
    const paras = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('p[data-key]')]
    const under = paras.find((p) => { const b = p.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom })
    const key = (under ?? paras[paras.length - 1])?.dataset.key
    if (!key) return
    if (canType(piece.items)) { tappedAt(e.clientX, e.clientY); setEditing(key) }
    else if (open) onEdit(key)
  }
  const openOdd = (e: React.MouseEvent, c: Cell) => { if (allWords(c.piece.items) && !canType(c.piece.items)) typeAt(e, c.piece, true) }
  const atPress = useRef<number[]>([]) // what was picked as the finger came down (the press itself may let it go)
  /* A click or a tap on a box (taps.ts). On a computer the pick itself is made by the press (begin). */
  const tapCell = (e: React.MouseEvent, c: Cell) => {
    if (justDragged.current || (e.target as HTMLElement).closest('[contenteditable]')) return
    /* on the click, not the press: under a finger the click would land on the pictures */
    const words = allWords(c.piece.items)
    if (!phone) {
      const does = tapDoes('computer', {words, shift: e.shiftKey})
      if (byTouch.current && !out) setPicked(does === 'add' ? addOrDrop(atPress.current, c.index, (i) => i === c.index) : [c.index]) // a mouse picks on the press; a finger here only on the tap
      if (!out && does === 'type') typeAt(e, c.piece)
      if (!out && does === 'only') askEmpty(c)
      return
    }
    const key = String(c.index)
    const does = tapDoes(phone, {words, shift: e.shiftKey, twice: tappedTwice(lastTap.current, key)})
    lastTap.current = {key, t: Date.now()}
    if (does === 'type') {
      if (phone === 'wide') lastTap.current = null
      setPicked([c.index])
      typeAt(e, c.piece)
      return
    }
    if (!picked.length && !atPress.current.length) askEmpty(c)
    setPicked((p) => oneOrNone(p, c.index, (i) => i === c.index))
  }
  const changeImage = (assetId: string, key: string, itemKey?: string, field: 'image' | 'videoPoster' = 'image') => {
    /* on the post as it is when the picture is there: an upload takes a while, and words may have been typed meanwhile */
    const image = newPicture(assetId)
    write((d: any) => {
      if (key === 'header') return {mainImage: {...(d.mainImage ?? {_type: 'image'}), asset: image.asset}}
      const all: any[] = Array.isArray(d.body) ? d.body : []
      if (!all.some((i) => i?._key === key)) return null
      if (itemKey === NEW_ITEM) return {body: all.map((i) => (i?._key === key ? {...i, items: [{_type: 'mediaImage', _key: `${key}i`, image}]} : i))}
      if (itemKey) { const next = setImage(all, key, itemKey, assetId, field); return next === all ? null : {body: next} }
      return {body: all.map((i) => (i?._key === key ? {...i, asset: image.asset} : i))}
    })
  }
  const changeToVideo = (address: string, key: string, itemKey: string) => write((d: any) => {
    let all: any[] = Array.isArray(d.body) ? d.body : []
    const at = itemKey === NEW_ITEM ? `${key}i` : itemKey
    if (itemKey === NEW_ITEM) all = all.map((i) => (i?._key === key ? {...i, items: [{_type: 'mediaImage', _key: at}]} : i))
    const next = videoInRow(all, key, at, address)
    return next === all ? null : {body: next}
  })
  /* A file dropped on a picture takes that place, as on a page: the one under the pointer in a row, else the box's one
     picture. Only a row takes a video. */
  const dropOn = (c: Cell) => {
    const row = c.piece.items[0]
    if (out || (row?._type !== 'mediaRowSection' && !pictureIn(row))) return {}
    return {
      onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() },
      onDrop: (e: React.DragEvent) => {
        const f = e.dataTransfer.files?.[0]
        if (!f) return
        e.preventDefault()
        const under = (e.target as HTMLElement).closest<HTMLElement>('[data-row-item]')?.dataset.rowItem
        const at = under ? {key: row._key as string, item: under} : pictureIn(row)
        if (at) sendFile(client, f, {picture: (id) => changeImage(id, at.key, at.item), video: at.item ? (address) => changeToVideo(address, at.key, at.item!) : undefined})
      },
    }
  }
  /* Typing: one patch when the typing stops. */
  const typed = useRef<any[] | null>(null) // the words as the typing left them
  /* a row's heading or a picture's caption: the row is picked and the cursor goes in */
  const typeRow = (e: React.MouseEvent | null, row: string, item: string | null) => {
    if (justDragged.current) return
    if (e) tappedAt(e.clientX, e.clientY)
    const cell = model?.cells.find((c) => c.piece.items[0]?._key === row)
    setEditing(null)
    if (cell) setPicked([cell.index])
    setRowTyping({row, item})
  }
  /* rubbed out, the field goes: on the post as it is now */
  const setRow = (row: string, item: string | null, value: any, field = 'caption') => write((d: any) => {
    const all: any[] = Array.isArray(d.body) ? d.body : []
    const next = item === null ? setHeading(all, row, value ?? '') : setItemField(all, row, item, field, value)
    return next === all ? null : {body: next}
  })
  const edit: EditApi = {editing, setEditing, commit: (was, next) => { typed.current = next; write({body: putWords(list, was, next)}, {body: list}) },
    row: rowTyping, typeRow: out || quiet ? null : typeRow, stopRow: () => setRowTyping(null), setRow}
  /* the plus while words are typed: the typing ends, and what is chosen goes behind the paragraph the cursor was in */
  const plusInWords = () => {
    const box = scroller.current?.querySelector<HTMLElement>('[data-typing]')
    const wrap = scroller.current?.querySelector('[data-page-wrap]')?.getBoundingClientRect()
    const by = document.querySelector('[data-add-here]')
    if (!box || !wrap || !by) return
    const paras = [...box.querySelectorAll<HTMLElement>('[data-para]')], line = caretLine()
    const at = Math.max(0, line ? paras.indexOf(line) : paras.length - 1), b = by.getBoundingClientRect()
    const items = [...(model?.cells ?? []).map((c) => c.piece), ...(model?.rest ?? [])].find((p) => p.items.some((i: any) => i?._key === editing))?.items ?? []
    typed.current = null
    flushSync(() => box.blur())
    const after = (typed.current ?? items)[at]?._key
    if (!after) return
    setPicked([])
    setChooser({x: b.left + b.width / 2 - wrap.left, y: Math.round(b.bottom - wrap.top) + 4, after})
  }
  /* a post in reading order takes a new box below everything, where its words come */
  const atTheEnd = (l: Layout, id: string): Layout => {
    const y = Math.max(l.headerUnits, ...l.boxes.filter((b) => b.id !== id).map((b) => b.y + b.h)) + 4
    const boxes = l.boxes.map((b) => (b.id === id ? {...b, y, from: 'post' as const} : b))
    return {...l, boxes, heightUnits: Math.max(...boxes.map((b) => b.y + b.h)) + 2}
  }
  /* a Button or an Embed just placed is picked as soon as it is drawn, with the cursor in its first field */
  const showFields = (key: string) => { setFresh(key); setPickKeys([[key]]) }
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
    if (inReadingOrder(saved) && shape(next) !== shape(was)) { setPickKeys([[next._key]]); reorder(body, [next._key]) }
    else write({body}, {body: list})
  }
  const askAdded = (added: {list: any[]; key: string}) => { const at = pictureIn(added.list[added.list.length - 1]); if (at) setAsked(at) }
  /* Add a box: a box in the layout and the block that fills it in the post, in one patch (so one Undo). A post with no
     layout is one running column (a new post is): the block goes at its end. */
  const addBox = (kind: NewKind) => {
    const after = chooser?.after ? list.findIndex((b) => b?._key === chooser.after) : -1
    const before = after < 0 ? chooser?.before : list[after + 1]?._key ?? null
    setChooser(null)
    if (before !== undefined) { // a plus between two pieces on Phone, or the plus of the words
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
  const pickedCell = selected !== null ? model?.cells.find((c) => c.index === selected) : undefined
  const pickedFirst = pickedCell?.piece.items[0]
  const pickedIsText = pickedFirst?._type === 'block'
  const pickedPicture = pictureIn(pickedFirst)
  /* a video in a row: its settings go in the bar */
  const pickedVideo = pickedFirst?._type === 'mediaRowSection' ? (pickedFirst.items ?? []).find((i: any) => i?._type === 'mediaVideo') : undefined
  const pickedFields = picked.length === 1 && (hasFields(pickedFirst?._type) || !!pickedVideo)
  const askPicture = (poster = false) => { const at = poster ? {key: pickedFirst?._key, item: pickedVideo?._key} : pickedPicture; if (typeof at?.key === 'string') setAsked({...(at as {key: string; item?: string}), poster}) }
  /* an empty picture shows the pictures at once */
  const askEmpty = (c: Cell) => { const at = pictureIn(c.piece.items[0]); if (at && !at.asset) setAsked(at) }

  /* ---- hand editing ---- */
  /* Steps, as on every page (feel.ts): a box is always at a place on the grid, leans toward the hand, and what it lands on
     makes room. An edge or a corner resizes it the same way, on the real page. */
  const begin = (e: React.PointerEvent | Press, index: number, mode: Mode) => {
    if (!layout || !model) return
    if ('preventDefault' in e) { e.preventDefault(); e.stopPropagation() }
    if ('shiftKey' in e && e.shiftKey && !fingers && mode === 'move') { setPicked((p) => addOrDrop(p, index, (i) => i === index)); return }
    setPicked([index])
    const cell = model.cells.find((c) => c.index === index)
    const sc = scroller.current
    if (!cell || !sc) return
    const from = {x: e.clientX, y: e.clientY, left: sc.scrollLeft, top: sc.scrollTop}
    const base = drawnAt(ensureIds(bakeView(held ?? layout)), model.cells)
    const id = base.boxes[index].id!
    const key = keyOf(cell)
    const unit = dw / model.units
    const line = (2 * Math.round((dw * 3) / model.units / 2)) / 3 // a unit down the page: two baselines (--b)
    const tops = topsOf(model.cells, base)
    const laid = (lay: Layout): Laid => { const b = lay.boxes[index]; return {x: b.x * unit, y: tops(lay, id) * line, w: b.w * unit, pushed: lay.boxes.filter((o, i) => i !== index && o.y > base.boxes[i].y).map((o) => o.id!), lay} }
    const aim = (x: number, y: number) => laid({...moveLoose({...base, pins: {[key]: id}}, key, {x: x / unit, y: y / line}, {free, top: (l) => tops(l, id)}), pins: base.pins})
    const start = laid(base)
    let hold: Hold<Laid> = {now: start, held: null}
    let last = {dx: 0, dy: 0}
    let next = base
    let moved = false
    let now = {x: from.x, y: from.y}
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - from.x + sc.scrollLeft - from.left, ev.clientY - from.y + sc.scrollTop - from.top) < (phone ? TAP_PX : 4)) return false
      now = {x: ev.clientX, y: ev.clientY}
      moved = true
      place()
      return true
    }
    const place = () => {
      const dx = now.x - from.x + sc.scrollLeft - from.left
      const dy = now.y - from.y + sc.scrollTop - from.top
      if (mode === 'move') {
        hold = step(hold, start, {dx, dy}, aim, 1, last)
        last = {dx, dy}
        next = hold.now.lay
        setHand({index, start, hold, dx, dy})
      } else {
        const lattice = layoutLattice(base), opts = {free}
        const sized = mode === 'left' || mode === 'right' ? resizeBox(base, lattice, index, mode, dx / unit, opts)
          : mode === 'top' || mode === 'bottom' ? resizeBox(base, lattice, index, mode, dy / line, opts)
          : resizeCorner(base, lattice, index, mode, dx / unit, dy / line, opts)
        const boxes = makeRoom(sized.boxes, id)
        next = {...sized, boxes, heightUnits: Math.max(sized.heightUnits, ...boxes.map((b) => b.y + b.h + 2))}
      }
      setLive((l) => (l?.lay === next && !('dropped' in l) ? l : {lay: next}))
    }
    const finish = (commit: boolean) => {
      stop()
      setHand(null)
      if (moved) { justDragged.current = true; setTimeout(() => { justDragged.current = false }, 60) }
      /* let go where it began, it writes nothing */
      if (!commit || !moved || JSON.stringify(next.boxes) === JSON.stringify(base.boxes)) { if (moved) setLive(null); return }
      setLive({lay: next, dropped: spec})
      save(next)
    }
    const stop = carried.current = carry(sc, e.pointerId, {move, up: () => finish(true), cancel: () => finish(false)})
  }
  /* how far a box is drawn off its place: the one in the hand leans to it, one that holds it back gives a little; words by whole lines */
  const offOf = (c: Cell): {x: number; y: number} | null => {
    if (!hand || !moving) return null
    if (hand.index === c.index) {
      const by = lean(hand.hold.now, hand.start, hand)
      const line = Math.round((dw * 3) / (model?.units ?? 52) / 2)
      return allWords(c.piece.items) ? {x: by.x, y: Math.round(by.y / line) * line} : by
    }
    return hand.hold.held?.ids.includes((held ?? layout)?.boxes[c.index]?.id ?? '') ? give(hand.hold.held, hand) : null
  }
  /*
    Phone: the picked piece follows the finger, drawn small so the page shows behind it, and a line shows where it would
    land: between two pieces, or between two paragraphs. Near the top or bottom of the screen the page scrolls.
  */
  const beginLift = (e: Press, c: Cell) => {
    const sc = scroller.current
    const page = sc?.querySelector<HTMLElement>('[data-phone-post]')
    const keys = c.piece.items.map((i: any) => i?._key).filter((k: any) => typeof k === 'string' && list.some((b) => b?._key === k)) as string[]
    if (!sc || !page || !keys.length) return // the header image is the post's first picture: it stays first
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
    const box = e.currentTarget.getBoundingClientRect()
    const from = {x: e.clientX, y: e.clientY, scroll: sc.scrollTop}
    const at = `${from.x - box.left}px ${from.y - box.top}px`
    const scale = Math.min(1, 140 / box.height)
    let now = {x: from.x, y: from.y}
    let moved = false
    let spot: (typeof spots)[number] | null = null
    const draw = () => {
      const y = now.y - page.getBoundingClientRect().top
      spot = spots.reduce<(typeof spots)[number] | null>((a, b) => (!a || Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a), null)
      /* over its own place it goes back where it was */
      const own = {top: box.top - top, bottom: box.bottom - top}
      if (spot && y > own.top && y < own.bottom && Math.abs(spot.y - y) > Math.min(y - own.top, own.bottom - y)) spot = null
      setLift({index: c.index, dx: now.x - from.x, dy: now.y - from.y + sc.scrollTop - from.scroll, at, scale, line: spot ? spot.y : null})
    }
    const move = (ev: PointerEvent) => {
      now = {x: ev.clientX, y: ev.clientY}
      if (!moved && Math.hypot(now.x - from.x, now.y - from.y + sc.scrollTop - from.scroll) < TAP_PX) return false
      moved = true
      draw()
      return true
    }
    const gone = () => {
      if (moved) { justDragged.current = true; setTimeout(() => { justDragged.current = false }, 60) }
      setLift(null)
    }
    const up = () => {
      gone()
      if (!moved || !spot) return
      reorder(spot.next, keys)
    }
    carried.current = carry(sc, e.pointerId, {move, up, cancel: gone})
  }
  const hold = useHold()
  const pressed = useRef<string | null>(null) // the picture of a row last pressed: Caption is for it
  const cellDown = (e: React.PointerEvent, c: Cell) => {
    if (out || !e.isPrimary) return
    byTouch.current = e.pointerType === 'touch'
    /* a press that begins a drag never moves the cursor by itself: what is being typed is kept first */
    if (editing !== null || rowTyping) (document.activeElement as HTMLElement | null)?.blur?.()
    atPress.current = picked
    pressed.current = (e.target as HTMLElement).closest<HTMLElement>('[data-row-item]')?.dataset.rowItem ?? null
    /* a phone: a swipe scrolls, a tap picks (tapCell), a finger held picks up */
    if (phone) {
      if (editing !== null || rowTyping) return
      if (picked.includes(c.index)) e.stopPropagation()
      hold(e, (press) => {
        setPicked([c.index])
        justDragged.current = true // letting go is no tap
        window.addEventListener('pointerup', () => { setTimeout(() => { justDragged.current = false }, 60) }, {once: true})
        if (phone === 'wide') begin(press, c.index, 'move'); else beginLift(press, c)
      })
      return
    }
    /* a finger on a wide screen: a swipe scrolls here too */
    if (byTouch.current) { if (editing === null) hold(e, (press) => { justDragged.current = true; window.addEventListener('pointerup', () => { setTimeout(() => { justDragged.current = false }, 60) }, {once: true}); begin(press, c.index, 'move') }); return }
    begin(e, c.index, 'move')
  }

  /* what a pick can do: in the tools row on a phone, on the box on a computer */
  /* a text with no words yet is no piece of the post, so nothing can be picked: it still has what words can have */
  const newWords = editing !== null && !picked.length && !!model?.rest.some((p) => p.items.some((i) => i?._key === editing))
  const picks = newWords ? 1 : picked.length // a phone shows the tools of a pick for it
  useEffect(() => { onState({hasContent, picked: picks}) }, [hasContent, picks])
  const one = picked.length === 1
  const text = one && pickedIsText && typeof pickedFirst?._key === 'string'
  /* a picture row: Caption for the picture pressed (or the first) if it has none, Heading if the row has none */
  const rowOfPick = one && pickedFirst?._type === 'mediaRowSection' && typeof pickedFirst._key === 'string' ? pickedFirst : null
  const media: any[] = (rowOfPick?.items ?? []).filter((i: any) => i?._type === 'mediaImage' || i?._type === 'mediaVideo')
  const forCaption = media.find((i) => i._key === pressed.current) ?? media.find((i) => !captionWords(i.caption))
  /* the link is for the picture pressed, or the row's first */
  const linked = media.find((i) => i._key === pressed.current) ?? media[0]
  const actions = rowTyping?.item === null && !phone ? null : rowTyping && !quiet && !out ? <PickButtons words={rowTyping.item === null ? undefined : {linkOnly: true}} keyboard={!!phone && !beside} /> : newWords && !quiet && !out ? <PickButtons words={{onAdd: plusInWords}} keyboard={!!phone && !beside} /> : !(picked.length && !quiet && !out) ? null : (
    <PickButtons
      onCaption={forCaption && !captionWords(forCaption.caption) && (forCaption.image?.asset || forCaption._type === 'mediaVideo') ? () => typeRow(null, rowOfPick!._key, forCaption._key) : undefined}
      onHeading={media.length && !rowOfPick!.heading ? () => typeRow(null, rowOfPick!._key, null) : undefined}
      video={one && pickedVideo && typeof pickedFirst?._key === 'string' ? {phone: !!phone, item: pickedVideo, onSet: setVideo, onPoster: () => { askPicture(true) }, onChange: () => setAsked({key: pickedFirst._key, item: pickedVideo._key, video: true})} : undefined}
      onPicture={one && pickedPicture ? () => { askPicture() } : undefined}
      link={linked?._type === 'mediaImage' && linked.image?.asset ? {of: linked._key, value: linked.linkTo?._ref, self: doc._id, onSet: (v) => setRow(rowOfPick!._key, linked._key, v, 'linkTo')} : undefined}
      rowShape={media.length ? {of: rowOfPick!._key, layout: rowOfPick!.rowLayout, shape: rowOfPick!.cellShape, onSet: (f, v) => write((d: any) => { const all: any[] = Array.isArray(d.body) ? d.body : []; const next = setRowField(all, rowOfPick!._key, f, v); return next === all ? null : {body: next} })} : undefined}
      /* a picture that is a piece of its own: its form */
      onEdit={one && pickedPicture && !pickedPicture.item && !pickedVideo ? () => onEdit(pickedPicture.key, pickedPicture.item) : undefined}
      onWords={text && !editing ? () => { const items = pickedCell?.piece.items ?? []; if (canType(items)) setEditing(items[items.length - 1]._key); else onEdit(pickedFirst._key) } : undefined}
      words={text && editing ? {onAdd: plusInWords} : undefined}
      keyboard={text && !!editing && !!phone && !beside}
      onRemove={() => { setEditing(null); removePicked() }} />
  )
  const kbPad = useKeepTyping(!!phone && !beside && (!!editing || !!rowTyping || typingField), scroller, () => caretLine() ?? scroller.current?.querySelector<HTMLElement>('[data-typing], [data-block-fields] :focus') ?? null, [editing, rowTyping, typingField])
  /* a picked Button or Embed shows what it is made of under it: where that is, measured on the page */
  useLayoutEffect(() => {
    const cell = pickedFields && !out && !moving && !lift ? scroller.current?.querySelector<HTMLElement>(`[data-cell][data-index="${picked[0]}"]`) : null
    const wrap = scroller.current?.querySelector<HTMLElement>('[data-page-wrap]')
    if (!cell || !wrap) { if (fieldsAt) setFieldsAt(null); return }
    const c = cell.getBoundingClientRect(), w = wrap.getBoundingClientRect()
    const at = underPiece(c.left - w.left, c.bottom - w.top, w.width, barBelow && !phone)
    const next = {...at, x: Math.round(at.x)}
    if (JSON.stringify(next) !== JSON.stringify(fieldsAt)) setFieldsAt(next)
  })
  const src = (i: any) => cdnSrc(i?.asset?._ref, projectId, dataset)
  const thumbs = <DealsStrip bar={!!phone} readable={!!saved} rows={{sections: Array.isArray(body) ? body : [], layout: column}} rowsOn={!spec} onRows={() => { if (spec) { setPicked([]); save(undefined) } }} deals={deals.map((d) => ({sections: Array.isArray(body) ? body : [], layout: d}))} current={!spec || current < 0 ? -1 : current} onPick={(i) => { setPicked([]); save(ensureIds(deals[i]), true); onLaid?.() }} latticeId={layout?.latticeId ?? gridId} />
  const firstText = model?.cells.find((c) => c.piece.items.some((i: any) => i?._type === 'block'))
  const baseline = gridOn && moving // the text lines are there only while a box moves, as on every page
  return (
    <EditContext.Provider value={edit}>
    <div style={{position: 'absolute', inset: 0, ...(phone ? {display: 'flex', flexDirection: 'column'} : {})}}>
      <div ref={scroller} data-canvas data-post data-phone={phone} onPointerDownCapture={closePictures} style={{...(phone ? {position: 'relative', flex: '1 1 0', minHeight: 0} : {position: 'absolute', inset: 0}), overflowX: phone === 'wide' && zoomedIn ? 'auto' : 'hidden', overflowY: 'auto', background: '#fff', paddingBottom: kbPad || (phone && chooser ? 320 : undefined), boxSizing: 'border-box', overscrollBehavior: phone ? 'contain' : undefined}} onPointerDown={(e) => { if (e.target === e.currentTarget) setPicked([]) }}>
        <div data-page-wrap style={{position: 'relative', width: dw, margin: phone ? '0 auto 140px' : '24px auto 96px', background: '#fff', outline: 'none'}}>
          <div data-page data-hover={!phone && !out && !moving && editing === null ? '' : undefined} ref={type} onPointerDown={() => setPicked([])} style={{position: 'relative', containerType: 'inline-size', width: dw, ['--s' as any]: phone === 'phone' ? 1 : dw / LAYOUT_PX, ['--b' as any]: phone === 'phone' ? '8px' : `${Math.round(dw * 3 / (model?.units ?? 52) / 2) / 3}px`, padding: '24px 0'}}>
            <style>{FEEL_CSS + TYPE_CSS}</style>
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
              {!layout ? <div style={{font: '14px/20px "Gothic A1", sans-serif', color: INK}}>This layout could not be read.</div> : phone === 'phone' ? (
                /* the boxes as a phone stacks them, in reading order, a column wide; a tap picks, or types in words */
                <div data-phone-post style={{position: 'relative', display: 'grid', gap: 24, padding: '0 16px', fontSize: 16, color: INK, fontFamily: BODY_FACE}}>
                  {gridOn && <div data-columns aria-hidden="true" style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>{columnLines(grid, area.w, area.w - 32).map((x) => <div key={x} style={{position: 'absolute', top: 0, bottom: 0, left: x, width: 1, background: '#8fa5e6'}} />)}</div>}
                  {model?.cells.map((c: Cell, i: number) => (
                    <div key={c.index} data-cell data-index={c.index} data-selected={picked.includes(c.index) ? '' : undefined} data-words={allWords(c.piece.items) ? '' : undefined} onPointerDown={(e) => cellDown(e, c)} onClick={(e) => tapCell(e, c)} onDoubleClick={(e) => openOdd(e, c)} {...dropOn(c)}
                      style={{position: 'relative', minWidth: 0, background: '#fff', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', touchAction: 'pan-y', ...(lift?.index === c.index ? {zIndex: 60, transform: `translate(${lift.dx}px, ${lift.dy}px) scale(${lift.scale})`, transformOrigin: lift.at} : {}), ...(c.set ? {aspectRatio: `${c.set.w} / ${c.set.h}`} : {})}}>
                      <Content piece={c.piece} opening={false} src={src} set={c.set} inline={!c.set} />
                      {picked.includes(c.index) && !editing && <span data-pick={allWords(c.piece.items) ? 'words' : ''} style={{position: 'absolute', inset: 0, border: `1.5px solid ${NAVY}`, boxSizing: 'border-box', pointerEvents: 'none'}} />}
                      {/* the plus between this piece and the one before it */}
                      {i > 0 && !lift && !editing && (!saved || inReadingOrder(saved)) && typeof c.piece.items[0]?._key === 'string' && list.some((b) => b?._key === c.piece.items[0]._key) && (
                        <PlusButton kind="gap" open={chooser?.before === c.piece.items[0]._key} onPress={(e) => { const r = scroller.current!.getBoundingClientRect(); setPicked([]); setChooser({x: 8, y: Math.max(8, e.currentTarget.getBoundingClientRect().bottom - r.top), before: c.piece.items[0]._key}) }}
                          style={{left: 'calc(50% - 28px)', top: -34, width: 56, height: 44, zIndex: 5}} hole={{width: 32, height: 20}} />
                      )}
                    </div>
                  ))}
                  {lift && lift.line !== null && <div data-drop-line style={{position: 'absolute', left: 16, right: 16, top: lift.line, height: 2, background: NAVY, zIndex: 61, pointerEvents: 'none'}} />}
                </div>
              ) : (
                <div data-grid lang="en" {...(baseline ? {'data-baseline': ''} : {})}
                  style={{position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: `repeat(${model?.units ?? 52}, 1fr)`, gridAutoRows: 'minmax(calc(2 * var(--b)), auto)', fontSize: `calc(${LAYOUT_TEXT_PX}px * var(--s))`, color: INK, columnGap: 0, background: baseline ? `repeating-linear-gradient(to bottom, transparent 0 calc(var(--b) - 1px), #c3cde8 calc(var(--b) - 1px) var(--b))` : undefined, fontFamily: BODY_FACE, fontVariantLigatures: 'common-ligatures contextual', fontVariantNumeric: 'oldstyle-nums', fontKerning: 'normal'}}>
                  {drawnCells?.map((c: Cell) => {
                    const off = offOf(c)
                    return (
                    <div key={c.index} data-cell data-piece={keyOf(c)} data-grab={selected === c.index && editing !== null ? undefined : ''} data-index={c.index} data-style={c.style} data-selected={picked.includes(c.index) ? '' : undefined}
                      onPointerDown={(e) => cellDown(e, c)}
                      onClick={(e) => tapCell(e, c)} onDoubleClick={(e) => openOdd(e, c)} {...dropOn(c)}
                                            style={{...css(c.style), position: 'relative', minWidth: 0, zIndex: hand?.index === c.index ? 60 : selected === c.index && editing !== null ? 1 : undefined, transform: off ? `translate(${off.x}px, ${off.y}px)` : undefined, transition: hand?.index === c.index ? 'none' : undefined, background: allWords(c.piece.items) ? '#fff' : undefined, cursor: 'grab', userSelect: 'none', pointerEvents: out ? 'none' : undefined, WebkitTouchCallout: 'none', touchAction: phone || touchScreen() ? 'pan-x pan-y' : picked.includes(c.index) ? 'none' : undefined, ...(picked.includes(c.index) ? (allWords(c.piece.items) ? {boxShadow: `0 -1.5px 0 ${NAVY}, 0 1.5px 0 ${NAVY}`} : {outline: `1.5px solid ${NAVY}`}) : {})}}
                      data-words={allWords(c.piece.items) ? '' : undefined}>
                      <Content piece={c.piece} opening={c === firstText} src={src} set={c.set} />
                      {/* while its words are typed in, a box moves by its edge, as on every page */}
                      {selected === c.index && !phone && editing !== null && allWords(c.piece.items) && <div data-pad style={{position: 'absolute', inset: -12, zIndex: -1, cursor: 'grab'}} />}
                      {selected === c.index && !phone && !moving && EDGES.map((h) => (
                        <div key={h.mode} data-handle={h.mode} onPointerDown={(e) => begin(e, c.index, h.mode)} style={{position: 'absolute', cursor: h.cursor, touchAction: 'none', zIndex: 2, background: h.mode.length === 2 ? COLOR.white : undefined /* a side is only taken hold of, never drawn over what is in the box */, border: h.mode.length === 2 ? `1px solid ${INK}` : undefined, boxSizing: 'border-box', ...(fingers ? fat(h.style) : h.style), ...(editing !== null && allWords(c.piece.items) && (h.mode === 'left' || h.mode === 'right') && {[h.mode]: -6} /* clear of the words, so a line can be chosen from its first letter */)}} />
                      ))}
                      {/* a phone: the two sides, at finger size, for how wide the box is */}
                      {selected === c.index && phone && !editing && (['left', 'right'] as const).map((side) => (
                        <div key={side} data-handle={side} onPointerDown={(e) => begin(e, c.index, side)} style={{position: 'absolute', [side]: 0, top: 0, bottom: 0, width: 28, zIndex: 3, touchAction: 'none', display: 'flex', alignItems: 'center', justifyContent: side === 'left' ? 'flex-start' : 'flex-end'}}><span style={{width: 8, height: 32, background: NAVY}} /></div>
                      ))}
                      {actions && picked[picked.length - 1] === c.index && !moving && !phone && <OnPiece x={0} place={barBelow ? {top: 'calc(100% + 4px)'} : {bottom: 'calc(100% + 4px)'}} room="[data-page]">{actions}</OnPiece>}
                    </div>
                    )
                  })}
                </div>
              )}
              {(saved || !spec) && !out && (
                <div data-add-zone onPointerDown={(e) => e.stopPropagation()} {...afterPress((e) => { const r = e.currentTarget.closest('[data-page-wrap]')!.getBoundingClientRect(); setPicked([]); setChooser({x: r.width / 2, y: Math.round(e.currentTarget.getBoundingClientRect().bottom - r.top) + 4}) })} style={{margin: phone === 'phone' ? '16px 16px 0' : '16px 0 0', height: 48, border: dashed(), color: NAVY, font: '700 13px "Inter Tight", sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: '#fff'}} aria-label="Place here"><Plus /></div>
              )}
              {model && model.rest.length > 0 && (
                <div data-rest style={{marginTop: 24, borderTop: newWords ? undefined : `1px solid ${INK}`, padding: phone === 'phone' ? '12px 16px 0' : '12px 0 0', color: INK, fontFamily: BODY_FACE, fontSize: phone === 'phone' ? 16 : `calc(${LAYOUT_TEXT_PX}px * var(--s))`}}>
                  {model.rest.map((p, i) => <div key={i} data-piece onClick={(e) => typeAt(e, p)} style={{position: 'relative', background: '#fff'}}>{newWords && !phone && p.items.some((x) => x?._key === editing) && <OnPiece x={0} place={{bottom: 'calc(100% + 4px)'}} room="[data-page]">{actions}</OnPiece>}<Content piece={p} opening={false} src={src} inline /></div>)}
                </div>
              )}
            </div>
          </div>
          {chooser && <Chooser reveal={!!phone} x={chooser.x} y={chooser.y} only={chooser.after ? ['image', 'button', 'embed'] : ['image', 'text', 'button', 'embed']} onCancel={() => setChooser(null)} onChoose={(k) => addBox(k as NewKind)} />}
          {fieldsAt && pickedFields && pickedFirst && <PieceFields key={pickedVideo?._key ?? pickedFirst._key} piece={list.find((b) => b?._key === pickedFirst._key) ?? pickedFirst} video={pickedVideo} src={(ref, w) => cdnSrc(ref, projectId, dataset, w)} {...fieldsAt} focus={fresh === pickedFirst._key} onPiece={setBlock} onTyping={setTypingField} />}
        </div>
      </div>
      {phone && actions && slot && createPortal(actions, slot)}
      {asked && <Pictures now={assetOf(asked.poster ? pickedVideo?.videoPoster?.asset : asked.key === 'header' ? doc.mainImage?.asset : asked.item ? list.find((b) => b?._key === asked.key)?.items?.find((i: any) => i._key === asked.item)?.image?.asset : pictureIn(list.find((b) => b?._key === asked.key))?.asset)} phone={!!phone} videoOnly={asked.video} onClose={closePictures} onVideo={!asked.poster && asked.item ? (address) => changeToVideo(address, asked.key, asked.item!) : undefined} onPick={(id) => changeImage(id, asked.key, asked.item, asked.poster ? 'videoPoster' : 'image')} />}
      {(hasContent || !!spec) && (phone === 'wide' ? thumbs : !phone && strip ? createPortal(thumbs, strip) : null)}
    </div>
    </EditContext.Provider>
  )
}

