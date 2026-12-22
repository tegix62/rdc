/*
  PAGES: the page drawn as its rows on the grid, and clicked on. Gray canvas, the page white and centred, the grid
  behind everything (z-index 0), real pictures in the boxes, words in Gothic A1 on an opaque fill so grid lines never
  run through them. Sizes come from src/lib/builder/rows.ts, the site's own arithmetic at this width.

  Layers on the page: 0 the grid; 1 the empty page (hover shows Place here, a click asks what to place) and the panel
  bands; 2 the pieces; 6 the pick outline; 20 the Add to the row strips; 55 a drop outline; 60 a piece being dragged;
  70 the chooser and the bar. Nothing here writes: every change goes out through `api`.
*/
import {useCallback, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import type {CSSProperties, ReactNode} from 'react'
import {roomAt} from '../../../src/lib/measure'
import {pageRows, PARA_GAP, PARA_GAP_PHONE, ROW_GAP, ROW_TEXT_TOP, TEXT_MAX, TOP} from '../../../src/lib/builder/rows'
import {pageRowsPhone, PHONE_GAP, PHONE_MARGIN, PHONE_TOP} from '../../../src/lib/builder/phoneRows'
import {placeRows} from '../../../src/lib/builder/place'
import {lineAt, lineShifts} from '../../../src/lib/layout/tops'
import {canJoin} from '../../../src/lib/builder/loose'
import {rowsToLayout} from '../../../src/lib/builder/toLayout'
import {LATTICE_OF} from './gridLines'
import {LATTICES} from '../../../src/lib/layout/lattices'
import type {Layout} from '../../../src/lib/layout/types'
import type {RowBox, RowItem} from '../../../src/lib/builder/rows'
import {Chooser} from './Chooser'
import {useKeepTyping} from './useKeepTyping'
import {Plus} from './Plus'
import {Pictures} from './Pictures'
import {useDeleteKey} from './useDeleteKey'
import {Group, IconButton, KeyboardDown, PanelChoice, RemoveButton} from './PhoneChrome'
import {caretToTap, tappedAt} from './caret'
import {HEADING} from '../../../src/lib/builder/edit'
import {WorkFace} from './WorkFace'
import {BlockFace, BlockFields, hasFields} from './BlockFace'
import {FormFace} from './FormFace'
import {VideoSettings} from './VideoSettings'
import {measureBaseline} from '../../../src/lib/layout/postBaseline'
import {baselinePhase, BASELINE_STEP, columnLines, TEXT_HEAD} from './gridLines'
export type {GridId} from './gridLines'

import type {GridId} from './gridLines'
export type Pick = {rowKey: string; itemKey: string}
const NAVY = '#002885'
const INK = '#1a1a1a'
const GRID_BLUE = '#8fa5e6'
const BASE_BLUE = '#c3cde8'
const SIDE = 48 // never wider than the area less 48px each side
const MAX_PAGE = 1512
const STRIP = 24
const HANDLE = 14
const END_BAR = 64 // the Add at the end bar on a phone
const FINGER = 44

/** The page's width on this screen, and the window it stands for (which decides the site's height ceilings). */
export function pageSize(areaWidth: number) {
  const width = Math.max(480, Math.min(MAX_PAGE, Math.floor(areaWidth - 2 * SIDE)))
  return {width, viewport: {width, height: Math.round((width * 900) / 1512)}}
}

export function cdnSrc(ref: unknown, projectId: string, dataset: string, w = 800): string | null {
  const m = typeof ref === 'string' ? /^image-([A-Za-z0-9]+)-(\d+x\d+)-([a-z0-9]+)$/.exec(ref) : null
  return m ? `https://cdn.sanity.io/images/${projectId}/${dataset}/${m[1]}-${m[2]}.${m[3]}?w=${w}&auto=format` : null
}

const BLOCK_NAMES: Record<string, string> = {
  videoHeroSection: 'Video hero', statCalloutSection: 'Stat callout', achievementsSection: 'Achievements', aestheticRangeSection: 'Icon tray',
  gridSection: 'Mosaic', gatherSection: 'Gather', workSection: 'Work', buttonSection: 'Button', embed: 'Embed', contactFormSection: 'Contact form', layoutSection: 'Layout',
}
export const blockName = (type: string) => BLOCK_NAMES[type] ?? type
/* Edit opens a block's form in Structure; a Button and an Embed have their fields here, the contact form has none. */
const hasEdit = (type: string) => !hasFields(type) && type !== 'contactFormSection'

/* a text section's heading: typed in place like a paragraph, except the page's first, which opens Page settings */
const HEAD_FONT = '700 28px/48px "Inter Tight", sans-serif'

type Para = {key: string; text: string; plain: boolean}
const paragraphs = (body: any): Para[] =>
  (Array.isArray(body) ? body : []).map((b: any, i: number) => {
    const kids: any[] = Array.isArray(b?.children) ? b.children : []
    return {
      key: String(b?._key ?? i),
      text: kids.map((c) => c?.text ?? '').join(''),
      plain: b?._type === 'block' && kids.length > 0 && kids.every((c) => c?._type === 'span' && !(c.marks && c.marks.length)) && !(b.markDefs && b.markDefs.length),
    }
  })

export interface CanvasApi {
  /** Places it, and gives back the new section. */
  onPlace: (at: number, kind: string) => any
  onAddToRow: (rowKey: string, end: 'start' | 'end') => void
  onSetRow: (rowKey: string, field: 'edgeToEdge' | 'panel' | 'wide', value: boolean | string) => void
  onRemove: (rowKey: string, itemKey: string | null) => void
  /** Delete or Backspace: every picked piece goes, in one change. */
  onRemovePicks: (picks: Pick[]) => void
  onType: (rowKey: string, itemKey: string | null, paraKey: string, text: string) => void
  /** A picture picked for an item. */
  onImage: (rowKey: string, itemKey: string, assetId: string) => void
  /** A file dropped on an empty or full picture. */
  onFile: (rowKey: string, itemKey: string, file: File) => void
  /** A picture for a video's poster. */
  onPoster?: (rowKey: string, itemKey: string, assetId: string) => void
  /** One field of one item of a row (a video's settings). */
  onSetItem?: (rowKey: string, itemKey: string, field: string, value: unknown) => void
  /** Edit opens the item's form in Structure. */
  onEditItem?: (rowKey: string, itemKey: string) => void
  onMoveRow: (rowKey: string, to: number) => void
  onMoveItem: (fromRow: string, itemKey: string, toRow: string, index: number) => void
  onMoveItemToNewRow: (fromRow: string, itemKey: string, at: number) => void
  onEditBlock: (rowKey: string) => void
  /** A Button or an Embed as its fields now make it (an Embed given a YouTube link comes back as a Video). */
  onSetBlock?: (rowKey: string, next: any) => void
  /** Opens the form in Structure at a paragraph of words (no paragraph: at the box). `itemKey` is the text item in a row, null for a text section. */
  onEditWords: (rowKey: string, itemKey: string | null, paraKey: string | null) => void
  onZoomIn: (y: number, scroller: HTMLElement | null) => void
  /** A loose piece dropped at x (units, from the grid's left) and y (units, as the page shows it, from the top of the page). */
  onMoveLoose?: (key: string, x: number, y: number) => void
  /** A loose piece dropped on a row with room: it joins it. */
  onJoin?: (key: string, toRow: string, index: number) => void
}

export interface CanvasProps {
  sections: any[]
  grid: GridId
  gridOn: boolean
  projectId: string
  dataset: string
  zoomOut?: boolean
  api?: CanvasApi
  /** The page's saved layout, when Shuffle has made one: every section sits in its box. */
  layout?: Layout | null
  picks?: Pick[]
  onPicks?: (picks: Pick[]) => void
  /** A click on the page's heading (the first section's). */
  onTitle?: () => void
  /**
   * On a phone: 'phone' draws the page as a phone visitor sees it (the site's phone rules, src/lib/builder/phoneRows.ts);
   * 'wide' draws the computer page at the phone's width (or at full size, scrolled sideways, with `zoomedIn`).
   * Touch picks (a tap adds or drops), only a picked piece takes the finger, the pluses are always drawn, and a
   * pick's actions go into `slot` (the tools row) instead of floating over the page.
   */
  phone?: 'phone' | 'wide'
  zoomedIn?: boolean
  slot?: HTMLElement | null
}

type Target = {at: number; x: number; y: number; w: number; h: number}
type Drag = {kind: 'row' | 'item' | 'loose'; rowKey: string; itemKey: string; sx: number; sy: number; dx: number; dy: number; moved: boolean; drop: Drop | null}
type Drop = {kind: 'row'; rowKey: string; index: number} | {kind: 'new'; at: number}

function itemOf(sec: any, key: string): any {
  return sec?._type === 'mediaRowSection' ? (sec.items ?? []).find((i: any) => i._key === key) : sec
}
const secOfKey = (sections: any[], key: string) => sections.find((s: any) => s._key === key)
const PANELS = ['none', 'light', 'dark']

/* The computer page as a phone shows it with Computer on: a 1200 wide window, drawn at the phone's width. */
const WIDE_W = 1200
const PHONE_H = 844
const TAP_PX = 6

export function PageCanvas({sections, grid, gridOn, projectId, dataset, zoomOut, api, layout = null, picks: picksIn, onPicks, onTitle, phone, zoomedIn, slot}: CanvasProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const pageEl = useRef<HTMLDivElement>(null)
  const [asked, setAsked] = useState<(Pick & {poster?: boolean}) | null>(null) // the box the pictures are shown for
  const [fresh, setFresh] = useState<string | null>(null) // the Button or Embed just placed: its first field takes the cursor
  const [typingField, setTypingField] = useState(false)
  const closePictures = useCallback(() => setAsked(null), [])
  const [area, setArea] = useState({w: 1200, h: 800})
  const [ownPicks, setOwnPicks] = useState<Pick[]>([])
  const picks = picksIn ?? ownPicks
  const setPicks = onPicks ?? setOwnPicks
  const picked: Pick | null = picks.length === 1 ? picks[0] : null
  const setPicked = (p: Pick | null) => setPicks(p ? [p] : [])
  const [editing, setEditing] = useState<{rowKey: string; itemKey: string; para: string} | null>(null)
  const [hover, setHover] = useState<Target | null>(null)
  const [asking, setAsking] = useState<Target | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const stripLeft = useRef<Record<string, number>>({}) // how far each strip is scrolled sideways
  const tap = useRef<{key: string; x: number; y: number; moved: boolean} | null>(null) // a finger down on a piece that is not picked
  const lastTap = useRef<{key: string; t: number} | null>(null)
  const emptyTapped = useRef<Pick | null>(null)
  const titleDown = useRef(false) // the press began on the page's heading while nothing was being typed

  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const read = () => setArea({w: el.clientWidth, h: el.clientHeight})
    read()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  const onPhone = !!phone
  const phoneView = phone === 'phone'
  const {width, viewport} = phoneView ? {width: area.w, viewport: {width: area.w, height: PHONE_H}} : phone === 'wide' ? {width: WIDE_W, viewport: {width: WIDE_W, height: 750}} : pageSize(area.w)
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
  const wordsFirst = (r: {kind: string; key: string}) => (r.kind === 'text' ? (secOfKey(sections, r.key)?.heading ? TEXT_HEAD : 0) + Math.round(baseOff) : null)
  const rows = useMemo(() => {
    if (phoneView) return pageRowsPhone(sections, width, PHONE_H)
    /* a page with no layout: rows one below the next, each on its columns of Six, as the site draws them (SectionsOrLayout) */
    const lay = layout ?? rowsToLayout(sections, 'six')
    const only = layout ? undefined : () => true
    const unitPx = roomAt(width) / (LATTICES[lay.latticeId]?.widthUnits ?? 58)
    const boxW = (key: string) => { const id = lay.pins?.[key]; const b = id === undefined ? undefined : lay.boxes.find((x) => x.id === id); return b ? Math.floor(b.w * unitPx) : undefined }
    const placed = placeRows(pageRows(sections, width, viewport, boxW), lay, width, only)
    /* every piece starts on a line, as the site nudges it (tops.ts); `nudge` is how far, for a drop to be read back */
    const by = lineShifts(placed.map((r) => ({y: r.y, first: wordsFirst(r)})))
    return placed.map((r, i) => { const n = Math.round(by[i]); return {...r, y: r.y + n, nudge: n, box: r.box && {...r.box, y: r.box.y + n}} })
  }, [sections, width, viewport.height, layout, phoneView, baseOff])
  const lastEnd = rows.reduce((m, r) => Math.max(m, r.y + r.h), 0)
  const pageH = onPhone ? lastEnd + 96 + END_BAR : Math.max(viewport.height, lastEnd) + 320
  const scale = onPhone ? (phoneView || zoomedIn ? 1 : Math.min(1, area.w / WIDE_W)) : zoomOut ? Math.min(1, (area.h - 48) / pageH) : 1
  const live = !!api && (onPhone || !zoomOut)
  const cols = useMemo(() => columnLines(grid, width, phoneView ? room : undefined), [grid, width, room, phoneView])
  const hasForm = sections.some((s: any) => s?._type === 'contactFormSection')
  /* the lines: through the first line of the first text, or under the first piece's top edge (both the same, computers); in Phone view through the words alone */
  const firstText = rows.find((r) => r.kind === 'text')
  const firstBase = phoneView ? (firstText ? firstText.y + wordsFirst(firstText)! : TOP + baseOff) : rows.length ? lineAt(rows.map((r) => ({y: r.y, first: wordsFirst(r)}))) : TOP + baseOff
  const phase = baselinePhase(firstBase)
  const secOf = (key: string) => sections.find((s: any) => s._key === key)
  const rowOf = (key: string) => rows.find((r) => r.key === key)

  /* a pick that no longer exists is no pick */
  const pick = picked && rowOf(picked.rowKey)?.items.some((i) => i.key === picked.itemKey) ? picked : null
  const pickedRow = pick ? rowOf(pick.rowKey)! : null
  /* Full width: only where it changes something, so not on a phone's one column, nor on a row that spans the grid already */
  const canWide = !!pickedRow && !phoneView && pickedRow.kind === 'pictures' && !pickedRow.edge && pickedRow.panel === 'none' && !(pickedRow as any).loose
    && (!!pickedRow.wide || (pickedRow.items.length > 0 && Math.max(...pickedRow.items.map((i) => i.x + i.w)) - Math.min(...pickedRow.items.map((i) => i.x)) < room - 8))
  const pickedItem = pick && pickedRow ? pickedRow.items.find((i) => i.key === pick.itemKey)! : null
  const padOf = (r: RowBox) => (r.panel === 'none' ? 0 : 32)
  const present = picks.filter((p) => rowOf(p.rowKey)?.items.some((i) => i.key === p.itemKey))
  useDeleteKey(live && !editing && !drag && !asked && present.length ? () => { api!.onRemovePicks(present); setPicks([]) } : null)
  const left = Math.round((width - room) / 2)

  const toPage = (e: {clientX: number; clientY: number}) => {
    const b = pageEl.current!.getBoundingClientRect()
    return {x: (e.clientX - b.left) / scale, y: (e.clientY - b.top) / scale}
  }
  /* What empty space at this height would make: a gap between rows, above the first, or below the last. */
  const targetAt = (y: number): Target | null => {
    if (layout) { // loose pieces make the gaps between rows meaningless: only the end of the page takes a new row
      if (rows.some((r) => y >= r.y && y < r.y + r.h)) return null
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
    const has = picks.some((p) => p.rowKey === r.key && p.itemKey === it.key)
    setPicks(has ? picks.filter((p) => !(p.rowKey === r.key && p.itemKey === it.key)) : [...picks, {rowKey: r.key, itemKey: it.key}])
  }
  const dropFor = (d: Drag, p: {x: number; y: number}): Drop | null => {
    if (d.kind === 'loose') {
      /* only over the row's own pictures: a loose piece now sits beside rows, so level with a row is not on it */
      const onRow = (r: RowBox) => r.items.length > 0 && p.x >= Math.min(...r.items.map((i) => i.x)) && p.x < Math.max(...r.items.map((i) => i.x + i.w))
      const over = rows.find((r) => !(r as any).loose && p.y >= r.y && p.y < r.y + r.h && r.kind === 'pictures' && !r.edge && onRow(r) && canJoin(sections, d.rowKey, r.key))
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
  const startDrag = (e: React.PointerEvent, kind: 'row' | 'item' | 'loose', rowKey: string, itemKey: string) => {
    if (!live) return
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    const d: Drag = {kind, rowKey, itemKey, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, moved: false, drop: null}
    dragRef.current = d
  }
  const moveDrag = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dx = (e.clientX - d.sx) / scale
    const dy = (e.clientY - d.sy) / scale
    if (!d.moved && Math.hypot(dx * scale, dy * scale) < (onPhone ? TAP_PX : 4)) return
    /* near the top or bottom of the screen the page scrolls under the finger */
    const sc = scroller.current
    if (onPhone && sc) {
      const b = sc.getBoundingClientRect()
      if (e.clientY > b.bottom - 56) sc.scrollTop += 14
      else if (e.clientY < b.top + 56) sc.scrollTop -= 14
    }
    const next: Drag = {...d, dx, dy, moved: true, drop: dropFor(d, toPage(e))}
    dragRef.current = next
    setDrag(next)
    setHover(null); setAsking(null); setEditing(null)
  }
  const endDrag = (e: React.PointerEvent, r: RowBox, it: RowItem) => {
    const d = dragRef.current
    dragRef.current = null
    setDrag(null)
    ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
    if (!d) return
    if (!d.moved) {
      if (titleDown.current && !e.shiftKey) { setPicks([]); setAsking(null); onTitle?.(); return }
      /* an empty picture shows the pictures at once (and is picked, so it can still be removed) */
      const empty = r.kind === 'pictures' && it.kind === 'image' && !itemOf(secOf(r.key), it.key)?.image?.asset && !e.shiftKey
      /* opened by the click that follows, not here: under a finger that click would land on the pictures */
      emptyTapped.current = empty && !(onPhone && picks.length) ? {rowKey: r.key, itemKey: it.key} : null
      if (onPhone) { phoneTap(e, r, it); return }
      const same = pick && pick.rowKey === r.key && pick.itemKey === it.key
      const paraEl = (e.target as HTMLElement).closest?.('[data-para]') as HTMLElement | null
      if (same && it.kind === 'text' && paraEl && paraEl.dataset.plain === 'true') {
        setEditing({rowKey: r.key, itemKey: it.key, para: paraEl.dataset.para!})
        return
      }
      pickItem(r, it, e.shiftKey)
      return
    }
    const drop = d.drop
    if (!api || (!drop && d.kind !== 'loose')) return
    setPicked({rowKey: d.rowKey, itemKey: d.itemKey})
    if (d.kind === 'loose') {
      const box = (rowOf(d.rowKey) as any)?.box as {x: number; y: number} | null
      if (drop?.kind === 'row') api.onJoin?.(d.rowKey, drop.rowKey, drop.index)
      else if (box && layout) {
        const W = LATTICES[layout.latticeId]?.widthUnits ?? 58
        const unit = room / W
        api.onMoveLoose?.(d.rowKey, (box.x + d.dx - left) / unit, (box.y - ((rowOf(d.rowKey) as any).nudge ?? 0) + d.dy - TOP) / unit)
      }
      return
    }
    if (d.kind === 'row') api.onMoveRow(d.rowKey, (drop as any).at)
    else if (drop!.kind === 'row') api.onMoveItem(d.rowKey, d.itemKey, (drop as any).rowKey, (drop as any).index)
    else api.onMoveItemToNewRow(d.rowKey, d.itemKey, (drop as any).at)
  }
  /*
    A tap on a phone: it picks the piece, a second piece adds to the pick, and a picked piece taps off again (there is
    no shift key). Words are typed in at once in Phone view; in Computer view, where they are small, two taps in a row do it.
  */
  const phoneTap = (e: React.PointerEvent, r: RowBox, it: RowItem) => {
    const key = `${r.key}:${it.key}`
    const now = Date.now()
    const before = lastTap.current
    lastTap.current = {key, t: now}
    /* in Phone view one tap on words types there; bold, italic and links are Edit's, so those words are only picked */
    if (phoneView && it.kind === 'text') {
      const paras = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-para]')]
      const under = paras.find((p) => { const b = p.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom }) ?? paras.find((p) => p.dataset.plain === 'true')
      if (editing) (document.activeElement as HTMLElement | null)?.blur?.()
      if (under?.dataset.plain === 'true') { tappedAt(e.clientX, e.clientY); typeAt(e as unknown as React.MouseEvent, r, it) } else setPicked({rowKey: r.key, itemKey: it.key})
      return
    }
    if (before && before.key === key && now - before.t < 380 && it.kind === 'text') { lastTap.current = null; typeAt(e as unknown as React.MouseEvent, r, it); return }
    pickItem(r, it, true)
  }
  /* Double click on a box of words: typing, in the paragraph under the pointer (or the first that can be typed). Bold,
     italic and links are not typed here: Structure opens at that paragraph, as on a post. */
  const typeAt = (e: React.MouseEvent, r: RowBox, it: RowItem) => {
    if (!live || it.kind !== 'text' || (e.target as HTMLElement).closest('[contenteditable], [data-title-area]')) return
    const paras = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-para]')]
    const under = paras.find((p) => { const b = p.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom })
    const para = under ?? paras.find((p) => p.dataset.plain === 'true')
    if (!para || para.dataset.plain !== 'true') { api!.onEditWords(r.key, r.kind === 'text' ? null : it.key, para?.dataset.para ?? null); return }
    setPicked({rowKey: r.key, itemKey: it.key})
    setEditing({rowKey: r.key, itemKey: it.key, para: para.dataset.para!})
  }
  const askPicture = (rowKey: string, itemKey: string, poster = false) => setAsked({rowKey, itemKey, poster})

  const typingIn = (r: RowBox, it: RowItem) => !!editing && editing.rowKey === r.key && editing.itemKey === it.key
  const face = (r: RowBox, it: RowItem, sec: any): ReactNode => {
    const item = itemOf(sec, it.key)
    if (it.kind === 'text') {
      const paras = paragraphs(r.kind === 'text' ? sec.body : item?.body)
      const inRow = r.kind === 'pictures'
      return (
        <div style={{width: '100%', ...(typingIn(r, it) ? {minHeight: '100%'} : {height: '100%', overflow: 'hidden'}), background: r.panel === 'dark' ? INK : r.panel === 'light' ? '#f4f4f4' : '#fff', color: r.panel === 'dark' ? '#fff' : INK, font: '400 16px/24px "Gothic A1", sans-serif', boxSizing: 'border-box', paddingTop: inRow && !phoneView ? ROW_TEXT_TOP : undefined, paddingRight: inRow && !phoneView ? Math.max(0, it.w - TEXT_MAX) : undefined}}>
          {r.kind === 'text' && sec.heading && sec === sections[0] ? <div data-title-area={live && onTitle ? '' : undefined} style={{font: HEAD_FONT, color: NAVY, cursor: live && onTitle ? 'pointer' : undefined}}>{sec.heading}</div> : null}
          {[...(r.kind === 'text' && sec.heading && sec !== sections[0] ? [{key: HEADING, text: String(sec.heading), plain: true}] : []), ...paras].map((p, i, all) => {
            const on = editing && editing.rowKey === r.key && editing.itemKey === it.key && editing.para === p.key
            return (
              <p key={p.key} data-para={p.key} data-plain={p.plain} contentEditable={on || undefined} suppressContentEditableWarning
                onPointerDown={on ? (e) => e.stopPropagation() : undefined}
                ref={on ? (el) => { if (el && document.activeElement !== el) { el.focus(); caretToTap(el) } } : undefined}
                onBlur={on ? (e) => { const text = (e.currentTarget.textContent ?? ''); setEditing(null); if (text !== p.text) api?.onType(r.key, r.kind === 'text' ? null : it.key, p.key, text) } : undefined}
                onKeyDown={on ? (e) => { if (e.key === 'Escape') (e.currentTarget as HTMLElement).blur() } : undefined}
                style={{margin: 0, marginTop: i > 0 && all[i - 1].key !== HEADING ? (phoneView ? PARA_GAP_PHONE : PARA_GAP) : 0, minHeight: 24, ...(p.key === HEADING ? {font: HEAD_FONT, color: NAVY} : {}), outline: on ? `3px solid ${NAVY}` : undefined, cursor: p.plain ? 'text' : 'default', whiteSpace: 'pre-wrap'}}>{p.text}</p>
            )
          })}
        </div>
      )
    }
    if (sec?._type === 'buttonSection' || sec?._type === 'embed') return <BlockFace item={sec} />
    if (sec?._type === 'contactFormSection') return <FormFace />
    if (sec?._type === 'workSection') return <WorkFace item={sec} columns={phoneView ? 2 : 4} src={(ref) => cdnSrc(ref, projectId, dataset, 600)} />
    const ref = it.kind === 'image' ? item?.image?.asset?._ref : item?.videoPoster?.asset?._ref
    const src = r.kind === 'pictures' ? cdnSrc(ref, projectId, dataset) : null
    if (src) return <img src={src} alt="" draggable={false} style={{display: 'block', width: '100%', height: '100%', objectFit: 'cover'}} />
    const label = r.kind === 'block' ? blockName(r.type) : it.kind === 'video' ? 'Video' : 'Image'
    const slot = r.kind === 'pictures' && it.kind === 'image'
    return (
      <div data-empty-slot={slot || undefined} style={{width: '100%', height: '100%', background: BASE_BLUE, color: NAVY, font: '700 14px "Inter Tight", sans-serif', padding: '10px 12px', boxSizing: 'border-box'}}>
        {slot && api ? <button type="button" data-slot-image onPointerDown={(e) => e.stopPropagation()} onClick={() => { setPicked({rowKey: r.key, itemKey: it.key}); askPicture(r.key, it.key) }} style={{height: 40, padding: '0 14px', background: NAVY, color: '#fff', border: 0, borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', cursor: 'pointer'}}>Image</button> : label}
      </div>
    )
  }

  const pageStyle: CSSProperties = {position: 'absolute', left: 0, top: 0, width, height: pageH, overflow: 'hidden', background: '#fff', transform: `scale(${scale})`, transformOrigin: '0 0'}
  const shownHint = asking ?? hover
  /* above the box (never over its words); with no room above, below it */
  const barTop = pickedItem && pickedRow ? (pickedRow.y + padOf(pickedRow) - 48 >= 0 ? pickedRow.y + padOf(pickedRow) - 48 : pickedRow.y + padOf(pickedRow) + pickedItem.h + 4) : 0
  const dropRow = drag?.drop && drag.drop.kind === 'row' ? rowOf(drag.drop.rowKey) : null

  /* what the chooser's choice does: places it, and for Text puts the cursor in the new box at once */
  const choose = (k: string) => {
    if (!asking) return
    const at = asking.at
    setAsking(null)
    const made = api!.onPlace(at, k)
    if (hasFields(made?._type)) { setPicked({rowKey: made._key, itemKey: made._key}); setFresh(made._key) }
    if (k === 'image' && made?.items?.[0]) { setPicked({rowKey: made._key, itemKey: made.items[0]._key}); askPicture(made._key, made.items[0]._key) }
    if (k === 'text' && made?.body?.[0]) { setPicked({rowKey: made._key, itemKey: made._key}); setEditing({rowKey: made._key, itemKey: made._key, para: made.body[0]._key}) }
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
      spots.push({key: `row${r.key}`, kind: 'row', aria: 'Add to the row', cx: Math.min(right, width * scale - 22), cy: (r.y + r.h / 2) * scale, w: FINGER, h: 48, go: () => api!.onAddToRow(r.key, 'end')})
    })
    spots.push({key: 'end', at: rows.length, kind: 'end', aria: 'Place here', cx: (width * scale) / 2, cy: (lastEnd + PHONE_GAP) * scale + END_BAR / 2, w: width * scale - 24, h: END_BAR, bar: true, go: () => setAsking({at: rows.length, x: left, y: rows.length ? lastEnd + PHONE_GAP : PHONE_TOP, w: room, h: 160})})
  }
  const words = present.length === 1 && pickedItem?.kind === 'text'
  const setWidth = (r: RowBox, to: 'normal' | 'wide' | 'edge') => {
    if (to === 'edge') { if (!r.edge) api!.onSetRow(r.key, 'edgeToEdge', true) }
    else api!.onSetRow(r.key, r.edge ? 'edgeToEdge' : 'wide', r.edge ? false : to === 'wide')
  }
  const actions: ReactNode = !(live && onPhone && present.length) ? null : present.length > 1 ? (
    <RemoveButton onPress={() => { api!.onRemovePicks(present); setPicks([]) }} />
  ) : pickedRow && pickedItem ? (
    <>
      {pickedRow.kind === 'pictures' && pickedItem.kind === 'video' ? (
        <VideoSettings variant="row" item={itemOf(secOf(pickedRow.key), pickedItem.key)} onSet={(f, v) => api!.onSetItem?.(pickedRow.key, pickedItem.key, f, v)} onPoster={() => askPicture(pickedRow.key, pickedItem.key, true)} onEdit={() => api!.onEditItem?.(pickedRow.key, pickedItem.key)} />
      ) : pickedRow.kind === 'pictures' && !editing ? (
        <>
          {pickedItem.kind === 'image' && <IconButton icon="picture" label="Change image" onPress={() => askPicture(pickedRow.key, pickedItem.key)} data-change-image="" />}
          <Group>
            <IconButton icon="normal" label="Normal width" on={!pickedRow.edge && !(canWide && pickedRow.wide)} onPress={() => setWidth(pickedRow, 'normal')} data-bar-normal="" />
            {canWide && <IconButton icon="wide" label="Full width" on={!!pickedRow.wide} onPress={() => setWidth(pickedRow, 'wide')} data-bar-wide="" />}
            <IconButton icon="edge" label="Edge to edge" on={pickedRow.edge} onPress={() => setWidth(pickedRow, 'edge')} data-bar-edge="" />
          </Group>
          <PanelChoice value={pickedRow.panel} onSet={(v) => api!.onSetRow(pickedRow.key, 'panel', v)} />
        </>
      ) : pickedRow.kind === 'block' && hasEdit(pickedRow.type) ? <IconButton icon="edit" label="Edit" onPress={() => api!.onEditBlock(pickedRow.key)} data-bar-edit="" /> : null}
      {words && !editing && <IconButton icon="edit" label="Edit" onPress={() => api!.onEditWords(pickedRow.key, pickedRow.kind === 'text' ? null : pickedItem.key, null)} data-bar-edit="" />}
      {editing && <KeyboardDown />}
      <RemoveButton onPress={() => { setEditing(null); api!.onRemove(pickedRow.key, pickedRow.kind === 'pictures' ? pickedItem.key : null); setPicked(null) }} />
    </>
  ) : null
  /* the keyboard must not cover the line being typed: scroll it into the part of the screen the keyboard leaves */
  const kbPad = useKeepTyping(onPhone && (!!editing || typingField), scroller, () => pageEl.current?.querySelector<HTMLElement>('[contenteditable]') ?? scroller.current?.querySelector<HTMLElement>('[data-block-fields] :focus') ?? null, [editing?.rowKey, editing?.itemKey, editing?.para])

  const barBtn: CSSProperties = {height: 40, padding: '0 14px', background: NAVY, color: '#fff', border: 0, borderRight: `1px solid ${GRID_BLUE}`, borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', whiteSpace: 'nowrap', cursor: 'pointer'}

  return (
    <>
    <div ref={scroller} data-canvas data-phone={phone} onPointerDownCapture={closePictures} style={{position: 'absolute', inset: 0, overflowX: phone === 'wide' && zoomedIn ? 'auto' : 'hidden', overflowY: 'auto', background: '#f4f4f4', paddingBottom: kbPad || (onPhone && asking ? 320 : undefined), boxSizing: 'border-box', overscrollBehavior: onPhone ? 'contain' : undefined}} onPointerDown={(e) => { if (e.target === e.currentTarget && live) clearAll() }}>
      <div data-page-wrap style={{position: 'relative', width: width * scale, height: pageH * scale, margin: onPhone ? '0 auto 140px' : '24px auto 96px', background: '#fff', outline: onPhone ? 'none' : `1px solid ${INK}`}}>
        <div ref={pageEl} data-page style={pageStyle}>
          {gridOn && (
            <>
              <div data-baseline data-step={BASELINE_STEP} data-first={Math.round(firstBase)} style={{position: 'absolute', left: 0, top: 0, width, height: pageH, zIndex: 0, backgroundImage: `linear-gradient(to bottom, #ffffff 0px, #ffffff ${BASELINE_STEP - 1}px, ${BASE_BLUE} ${BASELINE_STEP - 1}px, ${BASE_BLUE} ${BASELINE_STEP}px)`, backgroundSize: `100% ${BASELINE_STEP}px`, backgroundPosition: `0 ${phase}px`, pointerEvents: 'none'}} />
              {cols.map((x) => <div key={x} data-grid-column={x} style={{position: 'absolute', top: 0, left: x, width: 1, height: pageH, zIndex: 0, background: GRID_BLUE, pointerEvents: 'none'}} />)}
            </>
          )}
          {live && <div data-page-bg onPointerMove={bgMove} onPointerLeave={() => setHover(null)} onClick={bgClick} style={{position: 'absolute', left: 0, top: 0, width, height: pageH, zIndex: 1, background: 'none'}} />}
          {rows.map((r) => {
            const sec = secOf(r.key)
            const pad = padOf(r)
            return (
              <div key={r.key} data-row={r.key} data-kind={r.kind} data-edge={r.edge || undefined} data-panel={r.panel} style={{position: 'absolute', left: 0, top: r.y, width, height: r.h, zIndex: 1, pointerEvents: 'none'}}>
                {r.panel !== 'none' && <div data-panel-band style={{position: 'absolute', left: r.edge ? 0 : left, top: 0, width: r.edge ? width : room, height: r.h, background: r.panel === 'dark' ? INK : '#f4f4f4'}} />}
                {stripped(r, !!drag?.moved && drag.rowKey === r.key, r.items.map((it) => {
                  const isPicked = picks.some((p) => p.rowKey === r.key && p.itemKey === it.key)
                  const dragging = drag?.moved && drag.kind === 'item' && drag.itemKey === it.key
                  const rowDrag = drag?.moved && drag.kind === 'row' && drag.rowKey === r.key
                  const dx = dragging || rowDrag ? drag!.dx : 0
                  const dy = dragging || rowDrag ? drag!.dy : 0
                  return (
                    <div key={it.key} data-item={it.key} data-kind={it.kind} data-picked={isPicked || undefined}
                      onPointerDown={(e) => {
                        if (!live) return
                        titleDown.current = !editing && !!(e.target as HTMLElement).closest('[data-title-area]')
                        const idle = {kind: 'item' as const, rowKey: r.key, itemKey: it.key, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, moved: false, drop: null}
                        /* on a phone only a picked piece takes the finger; any other lets the page scroll */
                        if (onPhone && !isPicked) { dragRef.current = idle; return }
                        if ((r as any).loose) startDrag(e, 'loose', r.key, it.key)
                        else if (r.kind === 'block') startDrag(e, 'row', r.key, it.key) // a block is its whole row
                        else if (it.kind === 'image' || it.kind === 'video') startDrag(e, 'item', r.key, it.key)
                        else if (onPhone) startDrag(e, 'row', r.key, it.key)
                        else dragRef.current = idle
                      }}
                      onPointerMove={(e) => {
                        if (onPhone && !isPicked) { const d = dragRef.current; if (d && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > TAP_PX) dragRef.current = null; return }
                        if (it.kind === 'image' || it.kind === 'video' || (r as any).loose || onPhone) moveDrag(e)
                      }}
                      onPointerUp={(e) => { if (live) endDrag(e, r, it) }}
                      onClick={() => { const t = emptyTapped.current; emptyTapped.current = null; if (t) askPicture(t.rowKey, t.itemKey) }}
                      onDoubleClick={(e) => typeAt(e, r, it)}
                      onPointerCancel={() => { dragRef.current = null; setDrag(null) }}
                      onDragOver={api && r.kind === 'pictures' && it.kind === 'image' ? (e) => e.preventDefault() : undefined}
                      onDrop={api && r.kind === 'pictures' && it.kind === 'image' ? (e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) api.onFile(r.key, it.key, f) } : undefined}
                      style={{position: 'absolute', left: it.x, top: pad + (it.y ?? 0), width: it.w, ...(typingIn(r, it) ? {minHeight: it.h} : {height: it.h, overflow: r.type === 'buttonSection' || (onPhone && isPicked && it.kind === 'text') ? 'visible' as const : 'hidden' as const}), zIndex: dragging || rowDrag ? 60 : typingIn(r, it) ? 8 : 2, pointerEvents: 'auto', transform: dx || dy ? `translate(${dx}px, ${dy}px)` : undefined, cursor: live && !onPhone && (it.kind === 'image' || it.kind === 'video' || (r as any).loose) ? 'grab' : undefined, touchAction: onPhone && !isPicked ? 'pan-x pan-y' : 'none', userSelect: onPhone && !typingIn(r, it) ? 'none' : undefined, WebkitUserSelect: onPhone && !typingIn(r, it) ? 'none' : undefined, WebkitTouchCallout: onPhone ? 'none' : undefined}}>
                      {face(r, it, sec)}
                      {onPhone && isPicked && !editing && !(drag?.moved && !dragging && !rowDrag) && <span data-pick style={{position: 'absolute', inset: it.kind === 'text' ? -8 : 0, boxSizing: 'border-box', border: `3px solid ${r.panel === 'dark' ? '#c3cde8' : NAVY}`, pointerEvents: 'none', zIndex: 3}} />}
                    </div>
                  )
                }))}
              </div>
            )
          })}

          {/* Add to the row: strips in the margin beside rows with a picture and fewer than 4 items, never Edge to edge */}
          {live && !drag && !onPhone && rows.filter((r) => r.kind === 'pictures' && !r.edge && r.items.length < 4 && r.items.some((i) => i.kind !== 'text')).flatMap((r) =>
            (['start', 'end'] as const).map((end) => (
              <button key={`${r.key}-${end}`} type="button" data-add-to-row={`${r.key}:${end}`} aria-label="Add to the row" onClick={() => api!.onAddToRow(r.key, end)}
                style={{position: 'absolute', left: end === 'start' ? 4 : width - 4 - STRIP, top: r.y + padOf(r), width: STRIP, height: r.h - 2 * padOf(r), zIndex: 20, margin: 0, padding: 0, border: 0, borderRadius: 0, background: '#e6e6e6', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', cursor: 'pointer'}}>
                <Plus />
              </button>
            )))}

          {live && !onPhone && shownHint && !drag && !asking && <div data-place-here aria-label="Place here" style={{position: 'absolute', left: shownHint.x, top: shownHint.y, width: shownHint.w, height: shownHint.h, zIndex: 2, boxSizing: 'border-box', border: `2px dashed ${GRID_BLUE}`, pointerEvents: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Plus /></div>}
          {live && !onPhone && asking && <div data-place-here style={{position: 'absolute', left: asking.x, top: asking.y, width: asking.w, height: asking.h, zIndex: 2, boxSizing: 'border-box', border: `2px dashed ${GRID_BLUE}`, pointerEvents: 'none'}} />}
          {live && !onPhone && asking && <Chooser hasForm={hasForm} x={asking.x + 12} y={asking.y + 12} onCancel={() => setAsking(null)} onChoose={choose} />}

          {/* the pick: navy outline, its left strip to move a row, Change image, and the bar above it */}
          {live && !onPhone && !drag?.moved && picks.length > 1 && picks.map((p) => { const r = rowOf(p.rowKey); const it = r?.items.find((i) => i.key === p.itemKey); return r && it ? <div key={`${p.rowKey}:${p.itemKey}`} data-pick style={{position: 'absolute', left: it.x, top: r.y + padOf(r), width: it.w, height: it.h, boxSizing: 'border-box', border: `3px solid ${NAVY}`, zIndex: 6, pointerEvents: 'none'}} /> : null })}
          {live && !onPhone && pickedItem && pickedRow && (
            <>
              {!drag?.moved && <div data-pick style={{position: 'absolute', left: pickedItem.x, top: pickedRow.y + padOf(pickedRow), width: pickedItem.w, height: pickedItem.h, boxSizing: 'border-box', border: `3px solid ${NAVY}`, zIndex: 6, pointerEvents: 'none'}} />}
              <div data-row-handle title="Move" onPointerDown={(e) => startDrag(e, 'row', pickedRow.key, pickedItem.key)} onPointerMove={moveDrag} onPointerUp={(e) => endDrag(e, pickedRow, pickedItem)} onPointerCancel={() => { dragRef.current = null; setDrag(null) }}
                style={{position: 'absolute', left: pickedItem.x, top: pickedRow.y + padOf(pickedRow), width: HANDLE, height: pickedItem.h, background: NAVY, zIndex: 7, cursor: 'grab', touchAction: 'none'}} />
              {!drag?.moved && pickedItem.kind === 'image' && pickedRow.kind === 'pictures' && (
                <button type="button" data-change-image onClick={() => askPicture(pickedRow.key, pickedItem.key)} style={{position: 'absolute', left: pickedItem.x + HANDLE + 12, top: pickedRow.y + padOf(pickedRow) + pickedItem.h - 52, zIndex: 8, height: 40, padding: '0 14px', background: NAVY, color: '#fff', border: '2px solid #fff', borderRadius: 0, font: '700 14px "Inter Tight", sans-serif', cursor: 'pointer'}}>Change image</button>
              )}
              {!drag?.moved && <div data-bar onPointerDown={(e) => e.stopPropagation()} style={{position: 'absolute', left: Math.max(4, Math.min(pickedItem.x, width - 420)), top: barTop, zIndex: 70, display: 'flex', alignItems: 'center', background: NAVY, height: 40, border: `2px solid ${NAVY}`, boxSizing: 'content-box'}}>
                {pickedRow.kind === 'pictures' && pickedItem.kind === 'video' ? (
                  <VideoSettings item={itemOf(secOf(pickedRow.key), pickedItem.key)} onSet={(f, v) => api!.onSetItem?.(pickedRow.key, pickedItem.key, f, v)} onPoster={() => askPicture(pickedRow.key, pickedItem.key, true)} onEdit={() => api!.onEditItem?.(pickedRow.key, pickedItem.key)} />
                ) : pickedRow.kind === 'pictures' ? (
                  <>
                    <button type="button" data-bar-edge aria-pressed={pickedRow.edge} style={pickedRow.edge ? {...barBtn, background: '#fff', color: NAVY} : barBtn} onClick={() => api!.onSetRow(pickedRow.key, 'edgeToEdge', !pickedRow.edge)}>Edge to edge</button>
                    {canWide && <button type="button" data-bar-wide aria-pressed={!!pickedRow.wide} style={pickedRow.wide ? {...barBtn, background: '#fff', color: NAVY} : barBtn} onClick={() => api!.onSetRow(pickedRow.key, 'wide', !pickedRow.wide)}>Full width</button>}
                    <button type="button" data-bar-panel style={barBtn} onClick={() => api!.onSetRow(pickedRow.key, 'panel', PANELS[(PANELS.indexOf(pickedRow.panel) + 1) % 3])}>Panel {pickedRow.panel[0].toUpperCase() + pickedRow.panel.slice(1)}</button>
                  </>
                ) : pickedRow.kind === 'block' && hasEdit(pickedRow.type) ? (
                  <button type="button" data-bar-edit style={barBtn} onClick={() => api!.onEditBlock(pickedRow.key)}>Edit</button>
                ) : null}
                <button type="button" data-bar-remove style={{...barBtn, borderRight: 0}} onClick={() => { api!.onRemove(pickedRow.key, pickedRow.kind === 'pictures' ? pickedItem.key : null); setPicked(null) }}>Remove</button>
              </div>}
            </>
          )}

          {/* while dragging: where it would land */}
          {drag?.moved && dropRow && <div data-drop-row style={{position: 'absolute', left: 0, top: dropRow.y, width, height: dropRow.h, boxSizing: 'border-box', border: `3px solid ${NAVY}`, zIndex: 55, pointerEvents: 'none'}} />}
          {drag?.moved && drag.drop?.kind === 'new' && <div data-drop-line style={{position: 'absolute', left, width: room, height: 4, top: dropLineY(rows, drag), background: NAVY, zIndex: 55, pointerEvents: 'none'}} />}
        </div>
        {/* a phone: the pluses at finger size, whatever the page's scale; the chooser opens under the one tapped */}
        {live && onPhone && (
          <div data-pluses style={{position: 'absolute', left: 0, top: 0, width: width * scale, height: pageH * scale, zIndex: 40, pointerEvents: 'none'}}>
            {spots.map((sp) => (
              <button key={sp.key} type="button" data-add-zone data-plus-spot={sp.kind} data-plus-open={asking && sp.at === asking.at ? '' : undefined} aria-label={sp.aria} onPointerDown={(e) => e.stopPropagation()} onClick={sp.go}
                style={{position: 'absolute', left: Math.round(sp.cx - sp.w / 2), top: Math.round(sp.cy - sp.h / 2), width: sp.w, height: sp.h, margin: 0, padding: 0, border: sp.bar ? `2px dashed ${GRID_BLUE}` : 0, borderRadius: 0, background: sp.bar ? '#fff' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto', cursor: 'pointer', touchAction: 'manipulation'}}>
                <span style={{display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fff', width: sp.bar ? 24 : 32, height: sp.bar ? 24 : sp.key.startsWith('row') ? 28 : 20}}><Plus /></span>
              </button>
            ))}
            {asking && <div style={{pointerEvents: 'auto'}}><Chooser hasForm={hasForm} reveal x={8} y={Math.round((asking.y + asking.h / 2) * scale) + 28} onCancel={() => setAsking(null)} onChoose={choose} /></div>}
          </div>
        )}
        {/* a picked Button or Embed: what it is made of, under it, at its own size whatever the page's scale */}
        {live && !drag?.moved && picks.length === 1 && pickedRow && pickedItem && hasFields(pickedRow.type) && api?.onSetBlock && (() => {
          const w = Math.min(360, width * scale - 16)
          const under = (pickedRow.y + pickedItem.h) * scale + 8 + (!onPhone && barTop > pickedRow.y ? 48 : 0)
          return <BlockFields key={pickedRow.key} item={secOf(pickedRow.key)} x={Math.max(8, Math.min(pickedItem.x * scale, width * scale - w - 8))} y={Math.round(under)} width={w} focus={fresh === pickedRow.key} onTyping={setTypingField} onChange={(next) => { if (next._type !== pickedRow.type) setPicks([]); api.onSetBlock!(pickedRow.key, next) }} />
        })()}
        {actions && slot && createPortal(actions, slot)}
        {zoomOut && !onPhone && api && <button type="button" data-zoom-back aria-label="Zoom back in here" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); api.onZoomIn((e.clientY - b.top) / scale, scroller.current) }} style={{position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', zIndex: 90, margin: 0, padding: 0, border: 0, background: 'none', cursor: 'zoom-in'}} />}
      </div>
    </div>
    {asked && api && <Pictures phone={onPhone} onClose={closePictures} onPick={(id) => (asked.poster ? api.onPoster?.(asked.rowKey, asked.itemKey, id) : api.onImage(asked.rowKey, asked.itemKey, id))} />}
    </>
  )
}

/* The line a dragged row or picture would land on: between the rows it would sit between. */
function dropLineY(rows: RowBox[], d: Drag): number {
  const drop = d.drop as {kind: 'new'; at: number}
  const rest = rows.filter((r) => !(d.kind === 'row' ? r.key === d.rowKey : r.key === d.rowKey && r.items.length === 1))
  const at = Math.min(drop.at, rest.length)
  if (at >= rest.length) return rest.length ? rest[rest.length - 1].y + rest[rest.length - 1].h + 22 : TOP
  return rest[at].y - 26
}
