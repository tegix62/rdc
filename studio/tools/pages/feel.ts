/*
  PAGES: how the editor feels in the hand ("Steps", Chris 22 Dec). A dragged piece is always at a place on the grid and
  leans toward the hand before each step; the others slide out of its way, but one not pushed yet holds until the hand
  has pulled PULL px further, giving a little meanwhile. All of it is thin lines and short moves: 120ms, none for those who
  ask for reduced motion. Nothing is drawn over a block to say where a piece will land: it is already there.
*/
export const PULL = 34
const LEAN = 40
const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v))

/** Where a piece is drawn, and the boxes (by id) that stand lower for it. */
export interface Spot {x: number; y: number; w: number; pushed: string[]}
/** A drag so far: the spot it holds, and, while others hold it back, where the hand was when they began to. */
export interface Hold<T extends Spot> {now: T; held: {dx: number; dy: number; ids: string[]} | null}

const same = (a: Spot, b: Spot) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) < 1

/** The drag after the hand moved to `hand` (page px from where it began). `aim` gives the spot nearest a place; `scale` is the page's. */
export function step<T extends Spot>(d: Hold<T>, start: Spot, hand: {dx: number; dy: number}, aim: (x: number, y: number) => T, scale = 1): Hold<T> {
  const {dx, dy} = hand
  const t = aim(start.x + dx, start.y + dy)
  if (same(t, d.now)) return {now: d.now, held: null}
  const fresh = (s: T) => s.pushed.filter((id) => !d.now.pushed.includes(id))
  const ids = fresh(t)
  if (!ids.length) return {now: t, held: null}
  const from = d.held ?? {dx, dy}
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

const NAVY = '#002885'
/** Words have no edge of their own: their frame stands this far off them. */
export const OFF = 12
/** `--px` is one pixel of the screen, whatever the page is scaled to. */
export const FEEL_CSS = `
[data-pick]{border-width:calc(1.5*var(--px,1px))!important}
[data-item]{transition:left .12s ease-out,top .12s ease-out,width .12s ease-out,height .12s ease-out,transform .09s ease-out,translate .07s ease-out}
[data-row]{transition:top .12s ease-out,transform .12s ease-out}
[data-grab]:active{translate:-3px -4px;box-shadow:5px 6px 0 ${NAVY}}
[data-grab][data-words]:active{box-shadow:0 0 0 ${OFF}px #fff,0 0 0 calc(${OFF}px + var(--px,1px)) ${NAVY},5px 6px 0 calc(${OFF}px + var(--px,1px)) ${NAVY}}
@media(hover:hover){[data-hover] [data-item]:hover,[data-hover] [data-cell]:hover{outline:var(--px,1px) solid #8fa5e6}[data-hover] [data-words]:hover{outline-offset:${OFF}px}}
[data-still] [data-item],[data-still] [data-row]{transition:none}
@media(prefers-reduced-motion:reduce){[data-item],[data-row]{transition:none}}
`
