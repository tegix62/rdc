/*
  PAGES: the page drawn as its rows on the grid, and clicked on. White all round, the page centred, the grid
  behind everything (z-index 0), real pictures in the boxes, words in Gothic A1 on an opaque fill so grid lines never
  run through them. Sizes come from src/lib/builder/rows.ts, the site's own arithmetic at this width.

  Layers on the page: 0 the grid; 1 the empty page (hover shows Place here, a click asks what to place) and the panel
  bands; 2 the pieces; 6 the pick outline; 20 the Add to the row strips; 55 a drop outline; 60 a piece being dragged;
  70 the chooser and the bar. How a drag feels is in feel.ts. Nothing here writes: every change goes out through `api`.
*/
import {FAINT} from '../buttonStyle'
import {Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {CSSProperties, MouseEvent as ReactMouseEvent, ReactNode} from 'react'
import {roomAt} from '../../../src/lib/measure'
import {RowWordsTyping} from './RowWords'
import type {RowTyping} from './RowWords'
import {captionWords, CAPTION_GAP, headHeight, headType, HEAD_GAP, pageRows, plainText, PARA_GAP, PARA_GAP_PHONE, ROW_GAP, ROW_TEXT_TOP, TEXT_MAX, TOP} from '../../../src/lib/builder/rows'
import {pageRowsPhone, PHONE_GAP, PHONE_MARGIN, PHONE_TOP} from '../../../src/lib/builder/phoneRows'
import {placeRows} from '../../../src/lib/builder/place'
import {SQUARE, lineAt, lineShifts, squareAt} from '../../../src/lib/layout/tops'
import {canJoin, letGo, moveLoose} from '../../../src/lib/builder/loose'
import {rowsToLayout} from '../../../src/lib/builder/toLayout'
import {LATTICE_OF, gridOf} from './gridLines'
import {LATTICES} from '../../../src/lib/layout/lattices'
import type {Layout} from '../../../src/lib/layout/types'
import {boxOf} from '../../../src/lib/builder/shuffle'
import {FEEL_CSS, give, lean, onLine, ruled, step} from './feel'
import {TypeWords} from './TypeWords'
import {DrawnWords} from './DrawnWords'
import {canType} from '../../../src/lib/builder/words'
import type {Hold, Spot} from './feel'
import type {RowBox, RowItem} from '../../../src/lib/builder/rows'
import {Chooser} from './Chooser'
import {CanvasFrame, useCanvas} from './canvas'
import {carry} from './carry'
import {type Press, TAP_PX, touchScreen} from './hold'
import {PlaceHere, Plus, PlusButton} from './Plus'
import {cdnSrc, Pictures} from './Pictures'
import type {PictureList} from './Pictures'
import {GatherFace, LIST_FIELD, MosaicFace, usePieces} from './BlockTiles'
import {newKey} from '../../../src/lib/blocks'
import {useDeleteKey} from './useDeleteKey'
import {BESIDE_W, OnPiece, PanelChoice} from './PhoneChrome'
import {Group, IconButton} from '../button'
import type {Beside} from './PhoneChrome'
import {caretToTap, tappedAt} from './caret'
import {addOrDrop, oneOrNone, tapDoes, tappedTwice} from './taps'
import {HEADING, newPicture, setBody} from '../../../src/lib/builder/edit'
import {isLine} from '../../../src/lib/blocks'
import {WorkFace} from './WorkFace'
import {BlockFace, hasFields} from './BlockFace'
import {PickButtons, PieceFields, rowButtons, underPiece} from './PickedPiece'
import {FormFace} from './FormFace'
import {HomeFace} from './HomeFace'
import {isOwnBlock, POST_LIST} from '../../../src/lib/homeBlocks'
import {PostsFace} from './PostsFace'
import {Clip, useClips} from './Clip'
import {SiteFrame} from './site/SiteFrame'
import type {Box, Measured, Sizes, Wrap} from './site/frame'
import {serializeLayout} from '../../../src/lib/layout/spec'
import {measureBaseline} from '../../../src/lib/layout/postBaseline'
import {baselinePhase, BASELINE_STEP, columnLines, squaresPath} from './gridLines'
export type {GridId} from './gridLines'

import type {GridId} from './gridLines'
import {COLOR, INK, NAVY, GUIDE} from '../look'
import {readableOn} from '../../../src/lib/color'
export type Pick = {rowKey: string; itemKey: string}
const GRID_BLUE = FAINT
const BASE_BLUE = GUIDE
const PAD = 12 // round words being typed in: where they are taken hold of to move, nothing drawn
const SIDE = 48 // never wider than the area less 48px each side
const MAX_PAGE = 1512
const STRIP = 24
const HANDLE = 12
const END_BAR = 64 // the Add at the end bar on a phone
const FINGER = 44

/** The page's width on this screen, and the window it stands for (which decides the site's height ceilings). */
export function pageSize(areaWidth: number) {
  const width = Math.max(480, Math.min(MAX_PAGE, Math.floor(areaWidth - 2 * SIDE)))
  return {width, viewport: {width, height: Math.round((width * 900) / 1512)}}
}

const BLOCK_NAMES: Record<string, string> = {
  gridSection: 'Mosaic', gatherSection: 'Gather', workSection: 'Work', buttonSection: 'Button', embed: 'Embed', postListSection: 'Posts', contactFormSection: 'Contact form', layoutSection: 'Layout',
}
export const blockName = (type: string) => BLOCK_NAMES[type] ?? type
/* Edit opens a block's form in Structure; a Button and an Embed have their fields here, the contact form has none. */
/* as tall as it is drawn, not worked out before */
const isMeasured = (type: string) => isOwnBlock(type) || type === 'contactFormSection' || type === 'gatherSection'
const hasEdit = (type: string) => !hasFields(type) && !isOwnBlock(type) && type !== 'contactFormSection'

/* a text section's heading: typed in place like a paragraph, at the size the site draws it */
const headStyle = (sec: any): CSSProperties => {
  const {px, lh} = headType(sec)
  return {font: `700 ${px}px/${lh}px "Inter Tight", sans-serif`, minHeight: lh, marginBottom: HEAD_GAP, textWrap: 'balance'}
}

export interface CanvasApi {
  /** Places it, and gives back the new section. */
  onPlace: (at: number, kind: string) => any
  onAddToRow: (rowKey: string, end: 'start' | 'end', kind: 'image' | 'text') => any
  onSetRow: (rowKey: string, field: 'edgeToEdge' | 'panel' | 'wide' | 'rowLayout' | 'cellShape', value: boolean | string) => void
  onRemove: (rowKey: string, itemKey: string | null) => void
  /** Delete or Backspace: every picked piece goes, in one change. */
  onRemovePicks: (picks: Pick[]) => void
  /** A text section's heading, after typing in it. */
  onHeading: (rowKey: string, text: string) => void
  /** The page being edited. */
  self?: string
  /** All the words of a text, after typing in them. */
  onWords: (rowKey: string, itemKey: string | null, body: any[]) => void
  /** A picture picked for an item. */
  onImage: (rowKey: string, itemKey: string, assetId: string) => void
  /** A file dropped on an empty or full picture. */
  onFile: (rowKey: string, itemKey: string, file: File) => void
  /** A box in a row becomes the video at this address. */
  onVideo?: (rowKey: string, itemKey: string, address: string) => void
  /** A picture for a video's poster. */
  onPoster?: (rowKey: string, itemKey: string, assetId: string) => void
  /** One field of one item of a row (a video's settings). */
  onSetItem?: (rowKey: string, itemKey: string, field: string, value: unknown) => void
  /** A Mosaic's pictures or a Gather's pieces, changed from how they are now. */
  onList?: (rowKey: string, edit: (list: any[]) => any[]) => void
  onMoveRow: (rowKey: string, to: number) => void
  onMoveItem: (fromRow: string, itemKey: string, toRow: string, index: number) => void
  onMoveItemToNewRow: (fromRow: string, itemKey: string, at: number) => void
  onEditBlock: (rowKey: string) => void
  /** A Button or an Embed as its fields now make it (an Embed given a YouTube link comes back as a Video). */
  onSetBlock?: (rowKey: string, next: any) => void
  /** One field of one of Home's own pieces: its words or its picture. */
  onSetHome?: (rowKey: string, field: string, value: unknown) => void
  /** Opens the form in Structure at a paragraph of words (no paragraph: at the box). `itemKey` is the text item in a row, null for a text section. */
  onEditWords: (rowKey: string, itemKey: string | null, paraKey: string | null) => void
  onZoomIn: (y: number, scroller: HTMLElement | null) => void
  /** A piece dropped somewhere: the page's layout with it there, and its sections (a picture out of a row has become one). */
  onMoveLoose?: (next: Layout, sections: any[], key: string) => void
  /** A piece dropped on a row with room: it joins it. */
  onJoin?: (key: string, toRow: string, index: number, lift: Lift) => void
}

export interface CanvasProps {
  sections: any[]
  grid: GridId
  gridOn: boolean
  projectId: string
  dataset: string
  zoomOut?: boolean
  api?: CanvasApi
  /** The block whose heading is the page's main one, which the site draws large (fixedPage.ts). */
  mainHeading?: string
  /** A case study, whose sections stand in the site's band: a row's heading sits closer to it there. */
  band?: boolean
  /** The page's saved layout, when Shuffle has made one: every section sits in its box. */
  layout?: Layout | null
  /** Loose pieces go anywhere, not only on the columns. */
  free?: boolean
  picks?: Pick[]
  onPicks?: (picks: Pick[]) => void
  /** A case study's colour: the page is drawn on it, as the site does. */
  color?: string
  /**
   * On a phone: 'phone' draws the page as a phone visitor sees it (the site's phone rules, src/lib/builder/phoneRows.ts);
   * 'wide' draws the computer page at the phone's width (or at full size, scrolled sideways, with `zoomedIn`).
   * Touch picks (a tap adds or drops), only a picked piece takes the finger, the pluses are always drawn, and a
   * pick's actions go into `slot` (the tools row) instead of floating over the page.
   */
  phone?: 'phone' | 'wide'
  zoomedIn?: boolean
  slot?: HTMLElement | null
  /** The computer's page and the phone's stand side by side; the computer's is then drawn as in the whole window, smaller. */
  beside?: Beside
  /** How the site wraps this page's blocks: given, the site draws the page (site/SiteFrame) and this only picks, types and drags on it. Home is still drawn here. */
  wrap?: Wrap
  /** What stands above the page's pieces and is no piece (a case study's top), given how the page is drawn. */
  top?: (t: PageTop) => ReactNode
}
export interface PageTop {width: number; scale: number; phoneView: boolean; onPhone: boolean; beside: boolean; quiet: boolean; slot?: HTMLElement | null; /** a piece below is picked */ away: boolean; src: (ref: unknown, w: number) => string | null; onTyping: (on: boolean) => void}

type Target = {at: number; x: number; y: number; w: number; h: number}
/* a piece picked up: the page with it in a box of its own (loose.ts, letGo) */
export type Lift = {sections: any[]; layout: Layout; key: string}
type Drag = {/** made once it moves */ lift?: Lift; /** the whole row, by the bar beside it */ whole?: boolean; kind: 'row' | 'item' | 'loose'; rowKey: string; itemKey: string; sx: number; sy: number; dx: number; dy: number; moved: boolean; drop: Drop | null; hold?: Hold<Laid>; start?: Spot; base?: Layout; scroll?: number; hand?: boolean; /** picked up by a finger held on it */ held?: boolean; /** the pointer that has it */ id?: number; /** holds the pointer to the piece */ catch?: () => void}
/* a loose piece at a spot, and the layout that puts it there */
type Laid = Spot & {lay: Layout}
type Drop = {kind: 'row'; rowKey: string; index: number} | {kind: 'new'; at: number}

function itemOf(sec: any, key: string): any {
  return sec?._type === 'mediaRowSection' ? (sec.items ?? []).find((i: any) => i._key === key) : sec
}

/* The computer page as a phone shows it with Computer on: a 1200 wide window, drawn at the phone's width. */
const WIDE_W = 1200
const PHONE_H = 844

export function PageCanvas({sections: saved, grid, gridOn, projectId, dataset, zoomOut, api, layout = null, free, picks: picksIn, onPicks, phone, zoomedIn, slot, beside, top, color, mainHeading, band, wrap}: CanvasProps) {
  const site = !!wrap
  /* where the site's drawing put everything; none until it is first drawn */
  const [sizes, setSizes] = useState<Sizes | null>(null)
  const siteDoc = useRef<Document | null>(null)
  const drawn = (key: string) => (site ? sizes?.blocks.get(key) : undefined)
  /* a row's heading or a picture's caption being typed carries what it says so far: the row makes room as it grows */
  const {scroller, area, asked, setAsked, fresh, setFresh, typingField, setTypingField, rowTyping, setRowTyping, lastTap, hold, carried} = useCanvas<Pick & {poster?: boolean; video?: boolean}, RowTyping & {now?: string}>()
  const pageEl = useRef<HTMLDivElement>(null)
  const [listOf, setListOf] = useState<string | null>(null) // the Mosaic or Gather whose pictures are shown
  const closePictures = useCallback(() => { setAsked(null); setListOf(null) }, [])
  const [ownPicks, setOwnPicks] = useState<Pick[]>([])
  const picks = picksIn ?? ownPicks
  const setPicks = onPicks ?? setOwnPicks
  const picked: Pick | null = picks.length === 1 ? picks[0] : null
  const setPicked = (p: Pick | null) => setPicks(p ? [p] : [])
  const [editing, setEditing] = useState<{rowKey: string; itemKey: string; para: string} | null>(null)
  /* what is being typed, not saved yet: the box grows with it and the page below moves down */
  const [typedBody, setTypedBody] = useState<{rowKey: string; itemKey: string | null; body: any[]} | null>(null)
  const [hover, setHover] = useState<Target | null>(null)
  const [asking, setAsking] = useState<Target | null>(null)
  const [rowAsk, setRowAsk] = useState<{rowKey: string; end: 'start' | 'end'; x: number; y: number} | null>(null) // the plus beside a row: a picture or words
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const [dropped, setDropped] = useState<{from: Layout | null; to: Layout; was: any[]; sections: any[]} | null>(null) // a drop not yet back from the document: shown at once, so nothing jumps
  useEffect(() => setDropped(null), [layout, saved]) // it is back (or something else is, by Undo)
  useEffect(() => { if (!dropped) return; const t = setTimeout(() => setDropped(null), 3000); return () => clearTimeout(t) }, [dropped])
  const inHand = drag?.lift?.sections ?? (dropped && dropped.from === layout && dropped.was === saved ? dropped.sections : saved)
  const sections = useMemo(() => (typedBody ? setBody(inHand, typedBody.rowKey, typedBody.itemKey, typedBody.body) : inHand), [inHand, typedBody])
  /* Home's own pieces: how tall each is drawn, and the line of one being typed */
  const [tall, setTall] = useState<Record<string, number>>({})
  const [line, setLine] = useState<{rowKey: string; name: string} | null>(null)
  const pieces = usePieces(sections)
  const measured = useMemo(() => (sections.some((s: any) => isMeasured(s._type)) ? sections.map((s: any) => (isMeasured(s._type) ? {...s, tall: tall[s._key]} : s)) : sections), [sections, tall])
  /* words being typed take the room they need; a new heading or caption takes a line at once */
  const sized = useMemo(() => !rowTyping ? measured : measured.map((s: any) => (s._key !== rowTyping.row ? s : rowTyping.item === null ? {...s, heading: rowTyping.now || s.heading || 'x'}
    : {...s, items: s.items.map((i: any) => (i._key === rowTyping.item ? {...i, caption: rowTyping.now || (captionWords(i.caption) ? i.caption : 'x')} : i))})), [measured, rowTyping])
  const stripLeft = useRef<Record<string, number>>({}) // how far each strip is scrolled sideways
  const emptyTapped = useRef<Pick | null>(null)
  const typed = useRef(false) // the press on empty page began while words were being typed

  /* words take the colour the site gives them; lines, plus signs and outlines white or navy, whichever shows. The site
     draws no colour it cannot read as one (the value goes into its styles as typed, so only with its #) */
  const shade = color?.startsWith('#') ? readableOn(color) : null
  const tint = shade ? {page: color!, words: shade, mark: shade === COLOR.white ? COLOR.white : NAVY} : null
  /* what stands in a panel keeps the panel's colours */
  const onTint = (r: {panel: string}) => (r.panel === 'none' ? tint : null)
  const markOf = (r: {panel: string}) => onTint(r)?.mark ?? NAVY
  const onPhone = !!phone
  const phoneView = phone === 'phone'
  const {width, viewport} = phoneView ? {width: area.w, viewport: {width: area.w, height: PHONE_H}} : phone === 'wide' ? {width: WIDE_W, viewport: {width: WIDE_W, height: 750}} : pageSize(area.w + (beside ? BESIDE_W : 0))
  /* a page of another width (Phone, Computer, the window) is there at once: only what is moved slides */
  const [settledAt, setSettledAt] = useState('')
  const sizeKey = `${phone}:${width}`
  useEffect(() => { let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => setSettledAt(sizeKey)) }); return () => cancelAnimationFrame(f) }, [sizeKey])
  const room = phoneView ? width - 2 * PHONE_MARGIN : roomAt(width)
  /* where inside a text line the first baseline falls, measured on a probe set like the site's body text */
  const [baseOff, setBaseOff] = useState(17)
  useLayoutEffect(() => {
    const host = pageEl.current
    if (!host) return
    const read = () => {
      const p = document.createElement('p')
      p.style.cssText = `font:400 16px/${BASELINE_STEP}px "Gothic A1", sans-serif;width:200px`
      setBaseOff(measureBaseline(host, p))
    }
    read()
    ;(document as any).fonts?.ready?.then(read)
  }, [])
  /* from a text section's top to its first line of body text; null for everything else, whose top edge is what lands on a line */
  /* marked for measuring only, never on what is written */
  const marked = (list: any[]) => (mainHeading || band ? list.map((s: any) => (s._key === mainHeading ? {...s, pageHeading: true} : band && s._type === 'mediaRowSection' ? {...s, inBand: true} : s)) : list)
  const headOf = (r: RowBox, all: any[] = sections) => (r.kind === 'text' ? headHeight(marked(all).find((s: any) => s._key === r.key), r.items[0].w) : 0)
  const wordsFirst = (r: RowBox, all: any[] = sections) => {
    if (r.kind !== 'text') return null
    const m = drawn(r.key)
    return m?.base !== undefined ? m.base - m.box.y : headOf(r, all) + Math.round(baseOff)
  }
  const standing = (r: RowBox, all: any[] = sections) => ({y: r.y, first: wordsFirst(r, all), under: isLine(r.type) && r.type !== 'contactFormSection' && r.type !== POST_LIST})
  const clips = useClips()
  const raw = useRef<{for: unknown[]; by: Map<string, RowBox[]>}>({for: [], by: new Map()}) // the rows before they are placed, by the widths they were made for: a drag asks many times
  const rowsOn = (layout: Layout | null, sized: any[]) => {
    /* a page with no layout: rows one below the next, each on its columns of Six, as the site draws them (SectionsOrLayout) */
    const lay = layout ?? rowsToLayout(sized, 'six')
    const only = layout ? undefined : () => true
    const unitPx = roomAt(width) / (LATTICES[lay.latticeId]?.widthUnits ?? 58)
    const boxW = (key: string) => { const id = lay.pins?.[key]; const b = id === undefined ? undefined : lay.boxes.find((x) => x.id === id); return b ? Math.floor(b.w * unitPx) : undefined }
    const from = [sized, width, viewport.height, clips, mainHeading]
    if (from.some((v, i) => v !== raw.current.for[i])) raw.current = {for: from, by: new Map()}
    const widths = JSON.stringify([lay.pins, lay.boxes.map((b) => b.w)])
    let made = raw.current.by.get(widths) ?? pageRows(marked(sized), width, viewport, boxW)
    raw.current.by.set(widths, made)
    /* as tall as the site drew it */
    if (site) made = made.map((r) => (drawn(r.key) ? {...r, h: Math.round(drawn(r.key)!.box.h)} : r))
    const placed = placeRows(made, lay, width, only)
    /* every piece starts on a line, as the site nudges it (tops.ts); `nudge` is how far, for a drop to be read back */
    const by = lineShifts(placed.map((r) => standing(r, sized)), layout?.latticeId === 'mobile')
    return placed.map((r, i) => { const n = Math.round(by[i]); return {...r, y: r.y + n, nudge: n, box: r.box && {...r.box, y: r.box.y + n}} })
  }
  const shown = drag?.hold?.now.lay ?? (dropped && dropped.from === layout ? dropped.to : layout)
  /* a row where the site's drawing has it: its box, its heading and each item's */
  const where = (r: RowBox): RowBox => {
    const m = drawn(r.key)
    if (!m) return r
    const y = Math.round(m.box.y), pad = r.panel === 'none' ? 0 : 32
    const tops = [...m.items.values()].map((i) => i.y)
    const head = m.head && tops.length ? Math.max(0, Math.round(Math.min(...tops) - m.box.y) - pad) : undefined
    const items = r.items.map((it) => {
      const i = m.items.get(it.key)
      if (i) return {...it, x: Math.round(i.x), y: Math.round(i.y - m.box.y) - (head ?? 0) - pad, w: Math.round(i.w), h: Math.round(i.h), cap: Math.round(i.cap) || undefined}
      return r.kind === 'pictures' ? it : {...it, x: Math.round(m.box.x), y: 0, w: Math.round(m.box.w), h: Math.round(m.box.h)}
    })
    return {...r, y, h: Math.round(m.box.h), head, items, strip: m.strip, nudge: m.nudge} as RowBox
  }
  const rows = useMemo(() => (phoneView ? pageRowsPhone(marked(sized), width, PHONE_H) : rowsOn(shown, sized)).map(where), [sized, width, viewport.height, shown, phoneView, baseOff, clips, mainHeading, sizes])
  const lastEnd = rows.reduce((m, r) => Math.max(m, r.y + r.h), 0)
  const pageH = onPhone ? Math.max(lastEnd, sizes?.height ?? 0) + 96 + END_BAR : Math.max(viewport.height, lastEnd, sizes?.height ?? 0) + 320
  const scale = onPhone ? (phoneView || zoomedIn ? 1 : Math.min(1, area.w / WIDE_W)) : Math.min(1, beside ? (area.w - 48) / width : 1, zoomOut ? (area.h - 48) / pageH : 1)
  const quiet = beside === 'other'
  const live = !!api && (onPhone || !zoomOut)
  const cols = useMemo(() => columnLines(grid, width, phoneView ? room : undefined), [grid, width, room, phoneView])
  const hasForm = sections.some((s: any) => s?._type === 'contactFormSection')
  /* the lines: through the first line of the first text, or under the first piece's top edge (both the same, computers); in Phone view through the words alone */
  const firstText = rows.find((r) => r.kind === 'text')
  const firstBase = phoneView ? (firstText ? firstText.y + wordsFirst(firstText)! : TOP + baseOff) : rows.length ? lineAt(rows.map((r) => standing(r))) : TOP + baseOff
  const phase = baselinePhase(firstBase)
  /* Gerstner is squares, on a computer's page; a phone keeps to one column on the lines */
  const squares = grid === 'gerstner' && !phoneView
  const baseBlue = tint?.mark ?? (squares ? '#e6ecfa' : BASE_BLUE) // the squares are what is read; the text lines stay behind them
  const gridBlue = tint?.mark ?? GRID_BLUE
  const squaresId = `squares-${useId().replace(/[^a-z0-9]/gi, '')}`
  const squaresTop = Math.round(rows.length ? squareAt(rows.map((r) => standing(r))) : TOP)
  const secOf = (key: string) => sections.find((s: any) => s._key === key)
  const rowOf = (key: string) => rows.find((r) => r.key === key)

  /* a pick that no longer exists is no pick */
  const pick = picked && rowOf(picked.rowKey)?.items.some((i) => i.key === picked.itemKey) ? picked : null
  const pickedRow = pick ? rowOf(pick.rowKey)! : null
  /* Full width: only where it changes something, so not on a phone's one column, nor on a row that spans the grid already */
  const canWide = !!pickedRow && !phoneView && pickedRow.kind === 'pictures' && !pickedRow.edge && pickedRow.panel === 'none' && !(pickedRow as any).loose
    && (!!pickedRow.wide || (pickedRow.items.length > 0 && Math.max(...pickedRow.items.map((i) => i.x + i.w)) - Math.min(...pickedRow.items.map((i) => i.x)) < room - 8))
  const pickedItem = pick && pickedRow ? pickedRow.items.find((i) => i.key === pick.itemKey)! : null
  /** the bar that moves a picked row of several together */
  const barOf = (r: (typeof rows)[number]) => !onPhone && !!pickedItem && pickedRow?.key === r.key && r.items.length > 1 && !(r as any).loose
  /* from a row's top to its pictures: its heading, and a panel's padding */
  const panelPad = (r: RowBox) => (r.panel === 'none' ? 0 : 32)
  const padOf = (r: RowBox) => (r.head ?? 0) + panelPad(r)
  const present = picks.filter((p) => rowOf(p.rowKey)?.items.some((i) => i.key === p.itemKey))
  useDeleteKey(live && !quiet && !editing && !rowTyping && !line && !drag && !asked && !listOf && present.length ? () => { api!.onRemovePicks(present); setPicks([]) } : null)
  const left = Math.round((width - room) / 2)

  const toPage = (e: {clientX: number; clientY: number}) => {
    const b = pageEl.current!.getBoundingClientRect()
    return {x: (e.clientX - b.left) / scale, y: (e.clientY - b.top) / scale}
  }
  /* What empty space at this height would make: a gap between rows, above the first, or below the last. */
  const targetAt = (y: number): Target | null => {
    if (layout) {
      if (rows.some((r) => y >= r.y && y < r.y + r.h)) return null
      /* between two, clear of every piece across the page */
      const above = Math.max(0, ...rows.filter((r) => r.y <= y).map((r) => r.y + r.h)), under = rows.filter((r) => r.y > y).sort((a, b) => a.y - b.y)[0]
      if (under) return {at: rows.indexOf(under), x: left, y: above, w: room, h: under.y - above}
      return y >= lastEnd && y < lastEnd + ROW_GAP + 400 ? {at: rows.length, x: left, y: rows.length ? lastEnd + ROW_GAP : TOP, w: room, h: 160} : null
    }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      if (y >= r.y && y < r.y + r.h) return null
      const prev = i === 0 ? 0 : rows[i - 1].y + rows[i - 1].h
      if (y >= prev && y < r.y) return {at: i, x: left, y: prev, w: room, h: r.y - prev}
    }
    if (y < lastEnd + ROW_GAP + 400) return {at: rows.length, x: left, y: rows.length ? lastEnd + ROW_GAP : TOP, w: room, h: 160}
    return null
  }

  const clearAll = () => { setPicked(null); setEditing(null); setAsking(null) }
  const bgMove = (e: React.PointerEvent) => {
    if (!live || drag || onPhone) return
    const t = targetAt(toPage(e).y)
    setHover((h) => (JSON.stringify(h) === JSON.stringify(t) ? h : t))
  }
  const bgClick = (e: React.MouseEvent) => {
    if (!live) return
    /* a click that ends typing does nothing else */
    if (typed.current) { typed.current = false; clearAll(); return }
    /* a phone has pluses for adding; an empty tap only drops what is picked */
    if (onPhone) { clearAll(); return }
    const t = targetAt(toPage(e).y)
    setPicked(null); setEditing(null); setHover(null)
    setAsking(t)
  }

  /* ---- pieces: pick, type in place, drag ---- */
  const pickItem = (r: RowBox, it: RowItem, more = false) => {
    setAsking(null)
    if (!more) { setPicked({rowKey: r.key, itemKey: it.key}); return }
    setPicks(addOrDrop(picks, {rowKey: r.key, itemKey: it.key}, (p) => p.rowKey === r.key && p.itemKey === it.key))
  }
  const dropFor = (d: Drag, p: {x: number; y: number}): Drop | null => {
    if (d.kind === 'loose') {
      /* only over the row's own pictures: a loose piece now sits beside rows, so level with a row is not on it */
      const onRow = (r: RowBox) => r.items.length > 0 && p.x >= Math.min(...r.items.map((i) => i.x)) && p.x < Math.max(...r.items.map((i) => i.x + i.w))
      const over = rowsOn(d.base!, d.lift!.sections).find((r) => r.key !== d.rowKey && !(r as any).loose && p.y >= r.y && p.y < r.y + r.h && r.kind === 'pictures' && !r.edge && onRow(r) && canJoin(d.lift!.sections, d.rowKey, r.key))
      if (!over) return null
      const index = over.items.findIndex((i) => p.x < i.x + i.w / 2)
      return {kind: 'row', rowKey: over.key, index: index < 0 ? over.items.length : index}
    }
    if (d.kind === 'row') {
      const others = rows.filter((r) => r.key !== d.rowKey)
      let at = others.findIndex((r) => p.y < r.y + r.h / 2)
      if (at < 0) at = others.length
      return {kind: 'new', at}
    }
    const over = rows.find((r) => p.y >= r.y && p.y < r.y + r.h && r.kind === 'pictures')
    if (over) {
      const others = over.items.filter((i) => !(over.key === d.rowKey && i.key === d.itemKey))
      const sl = over.strip ? stripLeft.current[over.key] ?? 0 : 0
      let index = others.findIndex((i) => p.x + sl < i.x + i.w / 2)
      if (index < 0) index = others.length
      return {kind: 'row', rowKey: over.key, index}
    }
    const src = rows.find((r) => r.key === d.rowKey)
    const vanishes = src && src.items.length === 1
    const rest = rows.filter((r) => !(vanishes && r.key === d.rowKey))
    let at = rest.findIndex((r) => p.y < r.y + r.h / 2)
    if (at < 0) at = rest.length
    return {kind: 'new', at}
  }
  /* where a layout shows a loose piece, and whom it pushed down to be there */
  const spotOf = (base: Layout, lay: Layout, key: string, all: any[]): Laid | null => {
    const r = rowsOn(lay, all).find((x) => x.key === key)
    const it = r?.items[0]
    return it ? {x: Math.min(...r!.items.map((i) => i.x)), y: r!.y, w: it.w, pushed: lay.boxes.filter((b, i) => b.id !== boxOf(lay, key)?.id && b.y > base.boxes[i].y).map((b) => b.id!), lay} : null
  }
  /* the piece out of its row, the page round it where it is */
  const lift = (rowKey: string, itemKey: string, whole?: boolean): Lift | null => {
    const u = room / 58, row = rowOf(rowKey), it = row?.items.find((i) => i.key === itemKey)
    if (!row) return null
    const topOf = (r: RowBox) => r.y - ((r as any).nudge ?? 0)
    const first = Math.min(...rows.map(topOf))
    const seen = new Map(rows.map((r) => [r.key, {x: 0, y: (topOf(r) - first) / u, w: 0, h: r.h / u}]))
    const others = row.items.filter((i) => i !== it)
    const x0 = Math.min(...others.map((i) => i.x)), x1 = Math.max(...others.map((i) => i.x + i.w))
    /* one taken from between two: what is left closes up to the left */
    const between = !!it && others.some((i) => i.x < it.x) && others.some((i) => i.x > it.x)
    const out = whole || !it || !others.length ? null : {key: itemKey, seen: {x: (it.x - left) / u, y: 0, w: it.w / u, h: 0}, left: row.panel !== 'none' || row.edge ? null : {x: (x0 - left) / u, w: (x1 - x0 - (between ? it.w : 0)) / u}}
    return letGo(sections, shown, rowKey, out, shown && gridOf(shown.latticeId) === grid ? shown.latticeId : LATTICE_OF[grid], seen, (sec, w) => (pageRows(marked([sec]), width, viewport, () => Math.floor(w * u))[0]?.h ?? 0) / u)
  }
  const startDrag = (e: React.PointerEvent | Press, kind: 'row' | 'item' | 'loose', rowKey: string, itemKey: string, held = false, whole = false) => {
    if (!live) return
    /* the edge of a box being typed in goes as soon as the typing stops: the press is held from the start */
    if ((e.target as HTMLElement).closest('[data-pad]')) (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    const d: Drag = {kind, rowKey, itemKey, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, moved: false, drop: null, scroll: scroller.current?.scrollTop ?? 0, hand: true, held, whole, id: e.pointerId}
    const el = e.currentTarget as HTMLElement, id = e.pointerId
    d.catch = () => { try { el.setPointerCapture?.(id) } catch { /* let go already */ } }
    dragRef.current = d
    carried.current?.()
    carried.current = carry(scroller.current!, e.pointerId, {move: (e) => latest.current.hear(e), up: (e) => latest.current.put(e), cancel: () => latest.current.drop()})
  }
  const moveDrag = (e: {clientX: number; clientY: number}) => {
    const d = dragRef.current
    if (!d) return
    const dx = (e.clientX - d.sx) / scale
    const dy = (e.clientY - d.sy + (scroller.current?.scrollTop ?? 0) - (d.scroll ?? 0)) / scale // the page may have scrolled under it
    if (!d.moved && Math.hypot(dx * scale, dy * scale) < (onPhone ? TAP_PX : 4)) return
    /* only once it moves: until then the press belongs to what is under it, and a click on a paragraph types there */
    if (!d.moved) d.catch?.()
    if (!d.moved && d.kind === 'loose') {
      const l = lift(d.rowKey, d.itemKey, d.whole), at = l && spotOf(l.layout, l.layout, l.key, l.sections)
      if (!l || !at) return
      Object.assign(d, {lift: l, rowKey: l.key, start: at, base: l.layout, hold: {now: at, held: null}})
    }
    const next: Drag = {...d, dx, dy, moved: true, drop: dropFor(d, toPage(e))}
    if (d.hold && d.start) {
      const base = d.base!
      const unit = room / (LATTICES[base.latticeId]?.widthUnits ?? 58)
      const aim = (x: number, y: number): Laid => spotOf(base, moveLoose(base, d.rowKey, {x: (x - left) / unit, y}, {free, top: (l) => rowsOn(l, d.lift!.sections).find((r) => r.key === d.rowKey)!.y}), d.rowKey, d.lift!.sections)!
      /* over a row it can join, nobody moves: it goes in there; off it again, it is where the hand is */
      next.hold = next.drop ? {now: d.drop ? d.hold.now : spotOf(base, base, d.rowKey, d.lift!.sections)!, held: null} : d.drop ? {now: aim(d.start.x + dx, d.start.y + dy), held: null} : step(d.hold, d.start, {dx, dy}, aim, scale, {dx: d.dx, dy: d.dy})
    }
    dragRef.current = next
    setDrag(next)
    setHover(null); setAsking(null); setEditing(null)
  }
  const endDrag = (e: React.PointerEvent, r: RowBox, it: RowItem) => {
    const d = dragRef.current
    if (d?.id !== undefined && d.id !== e.pointerId) return // another finger
    dragRef.current = null
    setDrag(null)
    try { (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId) } catch { /* not held any more */ }
    if (!d) return
    if (!d.moved && d.held) return // held and let go: it is picked, and stays so
    if (!d.moved) {
      /* an empty picture shows the pictures at once (and is picked, so it can still be removed) */
      const empty = r.kind === 'pictures' && it.kind === 'image' && !itemOf(secOf(r.key), it.key)?.image?.asset && !e.shiftKey
      /* opened by the click that follows, not here: under a finger that click would land on the pictures */
      emptyTapped.current = empty && !(onPhone && picks.length) ? {rowKey: r.key, itemKey: it.key} : null
      /* a line of Home's own words is typed in as any words are */
      const spot = isOwnBlock(r.type) && !e.shiftKey && tapDoes(phone ?? 'computer', {words: true, twice: tappedTwice(lastTap.current, `${r.key}:${it.key}`)}) === 'type' ? (e.target as HTMLElement).closest<HTMLElement>('[data-line]') : null
      if (spot) { tappedAt(e.clientX, e.clientY); setAsking(null); setPicked({rowKey: r.key, itemKey: it.key}); setLine({rowKey: r.key, name: spot.dataset.line!}); return }
      if (onPhone) { phoneTap(e, r, it); return }
      const same = pick && pick.rowKey === r.key && pick.itemKey === it.key
      const paraEl = (e.target as HTMLElement).closest?.('[data-para]') as HTMLElement | null
      const does = tapDoes('computer', {words: it.kind === 'text' && paraEl?.dataset.plain === 'true', shift: e.shiftKey})
      if (does === 'type') {
        tappedAt(e.clientX, e.clientY)
        if (!same) pickItem(r, it)
        setEditing({rowKey: r.key, itemKey: it.key, para: paraEl!.dataset.para!})
        return
      }
      pickItem(r, it, does === 'add')
      return
    }
    const drop = d.drop
    if (!api || (!drop && d.kind !== 'loose')) return
    setPicked({rowKey: d.rowKey, itemKey: d.itemKey})
    if (d.kind === 'loose') {
      const to = d.hold?.now.lay
      if (drop?.kind === 'row') api.onJoin?.(d.rowKey, drop.rowKey, drop.index, d.lift!)
      else if (to && JSON.stringify(to.boxes) !== JSON.stringify(d.base!.boxes)) { setDropped({from: layout, to, was: saved, sections: d.lift!.sections}); api.onMoveLoose?.(to, d.lift!.sections, d.rowKey) } // let go where it began, it writes nothing
      return
    }
    if (d.kind === 'row') api.onMoveRow(d.rowKey, (drop as any).at)
    else if (drop!.kind === 'row') api.onMoveItem(d.rowKey, d.itemKey, (drop as any).rowKey, (drop as any).index)
    else api.onMoveItemToNewRow(d.rowKey, d.itemKey, (drop as any).at)
  }
  /* a tap on a phone (taps.ts) */
  const phoneTap = (e: React.PointerEvent, r: RowBox, it: RowItem) => {
    const key = `${r.key}:${it.key}`
    const does = tapDoes(phone!, {words: it.kind === 'text', shift: e.shiftKey, twice: tappedTwice(lastTap.current, key)})
    lastTap.current = {key, t: Date.now()}
    /* in Phone view, words that cannot be typed on the page are only picked */
    if (does === 'type' && phoneView) {
      const paras = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-para]')]
      const under = paras.find((p) => { const b = p.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom }) ?? paras.find((p) => p.dataset.plain === 'true')
      if (editing) (document.activeElement as HTMLElement | null)?.blur?.()
      if (under?.dataset.plain === 'true') { tappedAt(e.clientX, e.clientY); typeAt(e as unknown as React.MouseEvent, r, it) } else setPicked({rowKey: r.key, itemKey: it.key})
      return
    }
    if (does === 'type') { lastTap.current = null; typeAt(e as unknown as React.MouseEvent, r, it); return }
    const next = oneOrNone(picks, {rowKey: r.key, itemKey: it.key}, (p) => p.rowKey === r.key && p.itemKey === it.key)
    if (next.length) setAsking(null)
    setPicks(next)
  }
  /* Double click on a box of words: typing, in the paragraph under the pointer (or the first that can be typed). Words that
     cannot be typed on the page open Structure at that paragraph, as on a post. */
  const typeAt = (e: React.MouseEvent, r: RowBox, it: RowItem) => {
    if (!live || it.kind !== 'text' || (e.target as HTMLElement).closest('[contenteditable]')) return
    const paras = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-para]')]
    const under = paras.find((p) => { const b = p.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom })
    const para = under ?? paras.find((p) => p.dataset.plain === 'true')
    if (!para || para.dataset.plain !== 'true') { api!.onEditWords(r.key, r.kind === 'text' ? null : it.key, para?.dataset.para ?? null); return }
    setPicked({rowKey: r.key, itemKey: it.key})
    setEditing({rowKey: r.key, itemKey: it.key, para: para.dataset.para!})
  }
  /* A quick hand is off the piece before the piece hears of it, and a piece that moves in the page can lose the hand: the
     whole screen is heard (carry.ts). A press that is not to be
     carried (words being typed, a finger not yet held) is the piece's alone. */
  const drop = () => { if (dragRef.current?.hand) { dragRef.current = null; setDrag(null) } }
  const put = (e: PointerEvent) => {
    const d = dragRef.current
    if (!d?.hand) return
    const row = d.moved ? rowOf(d.rowKey) : null, it = row?.items.find((i) => i.key === d.itemKey) ?? row?.items[0]
    if (row && it) endDrag(e as unknown as React.PointerEvent, row, it)
    else drop()
  }
  const hear = (e: PointerEvent) => {
    if (!dragRef.current?.hand) return false
    moveDrag(e)
    return !!dragRef.current?.moved
  }
  const latest = useRef({hear, put, drop})
  latest.current = {hear, put, drop}
  /* a heading being typed: however the typing ends (a click beside the page, another page), what was typed is kept */
  const headingOn = useRef<{end: () => void} | null>(null)
  useLayoutEffect(() => () => headingOn.current?.end(), [editing])
  /* a Mosaic keeps pictures, a Gather points at pieces; either way the panel sees a key and an id */
  const listFor = (sec: any): PictureList => {
    const mosaic = sec._type === 'gridSection'
    const made = (id: string, key: string, was?: any) => (mosaic ? {...was, _type: 'gridPicture', _key: key, image: newPicture(id, was?.image)} : {_type: 'reference', _key: key, _ref: id})
    const change = (edit: (list: any[]) => any[]) => api!.onList?.(sec._key, edit)
    return {
      of: mosaic ? 'pictures' : 'pieces',
      items: (sec[LIST_FIELD[sec._type]] ?? []).map((i: any) => ({key: i._key, id: mosaic ? i.image?.asset?._ref : i._ref})),
      onAdd: (id) => change((all) => [...all, made(id, newKey())]),
      /* another picture is another picture: the old one's caption goes with it */
      onChange: (key, id) => change((all) => all.map((i) => (i._key === key ? made(id, key, mosaic ? {image: i.image} : undefined) : i))),
      onRemove: (key) => change((all) => all.filter((i) => i._key !== key)),
      onOrder: (keys) => change((all) => keys.map((k) => all.find((i) => i._key === k)).filter(Boolean)),
    }
  }
  const askPicture = (rowKey: string, itemKey: string, poster = false, video = false) => setAsked({rowKey, itemKey, poster, video})

  /* words on the page's own white, shown by the lines they stand on; where the first of those is, from the top of the piece */
  const onLines = (r: RowBox, it: RowItem) => it.kind === 'text' && r.panel === 'none'
  /* under a heading the words' lines start where the heading leaves them; kept within one line, so that the fill covers the heading */
  const firstOf = (r: RowBox) => Math.round(headOf(r) + baseOff) % BASELINE_STEP + (r.kind === 'pictures' && !phoneView ? ROW_TEXT_TOP : 0)
  const boxOfWords = (r: RowBox, it: RowItem) => ruled(firstOf(r), it.h)
  /* round a piece: a picture's edge; words by their column, its top and bottom on lines */
  const frame = (r: RowBox, it: RowItem) => { const f = onLines(r, it) ? boxOfWords(r, it) : {top: 0, height: it.h}; return {left: it.x, top: r.y + padOf(r) + (it.y ?? 0) + f.top, width: it.w, height: f.height} }
  /* with loose pieces two rows can stand side by side: the plus in a margin is for the one nearest it */
  const nearest = (r: RowBox, end: 'start' | 'end') => {
    const edge = (o: RowBox) => (end === 'start' ? Math.min(...o.items.map((i) => i.x)) : -Math.max(...o.items.map((i) => i.x + i.w)))
    return !rows.some((o) => o !== r && o.items.length > 0 && o.y < r.y + r.h && r.y < o.y + o.h && edge(o) < edge(r))
  }
  /* a row's own pictures, and nothing beside them */
  const around = (r: RowBox) => { const x = Math.max(0, Math.min(...r.items.map((i) => i.x)) - 6); return {left: x, width: Math.min(width, Math.max(...r.items.map((i) => i.x + i.w)) + 6) - x} }
  const typingIn = (r: RowBox, it: RowItem) => !!editing && editing.rowKey === r.key && editing.itemKey === it.key
  /* the paragraphs the site drew, each a place to press: which one was pressed says where typing starts */
  const pressParas = (r: RowBox, it: RowItem, body: any[]): ReactNode => {
    const m = drawn(r.key) as Measured | undefined
    if (!m) return null
    const at: Box = r.kind === 'text' ? m.box : m.items.get(it.key) ?? m.box
    const boxes = r.kind === 'text' ? m.paras : m.items.get(it.key)?.paras ?? []
    const plain = String(canType(body))
    /* its words go in it unseen: the site's are what is read, these say which paragraph a press is on */
    const spot = (key: string, b: Box | undefined, text: string, can = plain) => (b ? <p key={key} data-para={key} data-plain={can} style={{position: 'absolute', margin: 0, overflow: 'hidden', color: 'transparent', left: b.x - at.x, top: b.y - at.y, width: b.w, height: b.h}}>{text}</p> : null)
    const sec = secOf(r.key)
    const head = r.kind === 'text' && sec.heading ? m.head : undefined
    return <div data-words-lines style={{position: 'relative', height: '100%'}}>{spot(HEADING, head, String(sec.heading ?? ''), 'true')}{body.map((b: any, i: number) => spot(String(b._key ?? i), boxes[i], plainText([b])))}</div>
  }
  const face = (r: RowBox, it: RowItem, sec: any): ReactNode => {
    const item = itemOf(sec, it.key)
    /* the site's own drawing shows it: only what can be pressed or is missing is put on top */
    if (site && drawn(r.key) && !drawn(r.key)!.nothing && !typingIn(r, it)) {
      if (it.kind === 'text') {
        const words = ((r.kind === 'text' ? sec.body : item?.body) ?? []) as any[]
        if (plainText(words).trim() || (r.kind === 'text' && sec.heading)) return pressParas(r, it, words)
      } else if (r.kind !== 'pictures') return null
      else if (it.kind === 'video' ? item?.videoSrc || item?.url : item?.image?.asset) return null
    }
    if (it.kind === 'text') {
      const body = r.kind === 'text' ? sec.body : item?.body
      const words = Array.isArray(body) ? body : []
      const typesBody = typingIn(r, it) && editing!.para !== HEADING
      const inRow = r.kind === 'pictures'
      /* over the site's drawing, words are typed where its first line is */
      const m = drawn(r.key), own = m && (r.kind === 'text' ? m : m.items.get(it.key))
      const first = own && ((r.kind === 'text' && m!.head) || own.paras[0])
      const inset = first ? {paddingTop: Math.max(0, first.y - (r.kind === 'text' ? m!.box.y : m!.items.get(it.key)!.y)), paddingLeft: Math.max(0, first.x - (r.kind === 'text' ? m!.box.x : m!.items.get(it.key)!.x)), paddingRight: 0} : null
      /* white on white: an empty text shows where it is while it is not being typed */
      const noWords = live && !typingIn(r, it) && !(r.kind === 'text' && sec.heading) && !plainText(words).trim()
      return (
        <div data-no-words={noWords || undefined} style={{width: '100%', ...(noWords ? {outline: `2px dashed ${onTint(r)?.mark ?? FAINT}`, outlineOffset: -2} : {}), ...(typingIn(r, it) ? {minHeight: '100%'} : {height: '100%', overflow: 'hidden'}), background: r.panel === 'dark' ? INK : r.panel === 'light' ? COLOR.gray : tint?.page ?? COLOR.white, color: drawn(r.key)?.ink ?? (r.panel === 'dark' ? COLOR.white : onTint(r)?.words ?? INK), font: '400 16px/24px "Gothic A1", sans-serif', boxSizing: 'border-box', paddingTop: inRow && !phoneView ? ROW_TEXT_TOP : undefined, paddingRight: inRow && !phoneView ? Math.max(0, it.w - TEXT_MAX) : undefined, ...inset}}>
          <div data-words-lines style={{['--head' as any]: drawn(r.key)?.headInk ?? (r.panel === 'dark' ? COLOR.white : r.panel === 'light' ? NAVY : onTint(r)?.words ?? NAVY), ['--head-line' as any]: phoneView ? '19.2px' : undefined}}>
          {r.kind === 'text' && sec.heading && (() => {
            const on = typingIn(r, it) && editing!.para === HEADING, text = String(sec.heading)
            return (
              <p data-para={HEADING} data-plain contentEditable={on || undefined} suppressContentEditableWarning
                onPointerDown={on ? (e) => e.stopPropagation() : undefined}
                ref={on ? (el) => { if (!el) return; if (document.activeElement !== el) { el.focus(); caretToTap(el) }
                  const save = (next: string) => api?.onHeading(r.key, next)
                  headingOn.current = {end: () => { headingOn.current = null; const next = el.textContent ?? ''; if (next !== text) save(next) }} } : undefined}
                onBlur={on ? () => { setEditing(null); headingOn.current?.end() } : undefined}
                onKeyDown={on ? (e) => { if (e.key === 'Escape') (e.currentTarget as HTMLElement).blur() } : undefined}
                style={{margin: 0, ...headStyle(marked([sec])[0]), color: drawn(r.key)?.headInk ?? onTint(r)?.words ?? NAVY, outline: 'none', cursor: on ? 'text' : undefined, whiteSpace: 'pre-wrap'}}>{text}</p>
            )
          })()}
          {!typesBody && <DrawnWords body={words} attrs={{'data-plain': String(canType(body))}}
            look={(_b, i) => ({margin: 0, marginTop: i > 0 ? (phoneView ? PARA_GAP_PHONE : PARA_GAP) : 0, minHeight: 24, outline: 'none', whiteSpace: 'pre-wrap'})} />}
          {typesBody && <TypeWords key={`${r.key}:${it.key}`} body={body} at={editing!.para} gap={phoneView ? PARA_GAP_PHONE : PARA_GAP} onType={(next) => setTypedBody({rowKey: r.key, itemKey: r.kind === 'text' ? null : it.key, body: next})} onStop={() => { setTypedBody(null); setEditing(null) }} onDone={(next) => api!.onWords(r.key, r.kind === 'text' ? null : it.key, next)} />}
          </div>
        </div>
      )
    }
    if (sec?._type === 'buttonSection' || sec?._type === 'embed') return <BlockFace item={sec} />
    if (sec?._type === 'contactFormSection') return <FormFace onTall={(h) => setTall((t) => (h > 0 && t[r.key] !== h ? {...t, [r.key]: h} : t))} />
    if (sec?._type === POST_LIST) return <PostsFace width={it.w} phone={phoneView} src={(ref) => cdnSrc(ref, projectId, dataset, 400)} onTall={(h) => setTall((t) => (h > 0 && t[r.key] !== h ? {...t, [r.key]: h} : t))} />
    if (isOwnBlock(sec?._type)) return <HomeFace item={sec} phone={phoneView} width={it.w} src={(ref, w) => cdnSrc(ref, projectId, dataset, w)} typing={line?.rowKey === r.key ? line!.name : null}
      onTall={(h) => setTall((t) => (h > 0 && t[r.key] !== h ? {...t, [r.key]: h} : t))}
      onWords={(name, text) => { setLine((l) => (l?.rowKey === r.key && l.name === name ? null : l)); if (text !== null) api?.onSetHome?.(r.key, name, text) }} />
    if (sec?._type === 'gridSection') return <MosaicFace item={sec} width={it.w} height={it.h} phone={phoneView} src={(ref, w) => cdnSrc(ref, projectId, dataset, w)} onAdd={api && (() => setListOf(r.key))} />
    if (sec?._type === 'gatherSection') return <GatherFace item={sec} pieces={pieces} width={it.w} viewportH={viewport.height} phone={phoneView} src={(ref, w) => cdnSrc(ref, projectId, dataset, w)} onAdd={api && (() => setListOf(r.key))}
      onTall={(h) => setTall((t) => (t[r.key] !== h ? {...t, [r.key]: h} : t))} />
    if (sec?._type === 'workSection') return <WorkFace item={sec} columns={phoneView ? 2 : 4} src={(ref) => cdnSrc(ref, projectId, dataset, 600)} />
    const ref = it.kind === 'image' ? item?.image?.asset?._ref : item?.videoPoster?.asset?._ref
    const src = r.kind === 'pictures' ? cdnSrc(ref, projectId, dataset) : null
    if (src) return <img src={src} alt="" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: 'cover'}} />
    const label = r.kind === 'block' ? blockName(r.type) : it.kind === 'video' ? 'Video' : 'Image'
    const slot = r.kind === 'pictures' && it.kind === 'image'
    const blank = (
      <div data-empty-slot={slot || undefined} style={{width: '100%', height: '100%', background: BASE_BLUE, color: NAVY, font: '700 14px "Inter Tight", sans-serif', padding: '10px 12px', boxSizing: 'border-box'}}>
        {slot && api ? <button type="button" data-slot-image onPointerDown={(e) => e.stopPropagation()} onClick={() => { setPicked({rowKey: r.key, itemKey: it.key}); askPicture(r.key, it.key) }} style={{height: 40, padding: '0 14px', background: NAVY, color: COLOR.white, border: 0, borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', cursor: 'pointer'}}>Image</button> : label}
      </div>
    )
    return it.kind === 'video' ? <Clip src={item?.videoSrc}>{blank}</Clip> : blank
  }

  const pageStyle: CSSProperties = {overflowWrap: 'break-word', position: 'absolute', left: 0, top: 0, width, height: pageH, overflow: 'hidden', background: tint?.page ?? COLOR.white, transform: `scale(${scale})`, transformOrigin: '0 0', ['--px' as any]: `${1 / scale}px`}
  const moving = !!drag?.moved
  const steady = (r: RowBox, by: {x: number; y: number}) => (r.items[0] && onLines(r, r.items[0]) ? {x: by.x, y: onLine(by.y)} : by)
  /* a loose piece leans off its spot toward the hand; over a row it can join it goes with the hand; what holds it back gives a little */
  const offOf = (r: RowBox): {x: number; y: number} | null => {
    if (!moving || !drag!.hold || !drag!.start) return null
    if (r.key === drag!.rowKey) return drag!.drop ? {x: drag!.dx, y: drag!.dy} : steady(r, lean(drag!.hold.now, drag!.start, drag!, scale))
    const held = drag!.hold.held
    return held && shown && held.ids.includes(boxOf(shown, r.key)?.id ?? '') ? give(held, drag!, scale) : null
  }
  /* an empty page shows where its first piece goes, as a phone does; elsewhere the place shows under the pointer */
  const shownHint = asking ?? hover ?? (rows.length ? null : targetAt(TOP))
  /* the controls stand above the piece (never over its words), below it where there is no room; in the page's drawn size, so they stay their own */
  const anchor = pickedItem && pickedRow ? {r: pickedRow, it: pickedItem} : present.length > 1 ? {r: rowOf(present[present.length - 1].rowKey)!, it: rowOf(present[present.length - 1].rowKey)!.items.find((i) => i.key === present[present.length - 1].itemKey)!} : null
  const pieceTop = anchor ? (anchor.r.y + padOf(anchor.r)) * scale : 0
  const rowTop = anchor?.r.head ? anchor.r.y * scale : pieceTop // above a row's heading, not on it
  const barAbove = rowTop - FINGER - 4 >= 0
  const barTop = anchor ? Math.round(barAbove ? rowTop - FINGER - 4 : pieceTop + (anchor.it.h + (anchor.it.cap ?? 0)) * scale + 4) : 0
  const dropRow = drag?.drop && drag.drop.kind === 'row' ? rowOf(drag.drop.rowKey) : null

  /* the site's drawing goes with the piece that is carried, and stands aside where something is typed over it */
  useLayoutEffect(() => {
    const doc = siteDoc.current
    if (!doc) return
    for (const block of Array.from(doc.querySelectorAll<HTMLElement>('[data-k]'))) {
      const key = block.dataset.k!, r = rowOf(key)
      const off = r ? offOf(r) : null
      const whole = !!drag?.moved && drag.rowKey === key && (drag.kind === 'row' || !!off)
      const by = off && key === drag!.rowKey ? off : whole ? {x: drag!.dx, y: drag!.dy} : off
      shift(block, by, whole)
      const typed = editing?.rowKey === key ? editing : null
      block.style.visibility = typed && r?.kind === 'text' ? 'hidden' : ''
      const heading = block.querySelector<HTMLElement>(':scope > .media-row__heading')
      if (heading) heading.style.visibility = rowTyping?.row === key && rowTyping.item === null ? 'hidden' : ''
      for (const figure of Array.from(block.querySelectorAll<HTMLElement>('[data-i]'))) {
        const item = figure.dataset.i!
        const mine = !!drag?.moved && drag.kind === 'item' && drag.rowKey === key && drag.itemKey === item
        shift(figure, mine ? {x: drag!.dx, y: drag!.dy} : null, mine)
        figure.style.visibility = typed?.itemKey === item && r?.items.find((i) => i.key === item)?.kind === 'text' ? 'hidden' : ''
        const caption = figure.querySelector<HTMLElement>(':scope > figcaption')
        if (caption) caption.style.visibility = rowTyping?.row === key && rowTyping.item === item ? 'hidden' : ''
      }
    }
  })

  /* what the chooser's choice does: places it, and for Text puts the cursor in the new box at once */
  const choose = (k: string) => {
    if (!asking) return
    const at = asking.at
    setAsking(null)
    const made = api!.onPlace(at, k)
    if (hasFields(made?._type)) { setPicked({rowKey: made._key, itemKey: made._key}); setFresh(made._key) }
    if (k === 'video' && made?.items?.[0]) { setPicked({rowKey: made._key, itemKey: made.items[0]._key}); setFresh(made.items[0]._key) }
    if (LIST_FIELD[made?._type]) { setPicked({rowKey: made._key, itemKey: made._key}); setListOf(made._key) }
    if (k === 'image' && made?.items?.[0]) { setPicked({rowKey: made._key, itemKey: made.items[0]._key}); askPicture(made._key, made.items[0]._key) }
    if (k === 'text' && made?.body?.[0]) { setPicked({rowKey: made._key, itemKey: made._key}); setEditing({rowKey: made._key, itemKey: made._key, para: made.body[0]._key}) }
  }
  /* a press on a heading or a caption, or their buttons: the picture is picked and the cursor goes in */
  const typeRow = (e: ReactMouseEvent | null, r: RowBox, item: string | null) => {
    if (e) tappedAt(e.clientX, e.clientY)
    const of = item ?? (pickedRow?.key === r.key ? pickedItem!.key : r.items[0].key)
    setEditing(null)
    setPicked({rowKey: r.key, itemKey: of})
    setRowTyping({row: r.key, item})
  }
  const chooseInRow = (k: string) => {
    if (!rowAsk) return
    const {rowKey, end} = rowAsk
    setRowAsk(null)
    const made = api!.onAddToRow(rowKey, end, k as 'image' | 'text')
    if (!made) return
    setPicked({rowKey, itemKey: made._key})
    if (k === 'text') setEditing({rowKey, itemKey: made._key, para: made.body[0]._key})
    else askPicture(rowKey, made._key)
  }
  /* a strip (three or more in a row on a phone) scrolls sideways on its own; while one of its pieces is dragged it does not clip it */
  const stripped = (r: RowBox, dragging: boolean, kids: ReactNode): ReactNode => !r.strip ? kids : (
    <div data-strip={r.key} onScroll={(e) => { stripLeft.current[r.key] = e.currentTarget.scrollLeft }} onPointerDown={(e) => { if (live && (e.target === e.currentTarget || (e.target as HTMLElement).hasAttribute('data-strip-inner'))) clearAll() }}
      style={{position: 'absolute', left: 0, top: 0, width, height: r.h, overflowX: dragging ? 'visible' : 'auto', overflowY: 'hidden', pointerEvents: 'auto', scrollbarWidth: 'none', overscrollBehaviorX: 'contain'}}>
      <div data-strip-inner style={{position: 'relative', width: r.strip, height: r.h, transform: dragging ? `translateX(${-(stripLeft.current[r.key] ?? 0)}px)` : undefined}}>{kids}</div>
    </div>
  )

  /* ---- a phone: the pluses, always drawn at finger size; a pick's actions in the tools row; typing above the keyboard ---- */
  type Spot = {key: string; kind: 'gap' | 'row' | 'end'; aria: string; cx: number; cy: number; w: number; h: number; bar?: boolean; at?: number; go: () => void}
  const spots: Spot[] = []
  if (live && onPhone && !drag?.moved) {
    const loose = !!layout && !phoneView
    if (!loose) rows.forEach((r, i) => {
      if (i === 0) return
      const prevEnd = rows[i - 1].y + rows[i - 1].h
      const mid = (prevEnd + r.y) / 2
      spots.push({key: `gap${i}`, at: i, kind: 'gap', aria: 'Place here', cx: (width * scale) / 2, cy: mid * scale, w: 56, h: FINGER, go: () => setAsking({at: i, x: left, y: prevEnd, w: room, h: r.y - prevEnd})})
    })
    rows.filter((r) => r.kind === 'pictures' && !r.edge && r.items.length < 4 && r.items.some((i) => i.kind !== 'text')).forEach((r) => {
      const right = phoneView ? width - 22 : (Math.max(...r.items.map((i) => i.x + i.w)) + 28) * scale
      spots.push({key: `row${r.key}`, kind: 'row', aria: 'Add to the row', cx: Math.min(right, width * scale - 22), cy: (r.y + r.h / 2) * scale, w: FINGER, h: 48, go: () => setRowAsk({rowKey: r.key, end: 'end', x: 8, y: Math.round((r.y + r.h / 2) * scale) + 28})})
    })
    spots.push({key: 'end', at: rows.length, kind: 'end', aria: 'Place here', cx: (width * scale) / 2, cy: (lastEnd + PHONE_GAP) * scale + END_BAR / 2, w: width * scale - 24, h: END_BAR, bar: true, go: () => setAsking({at: rows.length, x: left, y: rows.length ? lastEnd + PHONE_GAP : PHONE_TOP, w: room, h: 160})})
  }
  /* picked in the page beside this one: show it here too */
  const shownPick = quiet && present.length === 1 ? present[0].itemKey : null
  useEffect(() => { if (shownPick) pageEl.current?.querySelector(`[data-item="${CSS.escape(shownPick)}"]`)?.scrollIntoView?.({block: 'nearest'}) }, [shownPick])
  const words = present.length === 1 && pickedItem?.kind === 'text'
  const setWidth = (r: RowBox, to: 'normal' | 'wide' | 'edge') => {
    if (to === 'edge') { if (!r.edge) api!.onSetRow(r.key, 'edgeToEdge', true) }
    else api!.onSetRow(r.key, r.edge ? 'edgeToEdge' : 'wide', r.edge ? false : to === 'wide')
  }
  const actions: ReactNode = !(live && !quiet && present.length) || (rowTyping?.item === null && !onPhone) ? null : rowTyping ? <PickButtons words={rowTyping.item === null ? undefined : {linkOnly: true}} keyboard={onPhone && !beside} /> : present.length > 1 ? (present.every((p) => isOwnBlock(secOf(p.rowKey)?._type)) ? null :
    <PickButtons onRemove={() => { api!.onRemovePicks(present); setPicks([]) }} />
  ) : pickedRow && pickedItem ? (() => {
    const video = pickedRow.kind === 'pictures' && pickedItem.kind === 'video'
    const picture = pickedRow.kind === 'pictures' && !video && !editing
    const home = pickedRow.type === 'homeTopSection' || pickedRow.type === 'homeEndSection'
    const media = pickedRow.type === 'mediaRowSection' && (picture || video)
    const own = media ? itemOf(secOf(pickedRow.key), pickedItem.key) : null
    return <PickButtons
      {...rowButtons({row: media ? secOf(pickedRow.key) : null, caption: own, link: picture ? own : undefined, video: video ? own : undefined, phone: onPhone, self: api!.self,
        type: (item) => typeRow(null, pickedRow, item), set: (item, f, v) => api!.onSetItem?.(pickedRow.key, item, f, v), shape: (f, v) => api!.onSetRow(pickedRow.key, f, v),
        ask: (item, what) => askPicture(pickedRow.key, item, what === 'poster', what === 'video')})}
      onPicture={LIST_FIELD[pickedRow.type] ? () => setListOf(pickedRow.key) : (picture && pickedItem.kind === 'image') || home ? () => askPicture(pickedRow.key, pickedItem.key) : undefined}
      onEdit={pickedRow.kind === 'block' && hasEdit(pickedRow.type) ? () => api!.onEditBlock(pickedRow.key) : undefined}
      settings={picture && <>
        <Group>
          <IconButton icon="normal" label="Normal width" on={!pickedRow.edge && !(canWide && pickedRow.wide)} onPress={() => setWidth(pickedRow, 'normal')} data-bar-normal="" />
          {canWide && <IconButton icon="wide" label="Full width" on={!!pickedRow.wide} onPress={() => setWidth(pickedRow, 'wide')} data-bar-wide="" />}
          <IconButton icon="edge" label="Edge to edge" on={pickedRow.edge} onPress={() => setWidth(pickedRow, 'edge')} data-bar-edge="" />
        </Group>
        <PanelChoice value={pickedRow.panel} onSet={(v) => api!.onSetRow(pickedRow.key, 'panel', v)} />
      </>}
      onWords={words && !editing ? () => { const key = pickedRow.kind === 'text' ? null : pickedItem.key; const body = key ? itemOf(secOf(pickedRow.key), key)?.body : secOf(pickedRow.key)?.body; if (canType(body)) setEditing({rowKey: pickedRow.key, itemKey: pickedItem.key, para: String(body[body.length - 1]._key ?? body.length - 1)}); else api!.onEditWords(pickedRow.key, key, null) } : undefined}
      words={words && editing && editing.para !== HEADING ? {} : undefined}
      keyboard={!!editing && onPhone && !beside}
      onRemove={!isOwnBlock(pickedRow.type) ? () => { setEditing(null); api!.onRemove(pickedRow.key, pickedRow.kind === 'pictures' ? pickedItem.key : null); setPicked(null) } : undefined} />
  })() : null
  return (
    <>
    <CanvasFrame scroller={scroller} phone={phone} zoomedIn={zoomedIn} beside={beside} choosing={!!asking} actions={actions} slot={slot}
      typing={!!editing || !!rowTyping || !!line || typingField} typingAt={[editing?.rowKey, editing?.itemKey, editing?.para, rowTyping?.row, rowTyping?.item]}
      onPointerDownCapture={closePictures} onEmpty={() => { if (live) clearAll() }} wrap={{width: width * scale, height: pageH * scale}}
      above={top?.({width, scale, phoneView, onPhone, beside: !!beside, quiet, slot, away: picks.length > 0 || !!asking || !!rowAsk, src: (ref, w) => cdnSrc(ref, projectId, dataset, w), onTyping: setTypingField})}>
        <div ref={pageEl} data-page data-drawn={site && sizes ? '' : undefined} data-moving={moving && gridOn ? '' : undefined} data-still={settledAt !== sizeKey ? '' : undefined} data-hover={live && !onPhone && !moving && !editing ? '' : undefined} style={pageStyle}>
          <style>{FEEL_CSS}</style>
          {/* the text lines are there only while a piece moves */}
          {gridOn && (
            <div data-lines>
              <div data-baseline data-step={BASELINE_STEP} data-first={Math.round(firstBase)} style={{position: 'absolute', left: 0, top: 0, width, height: pageH, zIndex: 0, visibility: moving ? 'visible' : 'hidden', backgroundImage: `linear-gradient(to bottom, ${tint?.page ?? COLOR.white} 0px, ${tint?.page ?? COLOR.white} ${BASELINE_STEP - 1}px, ${baseBlue} ${BASELINE_STEP - 1}px, ${baseBlue} ${BASELINE_STEP}px)`, backgroundSize: `100% ${BASELINE_STEP}px`, backgroundPosition: `0 ${phase}px`, pointerEvents: 'none'}} />
              {squares && (
                <svg data-squares={squaresTop} aria-hidden="true" width={room} height={Math.max(0, pageH - squaresTop)} style={{position: 'absolute', left, top: squaresTop, zIndex: 0, display: 'block', pointerEvents: 'none'}}>
                  <defs><pattern id={squaresId} width={room + 1} height={SQUARE * BASELINE_STEP} patternUnits="userSpaceOnUse"><path d={squaresPath(room)} fill="none" stroke={gridBlue} shapeRendering="crispEdges" /></pattern></defs>
                  <rect width="100%" height="100%" fill={`url(#${squaresId})`} />
                </svg>
              )}
              {!squares && cols.map((x) => <div key={x} data-grid-column={x} style={{position: 'absolute', top: 0, left: x, width: 1, height: pageH, zIndex: 0, background: gridBlue, pointerEvents: 'none'}} />)}
            </div>
          )}
          {wrap && <SiteFrame sections={marked(sized)} layoutSpec={!phoneView && shown ? serializeLayout(shown) : undefined} wrap={wrap} width={width} screen={viewport.height}
            onSizes={(next, doc) => { siteDoc.current = doc; setSizes(next) }} />}
          {live && <div data-page-bg onPointerDown={() => { typed.current = !!editing }} onPointerMove={bgMove} onPointerLeave={() => setHover(null)} onClick={bgClick} style={{position: 'absolute', left: 0, top: 0, width, height: pageH, zIndex: 1, background: 'none'}} />}
          {rows.map((r) => {
            const sec = secOf(r.key)
            const pad = padOf(r)
            const off = offOf(r)
            return (
              <div key={r.key} data-row={r.key} data-kind={r.kind} data-edge={r.edge || undefined} data-panel={r.panel} style={{position: 'absolute', left: 0, top: r.y, width, height: r.h, zIndex: moving && drag!.rowKey === r.key ? 60 : 1, transform: off && r.key !== drag!.rowKey ? `translate(${off.x}px, ${off.y}px)` : undefined, pointerEvents: 'none'}}>
                {!site && r.panel !== 'none' && <div data-panel-band style={{position: 'absolute', left: r.edge ? 0 : left, top: r.head ?? 0, width: r.edge ? width : room, height: r.h - (r.head ?? 0), background: r.panel === 'dark' ? INK : COLOR.gray}} />}
                {r.head && <h2 data-row-heading {...(rowTyping?.row !== r.key && live && !quiet && {onClick: (e: ReactMouseEvent) => typeRow(e, r, null)})} onInput={(e) => { const now = e.currentTarget.textContent ?? ''; setRowTyping((t) => t && {...t, now}) }} style={{pointerEvents: live ? 'auto' : undefined, cursor: live && !quiet ? 'text' : undefined, position: 'absolute', left: drawn(r.key)?.head?.x ?? (!r.edge && layout && (r as any).box ? (r as any).box.x : left), top: 0, width: drawn(r.key)?.head?.w ?? room, margin: 0, font: '700 16px/19.2px "Inter Tight Variable", "Inter Tight", sans-serif', letterSpacing: band ? '-0.02em' : undefined, color: drawn(r.key) && !(rowTyping?.row === r.key && rowTyping.item === null) ? 'transparent' : tint?.words ?? NAVY, textWrap: 'balance', overflowWrap: 'break-word'}}>{rowTyping?.row === r.key && rowTyping.item === null
                  ? <RowWordsTyping value={sec.heading} onStop={() => setRowTyping(null)} onDone={(next) => api!.onHeading(r.key, next ?? '')} />
                  : sec.heading}</h2>}
                {stripped(r, !!drag?.moved && drag.rowKey === r.key, r.items.map((it) => {
                  const isPicked = picks.some((p) => p.rowKey === r.key && p.itemKey === it.key)
                  const dragging = drag?.moved && drag.kind === 'item' && drag.itemKey === it.key
                  const rowDrag = drag?.moved && drag.kind === 'row' && drag.rowKey === r.key
                  const mine = off && r.key === drag!.rowKey ? off : null
                  const dx = mine ? mine.x : dragging || rowDrag ? drag!.dx : 0
                  const dy = mine ? mine.y : dragging || rowDrag ? drag!.dy : 0
                  const typingCaption = rowTyping?.row === r.key && rowTyping.item === it.key
                  const caption = it.cap ? itemOf(sec, it.key)?.caption : null
                  return (
                    <Fragment key={it.key}>
                    <div data-item={it.key} data-kind={it.kind} data-picked={isPicked || undefined} data-words={onLines(r, it) && !typingIn(r, it) ? '' : undefined} data-typed={typingIn(r, it) ? '' : undefined}
                      data-grab={live && !typingIn(r, it) && (!onPhone || isPicked) ? '' : undefined}
                      onPointerDown={(e) => {
                        if (!live || !e.isPrimary) return
                        const idle = {kind: 'item' as const, rowKey: r.key, itemKey: it.key, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, moved: false, drop: null, id: e.pointerId}
                        const kind = (r as any).loose || (!onPhone && !isOwnBlock(r.type)) ? 'loose' : r.kind !== 'pictures' || (onPhone && it.kind === 'text') ? 'row' : 'item' // a block, or words with a row to themselves, go as a row
                        if (typingIn(r, it) && !(e.target as HTMLElement).closest('[data-pad]')) dragRef.current = idle
                        else if (!onPhone && e.pointerType !== 'touch') startDrag(e, kind, r.key, it.key)
                        else { dragRef.current = idle; hold(e, (press) => { if (!isPicked) { setAsking(null); setPicked({rowKey: r.key, itemKey: it.key}) } startDrag(press, kind, r.key, it.key, true) }) }
                      }}
                      onPointerMove={(e) => {
                        if ((onPhone || e.pointerType === 'touch') && !dragRef.current?.hand) { const d = dragRef.current; if (d && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > TAP_PX) dragRef.current = null }
                      }}
                      onPointerUp={(e) => { if (live) endDrag(e, r, it) }}
                      onClick={() => { const t = emptyTapped.current; emptyTapped.current = null; if (t) askPicture(t.rowKey, t.itemKey) }}
                      onDoubleClick={(e) => typeAt(e, r, it)}
                      onMouseDown={(e) => { if (typingIn(r, it) && !(e.target as HTMLElement).isContentEditable) e.preventDefault() /* Safari's mouse press after a tap must not end the typing */ }}
                      onPointerCancel={(e) => { if (dragRef.current?.id === e.pointerId) { dragRef.current = null; setDrag(null) } }}
                      onDragOver={api && r.kind === 'pictures' && it.kind === 'image' ? (e) => e.preventDefault() : undefined}
                      onDrop={api && r.kind === 'pictures' && it.kind === 'image' ? (e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) api.onFile(r.key, it.key, f) } : undefined}
                      data-tint={onTint(r) ? '' : undefined}
                      style={{['--first' as any]: `${Math.round(headOf(r) + baseOff) % BASELINE_STEP}px`, ...(onTint(r) && {['--page' as any]: tint!.page, ['--mark' as any]: tint!.mark}), ...(onLines(r, it) && {['--rule-top' as any]: `${boxOfWords(r, it).top}px`, ['--rule-h' as any]: `${boxOfWords(r, it).height}px`}), position: 'absolute', left: it.x, top: pad + (it.y ?? 0), width: it.w, ...(typingIn(r, it) ? {minHeight: it.h} : {height: it.h, overflow: r.type === 'buttonSection' || (onPhone && isPicked && it.kind === 'text') ? 'visible' as const : 'hidden' as const}), zIndex: dragging || rowDrag ? 60 : typingIn(r, it) ? 8 : 2, ...((dragging || rowDrag) && {transition: 'none'}), pointerEvents: 'auto', transform: dx || dy ? `translate(${dx}px, ${dy}px)` : undefined, cursor: live && !onPhone && !typingIn(r, it) ? 'grab' : undefined, touchAction: onPhone || touchScreen() ? 'pan-x pan-y' : 'none', userSelect: live && !typingIn(r, it) ? 'none' : undefined, WebkitUserSelect: live && !typingIn(r, it) ? 'none' : undefined, WebkitTouchCallout: onPhone ? 'none' : undefined}}>
                      {/* while its words are typed in, a text moves by the edge of its box */}
                      {typingIn(r, it) && !onPhone && onLines(r, it) && <div data-pad style={{position: 'absolute', left: -PAD, right: -PAD, top: boxOfWords(r, it).top - PAD, height: boxOfWords(r, it).height + 2 * PAD, zIndex: -1, cursor: 'grab'}} />}
                      {face(r, it, sec)}
                      {onPhone && isPicked && !editing && !(drag?.moved && !dragging && !rowDrag) && <span data-pick={onLines(r, it) ? 'words' : ''} style={{position: 'absolute', ...(onLines(r, it) ? {left: 0, right: 0, ...boxOfWords(r, it)} : {left: 0, right: 0, top: 0, bottom: 0}), boxSizing: 'border-box', border: `1.5px solid ${r.panel === 'dark' ? GUIDE : markOf(r)}`, pointerEvents: 'none', zIndex: 3}} />}
                    </div>
                    {/* under its picture, as the site draws it, and goes with it while it is dragged */}
                    {(caption || typingCaption) && <div data-caption={it.key} {...(!typingCaption && live && !quiet && {onClick: (e: ReactMouseEvent) => typeRow(e, r, it.key)})} onInput={(e) => { const now = e.currentTarget.textContent ?? ''; setRowTyping((t) => t && {...t, now}) }} style={{position: 'absolute', left: it.x, top: pad + (it.y ?? 0) + it.h + CAPTION_GAP, width: it.w, zIndex: dragging || rowDrag ? 60 : 2, transform: dx || dy ? `translate(${dx}px, ${dy}px)` : undefined, pointerEvents: live && !drag?.moved ? 'auto' : 'none', cursor: live && !quiet ? 'text' : undefined, font: '400 16px/24px "Gothic A1", sans-serif', color: drawn(r.key) && !typingCaption ? 'transparent' : r.panel === 'dark' ? `color-mix(in srgb, ${COLOR.white} 70%, ${INK})` : '#666666', background: drawn(r.key) && !typingCaption ? 'none' : r.panel === 'dark' ? INK : r.panel === 'light' ? COLOR.gray : tint?.page ?? COLOR.white, overflowWrap: 'break-word'}}>
                      {typingCaption ? <RowWordsTyping caption value={caption && itemOf(sec, it.key)?.caption} onStop={() => setRowTyping(null)} onDone={(next) => api!.onSetItem?.(r.key, it.key, 'caption', next)} />
                        : Array.isArray(caption) ? <DrawnWords body={caption.filter((b: any) => captionWords([b]))} /> : <p style={{margin: 0}}>{captionWords(caption)}</p>}
                    </div>}
                    </Fragment>
                  )
                }))}
              </div>
            )
          })}

          {/* Add to the row (the bar that moves a picked row stands where its first plus was): strips in the margin beside rows with a picture and fewer than 4 items, never Edge to edge */}
          {live && !drag && !onPhone && rows.filter((r) => r.kind === 'pictures' && !r.edge && r.items.length < 4 && r.items.some((i) => i.kind !== 'text')).flatMap((r) =>
            (['start', 'end'] as const).filter((end) => (end === 'end' || !barOf(r)) && nearest(r, end)).map((end) => (
              <button key={`${r.key}-${end}`} type="button" data-add-to-row={`${r.key}:${end}`} aria-label="Add to the row" data-plus-open={rowAsk?.rowKey === r.key && rowAsk.end === end ? '' : undefined} onClick={() => setRowAsk({rowKey: r.key, end, x: (end === 'start' ? 4 + STRIP / 2 : width - 4 - STRIP / 2) * scale, y: Math.round((r.y + r.h / 2) * scale) + 20})}
                style={{position: 'absolute', left: end === 'start' ? 4 : width - 4 - STRIP, top: r.y + padOf(r), width: STRIP, height: r.h - padOf(r) - panelPad(r), zIndex: 20, margin: 0, padding: 0, border: 0, borderRadius: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', cursor: 'pointer'}}>
                <Plus color={tint?.mark} />
              </button>
            )))}

          {live && !onPhone && shownHint && !drag && !asking && <PlaceHere at={shownHint} color={gridBlue} plus={tint?.mark} label="Place here" />}
          {live && !onPhone && asking && <PlaceHere at={asking} color={gridBlue} plus={tint?.mark} />}


          {/* the pick: navy outline, and its left strip to move a row; its controls stand over it, outside the scaled page */}
          {live && !onPhone && !drag?.moved && picks.length > 1 && picks.map((p) => { const r = rowOf(p.rowKey); const it = r?.items.find((i) => i.key === p.itemKey); return r && it ? <div key={`${p.rowKey}:${p.itemKey}`} data-pick={onLines(r, it) ? 'words' : ''} style={{position: 'absolute', ...frame(r, it), boxSizing: 'border-box', border: `1.5px solid ${markOf(r)}`, zIndex: 6, pointerEvents: 'none'}} /> : null })}
          {live && !onPhone && pickedItem && pickedRow && (
            <>
              {!moving && <div data-pick={onLines(pickedRow, pickedItem) ? 'words' : ''} style={{position: 'absolute', ...frame(pickedRow, pickedItem), boxSizing: 'border-box', border: `1.5px solid ${markOf(pickedRow)}`, zIndex: 6, pointerEvents: 'none'}} />}
              {/* several in a row: a bar beside them moves them together; anything else moves by itself, from anywhere on it */}
              {barOf(pickedRow) && <div data-row-handle title="Move" onPointerDown={(e) => startDrag(e, 'loose', pickedRow.key, pickedItem.key, false, true)} onPointerUp={(e) => endDrag(e, pickedRow, pickedItem)} onPointerCancel={(e) => { if (dragRef.current?.id === e.pointerId) { dragRef.current = null; setDrag(null) } }}
                style={{position: 'absolute', left: Math.max(0, Math.min(...pickedRow.items.map((i) => i.x)) - HANDLE - 6), top: pickedRow.y + padOf(pickedRow), width: HANDLE, height: pickedRow.h - padOf(pickedRow) - panelPad(pickedRow), background: markOf(pickedRow), zIndex: 7, cursor: 'grab', touchAction: 'none'}} />}
            </>
          )}

          {/* while dragging: where it would land */}
          {drag?.moved && dropRow && <div data-drop-row style={{position: 'absolute', ...around(dropRow), top: dropRow.y - 6, height: dropRow.h + 12, boxSizing: 'border-box', border: `1.5px solid ${markOf(dropRow)}`, zIndex: 55, pointerEvents: 'none'}} />}
          {drag?.moved && drag.drop?.kind === 'new' && <div data-drop-line style={{position: 'absolute', left, width: room, height: 2, top: dropLineY(rows, drag), background: tint?.mark ?? NAVY, zIndex: 55, pointerEvents: 'none'}} />}
        </div>
        {live && !onPhone && asking && <Chooser hasForm={hasForm} x={(asking.x + asking.w / 2) * scale} y={Math.round((asking.y + asking.h / 2) * scale) + 20} onCancel={() => setAsking(null)} onChoose={choose} />}
        {live && rowAsk && <Chooser only={['image', 'text']} reveal={onPhone} x={rowAsk.x} y={rowAsk.y} onCancel={() => setRowAsk(null)} onChoose={chooseInRow} />}
        {!onPhone && actions && anchor && !drag?.moved && <OnPiece x={Math.round(Math.max(4, anchor.it.x * scale))} place={{top: barTop}} room="[data-page-wrap]">{actions}</OnPiece>}
        {/* a phone: the pluses at finger size, whatever the page's scale; the chooser opens under the one tapped */}
        {live && onPhone && (
          <div data-pluses style={{position: 'absolute', left: 0, top: 0, width: width * scale, height: pageH * scale, zIndex: 40, pointerEvents: 'none'}}>
            {spots.map((sp) => <PlusButton key={sp.key} kind={sp.kind} label={sp.aria} bar={sp.bar} open={(!!asking && sp.at === asking.at) || (!!rowAsk && sp.key === `row${rowAsk.rowKey}`)} onPress={sp.go}
              style={{left: Math.round(sp.cx - sp.w / 2), top: Math.round(sp.cy - sp.h / 2), width: sp.w, height: sp.h, pointerEvents: 'auto'}} hole={{width: sp.bar ? 24 : 32, height: sp.bar ? 24 : sp.kind === 'row' ? 28 : 20}} />)}
            {asking && <div style={{pointerEvents: 'auto'}}><Chooser hasForm={hasForm} reveal x={8} y={Math.round((asking.y + asking.h / 2) * scale) + 28} onCancel={() => setAsking(null)} onChoose={choose} /></div>}
          </div>
        )}
        {/* a picked Button or Embed: what it is made of, under it, at its own size whatever the page's scale */}
        {live && !quiet && !drag?.moved && picks.length === 1 && pickedRow && pickedItem && (hasFields(pickedRow.type) || pickedItem.kind === 'video') && api?.onSetBlock && (() => {
          const sec = secOf(pickedRow.key), video = pickedItem.kind === 'video' ? itemOf(sec, pickedItem.key) : undefined
          const at = underPiece(pickedItem.x * scale, (pickedRow.y + padOf(pickedRow) + (pickedItem.y ?? 0) + pickedItem.h) * scale, width * scale, !onPhone && !barAbove)
          return <PieceFields key={video ? pickedItem.key : pickedRow.key} piece={sec} video={video} src={(ref, w) => cdnSrc(ref, projectId, dataset, w)} {...at} focus={fresh === (video ? pickedItem.key : pickedRow.key)} onTyping={setTypingField} onPiece={(next) => { if (next._type !== pickedRow.type) setPicks([]); api.onSetBlock!(pickedRow.key, next) }} />
        })()}
        {zoomOut && !onPhone && api && <button type="button" data-zoom-back aria-label="Zoom back in here" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); api.onZoomIn((e.clientY - b.top + (b.top - (scroller.current?.querySelector('[data-case-top]')?.getBoundingClientRect().top ?? b.top))) / scale, scroller.current) }} style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', zIndex: 90, margin: 0, padding: 0, border: 0, background: 'none', cursor: 'zoom-in'}} />}
    </CanvasFrame>
    {listOf && api && secOf(listOf) && LIST_FIELD[secOf(listOf)._type] && <Pictures list={listFor(secOf(listOf))} phone={onPhone} onClose={closePictures} />}
    {asked && api && <Pictures now={(() => { const sec = secOf(asked.rowKey), it = isOwnBlock(sec?._type) ? sec : itemOf(sec, asked.itemKey); return (asked.poster ? it?.videoPoster : it?.image)?.asset?._ref })()} phone={onPhone} videoOnly={asked.video} onClose={closePictures} onVideo={!asked.poster && secOf(asked.rowKey)?._type === 'mediaRowSection' ? (address) => api.onVideo?.(asked.rowKey, asked.itemKey, address) : undefined} onPick={(id) => (asked.poster ? api.onPoster?.(asked.rowKey, asked.itemKey, id) : isOwnBlock(secOf(asked.rowKey)?._type) ? api.onSetHome?.(asked.rowKey, 'image', newPicture(id)) : api.onImage(asked.rowKey, asked.itemKey, id))} />}
    </>
  )
}

/* A piece of the site's drawing moved with the hand, over the rest while it is carried. */
function shift(e: HTMLElement, by: {x: number; y: number} | null, over: boolean) {
  e.style.translate = by && (by.x || by.y) ? `${by.x}px ${by.y}px` : ''
  e.style.zIndex = over ? '2' : ''
  if (over && !e.style.position) e.style.position = 'relative'
}

/* The line a dragged row or picture would land on: between the rows it would sit between. */
function dropLineY(rows: RowBox[], d: Drag): number {
  const drop = d.drop as {kind: 'new'; at: number}
  const rest = rows.filter((r) => !(d.kind === 'row' ? r.key === d.rowKey : r.key === d.rowKey && r.items.length === 1))
  const at = Math.min(drop.at, rest.length)
  if (at >= rest.length) return rest.length ? rest[rest.length - 1].y + rest[rest.length - 1].h + 22 : TOP
  return rest[at].y - 26
}
