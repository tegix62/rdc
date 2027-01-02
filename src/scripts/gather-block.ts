/*
  THE GATHER BLOCK, IN THE BROWSER (src/components/GatherBlock.astro).

  Lays each block out with the shared gather (src/lib/gather.ts) and
  re-gathers when a visitor opens another piece. Clicking the open piece
  closes it again - back to the piece the block opens with, or to the
  resting grid when it opens with none; Escape does the same from anywhere
  in the block. The layout follows the block's width (a resize, a phone
  turned sideways), and the opened piece is kept in view.

  The opened piece takes the side the visitor clicked on: a piece in the
  right half opens on the right, so it grows where the eye already is (the
  portfolio does the same). The side set in Studio is where it opens, and
  where it goes back to.

  Pictures come at tile size; an opened piece swaps to its sharper file once
  that has loaded (hovering starts the load a moment early).
*/
import {gatherLayout, type GatherPiece} from '../lib/gather';
import {eachBlock, openOne, place, type Side} from './open-one';

const PHONE_MAX = 768;

/**
 * Swap a tile's picture to its sharper file (data-upgrade-srcset, from Img),
 * fetched and decoded first so the box never paints empty mid-move. Once.
 */
function sharpen(tile: HTMLElement | undefined) {
  const img = tile?.querySelector<HTMLImageElement>('img');
  if (!img || img.dataset.upgraded) return;
  const next = img.dataset.upgradeSrcset;
  img.dataset.upgraded = next ? '1' : 'none';
  if (!next) return;
  const sizes = img.dataset.upgradeSizes ?? img.sizes;
  const probe = new Image();
  probe.sizes = sizes;
  probe.srcset = next;
  const swap = () => {
    img.sizes = sizes;
    img.srcset = next;
  };
  probe.decode().then(swap, swap);
}

/* The window is the block's own: Pages draws these in a frame of its own (studio/tools/pages/site). */
export function setUp(block: HTMLElement) {
  const win = block.ownerDocument.defaultView ?? window;
  const stage = block.querySelector<HTMLElement>('.gather-block__stage');
  if (!stage) return;
  const tiles = [...stage.querySelectorAll<HTMLButtonElement>('.gather-block__tile')];
  if (!tiles.length) return;
  const byId = new Map(tiles.map((t) => [t.dataset.piece ?? '', t]));
  const pieces: GatherPiece[] = tiles.map((t) => ({
    id: t.dataset.piece ?? '',
    aspect: Number(t.dataset.aspect),
    kind: (t.dataset.kind as GatherPiece['kind']) ?? 'other',
    clear: t.dataset.clear !== undefined,
    group: t.dataset.group,
    parent: t.dataset.parent,
  }));
  const home = block.dataset.anchor || null;
  const homeSide: Side = block.dataset.side === 'right' ? 'right' : 'left';
  const title = block.querySelector<HTMLElement>('.gather-block__title');
  const go = block.querySelector<HTMLAnchorElement>('.gather-block__go');

  const lay = (open: string | null, side: Side) => {
    const width = stage.clientWidth;
    if (!width) return;
    const pad = parseFloat(getComputedStyle(tiles[0]).paddingLeft) || 0;
    const layout = gatherLayout(pieces, {width, phone: win.innerWidth < PHONE_MAX, pad, viewportH: win.innerHeight, anchor: open, side});
    stage.style.height = `${layout.height}px`;
    for (const box of layout.boxes) {
      const t = byId.get(box.id);
      if (!t) continue;
      place(t, box, box.anchor);
      t.dataset.fit = box.fit;
    }
    stage.classList.add('is-laid');
    // The caption names the opened piece and links to its project, if it has one.
    const now = open ? byId.get(open) : null;
    if (title) title.textContent = now?.dataset.title ?? '';
    if (go) {
      const href = now?.dataset.href;
      go.hidden = !href;
      if (href) go.href = href;
    }
  };

  const inView = (id: string | null) => {
    const t = id ? byId.get(id) : null;
    if (!t) return;
    sharpen(t);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // After the tiles have moved, so the scroll aims at where the piece ends up.
    window.setTimeout(() => t.scrollIntoView({block: 'nearest', behavior: reduce ? 'auto' : 'smooth'}), reduce ? 0 : 360);
  };

  for (const t of tiles) t.addEventListener('pointerenter', () => sharpen(t), {passive: true});
  const again = openOne({stage, tiles, lay, keys: block, home, homeSide, opened: inView});

  let frame = 0;
  new win.ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(again);
  }).observe(stage);
}

eachBlock('[data-gather]', setUp);
