/*
  ONE PIECE OPENED AMONG OTHERS (the Mosaic and Gather blocks). A click opens a
  piece on the side of the block it was clicked on; clicking it again, or
  Escape, goes back to the piece the block opens with, or to none. Each block
  lays itself out.
*/
export type Side = 'left' | 'right';

/** Puts a piece in its box, and says whether it is the opened one. */
export function place(t: HTMLElement, box: {x: number; y: number; w: number; h: number}, open: boolean) {
  Object.assign(t.style, {left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`});
  t.classList.toggle('is-open', open);
  t.setAttribute('aria-pressed', String(open));
}

/** Sets up every block `selector` finds, once, on this page and on each one a page transition brings. */
export function eachBlock(selector: string, setUp: (block: HTMLElement) => void) {
  const start = () =>
    document.querySelectorAll<HTMLElement>(selector).forEach((block) => {
      if (block.dataset.ready !== undefined) return;
      block.dataset.ready = '';
      setUp(block);
    });
  start();
  document.addEventListener('astro:page-load', start);
}

/**
 * Lays the block out now and at every press, and gives back what lays it out
 * again as it is (after a resize). `keys`: where Escape is heard. `opened`:
 * after a piece is opened or closed.
 */
export function openOne({stage, tiles, lay, keys, home = null, homeSide = 'left', opened}: {
  stage: HTMLElement;
  tiles: HTMLElement[];
  lay: (open: string | null, side: Side) => void;
  keys: Document | HTMLElement;
  home?: string | null;
  homeSide?: Side;
  opened?: (id: string | null) => void;
}): () => void {
  let open = home;
  let side = homeSide;
  const go = (id: string | null, to: Side = homeSide) => {
    open = id;
    side = to;
    lay(open, side);
    opened?.(open);
  };
  for (const t of tiles) {
    t.addEventListener('click', () => {
      const id = t.dataset.piece ?? '';
      if (id === open) return go(home && home !== id ? home : null);
      const s = stage.getBoundingClientRect();
      const r = t.getBoundingClientRect();
      go(id, r.left + r.width / 2 > s.left + s.width / 2 ? 'right' : 'left');
    });
  }
  keys.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Escape' && open !== home) go(home);
  });
  const again = () => lay(open, side);
  again();
  return again;
}
