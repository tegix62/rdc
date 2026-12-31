/*
  A PAGE AS A PHONE DRAWS IT (Pages builder, part 4). Only Studio uses this; the site does not.

  `pageRowsPhone(sections, width, height)` gives each section a box and each item in it a box, as the site draws them
  at phone width (the rules inside `@media (max-width: 40rem)` in 06-case-study.css and 08-media.css). The numbers
  below were read off the built site at 390x844 (Chateau Seven, Two Point Oh, Hug a Mug, DumpStat, Adelante):

    - the column is the width less 16px each side (358 at 390), and a section follows the one above by 24px;
    - a lone picture runs the column at its own shape, capped by the plate height (76% of the screen);
    - a PAIR STACKS: each item the full column at its own shape, 24px between them;
    - THREE OR MORE are a STRIP: one shelf height for all (84% of the screen, at most 36rem = 576px), each picture its
      shape across it but never wider than 88% of the screen, 16px between them, 16px before the first, the row
      running past the screen edge and scrolling sideways; a rule under it adds 18px; a text item in a strip is 80%
      of the screen wide, at most 20rem;
    - a Panel keeps 24px of padding above and below (the sides do not count: a strip's items start at 16 either way);
    - Edge to edge runs the whole screen width, each picture at its own shape.

  Equal slots need nothing of their own here: the site takes the slot shape off on a phone, so a pair or strip of slots is
  drawn as any other (checked against the five case studies at 390x844).

  A caption stands under its picture and takes its room, and a row's heading stands over the row.

  Not matched, and said so: An Edge to edge pair or strip is drawn by the same rules as any pair or
  strip (no sample on the site to read it from).
*/
import {gatherLayout} from '../gather'
import {textItemAspect, TEXT_ITEM} from '../rowText'
import {isLine} from '../blocks'
import {isOwnBlock} from '../homeBlocks'
import {workHeight} from '../workRow'
import {aspectNumber, cellAspect, hasSlots} from '../slotShape'
import {itemAspect, itemKind, setting, wordsHeight, headHeight, rowHeadHeight, captionHeight, lineSize, PARA_GAP_PHONE} from './rows'
import type {RowBox, RowItem} from './rows'

export const PHONE_MARGIN = 16
export const PHONE_GAP = 24
export const PHONE_TOP = 24
const PANEL_PAD = 24
const STRIP_GAP = 16
const STRIP_RULE = 18
const SHELF_MAX = 576 // 36rem
const TEXT_MAX = 672

type Box = Omit<RowBox, 'y'>

function mediaRow(sec: any, width: number, height: number): Box {
  const items: any[] = (Array.isArray(sec.items) ? sec.items : []).filter((i: any) => i && typeof i._type === 'string')
  const n = items.length
  const edge = sec.edgeToEdge === true
  const panelSet = setting(sec.panel)
  const panel: RowBox['panel'] = panelSet === 'light' || panelSet === 'dark' ? panelSet : 'none'
  const pad = panel === 'none' ? 0 : PANEL_PAD
  const column = width - 2 * PHONE_MARGIN
  const room = edge ? width : column
  const inner = panel === 'none' ? room : room - 2 * pad
  const known = items.map(itemAspect).filter((a): a is number => a !== null)
  const avg = textItemAspect(known)
  const aspectOf = (it: any) => itemAspect(it) ?? avg
  const isText = (it: any) => it._type === TEXT_ITEM
  const wordsH = (it: any, w: number) => wordsHeight(it.body, w, PARA_GAP_PHONE)
  const base = {key: String(sec._key), kind: 'pictures' as const, type: sec._type, edge, panel, wide: sec.wide === true}
  const x0 = Math.round((width - inner) / 2)
  const head = rowHeadHeight(sec, edge ? width : column)
  const headed = head ? {head} : {}
  if (n === 0) return {...base, ...headed, h: head + 160, items: []}

  /* three or more: a strip */
  if (n >= 3) {
    const shelf = Math.min(0.84 * height, SHELF_MAX)
    const cap = 0.88 * width
    let x = PHONE_MARGIN
    const out: RowItem[] = items.map((it, i) => {
      const text = isText(it)
      const ar = aspectOf(it)
      const h = text ? wordsH(it, Math.min(0.8 * width, 320)) : Math.round(Math.min(shelf, cap / ar))
      const w = text ? Math.floor(Math.min(0.8 * width, 320)) : Math.round(h * ar)
      const under = captionHeight(it, w)
      const box: RowItem = {key: String(it._key ?? i), x, w, h, ...(under && {cap: under}), kind: itemKind(it)}
      x += w + STRIP_GAP
      return box
    })
    const content = Math.max(...out.map((o) => o.h + (o.cap ?? 0)))
    return {...base, ...headed, h: head + content + 2 * pad + STRIP_RULE, items: out, strip: x - STRIP_GAP + PHONE_MARGIN}
  }

  /* one: its own shape, the plate height its ceiling (a picture across the whole screen has none) */
  /* two: stacked, each the full column at its own shape */
  let y = 0
  const out: RowItem[] = items.map((it, i) => {
    const text = isText(it)
    /* one alone keeps its slot shape on a phone too; a pair is stacked at its own shapes (06-case-study.css) */
    const ar = !text && n === 1 && hasSlots(sec) ? aspectNumber(cellAspect(sec, items)) : aspectOf(it)
    const w = text ? inner : n === 1 && !edge ? Math.min(inner, Math.floor(0.76 * height * ar)) : inner
    const h = text ? wordsH(it, w) : Math.round(w / ar)
    const cap = captionHeight(it, w)
    const box: RowItem = {key: String(it._key ?? i), x: edge ? 0 : Math.round(x0 + (inner - w) / 2), y: y || undefined, w, h, ...(cap && {cap}), kind: itemKind(it)}
    y += h + cap + PHONE_GAP
    return box
  })
  const total = y - PHONE_GAP
  return {...base, ...headed, h: head + total + 2 * pad, items: out}
}

function box(sec: any, width: number, height: number): Box {
  const key = String(sec._key)
  const none = {edge: false, panel: 'none' as const}
  const column = width - 2 * PHONE_MARGIN
  if (sec._type === 'mediaRowSection') return mediaRow(sec, width, height)
  if (sec._type === 'textSection') {
    const w = Math.min(TEXT_MAX, column)
    const h = headHeight(sec, w) + wordsHeight(sec.body, w, PARA_GAP_PHONE)
    return {key, kind: 'text', type: sec._type, h, ...none, items: [{key, x: PHONE_MARGIN, w, h, kind: 'text'}]}
  }
  if (isLine(sec._type)) {
    // a line of the words' own column: a button as wide as its words, a player as wide as it was made for
    const w = Math.min(TEXT_MAX, column)
    const own = lineSize(sec, w)
    return {key, kind: 'block', type: sec._type, h: own.h, ...none, items: [{key, x: PHONE_MARGIN, w: own.w, h: own.h, kind: 'image'}]}
  }
  if (isOwnBlock(sec._type)) {
    const across = sec._type === 'homeRowSection' || sec._type === 'homeWorkSection'
    const tall = Math.max(1, sec.tall ?? 400)
    return {key, kind: 'block', type: sec._type, h: tall, ...none, items: [{key, x: across ? 0 : PHONE_MARGIN, w: across ? width : column, h: tall, kind: 'image'}]}
  }
  let h: number
  if (sec._type === 'gridSection') h = height
  else if (sec._type === 'workSection') h = workHeight(column, 2)
  else if (sec._type === 'gatherSection') {
    const pieces = (Array.isArray(sec.pieces) ? sec.pieces : []).map((p: any, i: number) => ({id: String(p?._key ?? i), aspect: itemAspect(p?.image ? p : {image: p?.image ?? p}) ?? 1, kind: 'other' as const}))
    h = sec.tall ?? (pieces.length ? Math.round(gatherLayout(pieces, {width: column, phone: true, viewportH: height}).height) : Math.round(column / 3))
  } else h = Math.round(column / 1.5)
  return {key, kind: 'block', type: sec._type, h, ...none, items: [{key, x: PHONE_MARGIN, w: column, h, kind: 'image'}]}
}

/** Each section as a box, one below the next, as a phone `width` x `height` draws it. */
export function pageRowsPhone(sections: unknown[], width: number, height = 844): RowBox[] {
  const list = (Array.isArray(sections) ? sections : []).filter((s: any) => s && typeof s._type === 'string' && s._key)
  let y = PHONE_TOP
  return list.map((sec: any) => {
    const b = box(sec, width, height)
    const h = Math.ceil(b.h)
    const out: RowBox = {...b, y, h}
    y += h + PHONE_GAP
    return out
  })
}
