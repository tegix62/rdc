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

function setUp(block: HTMLElement) {
  if (block.dataset.gatherReady) return;
  block.dataset.gatherReady = '';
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
  const homeSide: 'left' | 'right' = block.dataset.side === 'right' ? 'right' : 'left';
  let side = homeSide;
  let open: string | null = home;
  const title = block.querySelector<HTMLElement>('.gather-block__title');
  const go = block.querySelector<HTMLAnchorElement>('.gather-block__go');

  const lay = () => {
    const width = stage.clientWidth;
    if (!width) return;
    const pad = parseFloat(getComputedStyle(tiles[0]).paddingLeft) || 0;
    const layout = gatherLayout(pieces, {width, phone: window.innerWidth < PHONE_MAX, pad, viewportH: window.innerHeight, anchor: open, side});
    stage.style.height = `${layout.height}px`;
    for (const box of layout.boxes) {
      const t = byId.get(box.id);
      if (!t) continue;
      t.style.left = `${box.x}px`;
      t.style.top = `${box.y}px`;
      t.style.width = `${box.w}px`;
      t.style.height = `${box.h}px`;
      t.dataset.fit = box.fit;
      t.classList.toggle('is-open', box.anchor);
      t.setAttribute('aria-pressed', box.anchor ? 'true' : 'false');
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

  const openPiece = (id: string | null, nextSide: 'left' | 'right' = homeSide) => {
    open = id;
    side = nextSide;
    if (id) sharpen(byId.get(id));
    lay();
    const t = id ? byId.get(id) : null;
    if (t) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // After the tiles have moved, so the scroll aims at where the piece ends up.
      window.setTimeout(() => t.scrollIntoView({block: 'nearest', behavior: reduce ? 'auto' : 'smooth'}), reduce ? 0 : 360);
    }
  };

  for (const t of tiles) {
    t.addEventListener('click', () => {
      const id = t.dataset.piece ?? '';
      // The open piece closes again: back to the opening piece, or to the grid when that was it.
      if (id === open) openPiece(home && home !== id ? home : null);
      else {
        const s = stage.getBoundingClientRect();
        const r = t.getBoundingClientRect();
        openPiece(id, r.left + r.width / 2 > s.left + s.width / 2 ? 'right' : 'left');
      }
    });
    t.addEventListener('pointerenter', () => sharpen(t), {passive: true});
  }
  block.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open !== home) openPiece(home);
  });

  let frame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(lay);
  }).observe(stage);
  lay();
}

const start = () => document.querySelectorAll<HTMLElement>('[data-gather]').forEach(setUp);
start();
// Page transitions (astro:page-load) bring new blocks without a full load.
document.addEventListener('astro:page-load', start);
