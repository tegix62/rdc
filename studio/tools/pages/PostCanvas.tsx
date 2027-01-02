/*
  PAGES: a blog post on the canvas. The post is drawn by the site's own post drawing (PostArticle.astro, in SiteFrame),
  in one running column or on its layout, as visitors get it; over it lies what is picked, typed in and dragged, placed
  where the site's drawing put each piece. Looking writes nothing.

  Pick: click a box, shift-click for more. Shuffle lays the post out again in reading order (readingLayout.ts): only
  the picked boxes get a new place, or every box when none is picked. A grid keeps the layout and moves each box to
  that grid's nearest columns. Drag a box from anywhere on it to move it (Steps, feel.ts, moved by the same code as a page's
  pieces: builder/loose.ts), an edge or corner to resize it (src/lib/layout/edit.ts). Every change is one patch to the
  draft's layoutSpec, made through `write`, so Undo takes it back in one step. Words are typed in place (TypeWords.tsx).
  A post with no layout is one column; the first hand move or resize puts it on the grid.
*/
import {Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties, MutableRefObject, ReactNode} from 'react'
import {useClient} from 'sanity'
import {LAYOUT_PX, hasWords, inReadingOrder, parsePostLayout, postCells, withHeader} from '../../../src/lib/layout/postFlow'
import type {Cell, Piece} from '../../../src/lib/layout/postFlow'
import {resizeBox, resizeCorner} from '../../../src/lib/layout/edit'
import type {Corner, Edge} from '../../../src/lib/layout/edit'
import {serializeLayout} from '../../../src/lib/layout/spec'
import type {Layout} from '../../../src/lib/layout/types'
import {INK, typeStyles} from '../../../src/lib/layout/render'
import {LATTICES} from '../../../src/lib/layout/lattices'
import {postInventory} from '../../../src/lib/layout/postInventory'
import {blankLayout, stackLayout} from '../../../src/lib/layout/pageBody'
import {ADD_CHOICES} from '../../../src/lib/blocks'
import {readingLayout} from '../../../src/lib/layout/readingLayout'
import {embedWidth, parseEmbed} from '../../../src/lib/embed'
import {RowWordsTyping} from './RowWords'
import type {RowTyping} from './RowWords'
import {SiteFrame} from './site/SiteFrame'
import type {Box, Measured, Para, PostSizes, Sizes} from './site/frame'
import {captionWords, itemKind, plainText} from '../../../src/lib/builder/rows'
import {layoutLattice} from '../../lib/layoutsModel'
import {measureFromDom} from '../../lib/measureDom'
import {addBoxAt, bakeView, deleteBox, ensureIds, pinItem, unpinItem} from '../../lib/postLayoutOps'
import {addContent} from '../../../src/lib/layout/pageBody'
import type {NewKind} from '../../../src/lib/layout/pageBody'
import {Chooser} from './Chooser'
import {createPortal, flushSync} from 'react-dom'
import {CanvasFrame, useCanvas} from './canvas'
import {afterPress, OnPiece} from './PhoneChrome'
import type {Beside} from './PhoneChrome'
import {tappedAt} from './caret'
import {addOrDrop, oneOrNone, tapDoes, tappedTwice} from './taps'
import {cdnSrc, Pictures, sendFile} from './Pictures'
import {carry} from './carry'
import {type Press, TAP_PX, touchScreen} from './hold'
import {dashed, Plus, PlusButton} from './Plus'
import {BlockFace, hasFields, videoInRow} from './BlockFace'
import {PickButtons, PieceFields, rowButtons, underPiece} from './PickedPiece'
import {newPicture, setHeading, setImage, setItemField, setRow as setRowField} from '../../../src/lib/builder/edit'
import {DealsStrip, useDeals} from './DealsStrip'
import {pageSize} from './PageCanvas'
import {BESIDE_W} from './PhoneChrome'
import {useDeleteKey} from './useDeleteKey'
import type {GridId} from './gridLines'
import {FEEL_CSS, give, lean, step} from './feel'
import type {Hold, Spot} from './feel'
import {makeRoom, moveLoose} from '../../../src/lib/builder/loose'
import {keyOf, drawnAt, tied, topsOf} from '../../../src/lib/builder/postMove'
import {TypeWords, caretLine} from './TypeWords'
import {canType, putWords} from '../../../src/lib/builder/words'
import {LATTICE_OF, columnLines} from './gridLines'
import {insertInPost, layoutForOrder, moveInPost, removeFromPost} from '../../../src/lib/layout/postOrder'
import {COLOR, NAVY, FAINT, GUIDE} from '../look'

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

/* Words in a box: the site draws them; over each paragraph is a place to press, and typing takes their place. */
const BODY_FACE = "'Gothic A1', sans-serif"
const HEADING_FACE = "'Inter Tight Variable', 'Inter Tight', sans-serif"

interface Over {
  site: PostSizes
  blocks: Map<string, Measured>
  /** the box this stands in, on the page */ at: Box
  editing: string | null
  setEditing: (key: string | null) => void
  onType: (was: any[], next: any[]) => void
  commit: (was: any[], next: any[]) => void
  rowTyping: RowTyping | null
  typeRow: ((e: React.MouseEvent | null, row: string, item: string | null) => void) | null
  stopRow: () => void
  setRow: (row: string, item: string | null, value: any) => void
  /** a file or a picture that is not there yet */ quiet: boolean
}
const spot = (at: Box, b: Box, more?: CSSProperties): CSSProperties => ({position: 'absolute', margin: 0, left: b.x - at.x, top: b.y - at.y, width: b.w, height: b.h, ...more})
const unseen: CSSProperties = {overflow: 'hidden', color: 'transparent'}

/* Typed words, where the browser owns the paragraphs. What is here is for a paragraph just made (--b: a third of a line
   of a post's words; --gap: between paragraphs); one the site has drawn stands where it drew it (`typedAt`). */
const TYPE_CSS = `
[data-prose] [data-typing]>*{margin:0 0 var(--gap);min-height:calc(3*var(--b));hyphens:auto}
[data-prose] [data-typing]>[data-h]{margin:calc(6*var(--b)) 0 0;font-family:${HEADING_FACE};font-weight:700}
[data-prose] [data-typing]>[data-h]:first-child{margin-top:0}
[data-prose] [data-typing]>[data-list]{position:relative;padding-left:1.25em}
[data-prose] [data-typing]>[data-list=number]{padding-left:calc(40px * var(--s))}
[data-prose] [data-typing]>[data-list]::before{content:'\\2022';position:absolute;top:0;right:calc(100% - 1.25em);padding-right:.5em}
[data-prose] [data-typing]>*{counter-reset:item}
[data-prose] [data-typing]>[data-list=number]{counter-reset:none;counter-increment:item}
[data-prose] [data-typing]>[data-list=number]::before{content:counter(item) '.';right:calc(100% - 40px * var(--s))}
[data-prose] [data-typing]>[data-q]{border-left:calc(3px * var(--s)) solid ${NAVY};padding:0 calc(24px * var(--s));font-style:italic;color:${COLOR.navyDark}}
[data-prose] [data-typing]>[data-list=""]:has(+[data-list=""]),[data-prose] [data-typing]>[data-list=number]:has(+[data-list=number]),[data-prose] [data-typing]>:last-child{margin-bottom:0}
`

/* Each paragraph the site drew, as a rule for the one being typed: its place, size and line, and the room to the next. */
function typedAt(keys: string[], paras: (Para | undefined)[], at: Box): string {
  return keys.map((key, i) => {
    const p = paras[i]
    if (!p) return ''
    const next = paras[i + 1]
    /* a list's line is padded for its bullet, which the site hangs outside */
    const hang = p.el.tagName === 'LI' ? 1.25 * p.size : 0
    return `[data-prose] [data-typing]>[data-para="${key}"]{margin:${i ? 0 : p.y - at.y}px 0 ${next ? Math.max(0, next.y - p.y - p.h) : 0}px ${p.x - at.x - hang}px;width:${p.w + hang}px;font-size:${p.size}px;line-height:${p.line}px;min-height:${p.line}px}`
  }).join('\n')
}

const allWords = (items: any[]) => items.every((i) => i?._type === 'block')
function Words({items, over}: {items: any[]; over: Over}) {
  const {site, at, editing} = over
  const paras = items.map((b) => site.paras.get(b._key))
  const first = paras.find(Boolean)
  const laid = !!site.grid
  const b = laid ? null : first && first.line / 3
  const vars = {['--b' as any]: b ? `${b}px` : 'var(--grid-b)', ['--gap' as any]: laid || !first ? 'calc(4 * var(--b))' : `${first.after}px`}
  if (editing !== null && items.some((x) => x._key === editing) && canType(items)) {
    const body = items.map(({typing: _t, ...x}) => x)
    return <div data-prose style={{...vars, position: 'relative', overflowWrap: 'break-word', fontFamily: BODY_FACE, color: first?.ink ?? INK, fontSize: first?.size, lineHeight: 'calc(3 * var(--b))', display: 'flow-root'}}><TypeWords key={`typing ${items[0]._key}`} body={body} at={editing} onType={(next) => over.onType(body, next)} onStop={() => over.setEditing(null)} onDone={(next) => over.commit(body, next)} /><style>{typedAt(body.map((x) => x._key), paras, at)}</style></div>
  }
  return (
    <div data-prose>
      {items.map((x, i) => { const p = paras[i]; return p ? <p key={x._key} data-key={x._key} style={spot(at, p, unseen)}>{plainText([x])}</p> : null })}
      {!over.quiet && !items.some(hasWords) && <span data-key={items[0]._key} style={{position: 'absolute', left: 0, top: 0, borderBottom: `1px solid ${INK}`, font: `16px/24px ${BODY_FACE}`, color: INK}}>Type here</span>}
    </div>
  )
}

/* A page-builder block in its box: the site draws it; on top, what is pressed in it and what stands for what is not there yet. */
function Block({item, over}: {item: any; over: Over}) {
  const {at, rowTyping} = over
  const m = over.blocks.get(item._key)
  const empty = (child: ReactNode) => <div data-block-empty style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: COLOR.gray}}>{child}</div>
  if (item._type === 'mediaRowSection') {
    const parts: any[] = (Array.isArray(item.items) ? item.items : []).filter((x: any) => x && typeof x._type === 'string')
    if (!parts.some((x) => x.image?.asset || itemKind(x) !== 'image')) return empty(<Plus />) // nothing to draw yet: a box to fill
    const typingHead = !!rowTyping && rowTyping.row === item._key && rowTyping.item === null
    const said: CSSProperties = {margin: 0, font: `400 16px/24px ${BODY_FACE}`, color: '#666666', overflowWrap: 'break-word'}
    const press = (x: string | null) => over.typeRow && {onClick: (e: React.MouseEvent) => { e.stopPropagation(); over.typeRow!(e, item._key, x) }}
    return (<>
      {m?.head && <h2 data-row-heading {...(!typingHead && press(null))} style={spot(at, m.head, {font: `700 16px/19.2px ${HEADING_FACE}`, letterSpacing: '-0.02em', color: typingHead ? NAVY : 'transparent', cursor: over.typeRow ? 'text' : undefined, textWrap: 'balance', zIndex: 1})}>{typingHead ? <RowWordsTyping value={item.heading} onStop={over.stopRow} onDone={(next) => over.setRow(item._key, null, next)} /> : item.heading}</h2>}
      {parts.map((x) => {
        const box = m?.items.get(x._key)
        if (!box) return null
        const typingCaption = !!rowTyping && rowTyping.row === item._key && rowTyping.item === x._key
        const text = itemKind(x) === 'text'
        const there = text || !!(x.image?.asset || (itemKind(x) === 'video' && (x.videoPoster?.asset || x.videoSrc || x.url)))
        return (<Fragment key={x._key}>
          <div data-row-item={text ? undefined : x._key} style={spot(at, box, there ? undefined : {background: COLOR.gray, font: `12px/18px ${BODY_FACE}`, padding: 8, boxSizing: 'border-box'})}>{!there && itemKind(x) === 'video' ? 'Video' : null}</div>
          {box.capAt !== undefined && <div data-caption={x._key} {...(!typingCaption && press(x._key))} style={spot(at, {x: box.x, y: box.capAt, w: box.w, h: Math.max(24, box.y + box.h + box.cap - box.capAt)}, {cursor: over.typeRow ? 'text' : undefined, ...(typingCaption ? {height: undefined} : unseen)})}>{typingCaption ? <RowWordsTyping caption value={x.caption} look={said} onStop={over.stopRow} onDone={(next) => over.setRow(item._key, x._key, next)} /> : <p style={said}>{captionWords(x.caption)}</p>}</div>}
        </Fragment>)
      })}
    </>)
  }
  /* what the site draws nothing for (a Button with no words, an Embed with no code) keeps a face to be picked by */
  if ((m && !m.nothing) || (item._type === 'embed' && parseEmbed(item.code))) return null
  if (hasFields(item._type)) return <BlockFace item={item} />
  return empty(ADD_CHOICES.find((b) => b.type === item._type)?.label ?? 'Block')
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

function Content({piece, over}: {piece: Piece; over: Over}) {
  const first = piece.items[0]
  /* a picture in the words, or a set of sketches: the site's drawing is all there is to see */
  if (first?._type === 'image') return first.asset ? null : <div style={{position: 'absolute', inset: 0, background: COLOR.gray}} />
  if (allWords(piece.items)) return <Words items={piece.items} over={over} />
  return piece.kind === 'set' ? null : <Block item={first} over={over} />
}

/* The box round what the site drew for a piece: its box on the layout, else its words and pictures together. */
function around(boxes: (Box | undefined)[]): Box | undefined {
  const all = boxes.filter((b): b is Box => !!b)
  if (!all.length) return undefined
  const x = Math.min(...all.map((b) => b.x)), y = Math.min(...all.map((b) => b.y))
  return {x, y, w: Math.max(...all.map((b) => b.x + b.w)) - x, h: Math.max(...all.map((b) => b.y + b.h)) - y}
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

  const docId = String(doc._id ?? '').replace(/^drafts\./, '')
  const {scroller, area, asked, setAsked, fresh, setFresh, typingField, setTypingField, rowTyping, setRowTyping, lastTap, hold, carried} = useCanvas<{key: string; item?: string; poster?: boolean; video?: boolean}>(docId)
  /* The page as the site has it: at the width a case study has, a phone's, or a computer's seen on a phone */
  const {width, viewport} = phone === 'phone' ? {width: area.w, viewport: {height: 844}} : phone === 'wide' ? {width: 1200, viewport: {height: 750}} : pageSize(area.w + (beside ? BESIDE_W : 0))
  const [sizes, setSizes] = useState<Sizes | null>(null)
  const site = sizes?.post
  const pageH = Math.max(site ? site.end + 240 : 0, phone ? 0 : area.h - 24)
  const scale = phone === 'phone' ? 1 : phone === 'wide' ? (zoomedIn ? 1 : Math.min(1, area.w / width)) : Math.min(1, beside ? (area.w - 48) / width : 1, zoomOut && pageH ? (area.h - 48) / pageH : 1)
  const out = zoomOut && !phone

  /* Which pictures have transparency, so the page crops and shows whole as the site does (pictureFit) */
  const refs = useMemo(() => (Array.isArray(body) ? [...new Set([...body, doc.mainImage].flatMap((i: any) => (i?._type === 'image' && typeof i.asset?._ref === 'string' ? [i.asset._ref as string] : [])))].sort() : []), [body])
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
  const [typed_, setTypedBody] = useState<any[] | null>(null) // the words so far, so the site makes room as they are typed
  const [fieldsAt, setFieldsAt] = useState<{x: number; y: number; width: number} | null>(null) // under a picked Button or Embed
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
  /* the post as the site is to draw it: with what is being typed, a heading or caption that has only just begun, and the
     layout in the hand. With no layout saved it is the one column a visitor gets. */
  const shown = useMemo(() => {
    let all: any[] = typed_ ?? list
    const t = rowTyping
    if (t) all = all.map((b: any) => (b?._key !== t.row ? b : t.item === null ? {...b, heading: b.heading || 'x'}
      : {...b, items: (b.items ?? []).map((i: any) => (i._key === t.item && !captionWords(i.caption) ? {...i, caption: 'x'} : i))}))
    const withAlpha = all.map((i: any) => (i?._type === 'image' ? {...i, hasAlpha: alpha[i.asset?._ref] === true} : i))
    return {...doc, body: withAlpha, layoutSpec: held ? serializeLayout(held) : spec, ...(doc.mainImage && {mainImage: {...doc.mainImage, hasAlpha: alpha[doc.mainImage.asset?._ref] === true}})}
  }, [doc, typed_, rowTyping, alpha, held, spec])
  useEffect(() => { if (!live || !('dropped' in live)) return; const t = setTimeout(() => setLive(null), 3000); return () => clearTimeout(t) }, [live])
  /* a box keeps its place in the list while it is moved past others: the finger or the mouse is on it */
  const order = useRef<number[]>([])
  if (!moving) order.current = model?.cells.map((c) => c.index) ?? []
  const drawnCells = moving && model ? [...model.cells].sort((a, b) => order.current.indexOf(a.index) - order.current.indexOf(b.index)) : model?.cells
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
  const closePictures = useCallback(() => setAsked(null), [])
  const [chooser, setChooser] = useState<{x: number; y: number; before?: string; after?: string} | null>(null) // `before`: a plus between two pieces, in front of this block; `after`: the plus of the words, behind this paragraph
  const [lift, setLift] = useState<{index: number; dx: number; dy: number; at: string; scale: number; line: number | null} | null>(null) // Phone: the piece under the finger, and where it would land
  const {list: deals, add: addDeal, keep: keepDeal} = useDeals<Layout>(docId)
  useEffect(() => { setPicked([]); setAsked(null) }, [docId])
  /* the box that is typed in is the picked one, however the typing began (a new text's does by itself) */
  useEffect(() => {
    const at = editing === null || picked.length ? undefined : model?.cells.find((c) => c.piece.items.some((i) => i?._key === editing))
    if (at) setPicked([at.index])
  }, [editing, model])
  const fingers = useMemo(coarse, [])
  const justDragged = useRef(false) // a drag just ended: the tap it ends with is not a pick
  const byTouch = useRef(false) // the last press on a piece was a finger's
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
  const edit = {editing, setEditing: (key: string | null) => { if (key === null) setTypedBody(null); setEditing(key) },
    onType: (was: any[], next: any[]) => setTypedBody(putWords(list, was, next)),
    commit: (was: any[], next: any[]) => { typed.current = next; write({body: putWords(list, was, next)}, {body: list}) },
    rowTyping, typeRow: out || quiet ? null : typeRow, stopRow: () => setRowTyping(null), setRow, quiet: out}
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
  const pickedCell = selected !== null ? model?.cells.find((c) => c.index === selected) : undefined
  const pickedFirst = pickedCell?.piece.items[0]
  const pickedIsText = pickedFirst?._type === 'block'
  const pickedPicture = pictureIn(pickedFirst)
  /* a video in a row: its settings go in the bar */
  const pickedVideo = pickedFirst?._type === 'mediaRowSection' ? (pickedFirst.items ?? []).find((i: any) => i?._type === 'mediaVideo') : undefined
  const pickedFields = picked.length === 1 && (hasFields(pickedFirst?._type) || !!pickedVideo)
  /* an empty picture shows the pictures at once */
  const askEmpty = (c: Cell) => { const at = pictureIn(c.piece.items[0]); if (at && !at.asset) setAsked(at) }

  const gridW = site?.grid?.w ?? site?.frame.w ?? width
  const baseline_ = (units: number) => Math.round((gridW * 3) / units / 2) / 3 // the site's --b (03-blog.css)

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
    const unit = gridW / model.units
    const line = 2 * baseline_(model.units) // a unit down the page: two baselines (--b)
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
      const dx = (now.x - from.x + sc.scrollLeft - from.left) / scale
      const dy = (now.y - from.y + sc.scrollTop - from.top) / scale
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
      const line = 3 * baseline_(model?.units ?? 52)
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
  /* a picture row: its buttons are for the picture pressed, else the first (Caption: the first that has none) */
  const rowOfPick = one && pickedFirst?._type === 'mediaRowSection' && typeof pickedFirst._key === 'string' ? pickedFirst : null
  const media: any[] = (rowOfPick?.items ?? []).filter((i: any) => i?._type === 'mediaImage' || i?._type === 'mediaVideo')
  const under = media.find((i) => i._key === pressed.current)
  const forCaption = under ?? media.find((i) => !captionWords(i.caption))
  const target = under ?? media[0]
  /* Change image, as on a page: the box's one picture, or the one pressed in a row of several */
  const changing = one ? pickedPicture ?? (target?._type === 'mediaImage' ? {key: rowOfPick!._key, item: target._key} : null) : null
  const actions = rowTyping?.item === null && !phone ? null : rowTyping && !quiet && !out ? <PickButtons words={rowTyping.item === null ? undefined : {linkOnly: true}} keyboard={!!phone && !beside} /> : newWords && !quiet && !out ? <PickButtons words={{onAdd: plusInWords}} keyboard={!!phone && !beside} /> : !(picked.length && !quiet && !out) ? null : (
    <PickButtons
      {...rowButtons({row: media.length ? rowOfPick : null, caption: forCaption, link: target, video: one ? pickedVideo : undefined, phone: !!phone, self: doc._id,
        type: (item) => typeRow(null, rowOfPick!._key, item), set: (item, f, v) => setRow(rowOfPick!._key, item, v, f),
        shape: (f, v) => write((d: any) => { const all: any[] = Array.isArray(d.body) ? d.body : []; const next = setRowField(all, rowOfPick!._key, f, v); return next === all ? null : {body: next} }),
        ask: (item, what) => setAsked({key: rowOfPick!._key, item, [what]: true})})}
      onPicture={changing ? () => setAsked(changing) : undefined}
      /* a picture that is a piece of its own: its form */
      onEdit={one && pickedPicture && !pickedPicture.item && !pickedVideo ? () => onEdit(pickedPicture.key, pickedPicture.item) : undefined}
      onWords={text && !editing ? () => { const items = pickedCell?.piece.items ?? []; if (canType(items)) setEditing(items[items.length - 1]._key); else onEdit(pickedFirst._key) } : undefined}
      words={text && editing ? {onAdd: plusInWords} : undefined}
      keyboard={text && !!editing && !!phone && !beside}
      onRemove={() => { setEditing(null); removePicked() }} />
  )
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
  /* what the site drew for a piece: its box on the layout, else its words, pictures and blocks */
  const keysIn = (p: Piece) => p.items.map((i: any) => String(i?._key))
  /* In one column the site keeps the body's order, and a box of words may go on past a block that stands beside it on a
     layout: its box is its first unbroken run, or it would lie over the block. The rest is still pressed where it stands. */
  const run = (keys: string[]) => { const at = keys.map((k) => list.findIndex((b) => b?._key === k)); const end = at.findIndex((n, i) => i > 0 && n > at[i - 1] + 1); return site?.grid || end < 0 ? keys : keys.slice(0, end) }
  const boxOfPiece = (p: Piece): Box | undefined => site && (site.cells.get(keysIn(p)[0]) ?? around(run(keysIn(p)).map((k) => site.paras.get(k) ?? sizes!.blocks.get(k)?.box ?? (k === 'header' ? site.hero : undefined))))
  const elsOf = (p: Piece): HTMLElement[] => {
    if (!site) return []
    const cell = site.cells.get(keysIn(p)[0])
    return cell ? [cell.el] : keysIn(p).flatMap((k) => { const e = site.paras.get(k)?.el ?? site.blocks.get(k); return e ? [e] : [] })
  }
  /* the site's drawing goes with the piece in the hand, and stands aside where something is typed over it */
  useLayoutEffect(() => {
    if (!site) return
    for (const c of model?.cells ?? []) {
      const off = offOf(c), lifted = lift?.index === c.index
      const typing = editing !== null && keysIn(c.piece).includes(editing) && canType(c.piece.items)
      for (const e of elsOf(c.piece)) {
        e.style.translate = off && (off.x || off.y) ? `${off.x}px ${off.y}px` : ''
        e.style.transform = lifted ? `translate(${lift.dx}px, ${lift.dy}px) scale(${lift.scale})` : ''
        e.style.transformOrigin = lifted ? lift.at : ''
        e.style.zIndex = lifted || hand?.index === c.index ? '2' : ''
        if (e.style.zIndex && !e.style.position) e.style.position = 'relative'
        e.style.visibility = typing ? 'hidden' : ''
      }
    }
    for (const p of model?.rest ?? []) for (const e of elsOf(p)) e.style.visibility = editing !== null && keysIn(p).includes(editing) ? 'hidden' : ''
    for (const [key, e] of site.blocks) {
      const heading = e.querySelector<HTMLElement>(':scope > .media-row__heading')
      if (heading) heading.style.visibility = rowTyping?.row === key && rowTyping.item === null ? 'hidden' : ''
      for (const figure of Array.from(e.querySelectorAll<HTMLElement>('[data-i]'))) {
        const caption = figure.querySelector<HTMLElement>(':scope > figcaption')
        if (caption) caption.style.visibility = rowTyping?.row === key && rowTyping.item === figure.dataset.i ? 'hidden' : ''
      }
    }
  })
  const over = (at: Box): Over => ({...edit, site: site!, blocks: sizes!.blocks, at})
  const thumbs = <DealsStrip bar={!!phone} readable={!!saved} rows={{sections: Array.isArray(body) ? body : [], layout: column}} rowsOn={!spec} onRows={() => { if (spec) { setPicked([]); save(undefined) } }} deals={deals.map((d) => ({sections: Array.isArray(body) ? body : [], layout: d}))} current={!spec || current < 0 ? -1 : current} onPick={(i) => { setPicked([]); save(ensureIds(deals[i]), true); onLaid?.() }} latticeId={layout?.latticeId ?? gridId} />
  const baseline = gridOn && moving // the text lines are there only while a box moves, as on every page
  const units = model?.units ?? 52
  /* the grid's lines and, while a box moves, its text lines, behind the site's drawing */
  const columns = site && layout && (() => {
    const g = site.grid ?? {...site.frame, y: (site.title?.y ?? 0), h: site.end - (site.title?.y ?? 0)}
    const xs = phone === 'phone' ? columnLines(grid, area.w, site.frame.w) : (() => { const lat = layoutLattice(layout); return [...new Set([...lat.starts, ...lat.ends])].sort((a, b) => a - b).map((e) => (e / lat.widthUnits) * g.w) })()
    const left = phone === 'phone' ? 0 : g.x
    return (<>
      {gridOn && <div data-columns aria-hidden="true" style={{position: 'absolute', left, top: g.y, width: g.w, height: g.h, pointerEvents: 'none'}}>{xs.map((x) => <div key={x} style={{position: 'absolute', top: 0, bottom: 0, left: x, width: 1, background: FAINT}} />)}</div>}
      {baseline && phone !== 'phone' && <div aria-hidden="true" style={{position: 'absolute', left: g.x, top: g.y, width: g.w, height: g.h, pointerEvents: 'none', background: `repeating-linear-gradient(to bottom, transparent 0 ${baseline_(units) - 1}px, ${GUIDE} ${baseline_(units) - 1}px ${baseline_(units)}px)`}} />}
    </>)
  })()
  return (
    <>
    <CanvasFrame post scroller={scroller} phone={phone} zoomedIn={zoomedIn} beside={beside} choosing={!!chooser} actions={actions} slot={slot}
      typing={!!editing || !!rowTyping || typingField} typingAt={[editing, rowTyping, typingField]}
      onPointerDownCapture={closePictures} onEmpty={() => setPicked([])} wrap={{width: width * scale, height: pageH * scale}}
      under={(hasContent || !!spec) && (phone === 'wide' ? thumbs : !phone && strip ? createPortal(thumbs, strip) : null)}>
          <div data-page data-drawn={site ? '' : undefined} data-hover={!phone && !out && !moving && editing === null ? '' : undefined} onPointerDown={() => setPicked([])} /* and on the click: Safari's engine can send a tap beside a piece as that alone */ onClick={(e) => { if (e.target === e.currentTarget) setPicked([]) }} style={{position: 'absolute', left: 0, top: 0, width, height: pageH, overflow: 'hidden', transform: `scale(${scale})`, transformOrigin: '0 0', background: COLOR.white, ['--px' as any]: `${1 / scale}px`, ['--s' as any]: gridW / LAYOUT_PX, ['--grid-b' as any]: `${baseline_(units)}px`}}>
            <style>{FEEL_CSS + TYPE_CSS}</style>
            {columns}
            <SiteFrame sections={shown.body} post={shown} wrap={{kind: 'post'}} width={width} screen={viewport.height} onSizes={setSizes} />
            {site && <>
            {site.title && <div data-post-title onPointerDown={() => { titleDown.current = editing === null }} onClick={() => { if (titleDown.current && !out) onTitle() }} style={{...spot({x: 0, y: 0, w: 0, h: 0}, {...site.title, h: Math.max(32, site.title.h), w: Math.max(120, site.title.w)}), zIndex: 2, cursor: out ? undefined : 'pointer', font: `700 28px/32px ${HEADING_FACE}`, color: doc.title ? 'transparent' : INK, overflow: 'hidden'}}>{doc.title || 'Untitled'}</div>}
            {!layout ? <div style={{position: 'absolute', left: site.frame.x, top: site.end, font: `14px/20px ${BODY_FACE}`, color: INK}}>This layout could not be read.</div> : (
              <div {...(phone === 'phone' ? {'data-phone-post': ''} : {'data-grid': '', ...(baseline ? {'data-baseline': ''} : {})})} style={{position: 'absolute', left: 0, top: 0, width: 0, height: 0, zIndex: 1}}>
                {drawnCells?.map((c: Cell, i: number) => {
                  const at = boxOfPiece(c.piece)
                  if (!at) return null
                  const words = allWords(c.piece.items), on = picked.includes(c.index), off = offOf(c), lifted = lift?.index === c.index
                  const first = c.piece.items[0]
                  /* the room above, which is as much as the site leaves: the plus there never reaches over the piece before */
                  const prev = i > 0 ? boxOfPiece(drawnCells[i - 1].piece) : undefined, gap = prev ? Math.max(0, at.y - prev.y - prev.h) : 0
                  return (
                    <div key={c.index} data-cell data-piece={keyOf(c)} data-index={c.index} data-style={c.style} data-kind={words ? 'words' : pictureIn(first) ? 'picture' : 'block'} data-words={words ? '' : undefined}
                      data-grab={selected === c.index && editing !== null ? undefined : ''} data-selected={on ? '' : undefined}
                      onPointerDown={(e) => cellDown(e, c)} onClick={(e) => tapCell(e, c)} onDoubleClick={(e) => openOdd(e, c)} {...dropOn(c)}
                      style={{...spot({x: 0, y: 0, w: 0, h: 0}, at), zIndex: hand?.index === c.index || lifted ? 60 : selected === c.index && editing !== null ? 2 : 1,
                        transform: lifted ? `translate(${lift.dx}px, ${lift.dy}px) scale(${lift.scale})` : off ? `translate(${off.x}px, ${off.y}px)` : undefined, transformOrigin: lifted ? lift.at : undefined, transition: 'none',
                        cursor: phone ? undefined : 'grab', userSelect: 'none', WebkitUserSelect: 'none', pointerEvents: out ? 'none' : undefined, WebkitTouchCallout: 'none', touchAction: phone === 'phone' ? 'pan-y' : phone || touchScreen() ? 'pan-x pan-y' : on ? 'none' : undefined,
                        ...(on && phone !== 'phone' ? (words ? {boxShadow: `0 -1.5px 0 ${NAVY}, 0 1.5px 0 ${NAVY}`} : {outline: `1.5px solid ${NAVY}`}) : {})}}>
                      <Content piece={c.piece} over={over(at)} />
                      {phone === 'phone' && on && !editing && <span data-pick={words ? 'words' : ''} style={{position: 'absolute', inset: 0, border: `1.5px solid ${NAVY}`, boxSizing: 'border-box', pointerEvents: 'none'}} />}
                      {/* the plus between this piece and the one before it */}
                      {phone === 'phone' && i > 0 && !lift && !editing && (!saved || inReadingOrder(saved)) && typeof first?._key === 'string' && list.some((b) => b?._key === first._key) && (
                        <PlusButton kind="gap" open={chooser?.before === first._key} onPress={(e) => { const r = scroller.current!.getBoundingClientRect(); setPicked([]); setChooser({x: 8, y: Math.max(8, e.currentTarget.getBoundingClientRect().bottom - r.top), before: first._key}) }}
                          style={{left: 'calc(50% - 28px)', top: -Math.min(gap, gap / 2 + 22), width: 56, height: 44, zIndex: 5}} hole={{width: 32, height: 20}} />
                      )}
                      {/* while its words are typed in, a box moves by its edge, as on every page */}
                      {selected === c.index && !phone && editing !== null && words && <div data-pad style={{position: 'absolute', inset: -12, zIndex: -1, cursor: 'grab'}} />}
                      {selected === c.index && !phone && !moving && EDGES.map((h) => (
                        <div key={h.mode} data-handle={h.mode} onPointerDown={(e) => begin(e, c.index, h.mode)} style={{position: 'absolute', cursor: h.cursor, touchAction: 'none', zIndex: 2, background: h.mode.length === 2 ? COLOR.white : undefined /* a side is only taken hold of, never drawn over what is in the box */, border: h.mode.length === 2 ? `1px solid ${INK}` : undefined, boxSizing: 'border-box', ...(fingers ? fat(h.style) : h.style), ...(editing !== null && words && (h.mode === 'left' || h.mode === 'right') && {[h.mode]: -6} /* clear of the words, so a line can be chosen from its first letter */)}} />
                      ))}
                      {/* a phone: the two sides, at finger size, for how wide the box is */}
                      {selected === c.index && phone === 'wide' && !editing && (['left', 'right'] as const).map((side) => (
                        <div key={side} data-handle={side} onPointerDown={(e) => begin(e, c.index, side)} style={{position: 'absolute', [side]: 0, top: 0, bottom: 0, width: 'calc(28 * var(--px))', zIndex: 3, touchAction: 'none', display: 'flex', alignItems: 'center', justifyContent: side === 'left' ? 'flex-start' : 'flex-end'}}><span style={{width: 'calc(8 * var(--px))', height: 'calc(32 * var(--px))', background: NAVY}} /></div>
                      ))}
                      {actions && picked[picked.length - 1] === c.index && !moving && !phone && <OnPiece x={0} place={{...(barBelow ? {top: 'calc(100% + 4px)'} : {bottom: 'calc(100% + 4px)'}), transform: scale < 1 ? `scale(${1 / scale})` : undefined, transformOrigin: barBelow ? 'left top' : 'left bottom'}} room="[data-page]">{actions}</OnPiece>}
                    </div>
                  )
                })}
                {lift && lift.line !== null && <div data-drop-line style={{position: 'absolute', left: site.frame.x, width: site.frame.w, top: lift.line, height: 2, background: NAVY, zIndex: 61, pointerEvents: 'none'}} />}
              </div>
            )}
            {(saved || !spec) && !out && (
              <div data-add-zone onPointerDown={(e) => e.stopPropagation()} {...afterPress((e) => { const r = e.currentTarget.closest('[data-page-wrap]')!.getBoundingClientRect(); setPicked([]); setChooser({x: r.width / 2, y: Math.round(e.currentTarget.getBoundingClientRect().bottom - r.top) + 4}) })} style={{position: 'absolute', left: site.frame.x, width: site.frame.w, top: site.end + 16, height: 48, boxSizing: 'border-box', border: dashed(), color: NAVY, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: COLOR.white, zIndex: 1}} aria-label="Place here"><Plus /></div>
            )}
            {model && model.rest.length > 0 && (
              <div data-rest style={{position: 'absolute', left: 0, top: 0, width: 0, height: 0, zIndex: 2}}>
                {model.rest.map((p, i) => {
                  const at = boxOfPiece(p)
                  return at && <div key={i} data-piece onClick={(e) => typeAt(e, p)} style={spot({x: 0, y: 0, w: 0, h: 0}, {...at, h: Math.max(24, at.h)})}>{newWords && !phone && p.items.some((x) => x?._key === editing) && <OnPiece x={0} place={{bottom: 'calc(100% + 4px)'}} room="[data-page]">{actions}</OnPiece>}<Content piece={p} over={over(at)} /></div>
                })}
              </div>
            )}
            </>}
          </div>
          {chooser && <Chooser reveal={!!phone} x={chooser.x} y={chooser.y} only={chooser.after ? ['image', 'button', 'embed'] : ['image', 'text', 'button', 'embed']} onCancel={() => setChooser(null)} onChoose={(k) => addBox(k as NewKind)} />}
          {fieldsAt && pickedFields && pickedFirst && <PieceFields key={pickedVideo?._key ?? pickedFirst._key} piece={list.find((b) => b?._key === pickedFirst._key) ?? pickedFirst} video={pickedVideo} src={(ref, w) => cdnSrc(ref, projectId, dataset, w)} {...fieldsAt} focus={fresh === pickedFirst._key} onPiece={setBlock} onTyping={setTypingField} />}
    </CanvasFrame>
      {asked && <Pictures now={assetOf(asked.poster ? pickedVideo?.videoPoster?.asset : asked.key === 'header' ? doc.mainImage?.asset : asked.item ? list.find((b) => b?._key === asked.key)?.items?.find((i: any) => i._key === asked.item)?.image?.asset : pictureIn(list.find((b) => b?._key === asked.key))?.asset)} phone={!!phone} videoOnly={asked.video} onClose={closePictures} onVideo={!asked.poster && asked.item ? (address) => changeToVideo(address, asked.key, asked.item!) : undefined} onPick={(id) => changeImage(id, asked.key, asked.item, asked.poster ? 'videoPoster' : 'image')} />}
    </>
  )
}

