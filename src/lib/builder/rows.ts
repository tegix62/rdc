/*
  A PAGE AS ROWS, at the site's sizes (Pages builder, part 1). Only Studio uses this; the site does not.

  `pageRows(sections, width, viewport)` gives each section a box and each item in it a box, in whole pixels, as the
  site would draw them in a window of that size. Media rows use the site's own arithmetic (src/lib/measure.ts: the
  row ceilings and the plate height, at this window instead of the 1512x900 reference); nothing is copied from it.

  `width` is the window's width (the page in the tool is a window): the measure is roomAt(width) and an Edge to edge
  row runs the whole of `width`. `viewport` is that window's size, which decides the height ceilings (vh).
*/
import {GAP, PANEL_PAD, plateFitAt, roomAt, rowFill, rowMaxAt} from '../measure'
import {onlyText, textItemAspect, TEXT_ITEM} from '../rowText'
import {gatherLayout} from '../gather'
import {aspectNumber, cellAspect, hasSlots} from '../slotShape'
import {buttonWords} from '../button'
import {isLine} from '../blocks'
import {isOwnBlock, POST_LIST} from '../homeBlocks'
import {embedWidth, parseEmbed} from '../embed'
import {workHeight} from '../workRow'
import {videoShape} from '../video'

/* `y` is the item's top inside its row's content when it is not the row's top (a pair stacked on a phone). */
/* `cap` is what a caption under it takes, the space above it included; `h` is the picture alone. */
export interface RowItem {key: string; x: number; y?: number; w: number; h: number; cap?: number; kind: 'image' | 'video' | 'text'}
export interface RowBox {
  key: string
  kind: 'pictures' | 'text' | 'block'
  type: string
  y: number
  h: number
  /* A row of pictures with a heading: what the heading takes at its top. The panel and the pictures start under it. */
  head?: number
  edge: boolean
  wide?: boolean
  panel: 'none' | 'light' | 'dark'
  items: RowItem[]
  /* A strip on a phone (three or more in a row): its items run past the screen to this width and scroll sideways. */
  strip?: number
}

/* Between one row and the next: the site's --space-5. */
export const ROW_GAP = 48
/* The page starts this far down, as the mockup does. */
export const TOP = 48
/* The space between two columns of the grid, of its 58 units. */
const GUTTER_UNITS = 2
export const TEXT_MAX = 672 // .work-section--text: max-width 42rem
const TEXT_PX = 16
const TEXT_LH = 24
/* Words in a row beside pictures start this far under the pictures' top, so their first line stands on a line of the grid (06-case-study.css). */
export const ROW_TEXT_TOP = 7
/* Between two paragraphs: a whole line on a computer, so the words stay on the grid; the site's --space-2 on a phone. */
export const PARA_GAP = 24
export const PARA_GAP_PHONE = 16

const ASSET = /^image-[A-Za-z0-9]+-(\d+)x(\d+)-[a-z0-9]+$/

/** width / height of a picture from its asset reference, or null. */
function refAspect(ref: unknown): number | null {
  const m = typeof ref === 'string' ? ASSET.exec(ref) : null
  return m && +m[2] > 0 ? +m[1] / +m[2] : null
}

export function itemKind(it: any): 'image' | 'video' | 'text' {
  return it?._type === TEXT_ITEM ? 'text' : it?._type === 'mediaVideo' ? 'video' : 'image'
}

/* A picture's shape from its asset; a video's as src/lib/video.ts knows it. */
export function itemAspect(it: any): number | null {
  if (it?._type === TEXT_ITEM) return null
  if (it?._type === 'mediaVideo') return videoShape(it)
  return refAspect(it?.image?.asset?._ref) ?? 4 / 5
}

export const plainText = (body: unknown): string =>
  (Array.isArray(body) ? body : []).map((b: any) => (Array.isArray(b?.children) ? b.children.map((c: any) => (typeof c?.text === 'string' ? c.text : '')).join('') : '')).join('\n')

/* How wide a word is, in type sizes, a little over what Gothic A1 and Arial take. */
const letters = (w: string): number => [...w].reduce((n, c) => n + (/[MWmw@%\u2014]/.test(c) ? 0.98 : /[A-Z&#]/.test(c) ? 0.76 : /[ijltfrI.,:;'|!()\[\]\/-]/.test(c) ? 0.4 : c > '\u2e7f' ? 1.05 : 0.6), 0)

/* How tall words are in a column of this width: a greedy wrap at half the type size per letter, and `gap` between paragraphs. */
export function textHeight(text: string, width: number, gap = PARA_GAP, px = TEXT_PX, lh = TEXT_LH): number {
  const per = Math.max(2, Math.floor(width / (px * 0.5)))
  let lines = 0
  for (const para of text.split('\n')) {
    let cur = 0
    let l = 1
    for (const w of para.split(' ')) {
      /* a word longer than the line goes on over the next ones, as the browser breaks it. With no spaces or short words to
         even it out its letters are counted one by one, on the wide side: a line too many is air, one too few covers what is below. */
      if (w.length > per) { const long = letters(w) * 2, whole = Math.ceil(long / Math.max(1, per - 2)), n = whole + (/[-\/?]/.test(w) ? Math.ceil(whole / 5) : 0) /* an address breaks early, at a dash or a slash */; l += (cur ? 1 : 0) + n - 1; cur = Math.max(0, Math.ceil(long) - (whole - 1) * (per - 2)) }
      else if (cur === 0) cur = w.length
      else if (cur + 1 + w.length <= per) cur += 1 + w.length
      else { l++; cur = w.length }
    }
    lines += l
  }
  return Math.max(1, lines) * lh + (text.split('\n').length - 1) * gap
}

/** The same for paragraphs as they are stored: the lines of one list stand under each other with no space between, 40px in; a
    quote is in from its line; a heading is bold, so fewer of its letters take a line. */
export function wordsHeight(body: unknown, width: number, gap = PARA_GAP): number {
  const all: any[] = Array.isArray(body) ? body : []
  if (all.every((b) => !b?.listItem && (b?.style ?? 'normal') === 'normal')) return textHeight(plainText(all), width, gap)
  const room = (b: any) => (b?.listItem ? width - LIST_IN : b?.style === 'blockquote' ? width - QUOTE_IN : /^h[1-6]$/.test(b?.style ?? '') ? width * 0.85 : width)
  return all.reduce((h, b, i) => h + (i && !(b?.listItem && all[i - 1]?.listItem === b.listItem) ? gap : 0) + textHeight(plainText([b]), room(b), gap), 0)
}
/** How far in a list's lines stand (the browser's own, which the site keeps). */
export const LIST_IN = 40
/** And a quote's: its line and the space after it (06-case-study.css). */
export const QUOTE_IN = 27

/** A Text block's heading as the site draws it: 16px bold (.t-h3), or 28px where it is the page's main heading (`pageHeading`,
    PageWhole.astro). Its type size, its line, and the space between it and the words under it. */
export const headType = (sec: any): {px: number; lh: number} => (sec?.pageHeading ? {px: 28, lh: 33.6} : {px: 16, lh: 19.2})
export const HEAD_GAP = 16
/** How far down a Text block's words start: its heading's lines and the space under them; nothing without a heading. */
export function headHeight(sec: any, width: number): number {
  if (!sec?.heading) return 0
  const {px, lh} = headType(sec)
  return Math.round(textHeight(String(sec.heading), width * 0.85, 0, px, lh) / lh) * lh + HEAD_GAP
}

/** A row's heading over its pictures (Sections.astro, .media-row__heading): 16px bold, 24px under it, 16 on a case study
    (`inBand`, .work-band__inner). */
export function rowHeadHeight(sec: any, width: number): number {
  if (!sec?.heading) return 0
  return Math.round(textHeight(String(sec.heading), width * 0.85, 0, 16, 19.2) / 19.2) * 19.2 + (sec.inBand ? 16 : 24)
}
/** A caption's words, a line for each paragraph; '' for none (as lib/caption.ts reads it). */
export const captionWords = (caption: unknown): string =>
  (typeof caption === 'string' ? caption : plainText(caption)).split('\n').map((l) => l.trim()).filter(Boolean).join('\n')
/** Between a picture and its caption (08-media.css). */
export const CAPTION_GAP = 8
/** What a caption adds under a picture or a video this wide. */
export function captionHeight(it: any, width: number): number {
  const words = it?._type === TEXT_ITEM ? '' : captionWords(it?.caption)
  return words ? textHeight(words, width, 0) + CAPTION_GAP : 0
}

export const setting = (v: unknown): string => (typeof v === 'string' ? v : (v as any)?.value ?? '')

function mediaRow(sec: any, width: number, viewport: {width: number; height: number}, roomIn?: number, pageGap?: number): Omit<RowBox, 'y'> {
  const items: any[] = (Array.isArray(sec.items) ? sec.items : []).filter((i: any) => i && typeof i._type === 'string')
  const n = items.length
  const edge = sec.edgeToEdge === true
  const panelSet = setting(sec.panel)
  const panel: RowBox['panel'] = panelSet === 'light' || panelSet === 'dark' ? panelSet : 'none'
  const pad = panel === 'none' ? 0 : PANEL_PAD
  const room = edge ? width : Math.min(roomIn ?? Infinity, roomAt(width))
  const inner = panel === 'none' ? room : room - 2 * pad
  /* The shapes: a picture's or video's own; a text item takes the average of the rest (src/lib/rowText.ts). */
  const known = items.map(itemAspect).filter((a): a is number => a !== null)
  const avg = textItemAspect(known)
  /* On a page the space between pictures is the grid's own (06-case-study.css, --gutter), so equal pictures end on lines;
     on a panel or Edge to edge it is the row's 24px. */
  const gap = edge || panel !== 'none' ? GAP : pageGap ?? Math.round((roomAt(width) * GUTTER_UNITS) / 58)
  const gaps = Math.max(0, n - 1) * gap
  let widths: number[]
  let k: number
  if (hasSlots(sec) && n > 0) {
    /* Equal slots (Layout fit or fill): the row takes the whole room, every slot the same width, at the row's one slot
       shape (src/lib/slotShape.ts, as the site's --cell-ar), and no height ceiling (06-case-study.css, has-slots). */
    /* On a panel the live site lets equal slots run the panel's full width (measured on Two Point Oh's Social Vids at
       1200, 1440 and 1512: the panel keeps its 32px above and below, none at the sides), so the tool does the same. */
    const w = Math.floor((room - gaps) / n)
    widths = items.map(() => w)
    k = Math.round(w / aspectNumber(cellAspect(sec, items)))
  } else {
    const ratios = items.map((i) => itemAspect(i) ?? avg)
    /* in a box of a layout the box says how wide the row is, so it fills it (03-blog.css, .layout-post__cell--pages); on a panel it keeps its ceiling */
    const boxed = roomIn !== undefined && !edge && panel === 'none'
    /* clips that play by themselves have no height limit on the site (Video.astro, data-autoplay), so a row of nothing
       but those shares its whole width; one alone stays as it was, since it is no wider than its own file */
    const playing = n > 1 && items.every((i) => i._type === 'mediaVideo' && i.videoPlayback === 'autoplay' && (i.videoSrc || i.videoFile || i.videoWebm))
    const ceiling = boxed || playing ? Infinity : n <= 1 ? plateFitAt(viewport.height) : rowMaxAt(n, viewport.height)
    const fill = rowFill(ratios, ceiling, gap, playing ? room : inner) // on a panel too, as equal slots do below
    const sum = ratios.reduce((a, b) => a + b, 0)
    const unit = sum > 0 ? Math.floor((fill.width - gaps) / sum) : 0
    widths = ratios.map((r) => Math.round(r * unit))
    k = unit
    if (boxed && sum > 0) { // to the pixel: the last piece takes what rounding leaves
      k = Math.round((room - gaps) / sum)
      widths[n - 1] = Math.round(room - gaps) - widths.slice(0, -1).reduce((a, b) => a + b, 0)
    }
  }
  const total = widths.reduce((a, b) => a + b, 0) + gaps
  let x = Math.round((width - total) / 2)
  const out: RowItem[] = items.map((it, i) => {
    const box = {key: String(it._key ?? i), x, w: widths[i], h: k, kind: itemKind(it)}
    x += widths[i] + gap
    return box
  })
  /* Words that outgrow their slot make the row taller (08-media.css). */
  let h = k
  if (onlyText(items)) h = 0 // words with no picture beside them are as tall as they are
  items.forEach((it, i) => {
    if (it._type === TEXT_ITEM) h = Math.max(h, ROW_TEXT_TOP + wordsHeight(it.body, Math.min(TEXT_MAX, widths[i])))
  })
  if (n === 0) h = 160
  /* a picture with a caption keeps its own height, and the caption stands under it */
  const caps = items.map((it, i) => captionHeight(it, widths[i]))
  const head = rowHeadHeight(sec, edge ? width : room)
  const tall = Math.max(h, ...caps.map((c) => (c ? k + c : 0)))
  return {key: String(sec._key), kind: 'pictures', type: sec._type, h: head + tall + 2 * pad, ...(head && {head}), edge, panel, wide: sec.wide === true, items: out.map((o, i) => (caps[i] ? {...o, h: k, cap: caps[i]} : {...o, h}))}
}

/** A Button's, an Embed's or the Contact form's size in a column this wide, as the site draws it (.button: 12px and 24px around a 24px line, its edges included). */
export function lineSize(sec: any, column: number): {w: number; h: number} {
  // The form's first step, read off the built site: its opening words take a third line in a narrow column.
  if (sec._type === 'contactFormSection') return {w: column, h: Math.max(column < 440 ? 528 : 504, sec.tall ?? 0)} // taller when its words are (Pages measures it)
  if (sec._type === POST_LIST) return {w: column, h: Math.max(1, sec.tall ?? 400)} // as tall as it is drawn
  if (sec._type === 'embed') {
    const e = parseEmbed(sec.code)
    return {w: Math.min(column, (e && embedWidth(sec.code)) || column), h: e?.height ?? 152}
  }
  const words = buttonWords(sec.label) || 'Button'
  const w = Math.min(column, Math.round(words.length * 8.6) + 48)
  return {w, h: textHeight(words, w - 47) + 24}
}

function box(sec: any, width: number, viewport: {width: number; height: number}, roomIn?: number, pageGap?: number): Omit<RowBox, 'y'> {
  const key = String(sec._key)
  const none = {edge: false, panel: 'none' as const}
  const room = Math.min(roomIn ?? Infinity, roomAt(width))
  if (sec._type === 'mediaRowSection') return mediaRow(sec, width, viewport, roomIn, pageGap)
  if (sec._type === 'textSection') {
    const w = Math.min(TEXT_MAX, room)
    const h = headHeight(sec, w) + wordsHeight(sec.body, w)
    return {key, kind: 'text', type: sec._type, h, ...none, items: [{key, x: Math.round((width - w) / 2), w, h, kind: 'text'}]}
  }
  if (isLine(sec._type)) {
    // a line of the words' own column: a button as wide as its words, a player as wide as it was made for
    // the form fills a layout's box from side to side (03-blog.css)
    const w = sec._type === 'contactFormSection' && roomIn !== undefined ? room : Math.min(TEXT_MAX, room)
    const own = lineSize(sec, w)
    return {key, kind: 'block', type: sec._type, h: own.h, ...none, items: [{key, x: Math.round((width - w) / 2), w: own.w, h: own.h, kind: 'image'}]}
  }
  const x = Math.round((width - room) / 2)
  if (isOwnBlock(sec._type)) {
    // Home's own pieces are as tall as they are drawn (`tall`, from the page); the row and the field run edge to edge
    const across = sec._type === 'homeRowSection' || sec._type === 'homeWorkSection'
    const h = Math.max(1, sec.tall ?? 400)
    return {key, kind: 'block', type: sec._type, h, ...none, items: [{key, x: across ? 0 : x, w: across ? width : room, h, kind: 'image'}]}
  }
  if (sec._type === 'gridSection') {
    // Mosaic: one window tall (no other rule).
    return {key, kind: 'block', type: sec._type, h: viewport.height, ...none, items: [{key, x, w: room, h: viewport.height, kind: 'image'}]}
  }
  if (sec._type === 'gatherSection') {
    const pieces = (Array.isArray(sec.pieces) ? sec.pieces : []).map((p: any, i: number) => ({id: String(p?._key ?? i), aspect: itemAspect(p?.image ? p : {image: p?.image ?? p}) ?? 1, kind: 'other' as const}))
    const h = sec.tall ?? (pieces.length ? Math.round(gatherLayout(pieces, {width: room, phone: false, viewportH: viewport.height}).height) : Math.round(room / 3))
    return {key, kind: 'block', type: sec._type, h, ...none, items: [{key, x, w: room, h, kind: 'image'}]}
  }
  if (sec._type === 'workSection') return {key, kind: 'block', type: sec._type, h: workHeight(room), ...none, items: [{key, x, w: room, h: workHeight(room), kind: 'image'}]}
  // Every other block (stat callout, achievements, icon tray, video hero): the site gives no height that does not
  // depend on its words, so it is drawn 3:2 of the measure.
  const h = Math.round(room / 1.5)
  return {key, kind: 'block', type: sec._type, h, ...none, items: [{key, x, w: room, h, kind: 'image'}]}
}

/** Each section as a box, tops in whole pixels, one below the next. Items sit inside the box (a Panel's padding is above them). */
/** `roomFor`: a section's own width when it sits in a box narrower than the measure (a loose piece); the row is then drawn inside it, as the site draws it. */
/** `pageGap`: the space between a row's pictures where it is not the grid's own (a post: 24px). */
export function pageRows(sections: unknown[], width: number, viewport: {width: number; height: number}, roomFor?: (key: string) => number | undefined, pageGap?: number): RowBox[] {
  const list = (Array.isArray(sections) ? sections : []).filter((s: any) => s && typeof s._type === 'string' && s._key)
  let y = TOP
  return list.map((sec: any) => {
    const b = box(sec, width, viewport, roomFor?.(String(sec._key)), pageGap)
    const h = Math.ceil(b.h)
    const out: RowBox = {...b, y, h}
    y += h + ROW_GAP
    return out
  })
}
