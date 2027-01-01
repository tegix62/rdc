/*
  PRESENT: a room's pages full screen, one at a time. The drawing is renderPresent (render.ts); this is what moves it, one
  piece for the client's room and the Studio: arrow keys, space, a click or tap, a swipe, and Escape.

  A click on the left quarter goes back, anywhere else on; a button, a link, a box or a sketch keeps its own press. On a
  phone held upright the page is turned on its side (room.css), so its left edge is the top of the screen.
*/
export type PresentMove = 'next' | 'prev' | 'first' | 'last' | 'close';
export type Present = {
  move: (m: PresentMove) => void;
  /** the window changed shape: draw again */
  draw: () => void;
  /** something is open over the page (a sketch shown large): the keys are its own */
  busy?: () => boolean;
};

/** The page shape that fills more of this window: 3:2 pages for a squarer one. A phone held upright is turned, so its long side counts. */
export const presentFormat = (w: number, h: number): 'wide' | 'standard' => {
  const r = turned(w, h) ? h / w : w / h;
  return r < 1.65 ? 'standard' : 'wide';
};
export const turned = (w: number, h: number): boolean => w < 700 && h > w;

export function keyMove(e: {key: string; shiftKey?: boolean}): PresentMove | null {
  switch (e.key) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': return 'next';
    case ' ': return e.shiftKey ? 'prev' : 'next';
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': return 'prev';
    case 'Home': return 'first';
    case 'End': return 'last';
    case 'Escape': return 'close';
    default: return null;
  }
}

/** Where a move lands, kept on the pages there are; `close` has no page. */
export const moveTo = (at: number, count: number, m: Exclude<PresentMove, 'close'>): number =>
  Math.max(0, Math.min(count - 1, m === 'next' ? at + 1 : m === 'prev' ? at - 1 : m === 'first' ? 0 : count - 1));

/** A finger's travel: left or up is on, right or down is back; a short one is a tap. */
export function swipeMove(dx: number, dy: number): 'next' | 'prev' | null {
  const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
  return Math.abs(d) < 40 ? null : d < 0 ? 'next' : 'prev';
}

const OWN = 'button,a,input,textarea,select,iframe,[contenteditable]';
const IDLE_MS = 2500;

export function attachPresent(doc: Document, on: Present): () => void {
  const win = doc.defaultView!;
  const page = (t: EventTarget | null) => (t as Element | null)?.closest?.('.room-present') ?? null;
  const key = (e: KeyboardEvent) => {
    if (on.busy?.() || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input,textarea,select')) return;
    // a button under the keyboard takes the space bar
    if (e.key === ' ' && (e.target as Element).closest?.('button,a')) return;
    const m = keyMove(e);
    if (!m) return;
    e.preventDefault();
    on.move(m);
  };
  let from: {x: number; y: number} | null = null;
  let swiped = 0;
  const down = (e: TouchEvent) => { from = e.touches.length === 1 && page(e.target) ? {x: e.touches[0].clientX, y: e.touches[0].clientY} : null; };
  const up = (e: TouchEvent) => {
    if (!from || on.busy?.()) return;
    const t = e.changedTouches[0], m = swipeMove(t.clientX - from.x, t.clientY - from.y);
    from = null;
    if (!m) return;
    swiped = Date.now();
    if (e.cancelable) e.preventDefault(); // the tap that would follow
    on.move(m);
  };
  const click = (e: MouseEvent) => {
    if (on.busy?.() || !page(e.target) || (e.target as Element).closest(OWN) || Date.now() - swiped < 400) return;
    const side = turned(win.innerWidth, win.innerHeight) ? e.clientY / win.innerHeight : e.clientX / win.innerWidth;
    on.move(side < 0.25 ? 'prev' : 'next');
  };
  // the buttons go away while nothing moves, and come back with the pointer or a key
  let timer = 0;
  const wake = () => {
    doc.documentElement.classList.remove('present-idle');
    win.clearTimeout(timer);
    timer = win.setTimeout(() => doc.documentElement.classList.add('present-idle'), IDLE_MS);
  };
  let w = win.innerWidth, h = win.innerHeight;
  const size = () => { if (w === win.innerWidth && h === win.innerHeight) return; w = win.innerWidth; h = win.innerHeight; on.draw(); };
  const wakes = ['pointermove', 'pointerdown', 'focusin'] as const;
  doc.addEventListener('keydown', key);
  doc.addEventListener('touchstart', down, {passive: true});
  doc.addEventListener('touchend', up, {passive: false});
  doc.addEventListener('click', click);
  for (const n of wakes) doc.addEventListener(n, wake);
  win.addEventListener('resize', size);
  wake();
  return () => {
    doc.removeEventListener('keydown', key);
    doc.removeEventListener('touchstart', down);
    doc.removeEventListener('touchend', up);
    doc.removeEventListener('click', click);
    for (const n of wakes) doc.removeEventListener(n, wake);
    win.removeEventListener('resize', size);
    win.clearTimeout(timer);
    doc.documentElement.classList.remove('present-idle');
  };
}

/** The whole screen where the browser gives it (an iPhone does not: the page covers the window instead). `left` is called when the person leaves it. */
export function takeScreen(doc: Document, left: () => void): () => void {
  const change = () => { if (!doc.fullscreenElement) { doc.removeEventListener('fullscreenchange', change); left(); } };
  let over = false;
  const ask = doc.documentElement.requestFullscreen?.();
  ask?.then(() => { if (over) void doc.exitFullscreen().catch(() => {}); else doc.addEventListener('fullscreenchange', change); }, () => { /* refused: the window will do */ });
  return () => {
    over = true;
    doc.removeEventListener('fullscreenchange', change);
    if (doc.fullscreenElement) void doc.exitFullscreen().catch(() => {});
  };
}
