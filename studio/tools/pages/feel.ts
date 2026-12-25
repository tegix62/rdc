/*
  PAGES: how the editor feels in the hand ("Steps", Chris 22 Dec). A dragged piece is always at a place on the grid and
  leans toward the hand before each step; the others slide out of its way, but one not pushed yet holds until the hand
  has pulled PULL px further, giving a little meanwhile. All of it is thin lines and short moves: 120ms, none for those who
  ask for reduced motion. Nothing is drawn over a block to say where a piece will land: it is already there.
*/
import {useLayoutEffect, useRef, useState} from 'react'
import type {RefObject} from 'react'
import {NAVY} from '../look'

export const PULL = 34
const LEAN = 40
const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v))

/** Where a piece is drawn, and the boxes (by id) that stand lower for it. */
export interface Spot {x: number; y: number; w: number; pushed: string[]}
/** A drag so far: the spot it holds, and, while others hold it back, where the hand was when they began to. */
export interface Hold<T extends Spot> {now: T; held: {dx: number; dy: number; ids: string[]} | null}

const same = (a: Spot, b: Spot) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) < 1

/** The drag after the hand moved to `hand` (page px from where it began). `aim` gives the spot nearest a place; `scale` is the page's; `was`: where the hand was before this move, so a quick flick counts whole. */
export function step<T extends Spot>(d: Hold<T>, start: Spot, hand: {dx: number; dy: number}, aim: (x: number, y: number) => T, scale = 1, was: {dx: number; dy: number} = hand): Hold<T> {
  const {dx, dy} = hand
  const t = aim(start.x + dx, start.y + dy)
  if (same(t, d.now)) return {now: d.now, held: null}
  const fresh = (s: T) => s.pushed.filter((id) => !d.now.pushed.includes(id))
  const ids = fresh(t)
  if (!ids.length) return {now: t, held: null}
  const from = d.held ?? was
  /* held one way it still slides the other, and only the way it is held counts as pulling */
  const down = aim(d.now.x, start.y + dy)
  const freeDown = !fresh(down).length
  const across = freeDown ? null : aim(start.x + dx, d.now.y)
  const freeAcross = !!across && !fresh(across).length
  const px = freeAcross ? 0 : dx - from.dx
  const py = freeDown ? 0 : dy - from.dy
  if (Math.hypot(px, py) * scale >= PULL) return {now: t, held: null}
  return {now: freeDown ? down : freeAcross ? across! : d.now, held: {dx: freeAcross ? dx : from.dx, dy: freeDown ? dy : from.dy, ids}}
}

/* more the further the hand is, but less and less: the next place can be far off, and the piece still answers */
const soft = (v: number) => (LEAN * v) / (Math.abs(v) + 170)
/** How far a piece leans off its spot toward the hand, page px. */
export const lean = (now: Spot, start: Spot, hand: {dx: number; dy: number}, scale = 1) => ({
  x: soft((start.x + hand.dx - now.x) * scale) / scale, y: soft((start.y + hand.dy - now.y) * scale) / scale,
})
/** What is leaned on gives a little. */
export const give = (held: {dx: number; dy: number}, hand: {dx: number; dy: number}, scale = 1) => ({x: lim((hand.dx - held.dx) * 0.12, 4 / scale), y: 6 / scale})

const LINE = 24
/** Words lean only by whole lines: wherever they are, they stand on one. */
export const onLine = (y: number) => Math.round(y / LINE) * LINE
/**
 * The box of words is their column, filled: its sides are the column's, where a picture's would be, its top is the line
 * above the first (level with the top of a picture beside it) and its bottom the line the last words stand on. No margin
 * anywhere (Chris: a margin makes them feel off the grid), and no line down the sides, against the letters. `first` is
 * where the first line of body text stands.
 */
export const ruled = (first: number, h: number) => { const top = first - LINE; return {top, height: Math.floor((h - top + 1) / LINE) * LINE} }

/* --page and --mark are set on a piece that stands on a case study's colour: pale fills would hide its words there */
/** `--px` is one pixel of the screen, whatever the page is scaled to; `--first` where the first line of a piece's words stands. */
const LINES = (color: string) => `background-image:repeating-linear-gradient(to bottom,transparent 0 calc(${LINE}px - var(--px,1px)),${color} calc(${LINE}px - var(--px,1px)) ${LINE}px)!important;background-position:0 var(--first,0px)!important;background-size:100% ${LINE}px!important`
const FILL = (color: string) => `content:'';position:absolute;left:0;right:0;top:var(--rule-top);height:var(--rule-h);z-index:-1;background:${color}`
export const FEEL_CSS = `
[data-pick]{border-width:calc(1.5*var(--px,1px))!important}
[data-typing]>*{margin:0;min-height:24px}
[data-typing]>*+*{margin-top:var(--gap)}
[data-words-lines] [data-para][data-list]{display:list-item;margin-left:40px!important;list-style:disc outside}
[data-words-lines] [data-para][data-list=number]{list-style-type:decimal}
[data-words-lines] :not([data-list=number])+[data-list=number],[data-words-lines] [data-list=number]:first-child{counter-set:list-item 1}
[data-words-lines] [data-list]+[data-list]{margin-top:0!important}
[data-words-lines] [data-para][data-h]{font:700 16px/24px "Inter Tight Variable","Inter Tight",sans-serif;color:var(--head,inherit)}
[data-item][data-words],[data-item][data-typed]{overflow:visible!important}
[data-item]{transition:left .12s ease-out,top .12s ease-out,width .12s ease-out,height .12s ease-out,transform .09s ease-out,translate .07s ease-out}
[data-row]{transition:top .12s ease-out,transform .12s ease-out}
[data-grab]:active{translate:-3px -4px;box-shadow:5px 6px 0 var(--mark,${NAVY})}
[data-grab][data-words]:active{translate:none;box-shadow:none}
[data-item][data-words][data-picked]::after,[data-item][data-typed]::after,[data-grab][data-words]:active::after{${FILL('var(--page,#dfe7fa)')}}
[data-grab][data-words]:active::after{box-shadow:5px 6px 0 var(--mark,${NAVY})}
[data-item][data-words][data-picked]>:first-child,[data-item][data-typed]>*,[data-grab][data-words]:active>:first-child{background-color:transparent!important}
[data-cell][data-words][data-selected]{background:#dfe7fa!important}
[data-grid]>[data-cell]{transition:transform .09s ease-out,translate .07s ease-out}
[data-cell][data-grab]:active{box-shadow:5px 6px 0 ${NAVY}!important}
[data-cell][data-grab][data-words]:active::after{content:none}
[data-pick="words"]{border-left-width:0!important;border-right-width:0!important}
[data-moving] [data-item][data-words] [data-words-lines]{${LINES('var(--mark,#c3cde8)')}}
[data-item][data-words][data-picked] [data-words-lines],[data-item][data-words][data-grab]:active [data-words-lines]{${LINES('var(--mark,#8fa5e6)')}}
[data-tint] [data-typing] a{color:inherit}
@media(hover:hover){[data-hover] [data-item]:not([data-words]):hover,[data-hover] [data-cell]:not([data-words]):hover{outline:var(--px,1px) solid var(--mark,#8fa5e6)}[data-hover] [data-item][data-words]:not(:active):not([data-picked]):hover::after{${FILL('var(--page,#eef2fc)')}}[data-hover] [data-item][data-words]:hover>:first-child{background-color:transparent!important}[data-hover] [data-item][data-words]:hover [data-words-lines]{${LINES('var(--mark,#8fa5e6)')}}[data-hover] [data-cell][data-words]:not([data-selected]):hover{background:#eef2fc!important}}
[data-still] [data-item],[data-still] [data-row]{transition:none}
@media(prefers-reduced-motion:reduce){[data-item],[data-row]{transition:none}}
`

/**
 * Pieces placed by a CSS grid (a post's) slide to their new places as the others do by themselves: each child with a
 * `data-index` is drawn from where it was. `fresh` changing (another page, another width) places them with no slide.
 */
export function useSlide(root: RefObject<HTMLElement | null>, moved: unknown, fresh: string): void {
  const was = useRef<{fresh: string; at: Map<string, {x: number; y: number}>}>({fresh: '', at: new Map()})
  useLayoutEffect(() => {
    const at = new Map<string, {x: number; y: number}>()
    const still = was.current.fresh !== fresh || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    root.current?.querySelectorAll<HTMLElement>('[data-grid] > [data-index]').forEach((el) => {
      const now = {x: el.offsetLeft, y: el.offsetTop}
      const old = was.current.at.get(el.dataset.piece ?? '')
      at.set(el.dataset.piece ?? '', now)
      /* added to a slide still going, so one that is overtaken goes on from where it is */
      if (!still && old && (old.x !== now.x || old.y !== now.y)) el.animate?.([{translate: `${old.x - now.x}px ${old.y - now.y}px`}, {translate: '0px 0px'}], {duration: 120, easing: 'ease-out', composite: 'add'})
    })
    was.current = {fresh, at}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moved, fresh])
}

/* the scrolling area the page is drawn in, and its size as it changes */
export function useArea() {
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
  return {scroller, area}
}
