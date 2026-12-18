/*
  THE MOSAIC BLOCK, IN THE BROWSER (src/components/Mosaic.astro).

  Lays each block's pictures into the one screen with src/lib/layout/mosaic.ts
  and lays them again, round the picture, when one is clicked. Clicking it
  again or pressing Escape goes back. The layout follows the screen (a
  resize, a phone turned sideways); the block never runs past its height.
*/
import {mosaicLayout, type MosaicPiece} from '../lib/layout/mosaic';

const PHONE_MAX = 768;

function setUp(block: HTMLElement) {
  if (block.dataset.mosaicReady) return;
  block.dataset.mosaicReady = '';
  const stage = block.querySelector<HTMLElement>('.mosaic__stage');
  if (!stage) return;
  const tiles = [...stage.querySelectorAll<HTMLButtonElement>('.mosaic__tile')];
  if (!tiles.length) return;
  const byId = new Map(tiles.map((t) => [t.dataset.piece ?? '', t]));
  const pieces: MosaicPiece[] = tiles.map((t) => ({id: t.dataset.piece ?? '', aspect: Number(t.dataset.aspect) || 1}));
  let open: string | null = null;
  let side: 'left' | 'right' = 'left';

  const lay = () => {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const boxes = mosaicLayout(pieces, {width, height, phone: window.innerWidth < PHONE_MAX, open, side});
    for (const box of boxes) {
      const t = byId.get(box.id);
      if (!t) continue;
      t.style.left = `${box.x}px`;
      t.style.top = `${box.y}px`;
      t.style.width = `${box.w}px`;
      t.style.height = `${box.h}px`;
      t.classList.toggle('is-open', box.id === open);
      t.setAttribute('aria-pressed', box.id === open ? 'true' : 'false');
    }
    stage.classList.add('is-laid');
    block.toggleAttribute('data-open', open !== null);
  };

  tiles.forEach((t) =>
    t.addEventListener('click', () => {
      const id = t.dataset.piece ?? '';
      if (open === id) open = null;
      else {
        const r = t.getBoundingClientRect();
        const s = stage.getBoundingClientRect();
        side = r.left + r.width / 2 - s.left > s.width / 2 ? 'right' : 'left';
        open = id;
      }
      lay();
    }),
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open !== null) {
      open = null;
      lay();
    }
  });
  let lastW = 0;
  let lastH = 0;
  new ResizeObserver(() => {
    if (stage.clientWidth === lastW && stage.clientHeight === lastH) return;
    lastW = stage.clientWidth;
    lastH = stage.clientHeight;
    lay();
  }).observe(stage);
  lay();
}

const start = () => document.querySelectorAll<HTMLElement>('[data-mosaic]').forEach(setUp);
start();
document.addEventListener('astro:page-load', start);
